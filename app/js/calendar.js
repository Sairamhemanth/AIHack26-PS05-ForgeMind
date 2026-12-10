import { restockEditor, scheduled } from "./restocks.js";
import { day, esc } from "./core.js";
import { calendarToday, salesLabel, shiftDate, units } from "./retail.js";
import { observances } from "./india-observances.js";

const monthTitle = new Intl.DateTimeFormat("en-GB", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const dateOf = (iso) => new Date(iso + "T00:00:00Z");
const basisLabel = (kind, data) =>
  kind === "forecast" ? "Forecast demand" : salesLabel(data);
const sortEntries = (a, b) =>
  b.value - a.value ||
  a.product.localeCompare(b.product) ||
  a.sku.localeCompare(b.sku);
function monthShift(date, n) {
  const d = dateOf(date);
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + n);
  const end = new Date(d);
  end.setUTCMonth(end.getUTCMonth() + 1, 0);
  d.setUTCDate(Math.min(Number(date.slice(-2)), end.getUTCDate()));
  return d.toISOString().slice(0, 10);
}

// Build one store/month index. Missing observations never become zero sales.
function monthIndex(ctx, month, regional) {
  const days = new Map();
  function bucket(date) {
    if (!days.has(date))
      days.set(date, { forecast: [], sales: [], events: [] });
    return days.get(date);
  }
  for (const [kind, list, field, value] of [
    ["forecast", ctx.list, "daily", "forecast"],
    ["sales", ctx.salesList, "sales", "units"],
  ]) {
    for (const s of list)
      for (const r of s[field] || []) {
        if (r.date.startsWith(month) && Number.isFinite(r[value]))
          bucket(r.date)[kind].push({
            sku: s.sku,
            product: s.product,
            value: r[value],
          });
      }
  }
  if (regional)
    for (const [date, names] of Object.entries(observances)) {
      if (date.startsWith(month))
        for (const name of names)
          bucket(date).events.push({
            name,
            source: "Andhra Pradesh observance",
          });
    }
  for (const event of ctx.data.calendar_events || []) {
    if (event.store !== ctx.store || !event.date.startsWith(month)) continue;
    const events = bucket(event.date).events;
    for (const name of event.holidays)
      events.push({ name, source: "Store calendar holiday" });
    for (const name of event.festivals)
      events.push({ name, source: "Store calendar festival" });
    if (event.model_holiday)
      events.push({
        name: "Model holiday flag",
        source: "Forecast calendar input",
      });
  }
  for (const entry of days.values()) {
    entry.forecast.sort(sortEntries);
    entry.sales.sort(sortEntries);
  }
  return days;
}
const blank = () => ({ sales: [], forecast: [], events: [] });
function modeFor(entry, preferred) {
  return entry[preferred].length
    ? preferred
    : entry.sales.length
      ? "sales"
      : "forecast";
}
function cell(date, entry, active, ctx, preferred) {
  const kind = modeFor(entry, preferred),
    rows = entry[kind],
    lead = rows[0];
  const tie = lead ? rows.filter((r) => r.value === lead.value).length - 1 : 0;
  const leader = lead ? lead.product + (tie ? " +" + tie : "") : "";
  const event = entry.events[0]?.name;
  const unitLabel =
    kind === "forecast"
      ? "Forecast"
      : ctx.data.sales_source === "simulated"
        ? "Sim. sold"
        : "Sold";
  const label = [
    day(date, true),
    event,
    lead
      ? basisLabel(kind, ctx.data) +
        " leader " +
        leader +
        ", " +
        units(lead.value) +
        " units"
      : "No product data",
  ]
    .filter(Boolean)
    .join(". ");
  return `<button type="button" data-cal-date="${date}" aria-label="${esc(label)}" aria-pressed="${date === active}" class="cal-cell ${date === active ? "selected" : ""} ${lead ? kind : "no-data"}"><b>${Number(date.slice(-2))}</b>${event ? `<span class="cal-event" title="${esc(event)}">${esc(event)}</span>` : ""}${lead ? `<span class="cal-leader" title="${esc(leader)}">${esc(leader)}</span><small>${unitLabel} · ${units(lead.value)}</small>` : "<small>—</small>"}</button>`;
}

