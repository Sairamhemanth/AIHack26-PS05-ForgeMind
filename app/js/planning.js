import { esc, day, num, money, total } from "./core.js";
import { icon } from "./icons.js";

export function drivers(s, index) {
  const r = s.daily[index],
    fmt = (n) =>
      Math.abs(n) < 0.05
        ? "0 units"
        : (n > 0 ? "+" : "−") + Math.abs(n).toFixed(1) + " units";
  const factors = [
    [
      "Promotion",
      r.promotion,
      r.promo ? "Campaign on vs. off" : "No scheduled promotion",
    ],
    [
      "Holiday",
      r.holiday_effect,
      r.holiday ? "Holiday vs. regular day" : "No scheduled holiday",
    ],
    ["Price", r.price_effect, money(r.price) + " vs. reference price"],
  ];
  const biggest = [...factors].sort(
    (a, b) => Math.abs(b[1]) - Math.abs(a[1]),
  )[0];
  return `<article class="card roomy"><div class="card-head"><div><div class="eyebrow"><i></i>MODEL EXPLANATION</div><h2>Demand drivers</h2></div><span class="icon-tile violet">${icon("spark")}</span></div><label class="field inline">Forecast day<select id="inspect-day">${s.daily.map((d, i) => `<option value="${i}" ${i === index ? "selected" : ""}>${day(d.date, true)}</option>`).join("")}</select></label><p><b>${num(r.forecast)} units</b> forecast for ${day(r.date)}. The 90% prediction interval is ${num(r.lower)}–${num(r.upper)} units.</p>
  <p>${Math.abs(biggest[1]) < 0.05 ? "The fitted model finds no material change from the scheduled promotion, holiday or price settings." : `${biggest[0]} has the largest modeled effect on this day. Changing it to the reference setting ${biggest[1] > 0 ? "lowers" : "raises"} the estimate by ${Math.abs(biggest[1]).toFixed(1)} units.`}</p>
  <div class="driver-grid">${factors.map(([name, value, detail]) => `<div><span>${name}</span><strong>${fmt(value)}</strong><small>${detail}</small></div>`).join("")}</div><p class="note">The Ridge model changes one input at a time. Effects can overlap.</p></article>`;
}
export function stockForm(s, input, scenario = false) {
  const number = (id, label, value, min, max) =>
    `<label class="field">${label}<input id="${id}" type="number" min="${min}" max="${max}" step="1" required value="${Number.isFinite(value) ? value : ""}"></label>`;
  return `<article class="card roomy"><div class="card-head"><div><div class="eyebrow"><i></i>${scenario ? "SCENARIO INPUTS" : "ORDER PLANNING"}</div><h2>${scenario ? "What if conditions change?" : "Replenishment plan"}</h2></div><span class="icon-tile blue">${icon(scenario ? "scenario" : "cart")}</span></div><p>${scenario ? "Adjust stock, lead time or demand to compare a hypothetical order with your current plan." : "Enter stock counts to update the recommendation. Initial stock is a demo estimate."}</p><div class="form-grid">
  ${number("onHand", "On hand (units)", input.onHand, 0, 1e9)}${number("inbound", "Inbound (units)", input.inbound, 0, 1e9)}${number("backorders", "Backorders (units)", input.backorders, 0, 1e9)}${number("lead", "Lead time (days)", input.lead, 1, Math.min(21, s.daily.length - 1))}</div>
  ${scenario ? `<label class="range-label" for="lift">Assumed demand change <output id="lift-value">${input.lift}%</output></label><input type="range" id="lift" min="-50" max="100" step="1" value="${input.lift}"><div class="range-ends"><span>−50%</span><span>+100%</span></div>` : ""}
  <div id="order-output" aria-live="polite"></div>${scenario ? '<button class="btn" id="reset-scenario">Reset scenario</button>' : ""}</article>`;
}
export function orderOutput(s, o, baseline, scenario) {
  if (!o)
    return '<p class="note error">Enter whole numbers within the displayed limits. The forecast must cover the lead time plus one review day.</p>';
  const details = [
    ["Stock position", num(o.position) + " units"],
    ["Protection period", o.days + " days"],
    ["Protected demand", num(o.demand) + " units"],
    ["Safety stock (95% service target)", num(o.safety) + " units"],
    ["Order-up-to target", num(o.target) + " units"],
  ];
  return `<div class="order-total"><span>${scenario ? "Simulated order" : "Recommended order"}</span><strong>${num(o.units)} <small>units</small></strong><span>${num(o.cases)} ${o.cases === 1 ? "case" : "cases"} × ${s.pack_size} units${scenario && baseline ? ` · ${o.units - baseline.units >= 0 ? "+" : ""}${num(o.units - baseline.units)} vs. plan` : ""}</span></div><dl>${details.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>`;
}
export const productSelect = (list, s) =>
  `<label class="field inline">Product<select id="plan-sku">${list.map((p) => `<option ${s.sku === p.sku ? "selected" : ""} value="${esc(p.sku)}">${esc(p.product)} · ${esc(p.sku)}</option>`).join("")}</select></label>`;
export const scenarioSummary = (s, base) =>
  `<article class="card roomy"><div class="eyebrow"><i></i>COMPARISON</div><h2>Current plan</h2><p>${esc(s.product)} · ${esc(s.store_name)}</p><dl><div><dt>28-day forecast</dt><dd>${num(total(s.daily, "forecast"))} units</dd></div><div><dt>Planned order</dt><dd>${base ? num(base.units) : "—"} units</dd></div><div><dt>Units per case</dt><dd>${s.pack_size}</dd></div></dl><p class="note">Demand change scales the daily point forecasts. The calibrated forecast error stays fixed. This scenario is hypothetical and creates no purchase order.</p></article>`;
