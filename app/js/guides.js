// Public guides use the same route links as the planning workspace.
const technology = [
  ["How a forecast is built", "Start with daily units for each store and product. Join those observations to the price, promotion and holiday calendar. The model learns from earlier dates, calibrates its uncertainty on later dates and is tested on a separate period.", "evaluation", "Inspect the evaluation"],
  ["Why Ridge regression?", "Inventrix fits one regularized regression across products and stores on log-transformed demand. Sharing patterns helps products with little history. Regularization limits extreme weights. Each forecast covers 28 days and includes a daily uncertainty range.", "planning", "Inspect a product forecast"],
  ["From forecast to cases", "The planner adds up expected demand during lead time plus one review day, adds safety stock and subtracts stock already available or inbound, accounting for backorders. It rounds the shortfall up to full cases.", "inventory", "Review inventory"],
  ["What runs where", "The reference pipeline uses Python and scikit-learn. The public website uses HTML, CSS and JavaScript. A browser worker fits Ridge on imported CSVs while the interface stays responsive. The inventory agent matches requests to local tools. The bundled example uses generated data for three stores and nine products.", "assistant", "Try the agent"],
  ["Get reliable results", "Use consistent store and SKU codes. Include at least 147 days of demand history and a calendar covering the next 28 days. Record a confirmed zero as zero and leave unknown observations missing. Supply actual sales separately for sales reports.", "imports", "Check the CSV requirements"],
  ["Before making a stock decision", "Choose the right store and report date. Replace demo stock with counted units, verify inbound deliveries, case size and supplier lead time. Check forecast error for your category and test a late delivery in Scenario lab. Refreshing clears session plans.", "scenarios", "Test a scenario"]
];
const presentation = [
  ["0:00–1:00 · Member 1 · Start with a shelf", "“Imagine you run a shop. On Saturday the last mango drink sells before lunch. How many cases should you have ordered on Thursday?” Pause, then give the answer in one sentence: Inventrix estimates demand and turns it into a suggested order.", "overview", "Show the store"],
  ["1:00–2:10 · Member 2 · Show what goes in", "Choose one store and one product. Point out the daily units, prices and promotions. Say that the bundled records are synthetic. Ask the panel whether they care most about the shopper, the ordering decision or the model.", "imports", "Show the inputs"],
  ["2:10–3:35 · Member 3 · Explain the prediction", "Follow the same product into Demand planning. Show one forecast day and its range. For a technical judge, explain the chronological test and why you compare against repeating last week. For a general audience, explain what the range means for the shopkeeper.", "planning", "Show the forecast"],
  ["3:35–5:20 · Member 4 · Make the decision", "Open the product in Inventory, read the suggested cases and choose Restock. Save the draft and show it on the calendar. For an operations judge, change lead time in Scenario lab and explain how the order changes.", "inventory", "Demo the restock"],
  ["5:20–7:00 · Member 5 · Give evidence and listen", "On the bundled synthetic test, weighted forecast error was 16.78% versus 43.46% for the weekly baseline. Explain that simulated stock-outs and real store outcomes are different evidence. Finish with the next test: a pilot using a retailer’s own history. Leave time for the panel’s question.", "evaluation", "Show the evidence"]
];
export function guidePage(presentationMode) {
  const rows = presentationMode ? presentation : technology;
  return '<div class="guide-grid">' + rows.map(([title, body, route, link]) =>
    '<article class="card roomy"><h2>'+title+'</h2><p>'+body+'</p><a href="#'+route+'">'+link+'</a></article>').join('')+'</div>';
}