export function calendarPage(ctx, state) {
  const active = state.date,
    month = active.slice(0, 7),
    start = month + "-01",
    index = monthIndex(ctx, month, state.regional);
  const first = (dateOf(start).getUTCDay() + 6) % 7,
    last = Number(shiftDate(monthShift(start, 1), -1).slice(-2));
  const cells = Array(first).fill(
    '<div class="cal-pad" aria-hidden="true"></div>',
  );
  for (let i = 1; i <= last; i++) {
    const iso = month + "-" + String(i).padStart(2, "0");
    cells.push(cell(iso, index.get(iso) || blank(), active, ctx, state.basis));
  }
  const current = index.get(active) || blank(),
    basis = modeFor(current, state.basis),
    ranking = current[basis];
  const basisToggle =
    current.sales.length && current.forecast.length
      ? `<label class="field inline">Rank by<select id="cal-basis"><option value="sales" ${basis === "sales" ? "selected" : ""}>Units sold</option><option value="forecast" ${basis === "forecast" ? "selected" : ""}>Forecast demand</option></select></label>`
      : "";
  const details = current.events
    .map((e) => `<li><b>${esc(e.name)}</b><small>${esc(e.source)}</small></li>`)
    .join("");
  let rank = 0;
  const rows = ranking
    .map((r, i) => {
      if (!i || r.value !== ranking[i - 1].value) rank = i + 1;
      return `<tr><td>${rank}</td><td>${esc(r.product)}<small class="report-sku">${esc(r.sku)}</small></td><td>${units(r.value)}</td></tr>`;
    })
    .join("");
  return `<div class="cal-layout"><article class="card roomy"><div class="cal-tools"><h2>${monthTitle.format(dateOf(start))}</h2><div class="report-actions"><button id="cal-prev" class="btn" aria-label="Previous month">‹</button><button id="cal-next" class="btn" aria-label="Next month">›</button><label class="field"><span class="sr-only">Choose a date</span><input type="date" id="cal-jump" min="1900-01-01" max="2199-12-31" value="${active}"></label></div></div>
  <div class="cal-grid">${["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((v) => `<b class="weekday">${v}</b>`).join("")}${cells.join("")}</div>
  <div class="cal-bottom"><label class="checkbox"><input type="checkbox" id="cal-region" ${state.regional ? "checked" : ""}>Andhra Pradesh holidays &amp; festivals</label><div class="report-actions"><button class="text-button" id="cal-start">Forecast start</button><button class="text-button" id="cal-today">Today (IST)</button></div></div>
  <p class="note">Regional reference dates cover 2025–2027. The model uses the holiday flags in your dataset. Select a day to see products ranked by units.</p></article>
  <article class="card roomy cal-detail"><div class="eyebrow"><i></i>DAILY REPORT</div><h2 id="cal-report-date" tabindex="-1">${day(active, true)}</h2><ul class="day-events">${details}</ul>${basisToggle}
  ${rows ? `<h3>${esc(basisLabel(basis, ctx.data))}</h3><div class="table-scroll" role="region" aria-label="Daily product rankings" tabindex="0"><table><thead><tr><th>Rank</th><th>Product</th><th>Units</th></tr></thead><tbody>${rows}</tbody></table></div><p class="note">${ranking.length} product${ranking.length === 1 ? "" : "s"} with data · ${esc(ctx.storeName)}</p>` : "<p>No sales records or forecasts for this store on this date.</p>"}
  <h3>Scheduled restocks</h3><ul>${scheduled(ctx, active).map(item => `<li>${item}</li>`).join("")}</ul><button class="btn primary" id="plan-restock">Plan restock</button></article></div>`;
}
export function bindCalendar(ctx, state, render) {
  const el = (id) => document.getElementById(id);
  const select = (iso, focus) => {
    if (!iso || iso < "1900-01-01" || iso > "2199-12-31") return;
    state.date = iso;
    render();
    (focus
      ? el(focus)
      : document.querySelector('[data-cal-date="' + iso + '"]')
    )?.focus({ preventScroll: true });
  };
  document.querySelectorAll("[data-cal-date]").forEach((button) => {
    button.onclick = () => {
      select(button.dataset.calDate);
      if (window.matchMedia("(max-width: 1150px)").matches)
        el("cal-report-date").focus();
    };
  });
  el("plan-restock").onclick = () => restockEditor(ctx, state.date);
  el("cal-prev").onclick = () => select(monthShift(state.date, -1), "cal-prev");
  el("cal-next").onclick = () => select(monthShift(state.date, 1), "cal-next");
  el("cal-start").onclick = () => select(ctx.data.as_of, "cal-start");
  el("cal-today").onclick = () => select(calendarToday(), "cal-today");
  el("cal-jump").onchange = (e) => select(e.target.value, "cal-jump");
  el("cal-region").onchange = (e) => {
    state.regional = e.target.checked;
    render();
    el("cal-region").focus();
  };
  if (el("cal-basis"))
    el("cal-basis").onchange = (e) => {
      state.basis = e.target.value;
      render();
      el("cal-basis").focus();
    };
}
