# Inventrix Synthetic Retail v1

**Source** · The repository’s [seeded Python generator](../src/generate.py). No external dataset downloads.

**Licence** · Generated CSV files are dedicated under [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/).

**Size** · Three fictional stores, nine products, three categories, 610 history days, and 28 future calendar days. One beverage SKU launches during the test period. Product and store names describe fictional inventory records.

Run `python -m src.generate` from the repository root. The small examples in this folder show the column formats. Regenerate the full data to train the model.

| File | Grain and fields |
| --- | --- |
| `calendar.csv` | One row per active date, store and SKU. Includes labels, category, price and reference price in INR, binary promo and holiday flags, supplier lead time in calendar days, units per case, and holding cost per unit-day. Planned features are available through the forecast horizon. |
| `demand.csv` | Date (ISO), store code, SKU code, and nonnegative units of demand. A missing row means an unknown observation. An observed zero is a valid value. |
| `simulation_truth.csv` | Complete known synthetic demand over historical active days. Used exclusively to replay the inventory simulation for days whose observations were hidden. |

Demand combines a store scale, product volume, weekday pattern, annual seasonality, and category-level promotion, holiday and price effects with random variation. The generator then withholds some historical observations. The festival dates and promotion schedule are fictional. The simulated effects make this dataset suitable for testing the application. Actual retailer data may exhibit demand censoring during stock-outs, shifting schedules, substitution and assortment changes.

For another dataset, use matching column names and data types, one row per date/store/SKU, a continuous calendar for each active series, positive prices, positive integer lead times and pack sizes, and a planned calendar extending 28 days into the future. Use consistent categories, pack sizes, lead times and holding costs within each SKU/store series for the simulator. A missing observation stays absent from `demand.csv`. Inventory simulation needs complete demand, either in `demand.csv` or `simulation_truth.csv`. The evaluation requires at least 147 days of history.

Optional `sales.csv` reports fulfilled units using `date,store,sku,units`. Use the calendar's store/SKU identifiers and ISO dates. A zero means zero units sold; a missing row means sales are unknown. With no sales file, reports use the clearly labeled forecast-policy inventory replay when available. Forecast training always uses `demand.csv`.

## Store events on the retail calendar

Add optional `holiday_name` and `festival` columns to the existing `calendar.csv` rows. Use a short label (up to 100 characters) and leave ordinary days blank. For example, a store can set `festival` to “Local harvest fair” on its September 4 rows. The calendar combines distinct labels across that store’s SKUs for the date. The numeric `holiday` flag on each SKU row remains the model input.

A separate Andhra Pradesh reference supplies regional dates for 2025–2027, including optional observances. The bundled sample displays this reference by default. For an uploaded retailer dataset, enable it with **Andhra Pradesh holidays & festivals** if the region applies. Store-specific labels are always visible.
