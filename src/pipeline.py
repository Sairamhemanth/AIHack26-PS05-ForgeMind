"""Run from raw retail CSVs to trained weights, forecasts, and evaluation."""
import argparse
import json
import platform
from pathlib import Path
from statistics import NormalDist
from time import perf_counter

import joblib
import numpy as np
import pandas as pd
import sklearn
from threadpoolctl import threadpool_limits

from src.forecasting import (DATE_KEY, KEY, ForecastModel, add_intervals, calibrate,
                             calibration_values, forecast_windows)
from src.retail_reports import enrich_dashboard
from src.generate import generate
from src.inventory import SERVICE_LEVEL, replenish, simulate

ROOT = Path(__file__).resolve().parents[1]
HORIZON = 28
TEST_DAYS = 90
CALIBRATION_DAYS = 56


def load_data(raw):
    plan = pd.read_csv(raw / "calendar.csv", parse_dates=["date"], dtype={"store": str, "sku": str})
    demand = pd.read_csv(raw / "demand.csv", parse_dates=["date"], dtype={"store": str, "sku": str})
    if plan.empty or demand.empty:
        raise ValueError("Calendar and demand files must contain rows")
    if plan.duplicated(DATE_KEY).any() or demand.duplicated(DATE_KEY).any():
        raise ValueError("Each CSV must have unique date/store/SKU rows")
    if (plan[["price", "reference_price", "pack_size", "lead_time"]] <= 0).any().any():
        raise ValueError("Prices, lead time and pack size must be positive")
    if plan.lead_time.max() > HORIZON - 7:
        raise ValueError("Maximum lead time is 21 days with a weekly forecast refresh")
    if demand.units.isna().any() or (demand.units < 0).any():
        raise ValueError("Demand rows require nonnegative units. Omit missing observations.")
    if len(demand.merge(plan[DATE_KEY], on=DATE_KEY)) != len(demand):
        raise ValueError("Every observation must have a matching calendar row")
    ordered = plan.sort_values([*KEY, "date"])
    gaps = ordered.groupby(KEY).date.diff().dropna()
    if (gaps != pd.Timedelta(days=1)).any():
        raise ValueError("Calendar must have a row for every active day per store/SKU")
    return ordered.merge(demand, on=DATE_KEY, how="left", validate="one_to_one")


def score(frame):
    observed = frame.dropna(subset=["units"])
    denominator = float(observed.units.sum())
    models = {
        key: float(abs(observed.units - observed[key]).sum() / denominator) if denominator else None
        for key in ("forecast", "naive")
    }
    skill = 1 - models["forecast"] / models["naive"] if models["naive"] else None
    coverage = float(observed.units.between(observed.lower, observed.upper).mean()) if len(observed) else None
    return {**models, "skill": skill, "coverage": coverage, "rows": len(observed)}


def evaluate(frame, test_start, as_of, raw):
    calib_start = test_start - pd.Timedelta(days=CALIBRATION_DAYS)
    training = frame.loc[(frame.date < calib_start) & frame.units.notna()]
    if training.empty:
        raise ValueError("At least 147 calendar days with demand history are required")
    with threadpool_limits(limits=1):
        timer = perf_counter()
        model = ForecastModel.fit(training)
        elapsed = perf_counter() - timer
    validation = forecast_windows(frame, model, calib_start, test_start).dropna(subset=["units"])
    calibration = calibrate(validation)
    test = add_intervals(forecast_windows(frame, model, test_start, as_of), calibration["forecast"])
    known_series = set(training[KEY].itertuples(index=False, name=None))
    cold = test.loc[~pd.MultiIndex.from_frame(test[KEY]).isin(known_series)]
    report = {
        "train_seconds": elapsed, "training_rows": len(training), "calibration_rows": len(validation),
        "train_start": training.date.min().date().isoformat(), "train_end": (calib_start - pd.Timedelta(days=1)).date().isoformat(),
        "calibration_start": calib_start.date().isoformat(), "calibration_end": (test_start - pd.Timedelta(days=1)).date().isoformat(),
        "test_start": test_start.date().isoformat(), "test_end": (as_of - pd.Timedelta(days=1)).date().isoformat(),
        "missing_test_rows": int(test.units.isna().sum()), "cpu": platform.machine(),
        "python": platform.python_version(), "sklearn": sklearn.__version__,
        "overall": score(test), "cold_start": score(cold),
        "segments": [
            {"store": store, "category": category, **score(group)}
            for (store, category), group in test.groupby(["store", "category"])
        ],
    }
    simulation_plan = forecast_windows(frame, model, test_start, as_of, step=7, horizon=28)
    truth_file = raw / "simulation_truth.csv"
    truth = pd.read_csv(truth_file, parse_dates=["date"], dtype={"store": str, "sku": str}) if truth_file.exists() else frame.dropna(subset=["units"])
    evaluation_dates = frame.loc[frame.date.between(test_start, as_of, inclusive="left"), DATE_KEY]
    complete = evaluation_dates.merge(truth[DATE_KEY + ["units"]], on=DATE_KEY, how="left", validate="one_to_one")
    simulations = []
    if complete.units.notna().all():
        for method in ("forecast", "naive"):
            ledger = simulate(simulation_plan, complete, calibration, test_start, as_of, method)
            simulations.append(ledger)
        comparison = pd.concat(simulations, ignore_index=True)
        for method, group in comparison.groupby("method"):
            report.setdefault("simulation", {})[method] = {
                "stockout_days": int(group.stockout.sum()), "lost_units": int(group.lost_units.sum()),
                "holding_cost": float(group.holding_cost.sum()),
                "fill_rate": float(1 - group.lost_units.sum() / group.demand.sum()) if group.demand.sum() else None,
            }
        a, b = (report["simulation"][key]["stockout_days"] for key in ("forecast", "naive"))
        report["simulation"]["stockout_reduction"] = 1 - a / b if b else None
    else:
        report["simulation"] = None
        comparison = pd.DataFrame()
    return model, calibration, test, report, comparison


