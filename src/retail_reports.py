"""Prepare day-level sales evidence and price alternatives with the fitted model."""
import numpy as np
import pandas as pd

from src.forecasting import DATE_KEY, KEY, add_intervals

PRICE_RULES = {"hold": 1.0, "scarce": 1.05, "surplus": 0.90}


def price_options(future, model, calibration):
    """Pre-score the first planning day under each stock rule, including its drivers."""
    first = future.sort_values("date").groupby(KEY, as_index=False).head(1).copy()
    choices = {}
    columns = ["price", "forecast", "lower", "upper", "promotion", "holiday_effect", "price_effect"]
    for rule, multiplier in PRICE_RULES.items():
        plan = first.copy()
        if rule != "hold":
            plan["price"] = np.maximum(0.01, (plan.price * multiplier).round(2))
            plan["forecast"] = model.predict(plan)
            add_intervals(plan, calibration["forecast"])
            for effect, field, replacement in (
                ("promotion", "promo", 0), ("holiday_effect", "holiday", 0),
                ("price_effect", "price", plan.reference_price),
            ):
                plan[effect] = plan.forecast - model.predict(plan.assign(**{field: replacement}))
        for row in plan.to_dict("records"):
            choices.setdefault((row["store"], row["sku"]), {})[rule] = {k: row[k] for k in columns}
    return choices


def sales_history(raw, comparison, calendar):
    """Prefer reported units sold. A separate label identifies replay quantities."""
    path = raw / "sales.csv"
    if path.exists():
        rows = pd.read_csv(path, dtype={"store": str, "sku": str}, parse_dates=["date"])
        required = DATE_KEY + ["units"]
        if not set(required) <= set(rows):
            raise ValueError("sales.csv requires date, store, sku and units.")
        rows = rows[required].copy()
        units = pd.to_numeric(rows.units, errors="raise")
        if (rows.empty or rows[DATE_KEY].isna().any().any() or rows.duplicated(DATE_KEY).any()
                or not np.isfinite(units).all() or (units < 0).any() or (units % 1 != 0).any()
                or (units > 1e9).any()):
            raise ValueError("sales.csv requires unique product days and nonnegative whole units up to 1 billion.")
        if len(rows.merge(calendar[DATE_KEY], on=DATE_KEY)) != len(rows):
            raise ValueError("Every sales.csv row must match an active store, SKU and date in calendar.csv.")
        rows["units"] = units.astype(int)
        source = "recorded"
    elif not comparison.empty:
        rows = comparison.loc[comparison.method == "forecast"].copy()
        rows["units"] = (rows.demand - rows.lost_units).astype(int)
        source = "simulated"
    else:
        return "unavailable", {}
    rows["date"] = pd.to_datetime(rows.date).dt.strftime("%Y-%m-%d")
    return source, {key: group[["date", "units"]].sort_values("date").to_dict("records")
                    for key, group in rows.groupby(KEY)}


def planning_events(calendar):
    """Keep store calendar labels separate from external festivals and model inputs."""
    cols = ["store", "date", "holiday"]
    frame = calendar[cols].copy()
    for name in ("holiday_name", "festival"):
        frame[name] = calendar[name].fillna("").astype(str).str.strip() if name in calendar else ""
    active = frame.loc[frame.holiday.eq(1) | frame.holiday_name.ne("") | frame.festival.ne("")]
    return [
        {"store": store, "date": date.date().isoformat(), "model_holiday": bool(group.holiday.max()),
         "holidays": sorted(set(group.holiday_name) - {""}), "festivals": sorted(set(group.festival) - {""})}
        for (store, date), group in active.groupby(["store", "date"])
    ]


def enrich_dashboard(dashboard, future, model, calibration, raw, comparison, calendar):
    dashboard["model"] = {
        "intercept": float(model.estimator.intercept_),
        "weights": dict(zip(model.vectorizer.get_feature_names_out(), model.estimator.coef_)),
        "calibration": calibration["forecast"],
    }
    refs = future.set_index(["store", "sku", "date"]).reference_price
    dashboard["calendar_events"] = planning_events(calendar)
    choices = price_options(future, model, calibration)
    source, sales = sales_history(raw, comparison, calendar)
    dashboard["sales_source"] = source
    for s in dashboard["series"]:
        key = s["store"], s["sku"]
        s["price_options"] = choices[key]
        s["sales"] = sales.get(key, [])
        for row in s["daily"]:
            row["reference_price"] = float(refs.loc[(*key, pd.Timestamp(row["date"]))])
    # Retain products with sales in the reporting period even if their forecast series ended.
    modeled = set(choices)
    catalog = calendar.sort_values("date").drop_duplicates(KEY, keep="last").set_index(KEY)
    dashboard["sales_only"] = [
        {"store": store, "sku": sku, "store_name": catalog.at[(store, sku), "store_name"],
         "product": catalog.at[(store, sku), "product"], "sales": rows, "daily": []}
        for (store, sku), rows in sales.items() if (store, sku) not in modeled
    ]
