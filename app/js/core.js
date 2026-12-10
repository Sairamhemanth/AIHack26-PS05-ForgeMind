// Browser equivalent of src.inventory.replenish, with an explicit planning scenario.
export const num = (n) =>
  Number.isFinite(n)
    ? new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(n)
    : "—";
export const pct = (n) =>
  Number.isFinite(n) ? (n * 100).toFixed(1) + "%" : "—";
export const money = (n) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(n);
export const day = (v, year = false) =>
  new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    ...(year ? { year: "numeric" } : {}),
    timeZone: "UTC",
  }).format(new Date(v + "T00:00:00Z"));
export const esc = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (x) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        x
      ],
  );
export const total = (rows, field) => rows.reduce((n, r) => n + r[field], 0);
export const key = (s) => JSON.stringify([s.store, s.sku]);
export function defaults(s) {
  return {
    onHand: s.position,
    inbound: 0,
    backorders: 0,
    lead: s.lead_time,
    lift: 0,
  };
}
export function order(s, input, z) {
  const { onHand, inbound, backorders, lead, lift } = input;
  const days = lead + 1;
  if (
    ![onHand, inbound, backorders, lead, lift].every(Number.isSafeInteger) ||
    [onHand, inbound, backorders].some((v) => v < 0 || v > 1e9) ||
    lead < 1 ||
    lead > 21 ||
    days > s.daily.length ||
    lift < -50 ||
    lift > 100
  )
    return null;
  const position = onHand + inbound - backorders;
  const demand = total(s.daily.slice(0, days), "forecast") * (1 + lift / 100);
  const safety = z * s.rmse * Math.sqrt(days);
  const target = Math.ceil(demand + safety);
  const cases = Math.ceil(Math.max(0, target - position) / s.pack_size);
  return {
    position,
    days,
    demand,
    safety,
    target,
    cases,
    units: cases * s.pack_size,
  };
}
export function exportCSV(s) {
  const fields = ["forecast", "lower", "upper", "price"];
  const cell = (value) =>
    '"' +
    String(value)
      .replace(/^[=+@-]/, (m) => (typeof value === "number" ? m : "'" + m))
      .replaceAll('"', '""') +
    '"';
  const csv = [
    [
      "date",
      "store",
      "sku",
      "forecast",
      "lower_90",
      "upper_90",
      "price",
      "promotion",
      "holiday",
    ],
    ...s.daily.map((r) => [
      r.date,
      s.store,
      s.sku,
      ...fields.map((k) => r[k].toFixed(2)),
      r.promo,
      r.holiday,
    ]),
  ]
    .map((r) => r.map(cell).join(","))
    .join("\r\n");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([csv], { type: "text/csv;charset=utf-8" }),
  );
  link.download = "inventrix-" + s.store + "-" + s.sku + ".csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
