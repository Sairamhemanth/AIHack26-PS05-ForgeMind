// Shared evidence for the report, price review and local assistant.
import { day, order } from "./core.js";

export function shiftDate(iso, offset) {
  const date = new Date(iso + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}
export function calendarToday(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const value = (type) => parts.find((p) => p.type === type).value;
  return [value("year"), value("month"), value("day")].join("-");
}
export function reportDates(data, mode) {
  const today =
    mode === "calendar" ? calendarToday() : shiftDate(data.as_of, -1);
  return {
    today,
    yesterday: shiftDate(today, -1),
    tomorrow: shiftDate(today, 1),
  };
}
export const salesLabel = (data) =>
  data.sales_source === "recorded"
    ? data.source === "synthetic"
      ? "Synthetic sales records"
      : "Recorded sales"
    : data.sales_source === "simulated"
      ? "Simulated fulfilled sales"
      : "Sales unavailable";
export const units = (n) =>
  Number.isFinite(n)
    ? new Intl.NumberFormat("en-IN", { maximumFractionDigits: 1 }).format(n)
    : "—";
export const period = (start, end) =>
  start === end ? day(start, true) : day(start) + " – " + day(end, true);

export function rankProducts(list, start, days, forecast = false) {
  const dates = Array.from({ length: days }, (_, i) => shiftDate(start, i));
  const rows = list
    .map((s) => {
      const records = forecast ? s.daily : s.sales || [];
      const byDate = new Map(
        records.map((r) => [r.date, forecast ? r.forecast : r.units]),
      );
      const values = dates.map((d) => byDate.get(d));
      return {
        sku: s.sku,
        product: s.product,
        value: values.every(Number.isFinite)
          ? values.reduce((a, b) => a + b, 0)
          : null,
      };
    })
    .sort(
      (a, b) =>
        (b.value ?? -1) - (a.value ?? -1) ||
        a.product.localeCompare(b.product) ||
        a.sku.localeCompare(b.sku),
    );
  let rank = 0;
  rows.forEach((r, i) => {
    if (i === 0 || r.value !== rows[i - 1].value) rank = i + 1;
    r.rank = r.value === null ? null : rank;
  });
  return rows;
}
export function priceReview(s, input, z) {
  if (!s.price_options) return null;
  const baseline = {
    ...s,
    daily: [{ ...s.daily[0], ...s.price_options.hold }, ...s.daily.slice(1)],
  };
  const plan = order(baseline, input, z);
  if (!plan) return null;
  let rule = "hold",
    reason =
      "Stock covers protected demand and stays below the surplus threshold.";
  if (plan.position < plan.demand) {
    rule = "scarce";
    reason = "Net stock is below expected demand during the protection period.";
  } else if (plan.position > 0 && plan.position >= 1.5 * plan.target) {
    rule = "surplus";
    reason = "Net stock is at least 1.5 times the order-up-to target.";
  }
  return {
    rule,
    reason,
    plan,
    base: s.price_options.hold,
    next: s.price_options[rule],
  };
}
export const ruleName = {
  scarce: "Raise 5%",
  surplus: "Reduce 10%",
  hold: "Keep scheduled price",
};
