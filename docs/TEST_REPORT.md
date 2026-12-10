# PS-05 test report

## Forecast evaluation

| Split | Dates | Observed store–SKU days |
| --- | --- | ---: |
| Fit model | 1 Jan 2025 – 9 Apr 2026 | 10,833 |
| Calibrate intervals and safety stock | 10 Apr – 4 Jun 2026 | 1,301 |
| Test | 5 Jun – 2 Sep 2026 | 2,277 |

Test dates are covered by consecutive forecast origins spaced 28 days apart. The fitted Ridge model is frozen. At each origin the seasonal-naive baseline repeats the latest observed value for the same weekday of the same store–SKU, using only observations available before that origin. Fallbacks are store–SKU median, store–category median, category median, then the overall median. Missing test observations (69 days) are excluded from WMAPE and interval coverage for both methods.

**WMAPE** is the sum of absolute forecast errors divided by the sum of actual demand. Relative improvement is one minus the model's WMAPE divided by the baseline's WMAPE.

| PS-05 measure | Result |
| --- | --- |
| WMAPE vs. weekly seasonal naive | **16.78% vs. 43.46%** |
| Relative improvement target of at least 15% | **61.38%** relative, or 26.67 percentage points |
| Simulated stock-out reduction | **28.10%**, from 153 to 110 stock-out store–SKU days |
| Training time target under 30 minutes | **0.11 s** for feature encoding and model fitting with one thread, x86-64 cloud CPU |
| Additional quality checks | 90.56% empirical coverage for nominal 90% intervals. New-product test WMAPE was 17.66% vs. 35.87% over 181 observed days. |

The raw CSV-to-artifacts pipeline took 3.30 seconds in the recorded run, excluding synthetic data generation. Python 3.12.14 and scikit-learn 1.6.1. Local timing depends on the machine. Machine-readable numbers and nine store/category breakdowns are in [metrics.json](metrics.json).

## Inventory simulation

The two policies replay the exact same hidden complete synthetic demand from the test quarter. They use the same lead times, case packs, holding-cost rates, starting inventory and decision algorithm. Both refresh their 28-day forecast every seven days. Each method uses its own pre-test residual RMSE for safety stock. The new item starts with zero inventory on its launch date. The simulator counts a stock-out day for each active store–SKU with lost demand and charges holding cost on units left at the end of each day.

| Measure | Model forecast | Seasonal naive |
| --- | ---: | ---: |
| Stock-out days | 110 | 153 |
| Lost units | 1,080 | 3,639 |
| Fill rate | 98.47% | 94.84% |
| Holding cost | ₹20,281.72 | ₹51,072.96 |

## Verified behavior

- Fresh CSV generation and training completed. Every one of the 27 demo store–SKU pairs received 28 daily rows, with ordered interval bounds. The saved model reloaded and reproduced the point forecasts.
- Recomputed the baseline with data available strictly before each origin. The test included missing days and an unseen SKU.
- Checked case rounding, zero order when stock exceeds target, dashboard stock calculations, invalid lead-time feedback, model evaluation filters, and 28-row CSV export. Chromium rendered the dashboard at desktop and 390-pixel viewport widths without horizontal overflow or JavaScript errors.

## Limits

The generator builds identifiable weekday, promotion, holiday and price effects into demand. The scores therefore describe performance in this synthetic scenario. Real forecasts can degrade if sales are censored by stock-outs, planned promotions change, lead times vary or price effects differ. The completed synthetic truth is available solely for the inventory replay. Inventory savings are simulated.

## Sales reports, stock pricing and assistant checks

The updated pipeline suite passed five tests, including a check that all three first-day price options for all 27 store/product pairs reproduce predictions from the archived Ridge weights. The archive's model and its original holdout metrics are preserved.

The retail browser suite exercised store selection, both sales dates, all three forecast windows, the five-window CSV, stock-based price increases and decreases, restoration of scheduled prices and read-only chat answers. It verified the first-day price and demand in the original forecast export after each change, as well as isolation of later dates. A normal CSV import with recorded sales distinguished a reported zero from a missing value. The three additional routes were tested at 320, 390, 768 and 1440 pixels. The original browser regression suite also passed. The new routes passed automated axe-core WCAG A/AA checks at desktop and mobile widths in both themes.

To run the retail interaction checks against a running server, use the same Playwright setup as the original browser suite and run `python tests/retail_browser.py`. The downloadable example report is reproduced by selecting Kurnool Central and the dataset clock and choosing **Download report CSV**.

## Calendar and repricing checks

Run `python tests/calendar_browser.py` against the local server with Chromium and Playwright. The suite exercised daily ranking order in two stores, tied historical sales, Janmashtami and Ganesh Chaturthi, regional visibility, dataset flags, missing days, month navigation, the date picker and the India date shortcut. It checked layout widths of 320, 390, 768 and 1440 pixels.

An import through the Python endpoint included a store-specific holiday, a festival, and recorded sales overlapping the forecast horizon. The test verified both ranking sources and store isolation. It also rejected a duplicate product, forecast a manually entered product, applied both stock-triggered prices and a manual override, and matched the calendar demand to the exported forecast.
