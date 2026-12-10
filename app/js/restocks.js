// A dated order-planning list. Drafts do not change physical inventory.
import { day, esc, order } from "./core.js";

const plans = new Map();
const planKey = (store, date) => JSON.stringify([store, date]);
export const clearRestocks = () => plans.clear();

export function restockEditor(ctx, date, selectedSku, chooseDate = false) {
  const key = planKey(ctx.store, date);
  const saved = plans.get(key) || new Map();
  const rows = ctx.list.filter(s => !selectedSku || s.sku === selectedSku);
  ctx.modal("Plan restock", `<form id="restock-form"><p>${esc(ctx.storeName)} · Order planning date: ${day(date, true)}</p>
    ${chooseDate ? '<label class="field">Choose order date<input type="date" id="restock-date" required min="1900-01-01" max="2199-12-31" value="' + date + '"></label>' : ""}
    <p class="note">Enter cases to schedule. Suggestions use the current stock plan and its forecast start date. Zero removes an item. Plans last until refresh or dataset change.</p>
    ${rows.map(s => {
      const recommendation = order(s, ctx.inputs(s), ctx.data.service_z);
      const cases = saved.get(s.sku) ?? (plans.has(key) && !selectedSku ? 0 : recommendation?.cases ?? 0);
      return `<label class="field">${esc(s.product)} · ${esc(s.sku)} (${s.pack_size} units/case)
      <input required type="number" min="0" max="${Math.floor(1e9/s.pack_size)}" step="1" value="${cases}" data-cases-for="${esc(s.sku)}"></label>`;
    }).join("")}<button class="btn primary">Save to calendar</button></form>`);
  if (chooseDate) document.getElementById("restock-date").onchange = e => {
    if (e.target.reportValidity()) restockEditor(ctx, e.target.value, selectedSku, true);
  };
  document.getElementById("restock-form").onsubmit = e => {
    e.preventDefault();
    const updated = new Map(saved);
    for (const input of e.currentTarget.querySelectorAll("[data-cases-for]")) {
      if (input.valueAsNumber > 0) updated.set(input.dataset.casesFor, input.valueAsNumber);
      else updated.delete(input.dataset.casesFor);
    }
    plans.set(key, updated);
    document.getElementById("dialog").close();
    ctx.showCalendar(date);
  };
}
export function scheduled(ctx, date) {
  return ctx.list.flatMap(s => {
    const cases = plans.get(planKey(ctx.store, date))?.get(s.sku);
    return cases ? [`${esc(s.product)} · ${cases} cases (${cases*s.pack_size} units)`] : [];
  });
}
