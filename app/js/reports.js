import { day, esc, num, money } from "./core.js";
import { icon } from "./icons.js";
import {
  calendarToday,
  period,
  priceReview,
  rankProducts,
  reportDates,
  ruleName,
  salesLabel,
  shiftDate,
  units,
} from "./retail.js";

function rankingTable(rows, forecast, caption) {
  const available = rows.filter((r) => r.value !== null);
  if (!available.length)
    return `<p class="report-empty">${forecast ? "No complete model forecast for this window." : "No sales records for this date."}</p>`;
  return `<div class="table-scroll" role="region" aria-label="${esc(caption)}" tabindex="0"><table><caption class="sr-only">${esc(caption)}</caption><thead><tr><th>Rank</th><th>Product</th><th>${forecast ? "Predicted units" : "Units sold"}</th></tr></thead><tbody>${rows.map((r) => `<tr><td>${r.rank ?? "—"}</td><td><b>${esc(r.product)}</b><small class="report-sku">${esc(r.sku)}</small></td><td>${r.value === null ? "Unavailable" : units(r.value)}</td></tr>`).join("")}</tbody></table></div><p class="note">${available.length} of ${rows.length} products have ${forecast ? "complete forecasts" : "sales records"}.</p>`;
}
export function reportPage(ctx, prefs) {
  const { data, mode, list, salesList } = ctx,
    dates = reportDates(data, mode),
    demo = shiftDate(data.as_of, -1);
  const saleDate = dates[prefs.salesDay],
    end = shiftDate(dates.tomorrow, prefs.days - 1);
  const sales = rankProducts(salesList, saleDate, 1),
    demand = rankProducts(list, dates.tomorrow, prefs.days, true);
  return `<div class="report-tools"><label class="field inline">Report clock<select id="report-clock"><option value="dataset" ${mode === "dataset" ? "selected" : ""}>Dataset day · ${day(demo, true)}</option><option value="calendar" ${mode === "calendar" ? "selected" : ""}>Calendar today · ${day(calendarToday(), true)} IST</option></select></label><button id="report-export" class="btn">${icon("download", 15)}Download report CSV</button></div>
  <div class="report-pair"><article class="card roomy"><h2>Sales leaderboard</h2><p>${salesLabel(data)} · ${day(saleDate, true)}</p>
  <div class="report-tabs" role="group" aria-label="Sales period">${["yesterday", "today"].map((k) => `<button data-sales-day="${k}" aria-pressed="${k === prefs.salesDay}">${k === "yesterday" ? "Yesterday" : "Today"}</button>`).join("")}</div>${rankingTable(sales, false, "Products ranked by units sold")}</article>
  <article class="card roomy"><h2>Expected best sellers</h2><p>Model demand · ${period(dates.tomorrow, end)}</p><div class="report-tabs" role="group" aria-label="Forecast period">${[1, 3, 7].map((n) => `<button data-report-days="${n}" aria-pressed="${prefs.days === n}">${n === 1 ? "Tomorrow" : "Next " + n + " days"}</button>`).join("")}</div>${rankingTable(demand, true, "Products ranked by total forecast demand")}</article></div>
  <p class="report-foot">Sales use fulfilled units. Forecasts sum daily demand across each window, starting the day after the selected report date. Missing observations stay unranked.</p>`;
}
export function downloadReport(ctx) {
  const { data, list, salesList, storeName, mode } = ctx,
    dates = reportDates(data, mode);
  const records = [
    [
      "store",
      "report_clock",
      "report_date",
      "measure",
      "source",
      "start",
      "end",
      "rank",
      "sku",
      "product",
      "units",
    ],
  ];
  function append(items, start, n, forecast) {
    for (const row of rankProducts(items, start, n, forecast)) {
      records.push([
        storeName,
        mode,
        dates.today,
        forecast ? "predicted demand" : "units sold",
        forecast
          ? "Ridge forecast · " + (data.source || "pipeline")
          : salesLabel(data),
        start,
        shiftDate(start, n - 1),
        row.rank ?? "",
        row.sku,
        row.product,
        row.value ?? "",
      ]);
    }
  }
  append(salesList, dates.yesterday, 1, false);
  append(salesList, dates.today, 1, false);
  for (const n of [1, 3, 7]) append(list, dates.tomorrow, n, true);
  const cell = (v) =>
    '"' +
    String(v)
      .replace(/^[=+@\-\t\r]/, (m) => (typeof v === "number" ? m : "'" + m))
      .replaceAll('"', '""') +
    '"';
  const url = URL.createObjectURL(
    new Blob([records.map((row) => row.map(cell).join(",")).join("\r\n")], {
      type: "text/csv;charset=utf-8",
    }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = "inventrix-sales-" + ctx.store + "-" + dates.today + ".csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function pricingCard(s, input, z) {
  const review = priceReview(s, input, z);
  const mode = s.repricingMode || "review";
  const control = `<label class="field price-mode">Repricing mode<select id="price-mode">${[
    ["review", "Review suggestions"],
    ["auto", "Automatic repricing"],
    ["manual", "Manual repricing"],
  ]
    .map(
      ([id, name]) =>
        `<option value="${id}" ${mode === id ? "selected" : ""}>${name}</option>`,
    )
    .join(
      "",
    )}</select></label><p class="note">${mode === "auto" ? "Stock changes automatically update this SKU’s first-day planning price." : mode === "manual" ? "Your price stays in effect when stock changes." : "Review the suggested price before applying it."}</p>`;
  const manual =
    mode === "manual"
      ? `<form id="custom-price-form" class="report-actions"><label class="field">Your planning price (₹)<input id="custom-price" type="number" min="0.01" max="1000000000" step="0.01" required value="${s.daily[0].price}"></label><button class="btn primary" type="submit">Set price</button></form><p class="error" role="alert" id="custom-price-error"></p>`
      : "";
  if (!review)
    return (
      '<div class="card roomy">' +
      control +
      manual +
      "<p>Price review needs a valid stock plan and model-scored price options. Check stock inputs or regenerate the dataset.</p></div>"
    );
  const { base, next, rule, reason, plan } = review;
  const current = s.daily[0],
    effective = day(current.date, true);
  return `<article class="card roomy"><div class="card-head"><div><h2>${esc(s.product)}</h2><p>Planning price for ${effective}</p></div><span class="pill neutral">${ruleName[rule]}</span></div>
  ${control}${manual}<div class="driver-grid"><div><span>Scheduled price</span><strong>${money(base.price)}</strong></div><div><span>Suggested price</span><strong>${money(next.price)}</strong></div><div><span>Active plan price</span><strong>${money(current.price)}</strong></div></div>
  <p>${reason} Net position is <b>${num(plan.position)} units</b>, protected demand is ${units(plan.demand)} units and the order-up-to target is ${num(plan.target)} units.</p>
  <dl><div><dt>Forecast at scheduled price</dt><dd>${units(base.forecast)} units</dd></div><div><dt>Forecast at suggested price</dt><dd>${units(next.forecast)} units</dd></div><div><dt>90% daily interval at suggested price</dt><dd>${units(next.lower)}–${units(next.upper)} units</dd></div></dl>
  <div class="report-actions"><button ${mode !== "review" ? "hidden" : ""} class="btn primary" id="apply-price" ${next.price === current.price || mode !== "review" ? "disabled" : ""}>Apply to plan</button><button class="btn" id="reset-price" ${current.price === base.price ? "disabled" : ""}>Restore scheduled price</button></div>
  <p class="note">The fitted model scores each price with the same promotion and holiday settings. Applying a price updates this product’s first forecast day, chart, order and exports in this tab. Checkout prices are managed separately.</p></article>`;
}
