import { day, num, pct, money, esc } from "./core.js";
import { icon } from "./icons.js";
export function evaluation(data, stores) {
  const r = data.report,
    o = r.overall,
    c = r.cold_start,
    sim = r.simulation;
  const tile = (label, value, note) =>
    `<div class="card metric"><span>${label}</span><strong>${value}</strong><small>${note}</small></div>`;
  const options = (values) =>
    values
      .map(([k, v]) => `<option value="${esc(k)}">${esc(v)}</option>`)
      .join("");
  return `<div class="page-intro"><div><div class="eyebrow"><i></i>MODEL PERFORMANCE</div><h1>Model evaluation</h1><p>${data.source === "synthetic" ? "Synthetic data" : data.source === "uploaded" ? "Uploaded data" : "Pipeline dataset"} · Held-out test from ${day(r.test_start, true)} to ${day(r.test_end, true)}.</p></div></div>
  <div class="metrics three">${tile("Model WMAPE", pct(o.forecast), "Weighted absolute error · lower is better")}${tile("Seasonal-naive WMAPE", pct(o.naive), "Latest observed matching weekday")}${tile("Relative improvement", pct(o.skill), "PS-05 target ≥ 15%")}</div>
  <div class="card roomy"><h2>Accuracy by store and category</h2><p>${num(o.rows)} observations · ${pct(o.coverage)} interval coverage · ${r.train_seconds.toFixed(2)} s training time</p><div class="filters"><label>Store<select id="eval-store"><option value="">All stores</option>${options([...new Set(r.segments.map((row) => row.store))].map((k) => [k, stores.get(k) || k]))}</select></label><label>Category<select id="eval-category"><option value="">All categories</option>${options([...new Set(r.segments.map((x) => x.category))].map((k) => [k, k]))}</select></label></div><div class="table-scroll" tabindex="0" role="region" aria-label="Accuracy table"><table><thead><tr><th>Store</th><th>Category</th><th>Model WMAPE</th><th>Naive WMAPE</th><th>Coverage</th><th>Observations</th></tr></thead><tbody id="segments"></tbody></table></div>
  <p class="note">${c.rows ? `New store–SKU pairs had ${pct(c.forecast)} model WMAPE against ${pct(c.naive)} for the baseline across ${num(c.rows)} observations.` : "No new store–SKU pairs in this evaluation."}</p></div>
  <div class="card roomy"><div class="card-head"><h2>Inventory simulation</h2><span class="pill neutral">${icon("scenario", 13)}Simulated</span></div><p>90-day replay with identical demand, lead times and ordering rules.</p>
  ${
    sim
      ? `<div class="table-scroll" tabindex="0" role="region" aria-label="Simulation comparison table"><table><thead><tr><th>Policy</th><th>Stock-out days</th><th>Lost units</th><th>Fill rate</th><th>Holding cost</th></tr></thead><tbody>${[
          "forecast",
          "naive",
        ]
          .map((k) => {
            const a = sim[k];
            return `<tr><td>${k === "forecast" ? "Inventrix forecast" : "Seasonal naive"}</td><td>${num(a.stockout_days)}</td><td>${num(a.lost_units)}</td><td>${pct(a.fill_rate)}</td><td>${money(a.holding_cost)}</td></tr>`;
          })
          .join(
            "",
          )}</tbody></table></div><p class="note">${sim.stockout_reduction == null ? "Baseline recorded zero stock-out days." : pct(Math.abs(sim.stockout_reduction)) + " " + (sim.stockout_reduction >= 0 ? "fewer" : "more") + " simulated stock-out days than the seasonal-naive policy."}</p>`
      : '<p class="note">Complete test demand is required to run the inventory replay.</p>'
  }</div>`;
}
export function evaluationRows(data, stores, store, category) {
  const rows = data.report.segments.filter(
    (r) =>
      (!store || r.store === store) && (!category || r.category === category),
  );
  return (
    rows
      .map(
        (r) =>
          `<tr>${[stores.get(r.store) || r.store, r.category, pct(r.forecast), pct(r.naive), pct(r.coverage), num(r.rows)].map((v) => `<td>${esc(v)}</td>`).join("")}</tr>`,
      )
      .join("") ||
    '<tr><td colspan="6">No evaluation rows match these filters.</td></tr>'
  );
}
