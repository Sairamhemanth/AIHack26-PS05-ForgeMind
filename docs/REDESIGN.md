# Inventrix redesign audit and verification

The supplied ShelfCast archive had two dashboard views and a file-based Python pipeline. The redesign uses the Inventrix name, a vector recreation of the supplied box-and-arrow mark, and the “Predict · Replenish · Grow” tagline. The inventory illustration is an original generated asset. All interface assets are bundled for offline use.

## Original views

| View | Finding from the supplied implementation | Implemented change |
| --- | --- | --- |
| Demand planning | A planner had to choose a store and SKU before seeing a stock decision. Product selection used a dropdown. Stock edits reset when switching products. | Overview and Inventory expose store-wide reorder needs. Search works across stores and products. Stock inputs remain associated with their store/SKU until reload. |
| Demand chart | Inspection required a separate day selector. The static line and shaded interval offered no pointer or keyboard inspection. | Hover, tap or use arrow keys to inspect observations, forecasts and uncertainty. Inspect a forecast date for its drivers. Choose a 7-, 14- or 28-day display horizon. |
| Replenishment | The form recalculated an order, but comparing a hypothetical plan meant replacing the current stock inputs. | Scenario lab has separate state for stock, inbound, backorders, lead time and assumed demand change. The case-rounded comparison identifies its baseline. |
| Model evaluation | Metric abbreviations and simulated savings required specialist interpretation. Store and category filters were available. | The view retains both filters, identifies the holdout and source, explains error direction and labels the inventory replay. Scrollable result tables accept keyboard focus. |
| Dataset flow | Viewing a new dataset required the Python CLI and regeneration of shared artifacts. | CSV uploads use the same model and validation pipeline in disposable directories. The bundled weights, active dataset and reports survive failed imports. |

## Reproducible checks

- **Weights and predictions.** Reloaded the supplied joblib with the pinned dependencies. All 756 predictions across 27 store/SKU series matched the bundled dashboard values. A fresh run of the seeded training pipeline also reproduced them. The original model SHA-256 is `22821492fd71436aa749f9bbf14e6fdfb7f3066c78fa9b48765c7e903f2196c5`.
- **Model evaluation.** The regenerated synthetic holdout produced 16.783% WMAPE against 43.456% for seasonal naive over 2,277 observed store–SKU days. The original simulation and chronological splits are preserved. These measurements describe the supplied synthetic dataset.
- **Order policy.** Checked all 27 initial browser recommendations against the Python targets, safety stock and case-rounded units. Exercised inbound quantities, backorders, invalid lead time, stock above target, doubled assumed demand and scenario reset.
- **Integration.** Ran the Python service, its status endpoint and a full CSV upload from Chromium. Verified a successful import, return to bundled data, invalid input errors, duplicate-row rejection, missing optional truth and recoverable dashboard-load failures. The project has no external database connection to test.
- **UI workflows.** Tested navigation, store and SKU switching, product search, inventory sorting and filters, alerts, date and horizon selection, keyboard chart inspection, stock forms, driver details, 28-row forecast CSV export, theme persistence, help, file browsing, drag-and-drop and downloading the runnable example.
- **Responsive layout.** Ran all six routes at widths of 320, 390, 768, 1024 and 1440 CSS pixels in Chromium. Checked for document-level horizontal overflow and uncaught JavaScript exceptions. Wide data tables scroll within their panels.
- **Accessibility.** Checked keyboard operation of the drawer, dialogs, filters and chart. Ran axe-core WCAG A/AA checks on all six views at 390 and 1440 pixels in both themes. Fixed focus access to the mobile evaluation tables. The final automated scan reported zero violations across those 24 combinations. Browser testing used Chromium. Screen-reader and physical-device testing remain outside this run.

## Data and planning assumptions

The trained model supplies daily predictions and one-feature-at-a-time demand effects. Daily intervals are calibrated on held-out residuals. Initial stock quantities in the dashboard are demo estimates. A positive order recommendation means net position falls below the computed target. The alert queue ranks these products by the number of complete forecast days their stock position covers, with larger order quantities breaking ties. Net stock includes inbound and subtracts backorders. The display assumes the inbound position is available for planning and does not track individual delivery dates.

Scenario demand adjustments are explicit user assumptions. They scale the point forecast while keeping the historical error calibration fixed. The planning and scenario tools calculate suggested quantities without executing purchases. Imported results and planner edits are held in the current tab's memory. Reloading returns to the bundled dataset.
