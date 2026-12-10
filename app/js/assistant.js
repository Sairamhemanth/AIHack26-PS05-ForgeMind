import { runTool } from "./agent-tools.js";
import { restockEditor } from "./restocks.js";
import { day, money, esc } from "./core.js";
import {
  period,
  priceReview,
  rankProducts,
  reportDates,
  ruleName,
  salesLabel,
  shiftDate,
  units,
} from "./retail.js";

const prompts = [
  "What sold most today?",
  "Show yesterday’s sales",
  "Top products in the next 3 days",
  "Explain the stock price rule",
  "Plan a restock",
  "List inventory alerts",
  "Add a product",
  "Export sales report",
  "Open Scenario lab",
  "What can you do?",
];
const policy =
  "The planning rule suggests 5% above the scheduled price when net stock is below protected demand, and 10% below the scheduled price when positive stock reaches 1.5 times the order target. Otherwise it keeps the scheduled price. Review and apply a suggestion in Stock pricing.";
export function answer(question, ctx) {
  const q = question.toLowerCase().replace(/[’']/g, "").trim(),
    dates = reportDates(ctx.data, ctx.mode);
  const matched = ctx.list.find(
    (s) =>
      q.includes(s.product.toLowerCase()) ||
      q.split(/[^\p{L}\p{N}]+/u).includes(s.sku.toLowerCase()),
  );
  if (/\b(pric\w*|markdown|discount)\b/.test(q)) {
    if (!matched)
      return (
        policy +
        " Ask about a specific product by name or SKU for its active and suggested prices."
      );
    const s = matched,
      r = priceReview(s, ctx.inputs(s), ctx.data.service_z);
    if (!r)
      return "This product needs valid stock inputs and model-scored price options.";
    return `${s.product} · ${day(s.daily[0].date, true)}\nActive plan price ${money(s.daily[0].price)}. Suggested price ${money(r.next.price)} (${ruleName[r.rule]}). ${r.reason} Stock position is ${units(r.plan.position)} units. The fitted model predicts ${units(r.next.forecast)} units at the suggested price.\nSource · Stock pricing`;
  }
  const horizon = q.match(
    /\bnext\s+(3|three|7|seven)\s+days?\b|\bnext\s+week\b/,
  );
  const forecast = Boolean(horizon) || /\btomorrow\b/.test(q);
  const history = /\b(today|yesterday)\b/.test(q);
  const supported =
    matched ||
    /\b(sales?|sold|sell|sells|demand|forecast|products?|sku|rank|ranking|bestseller|best|top|lowest|units)\b/.test(
      q,
    ) ||
    /^(tomorrow|yesterday|today|next (3|7) days)[.!?]?$/.test(q);
  if ((!forecast && !history) || !supported)
    return "Try “list inventory alerts”, “export sales report”, “plan a restock”, or “what can you do?”. For a sales or forecast question, include a period such as yesterday or the next 3 days.";
  if (
    (forecast && history) ||
    (q.includes("today") && q.includes("yesterday")) ||
    (horizon && q.includes("tomorrow"))
  )
    return "Choose one period per question so I can give its date, units and source.";
  const n = !horizon ? 1 : /3|three/.test(horizon[0]) ? 3 : 7;
  const start = forecast
    ? dates.tomorrow
    : q.includes("yesterday")
      ? dates.yesterday
      : dates.today;
  const label = forecast ? "Forecast demand" : salesLabel(ctx.data);
  const rows = rankProducts(
    forecast ? ctx.list : ctx.salesList,
    start,
    n,
    forecast,
  );
  const known = rows.filter((r) => r.value !== null);
  const heading = `${label} · ${period(start, shiftDate(start, n - 1))}`;
  if (!known.length)
    return (
      heading +
      "\nNo " +
      (forecast ? "complete forecast" : "sales records") +
      " covers this period at " +
      ctx.storeName +
      ". Check the report clock or import data for these dates."
    );
  const low = /\b(lowest|least|slowest|bottom)\b/.test(q);
  const product =
    matched ||
    ctx.salesList.find(
      (s) => q.includes(s.product.toLowerCase()) || q === s.sku.toLowerCase(),
    );
  let selected;
  if (product) {
    selected = known.filter((r) => r.sku === product.sku);
    if (!selected.length)
      return (
        heading +
        "\nNo complete value for " +
        product.product +
        " in this period."
      );
  } else if (low) {
    selected = known.filter((r) => r.value === known.at(-1).value);
  } else if (/\b(most|highest|best|top|more)\b/.test(q)) {
    const limit = /\btop\s*3\b/.test(q) ? 3 : 1;
    selected = known.filter((r) => r.rank <= limit);
  } else selected = known;
  return (
    heading +
    "\n" +
    selected
      .map((r) => `#${r.rank}  ${r.product} · ${units(r.value)} units`)
      .join("\n") +
    `\nSource · Sales reports, ${known.length}/${rows.length} products covered.`
  );
}
export function chatPanel(ctx) {
  return `<article class="card roomy chat-panel"><div class="card-head"><div><h2>Inventory requests and actions</h2><p>Local, rule-based inventory agent · ${esc(ctx.storeName)} · ${ctx.mode === "dataset" ? "Dataset day" : "Calendar today"} ${day(reportDates(ctx.data, ctx.mode).today, true)}</p></div></div>
  <p class="note">Try “set ${esc(ctx.list[0].product)} stock to 24” or “simulate ${esc(ctx.list[0].product)} demand up 20%”.</p><div id="chat-log" role="log" aria-label="Conversation" aria-live="polite"></div><div class="chat-prompts">${prompts.map((p, i) => `<button class="btn" data-prompt="${i}">${p}</button>`).join("")}</div>
  <form id="ask-form"><label class="field">Your question<input id="question" required maxlength="300" placeholder="Which product will sell most tomorrow?"></label><button class="btn primary">Ask</button></form><p class="note">Replies use the selected store, report clock and active planning prices.</p></article>`;
}
export function bindChat(ctx, history) {
  const log = document.getElementById("chat-log"),
    field = document.getElementById("question");
  const render = () => {
    log.replaceChildren();
    for (const [who, text] of history) {
      const bubble = document.createElement("div");
      bubble.className = "bubble " + (who === "You" ? "user" : "bot");
      const label = document.createElement("b"),
        body = document.createElement("p");
      label.textContent = who;
      body.textContent = text;
      bubble.append(label, body);
      log.append(bubble);
    }
    log.scrollTop = log.scrollHeight;
  };
  const send = (question) => {
    if (!question.trim()) return;
    const result = runTool(question, ctx);
    if (result !== null) {
      history.push(["You", question], ["Inventrix", result]);
      if (history.length > 24) history.splice(0, history.length - 24);
      field.value = ""; render(); return;
    }
    if (/\b(restock|reorder|replenish)\b/i.test(question)) {
      const s = ctx.list.find(s => question.toLowerCase().includes(s.product.toLowerCase()) || question.toLowerCase().split(/\s+/).includes(s.sku.toLowerCase()));
      const date = question.match(/\b\d{4}-\d{2}-\d{2}\b/)?.[0] || ctx.data.as_of;
      if (!Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0,10) !== date || date < "1900-01-01" || date > "2199-12-31") {
        history.push(["You", question], ["Inventrix", "Enter a valid planning date in YYYY-MM-DD format."]);
        render(); return;
      }
      history.push(["You", question], ["Inventrix", "Prepared a draft for " + (s?.product || ctx.storeName) + " on " + date + ". Review the cases before saving."]);
      field.value = ""; render(); restockEditor(ctx, date, s?.sku); return;
    }
    history.push(["You", question], ["Inventrix", answer(question, ctx)]);
    if (history.length > 24) history.splice(0, 2);
    field.value = "";
    render();
    field.focus();
  };
  document.getElementById("ask-form").onsubmit = (e) => {
    e.preventDefault();
    send(field.value);
  };
  document
    .querySelectorAll("[data-prompt]")
    .forEach(
      (b) => (b.onclick = () => send(prompts[Number(b.dataset.prompt)])),
    );
  render();
}
