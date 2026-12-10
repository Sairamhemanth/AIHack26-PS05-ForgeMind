"""Pooled Ridge demand forecasts and seasonal-naive baseline."""
from dataclasses import dataclass

import numpy as np
import pandas as pd
from sklearn.feature_extraction import DictVectorizer
from sklearn.linear_model import Ridge

KEY = ["store", "sku"]
DATE_KEY = ["date", *KEY]


def features(frame):
    dates = frame["date"].dt
    angle = 2 * np.pi * dates.dayofyear / 365.25
    records = []
    for store, sku, category, weekday, cycle, promo, holiday, ratio in zip(
        frame.store, frame.sku, frame.category, dates.dayofweek, angle,
        frame.promo, frame.holiday, np.log(frame.price / frame.reference_price),
    ):
        records.append({
            "store": store, "sku": sku, "store_sku": f"{store}/{sku}",
            "category": category, "weekday": str(weekday),
            f"{category}:sin": np.sin(cycle), f"{category}:cos": np.cos(cycle),
            f"{category}:promotion": promo, f"{category}:holiday": holiday,
            f"{category}:log_price_ratio": ratio,
        })
    return records


@dataclass
class ForecastModel:
    vectorizer: DictVectorizer
    estimator: Ridge

    @classmethod
    def fit(cls, history):
        vectorizer = DictVectorizer()
        matrix = vectorizer.fit_transform(features(history))
        estimator = Ridge(alpha=8.0, solver="lsqr", tol=1e-6)
        estimator.fit(matrix, np.log1p(history.units))
        return cls(vectorizer, estimator)

    def predict(self, plan):
        return np.maximum(0, np.expm1(self.estimator.predict(
            self.vectorizer.transform(features(plan))
        )))


def seasonal_naive(history, plan):
    """Repeat the latest observed weekday, falling back for gaps and new items."""
    observed = history.assign(weekday=history.date.dt.dayofweek).sort_values("date")
    latest = observed.drop_duplicates([*KEY, "weekday"], keep="last").set_index([*KEY, "weekday"]).units
    store_category = observed.groupby(["store", "category"]).units.median()
    category = observed.groupby("category").units.median()
    expected = plan.assign(weekday=plan.date.dt.dayofweek).set_index([*KEY, "weekday"])
    series_fallback = observed.groupby(KEY).units.median().reindex(pd.MultiIndex.from_frame(plan[KEY]))
    store_category_fallback = store_category.reindex(pd.MultiIndex.from_frame(plan[["store", "category"]]))
    predictions = latest.reindex(expected.index).to_numpy(dtype=float)
    fallback_levels = [series_fallback.to_numpy(), store_category_fallback.to_numpy(),
                       plan.category.map(category).to_numpy(), float(observed.units.median())]
    for values in fallback_levels:
        predictions = np.where(np.isnan(predictions), values, predictions)
    return predictions


def forecast_windows(frame, model, start, stop, step=28, horizon=None):
    """Issue fixed-horizon predictions using only demand before each origin."""
    outputs = []
    for issue in pd.date_range(start, stop - pd.Timedelta(days=1), freq=f"{step}D"):
        window_end = (min(stop, issue + pd.Timedelta(days=step)) if horizon is None
                      else issue + pd.Timedelta(days=horizon))
        plan = frame.loc[frame.date.between(issue, window_end, inclusive="left")].copy()
        past = frame.loc[(frame.date < issue) & frame.units.notna()]
        plan["forecast"] = model.predict(plan)
        plan["naive"] = seasonal_naive(past, plan)
        plan["issue"] = issue
        outputs.append(plan)
    return pd.concat(outputs, ignore_index=True)


def calibrate(validation):
    """Learn empirical 5th/95th quantiles of scaled errors by category."""
    result = {}
    for method in ("forecast", "naive"):
        groups = list(validation.groupby("category")) + [("global", validation)]
        result[method] = {}
        for category, group in groups:
            residual = group.units - group[method]
            lower, upper = np.quantile(residual / np.sqrt(np.maximum(1, group[method])), [0.05, 0.95])
            result[method][category] = {
                "lower": float(lower), "upper": float(upper),
                "rmse": float(np.sqrt(np.mean(residual ** 2))),
            }
    return result


def calibration_values(plan, calibration, field):
    values = {category: stats[field] for category, stats in calibration.items()}
    return plan.category.map(values).fillna(values["global"]).to_numpy()


def add_intervals(plan, calibration):
    point = plan.forecast.to_numpy()
    scale = np.sqrt(np.maximum(1, point))
    plan["lower"] = np.maximum(0, np.minimum(point, point + calibration_values(plan, calibration, "lower") * scale))
    plan["upper"] = np.maximum(point, point + calibration_values(plan, calibration, "upper") * scale)
    return plan
