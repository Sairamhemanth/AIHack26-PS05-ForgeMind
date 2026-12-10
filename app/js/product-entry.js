import { esc, order, defaults } from "./core.js";
import { shiftDate } from "./retail.js";
import { calibrationFor, scorePrice, priceOptions } from "./forecast-model.js";

export function productForm(stores, store, categories) {
  return `<form id="new-product"><p>Add one SKU to a store’s current planning horizon. Your entry stays in this tab until refresh.</p>
  <div class="form-grid"><label class="field">Store<select name="store">${[...stores].map(([id, name]) => `<option value="${esc(id)}" ${id === store ? "selected" : ""}>${esc(name)}</option>`).join("")}</select></label>
  <label class="field">SKU<input name="sku" required maxlength="80" placeholder="e.g. P104"></label>
  <label class="field">Product name<input name="product" required maxlength="160"></label>
  <label class="field">Category<input name="category" required list="entry-categories" maxlength="80"><datalist id="entry-categories">${categories.map((c) => `<option value="${esc(c)}"></option>`).join("")}</datalist></label>
  <label class="field">Scheduled price (₹)<input name="price" type="number" step="0.01" min="0.01" max="1000000000" required></label>
  <label class="field">On hand (units)<input name="position" type="number" step="1" min="0" max="1000000000" required></label>
  <label class="field">Lead time (days)<input name="lead_time" type="number" min="1" max="21" value="3" step="1" required></label>
  <label class="field">Units per case<input name="pack_size" type="number" min="1" max="1000000000" value="1" step="1" required></label></div>
  <p class="note">The active model forecasts a new SKU using its store, category and calendar. The entry starts with a constant price, no events and no sales history.</p>
  <p id="entry-error" class="error" role="alert"></p><button class="btn primary" type="submit">Add product</button></form>`;
}
export function addSeries(data, values, stores) {
  const s = {};
  for (const k of ["store", "sku", "product", "category"]) {
    s[k] = String(values[k] ?? "").trim();
    if (!s[k] || s[k].length > 160) throw Error("Enter a valid " + k + ".");
  }
  if (!stores.has(s.store)) throw Error("Choose an existing store.");
  if (
    [...data.series, ...(data.sales_only || [])].some(
      (r) => r.store === s.store && r.sku.toLowerCase() === s.sku.toLowerCase(),
    )
  )
    throw Error("This SKU already exists at the selected store.");
  for (const k of ["position", "lead_time", "pack_size", "price"]) {
    const v = Number(values[k]),
      min = k === "position" ? 0 : k === "price" ? 0.01 : 1;
    if (
      String(values[k] ?? "").trim() === "" ||
      !Number.isFinite(v) ||
      v < min ||
      v > (k === "lead_time" ? 21 : 1e9) ||
      (k !== "price" && !Number.isInteger(v)) ||
      (k === "price" && Math.abs(v * 100 - Math.round(v * 100)) > 0.0001)
    )
      throw Error("Check " + k.replaceAll("_", " ") + ".");
    s[k] = v;
  }
  s.store_name = stores.get(s.store);
  s.manual = true;
  s.history = [];
  s.sales = [];
  s.rmse = calibrationFor(data.model, s.category).rmse;
  s.daily = Array.from({ length: 28 }, (_, i) => {
    const row = {
      date: shiftDate(data.as_of, i),
      reference_price: s.price,
      price: s.price,
      promo: 0,
      holiday: 0,
    };
    return { ...row, ...scorePrice(data.model, s, row, s.price) };
  });
  s.price_options = priceOptions(data.model, s, s.daily[0]);
  const plan = order(s, defaults(s), data.service_z);
  s.order = plan.units;
  s.target = plan.target;
  s.safety_stock = plan.safety;
  return s;
}
