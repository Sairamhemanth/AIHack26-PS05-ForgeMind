# Inventrix architecture and tools

The pipeline joins planned product and event attributes with observed demand on date, store and SKU. It fits a single pooled Ridge model on log(1 + daily demand). Features include store, SKU, store–SKU, category, weekday, annual seasonality and category-specific promotion, holiday and log price-ratio terms. The encoder ignores previously unseen SKU indicators, so known categories and stores still contribute for new products.

| Stage | Implementation | Tool |
| --- | --- | --- |
| Data | Seeded retail generator, CSV reads, validation and calendar join | Python, NumPy, pandas |
| Training | Sparse one-hot features and regularized regression | scikit-learn DictVectorizer and Ridge |
| Forecasting | Direct daily point forecast and category-based empirical 90% interval | NumPy, pandas |
| Replenishment | Daily order-up-to policy with safety stock, lead time and case packs | Python, pandas |
| Evaluation | Rolling-origin baseline predictions, WMAPE, interval coverage and inventory replay | Python, pandas |
| Artifacts | Serialized weights, forecasts CSV, dashboard JSON | joblib, Python standard library |
| Dashboard | Demand chart, store/SKU filters, stock inputs, CSV export and evaluation tables | HTML, CSS, JavaScript, Python HTTP server with an isolated CSV training endpoint |
| Team delivery | Branches, commits and pull requests | Git, GitHub |

## Forecast flow

1. Fit only on observations before the calibration window. Restore a long date axis through the planned calendar and leave missing observations unknown.
2. Use calibration errors to compute the 5th and 95th percentiles of `(actual − forecast) / sqrt(max(1, forecast))` by category. Scale these errors onto each forecast. Use the global quantiles for an unseen category.
3. Forecast every active date in the 28-day planning horizon using planned prices, promotions and holidays. For an item introduced partway through the horizon, forecast from its launch date. Change one input at a time to show modeled effects. Effects can overlap and should be read individually.
4. Use the same fitted model for held-out evaluation and the demo exports. Keep model fitting and interval calibration on their original pre-test splits.

## Replenishment flow

| Term | Calculation |
| --- | --- |
| Protection period | Supplier lead time + one daily review cycle |
| Protected demand | Sum of daily forecasts across the protection period |
| Safety stock | 1.645 × calibration RMSE for the category × square root of protection days |
| Inventory position | On hand + inbound − backorders |
| Order-up-to level | Round up protected demand + safety stock |
| Purchase recommendation | Round up the positive shortfall to a whole case |

The safety multiplier corresponds to a 95% planning target under the simplifying assumption of independent, approximately normal errors. The 90% forecast interval is a separate measure of uncertainty for a single day. Actual fill rates are measured by the simulation.

The browser uses the latest generated dashboard JSON. It holds interactive stock inputs in memory and updates the recommendation locally. It does not create purchase orders. The simulated policy receives due orders, reviews stock and orders, serves that day's demand, and accrues holding cost on ending inventory. Supplier orders have fixed lead times and there is no order minimum beyond the case pack.

## What to validate before a retail pilot

Use actual demand estimates, with stock-out censoring addressed. Validate category effects and interval coverage through multiple seasons and confirm that the promotion plan would have been known at each historical forecast origin. Tune service targets against margin, holding costs, and supplier constraints. The provided stock values are demonstration inputs.


## Browser and import integration

The frontend remains build-free. `app/dashboard.js` handles navigation and store context. The modules under `app/js` implement chart inspection, stock calculations, scenario comparisons, model evaluation and CSV import. Light and dark theme preferences persist locally. Keyboard navigation, reduced motion and mobile navigation share the same routes.

`GET /api/status` identifies the Python import service. `POST /api/import` accepts a JSON object containing a filename-to-CSV-text map under `files` and a boolean `synthetic` flag. The request is capped at 16 MiB. Recognized input names match the CLI. Parsed data goes into a temporary directory, where the same pipeline generates new coefficients, calibration, evaluation and dashboard JSON. Only the dashboard JSON returns to the browser. Temporary files are cleaned up on success and failure. Two concurrent training runs are allowed per server process. Import errors leave the active dataset intact.

The default server is designed for a local planner or a private demo. The existing artifact flow uses files. No database migration, external model credentials or cloud account are required.
