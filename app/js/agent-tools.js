// Commands call workspace actions with the active store and model outputs.
import { exportCSV, order, num } from "./core.js";

export function runTool(question, ctx) {
  const q = question.toLowerCase().trim().replace(/[?!]+$/, "");
  const product = ctx.list.find(s => q.includes(s.product.toLowerCase()) ||
    q.split(/[^\p{L}\p{N}-]+/u).includes(s.sku.toLowerCase()));
  const needProduct = "Include a product name or SKU from this store, such as " + ctx.list[0].product + ".";
  const open = (page) => {
    ctx.navigate(page, product);
    return "Opened " + ctx.pageNames[page] + (product ? " for " + product.product : "") + ".";
  };
  if (/^(help|what can you do|commands)$/.test(q))
    return "Ask for sales or forecasts, list inventory alerts, plan a restock, add or find a product, export sales or a product forecast, review pricing, or run a demand scenario. Say “open” followed by any page name to visit it.";
  if (/^(open|go to|show me|take me to) /.test(q)) {
    const name = q.replace(/^(open|go to|show me|take me to) (the )?/, "");
    const page = Object.keys(ctx.pageNames).find(k => name === k || name === ctx.pageNames[k].toLowerCase());
    if (page) return open(page);
  }
  if (/\b(add|create|enter) (a |new |a new )?product\b/.test(q)) { ctx.entryDialog(); return "Opened manual product entry. Review and save the details."; }
  if (/\b(find|search)\b/.test(q)) {
    if (product) return open("planning");
    ctx.searchDialog(); return "Opened product search.";
  }
  if (/\b(import|upload)\b/.test(q)) return open("imports");
  if (/\b(export|download)\b/.test(q)) {
    if (/sales|report/.test(q)) { ctx.downloadSales(); return "Downloaded the sales report for this store."; }
    if (/forecast/.test(q)) {
      if (!product) return needProduct;
      exportCSV(product); return "Downloaded the forecast for " + product.product + ".";
    }
  }
  if (/\b(alerts?|shortages?)\b|needs? (a )?restock/.test(q)) {
    const rows = ctx.list.map(s => [s, order(s, ctx.inputs(s), ctx.data.service_z)])
      .filter(([, o]) => o?.cases > 0).sort((a,b) => b[1].units-a[1].units);
    return rows.length ? "Suggested orders by units · " + ctx.storeName + "\n" +
      rows.map(([s,o]) => s.product + " · " + num(o.cases) + " cases / " + num(o.units) + " units").join("\n") : "No products with valid stock inputs currently need an order.";
  }
  if (/what.if|scenario|simulate/.test(q)) {
    const percent = q.match(/([+-]?\d+(?:\.\d+)?)\s*%/);
    if (!percent) return open("scenarios");
    if (!product) return needProduct;
    const lift = /down|decrease|drop|fall|lower/.test(q) ? -Math.abs(Number(percent[1])) : Number(percent[1]);
    const o = order(product, {...ctx.inputs(product), lift}, ctx.data.service_z);
    return o ? "Hypothetical demand change " + lift + "% for " + product.product + " · suggested order " + num(o.cases) + " cases (" + num(o.units) + " units). Your stock plan stays as entered." : "Use a whole-number change from −50% to +100% and check stock inputs in Demand planning.";
  }
  if (/\b(reprice|repricing)\b|\b(apply|set|change|review)\b.*\bprice/.test(q)) return open("pricing");
  const stockEdit = /^(?:update|set|change)\b.*?\b(?:on[- ]hand|stock)\b.*?\bto\s+([0-9]+)(?:\s+units?)?$/.exec(q);
  if (stockEdit) {
    if (!product) return needProduct;
    const units = Number(stockEdit[1]);
    if (!Number.isSafeInteger(units) || units > 1e9) return "Enter a whole stock count from 0 to 1,000,000,000 units.";
    ctx.reviewCount(product, units);
    return "Prepared the stock count for " + product.product + ". Confirm it in the review window.";
  }
  if (/\b(edit|update|set)\b.*\b(stock|lead time|inbound|backorders)\b/.test(q)) return open("planning");
  return null;
}