def prepare_dashboard(frame, model, calibration, as_of, report):
    end = as_of + pd.Timedelta(days=HORIZON)
    future = frame.loc[frame.date.between(as_of, end, inclusive="left")].copy()
    if future.empty or not (future.groupby(KEY).date.max() == end - pd.Timedelta(days=1)).all():
        raise ValueError("Calendar must include 28 planned days, through the horizon end")
    if future.units.notna().any():
        raise ValueError("The forecast date must be after the final observation")
    future["forecast"] = model.predict(future)
    add_intervals(future, calibration["forecast"])
    for driver, column, replacement in (
        ("promotion", "promo", 0), ("holiday_effect", "holiday", 0),
        ("price_effect", "price", future.reference_price),
    ):
        future[driver] = future.forecast - model.predict(future.assign(**{column: replacement}))
    future["rmse"] = calibration_values(future, calibration["forecast"], "rmse")
    cards = []
    history = frame.loc[frame.date.between(as_of - pd.Timedelta(days=28), as_of, inclusive="left")]
    for (store, sku), group in future.groupby(KEY):
        first = group.iloc[0]
        lead, pack = int(first.lead_time), int(first.pack_size)
        forecast = float(group.forecast.iloc[:lead + 1].sum())
        # Demo input only. Operational inventory comes from the stock form.
        position = max(0, round(forecast * 0.72))
        target, safety, order = replenish(forecast, lead, first.rmse, position, pack)
        recent = history.loc[(history.store == store) & (history.sku == sku)]
        prior = [{"date": d.date().isoformat(), "units": int(u) if pd.notna(u) else None}
                 for d, u in zip(recent.date, recent.units)]
        columns = ["date", "forecast", "lower", "upper", "price", "promo", "holiday",
                   "promotion", "holiday_effect", "price_effect"]
        daily = group[columns].copy()
        daily.date = daily.date.dt.strftime("%Y-%m-%d")
        cards.append({
            "store": store, "sku": sku, "store_name": first.store_name, "product": first["product"],
            "category": first.category, "lead_time": lead, "pack_size": pack,
            "position": position, "target": target, "safety_stock": safety, "order": order,
            "rmse": first.rmse, "history": prior, "daily": daily.to_dict("records"),
        })
    dashboard = {"as_of": as_of.date().isoformat(), "report": report, "series": cards,
                 "service_level": SERVICE_LEVEL, "service_z": NormalDist().inv_cdf(SERVICE_LEVEL)}
    return future, dashboard


def run(raw, output, model_path, dashboard_path, as_of=None, source="unspecified"):
    overall_timer = perf_counter()
    frame = load_data(raw)
    as_of = pd.Timestamp(as_of) if as_of else frame.loc[frame.units.notna(), "date"].max() + pd.Timedelta(days=1)
    test_start = as_of - pd.Timedelta(days=TEST_DAYS)
    model, calibration, test, report, comparison = evaluate(frame, test_start, as_of, raw)
    # Keep the tested model and its intact calibration split for reproducibility.
    future, dashboard = prepare_dashboard(frame, model, calibration, as_of, report)
    enrich_dashboard(dashboard, future, model, calibration, raw, comparison, frame)
    dashboard["source"] = source
    report["pipeline_seconds"] = perf_counter() - overall_timer
    output.mkdir(parents=True, exist_ok=True)
    model_path.parent.mkdir(parents=True, exist_ok=True)
    dashboard_path.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump({"model": model, "calibration": calibration}, model_path, compress=3)
    future.drop(columns=["units"]).to_csv(output / "forecast.csv", index=False)
    test.to_csv(output / "heldout_predictions.csv", index=False)
    comparison.to_csv(output / "inventory_simulation.csv", index=False)
    (output / "metrics.json").write_text(json.dumps(report, indent=2, allow_nan=False) + "\n")
    dashboard_path.write_text(json.dumps(dashboard, separators=(",", ":"), allow_nan=False) + "\n")
    print(json.dumps(report["overall"] | {
        "train_seconds": report["train_seconds"], "pipeline_seconds": report["pipeline_seconds"],
        "stockout_reduction": (report["simulation"] or {}).get("stockout_reduction")
    }, indent=2))
    return report


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--raw", type=Path, default=ROOT / "data/raw")
    parser.add_argument("--output", type=Path, default=ROOT / "results")
    parser.add_argument("--model", type=Path, default=ROOT / "models/forecast.joblib")
    parser.add_argument("--dashboard", type=Path, default=ROOT / "app/dashboard.json")
    parser.add_argument("--as-of", help="First forecast date (YYYY-MM-DD), after all observations")
    parser.add_argument("--generate", action="store_true", help="Regenerate the synthetic raw dataset at --raw")
    args = parser.parse_args()
    if args.generate:
        generate(args.raw)
    run(args.raw, args.output, args.model, args.dashboard, args.as_of, "synthetic" if args.generate else "unspecified")
