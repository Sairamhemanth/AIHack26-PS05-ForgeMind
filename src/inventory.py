"""Order-up-to replenishment and lost-sales simulation."""
import math
from statistics import NormalDist

import pandas as pd

SERVICE_LEVEL = 0.95
REVIEW_DAYS = 1


def replenish(protected_demand, lead_time, rmse, position, pack_size, service=SERVICE_LEVEL):
    protection = lead_time + REVIEW_DAYS
    safety = NormalDist().inv_cdf(service) * rmse * math.sqrt(protection)
    target = math.ceil(protected_demand + safety)
    order = math.ceil(max(0, target - position) / pack_size) * pack_size
    return target, safety, order


def simulate(plan, truth, calibration, start, stop, method):
    """Receive, review and order, then serve demand. Orders arrive on day t+lead."""
    unit_lookup = truth.set_index(["store", "sku", "date"]).units
    rows = []
    for (store, sku), group in plan.groupby(["store", "sku"]):
        base = group.iloc[0]
        lead, pack = int(base.lead_time), int(base.pack_size)
        rmse = calibration[method].get(base.category, calibration[method]["global"])["rmse"]
        first = group.sort_values("issue").iloc[0]
        active = max(start, group.date.min())
        # Both policies start with the same stock based on the first baseline prediction.
        on_hand = math.ceil(float(first.naive) * (lead + REVIEW_DAYS)) if active == start else 0
        pipeline = {}
        versions = {issue: data.set_index("date")[method] for issue, data in group.groupby("issue")}
        for day in pd.date_range(active, stop - pd.Timedelta(days=1)):
            issue = max(key for key in versions if key <= day)
            on_hand += pipeline.pop(day, 0)
            dates = pd.date_range(day, periods=lead + REVIEW_DAYS)
            forecast = versions[issue].reindex(dates)
            position = on_hand + sum(pipeline.values())
            _, _, order = replenish(float(forecast.sum()), lead, rmse, position, pack)
            if order:
                arrival = day + pd.Timedelta(days=lead)
                pipeline[arrival] = pipeline.get(arrival, 0) + order
            demand = int(unit_lookup.loc[store, sku, day])
            lost = max(0, demand - on_hand)
            on_hand = max(0, on_hand - demand)
            rows.append({
                "date": day, "store": store, "sku": sku, "method": method,
                "demand": demand, "lost_units": lost, "stockout": int(lost > 0),
                "holding_cost": on_hand * base.holding_cost, "order": order,
            })
    return pd.DataFrame(rows)
