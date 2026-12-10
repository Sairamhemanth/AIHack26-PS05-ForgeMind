import { guidePage } from "./js/guides.js";
import { restockEditor, clearRestocks } from "./js/restocks.js";
import { calendarPage, bindCalendar } from "./js/calendar.js";
import { importPage, bindImport } from "./js/imports.js";
import { addSeries, productForm } from "./js/product-entry.js";
import { scorePrice } from "./js/forecast-model.js";
import { reportPage, downloadReport, pricingCard } from "./js/reports.js";
import { priceReview, reportDates } from "./js/retail.js";
import { chatPanel, bindChat } from "./js/assistant.js";
import { icon } from "./js/icons.js";
import {
  num,
  pct,
  day,
  esc,
  key,
  defaults,
  order,
  total,
  exportCSV,
} from "./js/core.js";
import { drawChart, chartCard } from "./js/chart.js";
import { evaluation, evaluationRows } from "./js/evaluation.js";
import {
  drivers,
  stockForm,
  orderOutput,
  productSelect,
  scenarioSummary,
} from "./js/planning.js";

const $ = (id) => document.getElementById(id);
const pages = {
  overview: ["Overview", "overview"],
  planning: ["Demand planning", "forecast"],
  inventory: ["Inventory", "inventory"],
  scenarios: ["Scenario lab", "scenario"],
  calendar: ["Retail calendar", "date"],
  reports: ["Sales reports", "trend"],
  pricing: ["Stock pricing", "cart"],
  assistant: ["Inventory agent", "spark"],
  evaluation: ["Model evaluation", "evaluation"],
  imports: ["Data imports", "data"],
  technology: ["Technology guide", "layers"],
  presentation: ["Present to judges", "help"],
};
let data,
  bundled,
  stores,
  store,
  sku,
  selectedDay = 0,
  horizon = 28,
  observer,
  imported = false;
let inputBySKU = new Map(),
  scenarios = new Map(),
  filter = { q: "", category: "", risk: "", sort: "product" },
  filterOpen = false;
