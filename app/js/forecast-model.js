// CPU-only counterpart of src.forecasting: evaluate the exported Ridge weights for new products and prices.
export function features(s, r) {
  const date = new Date(r.date + "T00:00:00Z");
  const ordinal = (date - Date.UTC(date.getUTCFullYear(), 0, 1)) / 86400000 + 1;
  const angle = (2 * Math.PI * ordinal) / 365.25,
    cat = s.category;
  return [
    ["store=" + s.store, 1],
    ["sku=" + s.sku, 1],
    ["store_sku=" + s.store + "/" + s.sku, 1],
    ["category=" + cat, 1],
    ["weekday=" + ((date.getUTCDay() + 6) % 7), 1],
    [cat + ":sin", Math.sin(angle)],
    [cat + ":cos", Math.cos(angle)],
    [cat + ":promotion", r.promo],
    [cat + ":holiday", r.holiday],
    [cat + ":log_price_ratio", Math.log(r.price / r.reference_price)],
  ];
}
export function predict(model, s, row) {
  const value = features(s, row).reduce(
    (n, [k, v]) =>
      n + (Object.hasOwn(model.weights, k) ? model.weights[k] : 0) * v,
    model.intercept,
  );
  return Math.max(0, Math.expm1(value));
}
export function calibrationFor(model, category) {
  return Object.hasOwn(model.calibration, category)
    ? model.calibration[category]
    : model.calibration.global;
}
export function scorePrice(model, s, day, price) {
  const row = { ...day, price };
  const forecast = predict(model, s, row),
    cal = calibrationFor(model, s.category),
    scale = Math.sqrt(Math.max(1, forecast));
  const result = {
    price,
    forecast,
    lower: Math.max(0, Math.min(forecast, forecast + cal.lower * scale)),
    upper: Math.max(forecast, forecast + cal.upper * scale),
    promotion: forecast - predict(model, s, { ...row, promo: 0 }),
    holiday_effect: forecast - predict(model, s, { ...row, holiday: 0 }),
    price_effect:
      forecast - predict(model, s, { ...row, price: row.reference_price }),
  };
  if (!Object.values(result).every(Number.isFinite))
    throw Error("This price is outside the model’s numeric range.");
  return result;
}
export function priceOptions(model, s, first) {
  const rounded = (v) => Math.max(0.01, Math.round(v * 100) / 100);
  return {
    hold: scorePrice(model, s, first, first.price),
    scarce: scorePrice(model, s, first, rounded(first.price * 1.05)),
    surplus: scorePrice(model, s, first, rounded(first.price * 0.9)),
  };
}
