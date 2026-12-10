"""Generate the Inventrix Synthetic Retail v1 calendar and demand history."""
import argparse
from pathlib import Path

import numpy as np
import pandas as pd

SEED = 20261208
START = "2025-01-01"
HISTORY_DAYS = 610
HORIZON = 28
STORES = [("K01", "Kurnool Central", 1.18), ("K02", "River Market", 0.97), ("K03", "South Junction", 0.77)]
PRODUCTS = [
    ("G101", "Sona Masoori Rice", "Pantry", 82, 28, 4, 6),
    ("G102", "Toor Dal", "Pantry", 144, 22, 5, 6),
    ("G103", "Wheat Atta", "Pantry", 56, 24, 4, 8),
    ("B201", "Chilled Lime Soda", "Beverages", 42, 32, 2, 12),
    ("B202", "Mango Drink", "Beverages", 38, 37, 3, 12),
    ("B203", "Sparkling Water", "Beverages", 32, 33, 3, 12),
    ("H301", "Lemon Dish Soap", "Home Care", 69, 17, 4, 6),
    ("H302", "Laundry Powder", "Home Care", 95, 21, 6, 5),
    ("H303", "Floor Cleaner", "Home Care", 89, 18, 5, 6),
]
CATEGORY_EFFECTS = {
    "Pantry": (0.35, 0.48, 1.33),
    "Beverages": (0.58, 0.40, 1.62),
    "Home Care": (0.39, 0.27, 1.47),
}


def generate(output: Path, seed: int = SEED) -> None:
    rng = np.random.default_rng(seed)
    plan, history, truth = [], [], []
    dates = pd.date_range(START, periods=HISTORY_DAYS + HORIZON)
    # The festival calendar and campaign blocks are fictional and known ahead.
    holiday_days = {25, 73, 109, 188, 231, 232, 233, 285, 286, 318, 359}
    for store, store_name, traffic in STORES:
        for sku, product, category, reference, volume, lead, pack in PRODUCTS:
            promo_effect, holiday_effect, elasticity = CATEGORY_EFFECTS[category]
            for day, date in enumerate(dates):
                if sku == "B203" and day < 548:
                    continue
                promo = int(((day + 3 * (int(sku[-2:]) + int(store[-1]))) % 37) in range(5) or (day in range(616, 621) and sku == "B202"))
                holiday = int(day % 365 in holiday_days or day in (623, 624))
                price = round(reference * (1 + 0.075 * np.sin(day / 35 + int(sku[-2:])) - 0.16 * promo), 2)
                row = {
                    "date": date.date().isoformat(), "store": store, "store_name": store_name,
                    "sku": sku, "product": product, "category": category, "price": price,
                    "reference_price": reference, "promo": promo, "holiday": holiday,
                    "lead_time": lead, "pack_size": pack, "holding_cost": round(reference * 0.004, 3),
                }
                plan.append(row)
                weekday = (-0.08, -0.06, -0.03, 0, 0.10, 0.21, 0.14)[date.dayofweek]
                annual = (0.15 if category == "Beverages" else 0.08) * np.sin(2 * np.pi * day / 365.25)
                mean = traffic * volume * np.exp(
                    weekday + annual + promo_effect * promo + holiday_effect * holiday
                    - elasticity * np.log(price / reference)
                )
                units = int(rng.poisson(mean * rng.lognormal(-0.004, 0.09)))
                if day < HISTORY_DAYS:
                    observation = {key: row[key] for key in ("date", "store", "sku")} | {"units": units}
                    truth.append(observation)
                    if rng.random() >= 0.028:
                        history.append(observation)
    output.mkdir(parents=True, exist_ok=True)
    pd.DataFrame(plan).to_csv(output / "calendar.csv", index=False)
    pd.DataFrame(history).to_csv(output / "demand.csv", index=False)
    pd.DataFrame(truth).to_csv(output / "simulation_truth.csv", index=False)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=Path("data/raw"))
    parser.add_argument("--seed", type=int, default=SEED)
    args = parser.parse_args()
    generate(args.output, args.seed)