const calendarState = { date: "", regional: true, basis: "sales" };
const reportPrefs = { salesDay: "today", days: 1 };
let clockMode = "dataset";
const conversations = new Map();
function context() {
  const list = series(),
    salesOnly = (data.sales_only || []).filter((s) => s.store === store);
  return {
    data,
    list,
    salesList: [...list, ...salesOnly],
    store,
    storeName: stores.get(store),
    inputs, modal, entryDialog, searchDialog, showAlerts, downloadSales: () => downloadReport(context()),
    navigate(page, product) { if (product) pick(product); go(page); },
    reviewCount(product, count) {
      modal("Review stock count", `<p>${esc(product.product)} · ${esc(product.store_name)}</p><p>Change on-hand stock from ${num(inputs(product).onHand)} to <strong>${num(count)} units</strong>? Automatic planning prices will update if enabled.</p><button class="btn primary" id="confirm-count">Apply stock count</button>`);
      $("confirm-count").onclick = () => {
        inputBySKU.set(key(product), { ...inputs(product), onHand: count });
        syncAutomatic(product);
        $("dialog").close();
        render();
        notify("Stock count updated.");
      };
    },
    pageNames: Object.fromEntries(Object.entries(pages).map(([k, v]) => [k, v[0]])),
    showCalendar(date) { calendarState.date = date; go("calendar"); },
    mode: clockMode,
  };
}
function retailPage(p) {
  const ctx = context();
  if (p === "calendar")
    return (
      intro(
        "Retail calendar",
        "Browse holidays, festivals and each day’s leading products.",
      ) + calendarPage(ctx, calendarState)
    );
  if (p === "reports")
    return (
      intro(
        "Sales reports",
        "Rank fulfilled sales and compare upcoming product demand.",
      ) + reportPage(ctx, reportPrefs)
    );
  if (p === "assistant")
    return (
      intro(
        "Inventory agent",
        "Prepare restock plans or ask about sales, forecasts and prices.",
      ) +
      chatPanel(ctx) +
      '<p class="report-foot"><a href="#reports">Change the report clock in Sales reports</a></p>'
    );
  const s = current(),
    v = inputs(s);
  return (
    intro(
      "Stock pricing",
      "Review how stock position changes the suggested planning price.",
    ) +
    '<div class="plan-toolbar">' +
    productSelect(ctx.list, s) +
    '</div><div class="split"><div id="price-review">' +
    pricingCard(s, v, data.service_z) +
    "</div>" +
    '<article class="card roomy"><h2>Stock inputs</h2><p>Initial stock is a demo estimate. Update on-hand units to test the price rule.</p><form id="price-stock-form"><label class="field">On hand (units)<input required type="number" id="price-stock" min="0" max="1000000000" step="1" value="' +
    (Number.isFinite(v.onHand) ? v.onHand : "") +
    '"></label><button class="btn" type="submit">Update stock</button></form><button class="text-button" data-plan="' +
    esc(s.sku) +
    '">Edit inbound, backorders and lead time</button><p class="note">Below protected demand, suggest +5%. At or above 150% of the order target with positive stock, suggest −10%. Otherwise keep the scheduled price. Each change uses the original scheduled price.</p></article></div>'
  );
}
function bindRetail(p) {
  if (p === "calendar") return bindCalendar(context(), calendarState, render);
  if (p === "reports") {
    $("report-clock").onchange = (e) => {
      clockMode = e.target.value;
      render();
      $("report-clock").focus();
    };
    document.querySelectorAll("[data-sales-day]").forEach(
      (b) =>
        (b.onclick = () => {
          reportPrefs.salesDay = b.dataset.salesDay;
          render();
          document
            .querySelector('[data-sales-day="' + reportPrefs.salesDay + '"]')
            .focus();
        }),
    );
    document.querySelectorAll("[data-report-days]").forEach(
      (b) =>
        (b.onclick = () => {
          reportPrefs.days = Number(b.dataset.reportDays);
          render();
          document
            .querySelector('[data-report-days="' + reportPrefs.days + '"]')
            .focus();
        }),
    );
    $("report-export").onclick = () => downloadReport(context());
  } else if (p === "assistant") {
    const id = JSON.stringify([
      store,
      clockMode,
      reportDates(data, clockMode).today,
    ]);
    if (!conversations.has(id)) conversations.set(id, []);
    bindChat(context(), conversations.get(id));
  } else if (p === "pricing") {
    const s = current();
    $("price-stock-form").onsubmit = (e) => {
      e.preventDefault();
      inputBySKU.set(key(s), {
        ...inputs(s),
        onHand: $("price-stock").valueAsNumber,
      });
      syncAutomatic(s);
      render();
      $("price-stock").focus();
      notify("Stock position updated.");
    };
    const setPrice = (choice) => {
      Object.assign(s.daily[0], choice);
      render();
      notify(
        "Planning price and forecast updated for " + day(s.daily[0].date) + ".",
      );
    };
    $("price-mode").onchange = (e) => {
      s.repricingMode = e.target.value;
      syncAutomatic(s);
      render();
      $("price-mode").focus();
      notify(
        s.repricingMode === "auto"
          ? "Automatic pricing enabled for this SKU."
          : "Pricing mode updated.",
      );
    };
    if ($("custom-price-form"))
      $("custom-price-form").onsubmit = (e) => {
        e.preventDefault();
        try {
          setPrice(
            scorePrice(
              data.model,
              s,
              s.daily[0],
              $("custom-price").valueAsNumber,
            ),
          );
        } catch (err) {
          $("custom-price-error").textContent = err.message;
        }
      };
    if ($("apply-price"))
      $("apply-price").onclick = () =>
        setPrice(priceReview(s, inputs(s), data.service_z).next);
    if ($("reset-price"))
      $("reset-price").onclick = () => {
        s.repricingMode = "review";
        setPrice(s.price_options.hold);
      };
  }
}
function entryDialog() {
  modal(
    "Add a product",
    productForm(stores, store, [
      ...new Set(data.series.map((s) => s.category)),
    ]),
  );
  $("new-product").onsubmit = (e) => {
    e.preventDefault();
    try {
      const s = addSeries(
        data,
        Object.fromEntries(new FormData(e.currentTarget)),
        stores,
      );
      data.series.push(s);
      pick(s);
      filter = { q: "", category: "", risk: "", sort: "product" };
      $("dialog").close();
      go("inventory");
      notify(s.product + " added to " + s.store_name + ".");
    } catch (error) {
      $("entry-error").textContent = error.message;
    }
  };
}
function syncAutomatic(s) {
  if (s.repricingMode !== "auto") return false;
  const review = priceReview(s, inputs(s), data.service_z);
  if (!review || s.daily[0].price === review.next.price) return false;
  Object.assign(s.daily[0], review.next);
  return true;
}
let theme = "light";
try {
  theme = localStorage.getItem("inventrix-theme") || "light";
} catch {}
const route = () =>
  location.hash === "#sample"
    ? "imports"
    : Object.hasOwn(pages, location.hash.slice(1))
      ? location.hash.slice(1)
      : "overview";
