import { day, esc, num } from "./core.js";
import { icon } from "./icons.js";
let selection = new Map(),
  busy = false,
  message = "",
  failed = false,
  synthetic = false;
export function importPage(data, imported) {
  return `<div class="page-intro"><div><div class="eyebrow"><i></i>DATA WORKSPACE</div><h1>Data imports</h1><p>Build a forecast from your demand history and planned retail calendar.</p></div></div>
  <button class="btn" id="entry-from-import">Enter a product manually</button><div class="split"><article class="card roomy"><h2>Import a dataset</h2><p>Choose both required CSVs together, or add them one at a time. Maximum total size 15 MB.</p>
  <div id="drop" class="drop"><span class="upload-icon">${icon("upload", 28)}</span><h3>Drop your CSV files here</h3><label class="btn primary file-btn">Browse files<input type="file" id="files" accept=".csv,text/csv" multiple></label></div><div id="file-list"></div>
  <label class="checkbox"><input id="synthetic" type="checkbox" ${synthetic ? "checked" : ""}>This dataset contains synthetic data</label>
  <button id="run-import" class="btn primary">${icon("forecast")}Run forecast</button><p id="import-status" role="status"></p>
  <p class="note">The Python pipeline trains a separate model for this import. Results last for this tab session. Uploaded files are deleted after processing.</p></article>
  <article class="card roomy"><h2>File guide</h2><dl class="files-guide"><div><dt>calendar.csv <small>Required</small></dt><dd>One row per active store, SKU and date. Include price, promotions, holidays, case size and lead time through the next 28 days. Optional holiday_name and festival columns label dates on the retail calendar.</dd></div><div><dt>demand.csv <small>Required</small></dt><dd>At least 147 days of history, with observations in training, calibration and test periods. Omit unknown sales days.</dd></div><div><dt>sales.csv <small>Optional</small></dt><dd>Actual daily units sold, with date, store, sku and units. Supply one total per product and day, including confirmed zeros. Sales only feed the reports.</dd></div><div><dt>simulation_truth.csv <small>Optional</small></dt><dd>Complete historical demand for an inventory replay when observations are missing.</dd></div></dl>
  <a class="btn" href="assets/example-dataset.zip" download>${icon("download", 15)}Download runnable example</a></article></div>
  <article class="card roomy"><div class="card-head"><div><h2>Active dataset</h2><p>${imported ? "Imported in this tab" : "Bundled planning dataset"} · ${num(data.series.length)} store–SKU pairs · Forecast starts ${day(data.as_of, true)}</p></div>${imported ? '<button class="btn" id="restore-demo">Use bundled dataset</button>' : ""}</div></article>`;
}
export function bindImport(useResult) {
  const get = (id) => document.getElementById(id);
  function status() {
    if (!get("file-list")) return;
    get("file-list").innerHTML = [...selection.values()]
      .map(
        (f) =>
          `<div class="file-row"><span>${esc(f.name)} · ${num(Math.ceil(f.size / 1024))} KB</span><button type="button" data-remove="${esc(f.name)}" aria-label="Remove ${esc(f.name)}" ${busy ? "disabled" : ""}>${icon("close", 16)}</button></div>`,
      )
      .join("");
    get("import-status").className = failed ? "error" : "note";
    get("import-status").textContent = message;
    get("run-import").disabled =
      busy || !selection.has("demand.csv") || !selection.has("calendar.csv");
    get("run-import").textContent = busy ? "Running pipeline…" : "Run forecast";
    get("files").disabled = busy;
    get("synthetic").disabled = busy;
  }
  function add(files) {
    if (busy) return;
    const next = new Map(selection);
    failed = false;
    message = "";
    for (const f of files) {
      if (
        ![
          "calendar.csv",
          "demand.csv",
          "simulation_truth.csv",
          "sales.csv",
        ].includes(f.name)
      ) {
        message = "Use the filenames shown in the file guide.";
        failed = true;
        break;
      }
      next.set(f.name, f);
    }
    if ([...next.values()].reduce((n, f) => n + f.size, 0) > 15 * 1024 * 1024) {
      failed = true;
      message = "Choose files under 15 MB total.";
    }
    if (!failed) selection = next;
    status();
  }
  get("files").onchange = (e) => {
    add(e.target.files);
    e.target.value = "";
  };
  const drop = get("drop");
  drop.ondragover = (e) => {
    e.preventDefault();
    drop.classList.add("over");
  };
  drop.ondragleave = () => drop.classList.remove("over");
  drop.ondrop = (e) => {
    e.preventDefault();
    drop.classList.remove("over");
    add(e.dataTransfer.files);
  };
  get("synthetic").onchange = (e) => (synthetic = e.target.checked);
  get("file-list").onclick = (e) => {
    const btn = e.target.closest("[data-remove]");
    if (btn && !busy) {
      selection.delete(btn.dataset.remove);
      status();
    }
  };
  get("run-import").onclick = async () => {
    if (busy) return;
    busy = true;
    failed = false;
    message =
      "Validating the CSVs, fitting the Ridge model and evaluating the holdout…";
    status();
    try {
      const files = Object.fromEntries(
        await Promise.all(
          [...selection].map(async ([k, f]) => [k, await f.text()]),
        ),
      );
      const r = await fetch("/api/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ files, synthetic }),
      });
      if (!r.headers.get("content-type")?.includes("application/json"))
        throw Error(
          "CSV training needs the Inventrix server. Start python -m src.server in the project folder.",
        );
      const body = await r.json();
      if (!r.ok) throw Error(body.error || "Import failed.");
      message = "Dataset imported.";
      selection.clear();
      useResult(body);
    } catch (e) {
      message = e.message;
      failed = true;
    } finally {
      busy = false;
      status();
    }
  };
  status();
}
