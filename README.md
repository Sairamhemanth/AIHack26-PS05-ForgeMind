# Inventrix

**AI Internal Hackathon 2026 · PS-05 · Store–SKU Demand Forecasting & Replenishment**

Inventrix forecasts daily demand for the next 28 days and turns it into a case-rounded purchase recommendation. A store planner can inspect prediction intervals and scheduled demand drivers, enter current stock, and compare forecast accuracy and inventory outcomes against a seasonal-naive baseline.

[Open the Inventrix live demo](https://inventrix-retail-ps05-demo.tintedlamb16.chatgpt.site)

The Inventory agent can prepare stock-count updates and restock drafts. Select **Restock** beside a product to schedule cases on the retail calendar. The sidebar includes a technology guide and a five-speaker presentation guide.

## Team

| Role | Full name | Roll number | College |
| --- | --- | --- | --- |
| Team lead | [Fill in] | [Fill in] | [Fill in] |
| Member | [Fill in] | [Fill in] | [Fill in] |
| Member | [Fill in] | [Fill in] | [Fill in] |
| Member | [Fill in] | [Fill in] | [Fill in] |
| Member | [Fill in] | [Fill in] | [Fill in] |

**Team name** · ForgeMind

**Demo video** · [Add an unlisted YouTube or accessible Drive link]

## Run locally

Use Python 3.12. The dashboard uses a local browser and the whole pipeline runs on CPU. Initial dependency installation needs internet access. The included app, training, and forecasts run offline after setup.

```sh
python -m venv .venv
```

Activate with `source .venv/bin/activate` on macOS/Linux or `.venv\Scripts\activate` in Windows Command Prompt, then run:

```sh
python -m pip install -r requirements.txt
python -m src.server
```

Open [Inventrix](http://localhost:3000). The bundled forecasts are ready immediately. The server runs on the loopback interface by default. Use `--port` to change the port.

### Store planning workflows

- **Overview** shows store totals, an interactive historical and forecast chart, and products below their order targets. Alerts prioritize the shortest forecast coverage of net stock. Initial stock balances are illustrative.
- **Demand planning** retains the original 28-day forecast CSV format, daily 90% intervals, promotion, holiday and price effects, and case-rounded orders. Hover or use the arrow keys on the chart. Press Enter on a forecast day to inspect its drivers.
- **Inventory** supports product and SKU search, category and reorder filters, and sorting. Use the search icon or Ctrl/Cmd + K to find a product across stores.
- **Retail calendar** shows each day’s leading product by units for the selected store. Select a date for the full ranking and tied positions. Days with both sales records and forecasts have a **Rank by** selector. The bundled replay labels simulated sales. Days without product data show a dash. **Forecast start** jumps to the active dataset’s first forecast and **Today (IST)** jumps to the current date.
- **Add product** in Inventory or Data imports creates a store/SKU with its scheduled price, stock, lead time and units per case. The fitted model scores the new item across the 28-day horizon. The entry has no historical sales and lasts until the tab is reloaded.
- **Scenario lab** compares a hypothetical change in demand, lead time, stock or outstanding orders against the current plan. Demand changes scale the point forecasts with fixed calibration error. Scenarios are held separately from stock edits. All stock and scenario edits last until the page is reloaded.
- **Model evaluation** reports measured holdout error, cold-start behavior, interval coverage and a clearly identified inventory replay.
- **Data imports** accepts `calendar.csv`, `demand.csv` and optional `sales.csv` and `simulation_truth.csv`. Download and unzip the runnable synthetic example on that page. Drag in the CSVs, select their provenance, then run the forecast. Each import trains and evaluates the original Ridge pipeline in its own temporary directory. The resulting dashboard is held in the current tab. Upload limits and column requirements appear in the app and [dataset guide](data/README.md).

### CLI and offline use

The precomputed dashboard also runs under `python -m http.server 3000 --directory app`. CSV training from the browser requires `python -m src.server`. All fonts, illustrations, charts and model assets are local. The project has no external database or model service.

Run `python -m src.pipeline --generate` to regenerate the seeded dataset, weights, reports and dashboard. The flag overwrites the bundled model and generated artifacts. For another dataset, use `python -m src.pipeline --raw data/raw`. Optional `--as-of YYYY-MM-DD` sets the first forecast day. The original CLI options for separate output, dashboard and model paths remain available.

### Verify the application

```sh
python -m unittest discover -s tests -p "test_*.py" -v
```

For the optional browser suite, install Playwright, run `python -m playwright install chromium`, start the Inventrix server, then run `python tests/browser_smoke.py`. Set `CHROMIUM_PATH` to use an installed Chromium executable. See the [redesign audit and verification](docs/REDESIGN.md).

## Architecture

```mermaid
flowchart TD
    A["Demand history CSV"] --> C["Join and validate store, SKU and date"]
    B["Planned calendar CSV: price, promotion, holiday, product attributes"] --> C
    C --> D["Chronological training, calibration and test"]
    D --> E["Pooled Ridge model on log demand"]
    D --> F["Weekly seasonal-naive baseline"]
    E --> G["Category residual calibration"]
    F --> G
    G --> H["28-day forecast, 90% daily intervals and demand effects"]
    G --> I["Held-out WMAPE and coverage"]
    G --> J["90-day inventory simulation"]
    K["Complete synthetic demand used only in simulation"] --> J
    H --> L["Order-up-to rule: lead time, safety stock, stock position, case pack"]
    J --> M["Dashboard and CSV reports"]
    I --> M
    L --> M
```

The model shares store and category information across products, so a new SKU can receive a forecast before it has sales history. Missing observations are excluded from training and scoring. The planned calendar supplies the features for every active date. See the [architecture and tools](docs/ARCHITECTURE.md) for design details.

## Results

A chronological 90-day test on the bundled synthetic data included 2,277 observed store–SKU days.

| Measure | Inventrix | Seasonal naive |
| --- | ---: | ---: |
| WMAPE ↓ | 16.78% | 43.46% |
| Simulated stock-out days ↓ | 110 | 153 |
| Simulated lost units ↓ | 1,080 | 3,639 |
| Simulated holding cost ↓ | ₹20,281.72 | ₹51,072.96 |

Relative WMAPE improvement was **61.38%** against the PS-05 target of **at least 15%**. Simulated stock-out days fell **28.10%**. The 90% daily intervals covered **90.56%** of observed test days. Training took approximately **0.11 seconds** in one single-threaded x86-64 cloud CPU run. Your team should repeat the timing on its laptop. Read the [test report](docs/TEST_REPORT.md) for the splits, metric definitions, and limitations.

## Screenshots

![Inventrix operations overview](docs/operations-overview.png)

### Demand planning

![Demand forecast, prediction interval, and replenishment order](docs/demand-planning.png)

### Model evaluation

![Held-out forecast accuracy and inventory comparison](docs/model-evaluation.png)

## Repository structure

| Path | What goes there |
| --- | --- |
| `src/` | Data generation, feature engineering, training, forecasts, inventory simulation and one-command pipeline |
| `app/` | HTML/CSS/JavaScript dashboard and its generated input JSON |
| `data/` | Dataset documentation and small CSV samples |
| `notebooks/` | Training and evaluation walkthrough using the source modules |
| `models/forecast.joblib` | Trained Ridge coefficients, feature encoder and interval calibration |
| `docs/` | Architecture, screenshots, test report, five-slide PDF, and team submission guide |
| `results/` | Regenerated forecasts, held-out rows, simulator ledger and metrics JSON |

## Sources

- **Data** · [Inventrix Synthetic Retail v1](data/README.md), generated from the included [source code](src/generate.py). Generated CSVs are dedicated under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).
- **Regional calendar** · The optional offline Andhra Pradesh reference covers 2025–2027 and includes public, government and optional observances from [python-holidays 0.110](https://github.com/vacanza/holidays/tree/v0.110). Retailers can supply their own event names in the dataset.
- **Model** · [scikit-learn Ridge](https://scikit-learn.org/1.6/modules/generated/sklearn.linear_model.Ridge.html), trained from scratch. The project uses no external weights, paid software, APIs or GPU.
- **Requirements** · *AI Internal Hackathon 2026 · Industry-Grade Problem Statements*, G. Pullaiah Group of Engineering Colleges, pp. 1 and 4.

[Five-slide pitch PDF](docs/pitch-deck.pdf) · [Team workflow, demo plan and email draft](docs/SUBMISSION.md)

### Daily sales, short-term demand and stock pricing

**Sales reports** ranks products by fulfilled units for yesterday and today at the selected store. In dataset-day mode, “today” is the day before the first forecast. Calendar mode uses the current India date. Tomorrow, the next three days and the next seven days all begin the day after the report date. Rankings require every forecast day in the chosen window. The CSV download includes all five windows with dates and sources.

For actual sales, supply an optional `sales.csv` with the calendar and demand files. Its columns are `date,store,sku,units`, with one daily total per active store and SKU. An explicit zero is a reported observation. Missing rows remain unknown. Sales are used only for reporting. When sales are absent, a completed inventory replay supplies **simulated fulfilled units** (demand minus lost units). Without either source, sales reports show an empty state.

**Stock pricing** suggests a first-day planning price relative to the scheduled price. The default rule is +5% below protected demand, −10% at positive stock of at least 150% of the order target, and no change otherwise. These are illustrative policy choices. The original fitted Ridge model scores each candidate price on CPU, including uncertainty and demand drivers. Choose **Review suggestions** to approve each change, **Automatic repricing** to apply the rule when the stock plan changes, or **Manual repricing** to enter a price that stays in effect across stock changes. The active first-day forecast, calendar demand ranking, order and exports use the selected price for that store/SKU in the tab. Checkout integration is outside the planning app.

**Ask Inventrix** is an offline, rule-based chatbot over the same sales, forecast and stock-pricing functions. It quotes the selected store's dates and source and includes suggested questions. The PS-05 brief (p. 4) calls for pricing effects and store/SKU replenishment. An assistant is an optional interface to those results. The general rules (p. 1) allow CPU-local, open-source tools and simulated datasets. The assistant uses no external model, GPU or API key.
