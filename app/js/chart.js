import { day, num, esc } from "./core.js";
import { icon } from "./icons.js";

// Missing observations split the actual line. No interpolation is used in the plotted data.
export function drawChart(host, series, count, onInspect) {
  const past = series.history,
    future = series.daily.slice(0, count),
    rows = [...past, ...future];
  const width = Math.max(270, host.clientWidth),
    height = 197,
    l = 32,
    r = 14,
    t = 22,
    b = 27;
  const x = (i) => l + ((width - l - r) * i) / Math.max(1, rows.length - 1);
  const max = Math.max(
    1,
    ...past.map((p) => p.units ?? 0),
    ...future.map((p) => p.upper),
  );
  const step = Math.max(
    1,
    Math.ceil(max / 4 / (max > 25 ? 5 : 1)) * (max > 25 ? 5 : 1),
  );
  const y = (v) => height - b - ((height - b - t) * v) / (4 * step);
  const path = (arr, field, start) =>
    arr
      .map((a, i) =>
        a[field] == null
          ? ""
          : `${!i || arr[i - 1][field] == null ? "M" : "L"}${x(i + start)} ${y(a[field])}`,
      )
      .join(" ");
  const grid = Array.from(
    { length: 5 },
    (_, i) =>
      `<line class="gridline" x1="${l}" x2="${width - r}" y1="${y(i * step)}" y2="${y(i * step)}"/><text x="${l - 8}" y="${y(i * step) + 3}" text-anchor="end">${num(i * step)}</text>`,
  ).join("");
  const tickCount = width < 450 ? 4 : 6;
  const ticks = Array.from({ length: tickCount }, (_, i) => {
    const j = Math.round((i * (rows.length - 1)) / (tickCount - 1));
    return `<text x="${x(j)}" y="${height - 4}" text-anchor="${i === 0 ? "start" : i === tickCount - 1 ? "end" : "middle"}">${day(rows[j].date)}</text>`;
  }).join("");
  const band = future
    .map((p, i) => [x(past.length + i), y(p.upper)])
    .concat(future.map((p, i) => [x(past.length + i), y(p.lower)]).reverse());
  const start = x(Math.max(0, past.length - 0.5));
  host.innerHTML = `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Daily units for ${esc(series.product)}, actual sales and forecast with a 90% interval"><defs><linearGradient id="forecast-fill" x2="0" y2="1"><stop stop-color="#fbc682" stop-opacity=".38"/><stop offset="1" stop-color="#f9c691" stop-opacity=".16"/></linearGradient></defs><rect x="${start}" y="${t}" width="${width - start - r}" height="${height - b - t}" class="future-bg"/>${grid}${ticks}<line x1="${start}" x2="${start}" y1="13" y2="${y(0)}" stroke="#caa67f" stroke-dasharray="3 4"/><text x="${Math.min(start + 6, width - 60)}" y="12" class="forecast-label">Forecast</text><polygon fill="url(#forecast-fill)" points="${band.join(" ")}"/><path d="${path(past, "units", 0)}" class="actual-line"/><path d="${path(future, "forecast", past.length)}" class="forecast-line"/><g class="marker" hidden><line y1="${t}" y2="${y(0)}" stroke="var(--muted)" stroke-dasharray="3 3"/><circle r="4.5" stroke="var(--card)" stroke-width="2"/></g></svg><div class="chart-tip" role="status" hidden></div>`;
  const mark = host.querySelector(".marker"),
    tip = host.querySelector(".chart-tip");
  let index = past.length;
  const inspect = (i) => {
    index = Math.max(0, Math.min(rows.length - 1, i));
    const forecast = index >= past.length,
      row = rows[index],
      v = forecast ? row.forecast : row.units;
    mark.removeAttribute("hidden");
    mark.firstElementChild.setAttribute("x1", x(index));
    mark.firstElementChild.setAttribute("x2", x(index));
    const dot = mark.lastElementChild;
    dot.setAttribute("cx", x(index));
    dot.setAttribute("cy", y(v ?? 0));
    dot.setAttribute(
      "fill",
      v == null ? "none" : forecast ? "#eb832b" : "#3868cf",
    );
    tip.hidden = false;
    tip.style.left = Math.max(2, Math.min(width - 163, x(index) - 68)) + "px";
    tip.innerHTML = `<strong>${day(row.date, true)}</strong><span>${forecast ? "Forecast" : "Actual"} · ${v == null ? "Unobserved" : num(v) + " units"}</span>${forecast ? `<span>90% range · ${num(row.lower)}–${num(row.upper)}</span>` : ""}`;
  };
  const move = (e) =>
    Math.round(
      ((e.clientX - host.getBoundingClientRect().left - l) / (width - l - r)) *
        (rows.length - 1),
    );
  const hide = () => {
    mark.setAttribute("hidden", "");
    tip.hidden = true;
  };
  host.onpointermove = (e) => inspect(move(e));
  host.onpointerleave = hide;
  host.onblur = hide;
  host.onfocus = () => inspect(index);
  host.onclick = (e) => {
    inspect(move(e));
    if (index >= past.length) onInspect?.(index - past.length);
  };
  host.onkeydown = (e) => {
    if (["ArrowLeft", "ArrowRight", "Enter", "Escape"].includes(e.key)) {
      e.preventDefault();
      if (e.key === "Escape") hide();
      else if (e.key === "Enter") {
        if (index >= past.length) onInspect?.(index - past.length);
      } else inspect(index + (e.key === "ArrowRight" ? 1 : -1));
    }
  };
}
export function chartCard(series, products, horizon) {
  return `<article class="card chart-card"><div class="card-head"><div><div class="eyebrow"><i></i>DEMAND INTELLIGENCE</div><h2>Demand forecast</h2></div><label class="select-wrap horizon"><select id="horizon" aria-label="Forecast horizon">${[7, 14, 28].map((n) => `<option value="${n}" ${n === horizon ? "selected" : ""}>${n} days</option>`).join("")}</select>${icon("down", 13)}</label></div>
  <div class="chart-context"><label class="select-wrap sku-select">${icon("inventory", 14)}<select id="chart-sku" aria-label="Chart product">${products.map((p) => `<option value="${esc(p.sku)}" ${p.sku === series.sku ? "selected" : ""}>${esc(p.product)}</option>`).join("")}</select>${icon("down", 12)}</label><span class="subtle">Units / day</span></div>
  <div id="chart" tabindex="0" aria-label="Explore daily demand with left and right arrow keys. Press Enter on a forecast day for its drivers."></div><div class="legend"><span><i class="actual"></i>Actual demand</span><span><i class="predicted"></i>Forecast</span><span><i class="interval"></i>90% interval</span></div></article>`;
}