const series = () => data.series.filter((s) => s.store === store);
const current = () => series().find((s) => s.sku === sku) || series()[0];
const inputs = (s) => inputBySKU.get(key(s)) || defaults(s);
const planned = (s) => order(s, inputs(s), data.service_z);
// Rank shortages by days of forecast covered by net stock, then case-rounded demand.
function daysCovered(s) {
  let stock = planned(s).position;
  let days = 0;
  for (const row of s.daily) {
    if (row.forecast > stock) break;
    stock -= row.forecast;
    days++;
  }
  return days;
}
const alerts = () =>
  series()
    .filter((s) => planned(s)?.units > 0)
    .sort(
      (a, b) =>
        daysCovered(a) - daysCovered(b) ||
        planned(b).units - planned(a).units ||
        a.product.localeCompare(b.product),
    );
const sourceLabel = () =>
  ({ synthetic: "Synthetic data", uploaded: "Uploaded data" })[data.source] ||
  "Pipeline dataset";
const catIcon = (category) =>
  category === "Beverages"
    ? "beverage"
    : category === "Pantry"
      ? "pantry"
      : category === "Home Care"
        ? "home"
        : "inventory";
const go = (p) => {
  if (location.hash === "#" + p) render();
  else location.hash = p;
};
function notify(message) {
  $("toast").textContent = message;
  $("toast").classList.add("show");
  clearTimeout(notify.timer);
  notify.timer = setTimeout(() => $("toast").classList.remove("show"), 3000);
}
function pick(s) {
  store = s.store;
  sku = s.sku;
  selectedDay = Math.max(
    0,
    s.daily.findIndex((d) => d.promo || d.holiday),
  );
}
function activate(value, sessionImport) {
  data = structuredClone(value);
  calendarState.date = data.as_of;
  calendarState.regional = data.source === "synthetic";
  calendarState.basis = "sales";
  conversations.clear();
  clearRestocks();
  clockMode = data.source === "synthetic" ? "dataset" : "calendar";
  imported = sessionImport;
  stores = new Map(data.series.map((s) => [s.store, s.store_name]));
  inputBySKU.clear();
  scenarios.clear();
  filter = { q: "", category: "", risk: "", sort: "product" };
  pick(data.series.find((s) => s.sku === "B202") || data.series[0]);
  render();
}
function themeUI() {
  document.documentElement.dataset.theme = theme;
  document.querySelectorAll("[data-theme-set]").forEach((b) => {
    b.classList.toggle("chosen", b.dataset.themeSet === theme);
    b.setAttribute("aria-pressed", String(b.dataset.themeSet === theme));
  });
}
function shell() {
  const p = route(),
    links = (keys) =>
      keys
        .map(
          (k) =>
            `<a href="#${k}" class="nav-link ${k === p ? "active" : ""}" ${k === p ? 'aria-current="page"' : ""}>${icon(pages[k][1], 19)}<span>${pages[k][0]}</span></a>`,
        )
        .join("");
  $("shell").innerHTML =
    `<button id="shade" aria-label="Close navigation" hidden></button><aside id="sidebar"><a class="brand" href="#overview" aria-label="Inventrix overview"><img src="assets/inventrix.svg" alt=""><span><strong>Inventri<em>x</em></strong><small>Predict · Replenish · Grow</small></span></a>
  <nav aria-label="Main navigation"><div class="nav-title">WORKSPACE</div>${links(["overview", "planning", "inventory", "pricing", "scenarios"])}<div class="nav-title second">ANALYTICS & DATA</div>${links(["calendar", "reports", "assistant", "evaluation", "imports"])}<div class="nav-title second">FIELD GUIDE</div>${links(["technology", "presentation"])}</nav>
  <div class="sidebar-bottom"><button class="guide" id="guide">${icon("help")}Workspace guide</button><div class="theme-picker" aria-label="Color theme"><button data-theme-set="light">${icon("sun", 15)}Light</button><button data-theme-set="dark">${icon("moon", 15)}Dark</button></div><div class="profile"><span class="avatar">SM</span><div><b>Store manager</b><small>Planning workspace</small></div></div></div></aside>
  <header class="topbar"><div class="crumb"><button class="icon-button mobile-only" id="menu" aria-label="Open navigation" aria-expanded="false">${icon("menu")}</button><img class="mobile-brand mobile-only" src="assets/inventrix.svg" alt="Inventrix"><span class="crumb-root">${icon("layers", 16)} Workspace</span><i>/</i><b>${pages[p][0]}</b></div><div class="top-actions"><button id="global-search" class="icon-button" title="Search products (Ctrl or ⌘ K)" aria-label="Search products">${icon("search", 19)}</button><button id="bell" class="icon-button bell" aria-label="View ${alerts().length} inventory alerts" title="Inventory alerts">${icon("bell", 18)}${alerts().length ? "<i></i>" : ""}</button><span class="top-divider"></span><label class="store-select select-wrap">${icon("store", 16)}<select id="store" aria-label="Active store">${[...stores].map(([k, v]) => `<option value="${esc(k)}" ${k === store ? "selected" : ""}>${esc(v)}</option>`).join("")}</select>${icon("down", 13)}</label></div></header>`;
  themeUI();
  if (p === "evaluation" || p === "imports") {
    const selector = $("store").closest("label");
    selector.hidden = true;
    selector.insertAdjacentHTML(
      "afterend",
      '<span class="dataset"><i></i>' + sourceLabel() + "</span>",
    );
  }
  $("store").onchange = (e) => {
    const items = data.series.filter((s) => s.store === e.target.value);
    pick(items.find((s) => s.sku === sku) || items[0]);
    filter.category = "";
    render();
  };
  $("global-search").onclick = searchDialog;
  $("guide").onclick = guideDialog;
  $("bell").onclick = showAlerts;
  $("menu").onclick = () => drawer(true);
  $("shade").onclick = () => drawer(false);
  document.querySelectorAll("[data-theme-set]").forEach(
    (b) =>
      (b.onclick = () => {
        theme = b.dataset.themeSet;
        try {
          localStorage.setItem("inventrix-theme", theme);
        } catch {}
        themeUI();
      }),
  );
  document
    .querySelectorAll(".nav-link,.brand")
    .forEach((a) => (a.onclick = () => drawer(false)));
}
function drawer(open) {
  $("main").inert = open;
  document.querySelector(".topbar").inert = open;
  $("sidebar").classList.toggle("open", open);
  $("shade").hidden = !open;
  $("menu").setAttribute("aria-expanded", String(open));
  if (open) $("sidebar").querySelector(".active").focus();
  else $("menu").focus();
}
function modal(title, content) {
  const d = $("dialog");
  d.innerHTML = `<div class="modal-header"><h2 id="dialog-title">${title}</h2><button id="dialog-close" class="icon-button" aria-label="Close dialog">${icon("close")}</button></div>${content}`;
  d.setAttribute("aria-labelledby", "dialog-title");
  if (!d.open) d.showModal();
  $("dialog-close").onclick = () => d.close();
  d.onclick = (e) => {
    if (e.target === d) {
      const rect = d.getBoundingClientRect();
      if (
        e.clientX < rect.left ||
        e.clientX > rect.right ||
        e.clientY < rect.top ||
        e.clientY > rect.bottom
      )
        d.close();
    }
  };
}
function guideDialog() {
  modal(
    "Workspace guide",
    `<div class="guide-body"><p>Start with a store in the top bar. Each forecast belongs to one product at one store.</p><dl><div><dt>Demand planning</dt><dd>Inspect a forecast day, explore its price and event effects, and enter stock to calculate case-rounded orders.</dd></div><div><dt>Inventory</dt><dd>Find products by name or SKU and filter by category or reorder status. Initial stock values are demonstration inputs.</dd></div><div><dt>Scenario lab</dt><dd>Compare a hypothetical change in lead time, stock or demand with your current plan.</dd></div><div><dt>Model evaluation</dt><dd>Compare held-out forecast errors and simulated inventory outcomes with a weekly baseline.</dd></div></dl></div>`,
  );
}
function searchDialog() {
  modal(
    "Find a product",
    `<label class="searchbox">${icon("search")}<input id="find" placeholder="Search product, SKU, category or store" aria-label="Search all products"></label><div id="matches" class="matches"></div>`,
  );
  const matches = () => {
    const q = $("find").value.trim().toLowerCase();
    const found = data.series
      .map((s, i) => ({ s, i }))
      .filter(({ s }) =>
        q
          .split(/\s+/)
          .every((token) =>
            [s.product, s.sku, s.store, s.store_name, s.category]
              .join(" ")
              .toLowerCase()
              .includes(token),
          ),
      );
    $("matches").innerHTML =
      found
        .map(
          ({ s, i }) =>
            `<button data-index="${i}"><span class="product-icon">${icon(catIcon(s.category))}</span><span><b>${esc(s.product)}</b><small>${esc(s.sku)} · ${esc(s.store_name)}</small></span>${icon("right", 16)}</button>`,
        )
        .join("") || "<p>No matching products.</p>";
  };
  $("find").oninput = matches;
  matches();
  $("find").focus();
  $("matches").onclick = (e) => {
    const b = e.target.closest("[data-index]");
    if (b) {
      pick(data.series[Number(b.dataset.index)]);
      $("dialog").close();
      go("planning");
    }
  };
}
function showAlerts() {
  filter = { q: "", category: "", risk: "reorder", sort: "order" };
  filterOpen = true;
  go("inventory");
}
function metric(label, value, unit, note, ico, color, tip) {
  return `<div class="card metric" title="${esc(tip)}"><div class="metric-top"><span class="icon-tile ${color}">${icon(ico, 17)}</span><span>${label}</span></div><strong>${value}<small>${unit}</small></strong><div class="metric-note">${note}</div></div>`;
}
function overview() {
  const items = series(),
    list = alerts(),
    s = current(),
    cats = new Set(items.map((s) => s.category)).size;
  const end = new Date(data.as_of + "T00:00:00Z");
  end.setUTCDate(end.getUTCDate() + 27);
  return `<section class="hero"><div class="hero-copy"><div class="hero-kicker"><i></i>RETAIL INTELLIGENCE</div><h1>Operations overview</h1><p>Demand, stock and replenishment at a glance.</p><div class="hero-date">${icon("date", 14)}${day(data.as_of)} – ${day(end.toISOString().slice(0, 10), true)}</div></div></section>
  <div class="section-title"><h2>Store snapshot</h2><span class="dataset"><i></i>${sourceLabel()}</span></div>
  <div class="metrics">${metric("Active SKUs", num(items.length), "", `Across ${num(cats)} categories`, "inventory", "blue", "Unique products at the selected store.")}
  ${metric("Forecast demand", num(items.reduce((n, s) => n + total(s.daily, "forecast"), 0)), "units", "Next 28 days", "trend", "violet", "Sum of daily model forecasts at this store.")}
  ${metric("Reorder alerts", num(list.length), "", list.length ? "Products below order target" : "All products covered", "alert", "orange", "Based on planning stock inputs and the model’s protection target.")}
  ${metric("Model WMAPE", pct(data.report.overall.forecast), "", "All stores · held-out error", "target", "teal", "Weighted mean absolute percentage error. Lower is better.")}</div>
  <div class="overview-grid">${chartCard(s, items, horizon)}${alertPanel(list)}</div>${inventoryPanel(true)}`;
}
function alertPanel(list) {
  return `<article class="card alert-card"><div class="card-head"><div><div class="eyebrow orange-text"><i></i>REPLENISHMENT</div><h2>Priority alerts</h2></div><span class="count">${num(list.length)}</span></div><p class="alert-sub">Products with the shortest stock cover</p><div class="alert-list">${
    list
      .slice(0, 3)
      .map(
        (s) =>
          `<button class="alert-row" data-plan="${esc(s.sku)}"><span class="alert-icon">${icon("alert", 16)}</span><span><b>${esc(s.product)}</b><small>${daysCovered(s)}d cover · Order ${num(planned(s).units)} units</small></span>${icon("right", 14)}</button>`,
      )
      .join("") || "<p>All valid stock plans cover their order targets.</p>"
  }</div><button id="all-alerts" class="text-button">View all alerts ${icon("arrow", 15)}</button></article>`;
}
function filtered() {
  const q = filter.q.trim().toLowerCase();
  return series()
    .filter(
      (s) =>
        (!q ||
          [s.sku, s.product, s.category].join(" ").toLowerCase().includes(q)) &&
        (!filter.category || s.category === filter.category) &&
        (!filter.risk || risk(s) === filter.risk),
    )
    .sort((a, b) =>
      filter.sort === "order"
        ? (planned(b)?.units || 0) - (planned(a)?.units || 0)
        : a.product.localeCompare(b.product),
    );
}
function risk(s) {
  const o = planned(s);
  return !o ? "incomplete" : o.units ? "reorder" : "covered";
}
function tableRows(rows) {
  return (
    rows
      .map((s) => {
        const o = planned(s),
          r = risk(s);
        return `<tr><td><button class="product-name" data-plan="${esc(s.sku)}"><span class="product-icon ${catIcon(s.category)}">${icon(catIcon(s.category), 17)}</span><span><b>${esc(s.product)}</b><small>${esc(s.sku)}${s.manual ? " · Manual entry" : ""}</small></span></button></td><td>${esc(s.category)}</td><td>${num(o?.position)}</td><td>${num(o?.units)}</td><td><span class="pill ${r}"><i></i>${r === "reorder" ? "Reorder" : r === "covered" ? "Covered" : "Check inputs"}</span></td><td><button class="btn" data-restock="${esc(s.sku)}" aria-label="Restock ${esc(s.product)}">Restock</button></td><td><button class="row-open" data-plan="${esc(s.sku)}" aria-label="Open plan for ${esc(s.product)}">${icon("out", 15)}</button></td></tr>`;
      })
      .join("") ||
    '<tr><td colspan="7" class="empty">No products match. Change the search or clear your filters.</td></tr>'
  );
}
function inventoryPanel(compact) {
  const rows = compact ? series().slice(0, 4) : filtered();
  return `<article class="card inventory-card"><div class="card-head"><div>${compact ? '<div class="eyebrow"><i></i>PRODUCT MONITOR</div>' : ""}<h2>${compact ? "Inventory watchlist" : "Product inventory"}</h2></div>${compact ? `<a href="#inventory" class="text-button">Open inventory ${icon("arrow", 15)}</a>` : `<span class="subtle" id="match-count">${num(rows.length)} products</span>`}</div>
  ${
    compact
      ? ""
      : `<div class="inventory-tools"><label class="searchbox">${icon("search", 17)}<input id="inventory-search" value="${esc(filter.q)}" placeholder="Search by product or SKU" aria-label="Search inventory"></label><button class="btn primary" id="add-product">Add product</button><button class="btn" id="filters" aria-expanded="${filterOpen}">${icon("filter", 16)}Filters</button></div><div class="filters" id="filter-fields" ${filterOpen ? "" : "hidden"}><label>Category<select id="category"><option value="">All categories</option>${[...new Set(series().map((s) => s.category))].map((c) => `<option ${filter.category === c ? "selected" : ""}>${esc(c)}</option>`).join("")}</select></label><label>Stock status<select id="risk">${[
          ["", "All statuses"],
          ["reorder", "Reorder"],
          ["covered", "Covered"],
          ["incomplete", "Check inputs"],
        ]
          .map(
            ([k, v]) =>
              `<option value="${k}" ${filter.risk === k ? "selected" : ""}>${v}</option>`,
          )
          .join(
            "",
          )}</select></label><label>Sort by<select id="sort"><option value="product">Product name</option><option value="order" ${filter.sort === "order" ? "selected" : ""}>Largest order</option></select></label><button class="text-button" id="clear">Clear filters</button></div>`
  }
  <div class="table-scroll"><table><thead><tr><th>Product</th><th>Category</th><th>Stock position</th><th>Order units</th><th>Status</th><th>Restock plan</th><th><span class="sr-only">Open</span></th></tr></thead><tbody id="inventory-body">${tableRows(rows)}</tbody></table></div><p class="table-note">${icon("info", 13)}Starting stock uses demo estimates. Open a product to enter stock counts.</p></article>`;
}
function intro(title, lead) {
  return `<div class="page-intro"><div><div class="eyebrow"><i></i>${esc(stores.get(store).toUpperCase())}</div><h1>${title}</h1><p>${lead}</p></div><span class="dataset"><i></i>${sourceLabel()}</span></div>`;
}
function planPage(sim) {
  const s = current(),
    base = inputs(s);
  return (
    intro(
      sim ? "Scenario lab" : "Demand planning",
      sim
        ? "Compare a hypothetical replenishment order with the current stock plan."
        : "Explore daily forecasts, understand demand drivers and plan your next order.",
    ) +
    `<div class="plan-toolbar">${productSelect(series(), s)}${sim ? '<span class="pill neutral">Hypothetical scenario</span>' : '<button id="export" class="btn">' + icon("download", 15) + "Export forecast CSV</button>"}</div>` +
    (sim
      ? `<div class="split">${stockForm(s, scenarios.get(key(s)) || base, true)}${scenarioSummary(s, planned(s))}</div>`
      : `<div class="planning-grid"><div class="stack"><div class="plan-demand"><span>${s.daily.length}-day demand</span><strong>${num(total(s.daily, "forecast"))} units</strong></div>${chartCard(s, series(), horizon)}<div id="drivers">${drivers(s, selectedDay)}</div></div>${stockForm(s, base)}</div>`)
  );
}
function bindMain(p) {
  const s = current();
  if ($("chart")) {
    const plot = () =>
      drawChart($("chart"), s, horizon, (i) => {
        selectedDay = i;
        if (p === "overview") {
          go("planning");
        } else bindDrivers();
      });
    observer = new ResizeObserver(plot);
    observer.observe($("chart"));
    plot();
    $("horizon").onchange = (e) => {
      horizon = Number(e.target.value);
      plot();
    };
    $("chart-sku").onchange = (e) => {
      pick(series().find((x) => x.sku === e.target.value));
      render();
    };
  }
  if ($("all-alerts")) $("all-alerts").onclick = showAlerts;
  if ($("plan-sku"))
    $("plan-sku").onchange = (e) => {
      pick(series().find((x) => x.sku === e.target.value));
      render();
    };
  if (p === "imports") {
    $("entry-from-import").onclick = entryDialog;
    bindImport((v) => {
      activate(v, true);
      go("overview");
      notify("Your imported forecasts are ready.");
    });
    if ($("restore-demo"))
      $("restore-demo").onclick = () => {
        activate(bundled, false);
        go("overview");
        notify("Demo dataset restored.");
      };
  }
  if (p === "inventory") {
    $("add-product").onclick = entryDialog;
    const update = () => {
      const rows = filtered();
      $("inventory-body").innerHTML = tableRows(rows);
      $("match-count").textContent = rows.length + " products";
    };
    $("inventory-search").oninput = (e) => {
      filter.q = e.target.value;
      update();
    };
    $("filters").onclick = () => {
      filterOpen = !filterOpen;
      $("filter-fields").hidden = !filterOpen;
      $("filters").setAttribute("aria-expanded", String(filterOpen));
    };
    for (const k of ["category", "risk", "sort"])
      $(k).onchange = (e) => {
        filter[k] = e.target.value;
        update();
      };
    $("clear").onclick = () => {
      filter = { q: "", category: "", risk: "", sort: "product" };
      render();
      $("inventory-search").focus();
    };
  }
  if (p === "evaluation") {
    const update = () =>
      ($("segments").innerHTML = evaluationRows(
        data,
        stores,
        $("eval-store").value,
        $("eval-category").value,
      ));
    update();
    $("eval-store").onchange = update;
    $("eval-category").onchange = update;
  }
  if (p === "planning" || p === "scenarios") {
    const sim = p === "scenarios";
    function update(changed) {
      const input = { lift: sim ? Number($("lift").value) : 0 };
      for (const k of ["onHand", "inbound", "backorders", "lead"])
        input[k] = $(k).valueAsNumber;
      if (changed) {
        (sim ? scenarios : inputBySKU).set(key(s), input);
        if (!sim) {
          if (syncAutomatic(s)) {
            drawChart($("chart"), s, horizon, (i) => {
              selectedDay = i;
              bindDrivers();
            });
            bindDrivers();
            const totalLabel = document.querySelector(".plan-demand strong");
            if (totalLabel)
              totalLabel.textContent =
                num(total(s.daily, "forecast")) + " units";
          }
          const count = alerts().length;
          $("bell").setAttribute(
            "aria-label",
            "View " + count + " inventory alerts",
          );
          $("bell").innerHTML = icon("bell", 18) + (count ? "<i></i>" : "");
        }
      }
      if (sim) $("lift-value").textContent = input.lift + "%";
      $("order-output").innerHTML = orderOutput(
        s,
        order(s, input, data.service_z),
        planned(s),
        sim,
      );
    }
    for (const k of [
      "onHand",
      "inbound",
      "backorders",
      "lead",
      ...(sim ? ["lift"] : []),
    ])
      $(k).oninput = () => update(true);
    update(false);
    if (sim)
      $("reset-scenario").onclick = () => {
        scenarios.delete(key(s));
        render();
        notify("Scenario reset to the current plan.");
      };
    else {
      $("export").onclick = () => exportCSV(s);
      bindDrivers();
    }
  }
}
function bindDrivers() {
  const el = $("drivers");
  if (el) {
    el.innerHTML = drivers(current(), selectedDay);
    $("inspect-day").onchange = (e) => {
      selectedDay = Number(e.target.value);
      bindDrivers();
      $("inspect-day").focus();
    };
  }
}
function render() {
  observer?.disconnect();
  $("main").inert = false;
  const p = route();
  shell();
  document.title = "Inventrix · " + pages[p][0];
  const content = p === "technology" || p === "presentation"
    ? intro(pages[p][0], p === "technology" ? "How Inventrix turns daily demand into a store order, and how to give it better inputs." : '<strong class="judge-statement">presentation is important tell fast what you know,first telling judges like telling to kids with examples if need change according to judges ,understand what there need</strong> <strong class="judge-statement">team work give all tasks to all team members</strong>') + guidePage(p === "presentation")
    : ["calendar", "reports", "pricing", "assistant"].includes(p)
    ? retailPage(p)
    : p === "overview"
      ? overview()
      : p === "inventory"
        ? intro(
            "Inventory",
            "Find products, review stock positions and inspect suggested orders.",
          ) + inventoryPanel(false)
        : p === "evaluation"
          ? evaluation(data, stores)
          : p === "imports"
            ? importPage(data, imported)
            : planPage(p === "scenarios");
  $("main").innerHTML =
    `<div class="content">${content}<footer><span>Inventrix · Retail planning</span><span>${sourceLabel()} · PS-05</span></footer></div>`;
  $("main").onclick = (e) => {
    const restock = e.target.closest("[data-restock]");
    if (restock) return restockEditor(context(), data.as_of, restock.dataset.restock, true);
    const b = e.target.closest("[data-plan]");
    if (b) {
      pick(series().find((s) => s.sku === b.dataset.plan));
      go("planning");
    }
  };
  bindMain(p);
  bindRetail(p);
}
window.addEventListener("hashchange", () => {
  if (data) {
    render();
    window.scrollTo(0, 0);
    $("main").focus({ preventScroll: true });
  }
});
document.addEventListener("keydown", (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k" && data) {
    e.preventDefault();
    searchDialog();
  }
  if ($("sidebar")?.classList.contains("open")) {
    if (e.key === "Escape") drawer(false);
    if (e.key === "Tab") {
      const links = [...$("sidebar").querySelectorAll("a,button")];
      if (e.shiftKey && document.activeElement === links[0]) {
        e.preventDefault();
        links.at(-1).focus();
      } else if (!e.shiftKey && document.activeElement === links.at(-1)) {
        e.preventDefault();
        links[0].focus();
      }
    }
  }
});
async function boot() {
  try {
    const r = await fetch("dashboard.json");
    if (!r.ok) throw Error();
    bundled = await r.json();
    activate(bundled, false);
  } catch {
    $("main").innerHTML =
      '<div class="content card roomy"><h1>Forecast data unavailable</h1><p>Serve the app folder over HTTP and check the generated dashboard.json file.</p><button class="btn" id="retry">Try again</button></div>';
    $("retry").onclick = boot;
  }
}
boot();
