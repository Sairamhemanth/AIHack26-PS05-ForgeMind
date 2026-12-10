"""Run against a local Inventrix server. Requires Playwright and Chromium."""
import csv
import io
import json
import os
from pathlib import Path
from zipfile import ZipFile

from playwright.sync_api import sync_playwright

BASE = os.environ.get("INVENTRIX_URL", "http://127.0.0.1:3000")
ROOT = Path(__file__).resolve().parents[1]
data = json.loads((ROOT / "app/dashboard.json").read_text())
errors = []

def test_browser(page):
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(BASE)
    page.locator("#chart svg").wait_for()
    s = next(s for s in data["series"] if s["store"]=="K01" and s["sku"]=="B202")
    page.locator("#store").select_option("K02")
    assert page.locator("#store").input_value()=="K02"
    page.locator("#store").select_option("K01")
    page.locator("#horizon").select_option("7")
    page.locator("#chart-sku").select_option("G101")
    page.locator("#chart").focus()
    page.keyboard.press("ArrowRight")
    assert page.locator(".chart-tip").is_visible()
    page.keyboard.press("Escape")
    assert page.locator(".chart-tip").is_hidden()
    page.locator("#chart").focus()
    page.keyboard.press("Enter")
    page.wait_for_url("**/#planning")
    page.locator("#plan-sku").select_option("B202")
    page.locator("#inspect-day").select_option("13")
    assert page.locator("#inspect-day").input_value()=="13" and "90% prediction interval" in page.locator("#drivers").inner_text()
    assert f"{s['order']} units" in page.locator(".order-total").inner_text()
    page.locator("#onHand").fill("9999")
    assert "0 units" in page.locator(".order-total").inner_text()
    page.locator("#lead").fill("22")
    assert page.locator(".error").is_visible()
    page.locator("#lead").fill(str(s["lead_time"]))
    page.locator("#onHand").fill(str(s["position"]))
    page.locator("#inbound").fill("12")
    page.locator("#backorders").fill("12")
    assert f"{s['order']} units" in page.locator(".order-total").inner_text()
    with page.expect_download() as download:
        page.locator("#export").click()
    rows=list(csv.DictReader(io.StringIO(Path(download.value.path()).read_text())))
    assert len(rows)==28 and rows[0]["sku"]=="B202"
    assert float(rows[0]["forecast"])==round(s["daily"][0]["forecast"],2)
    page.locator('a[href="#scenarios"]').click()
    page.locator("#lift").fill("100")
    assert "+0 vs. plan" not in page.locator(".order-total").inner_text()
    page.locator("#reset-scenario").click()
    assert "+0 vs. plan" in page.locator(".order-total").inner_text()
    page.locator("#bell").click()
    assert page.locator("#risk").input_value()=="reorder"
    page.locator("#category").select_option("Pantry")
    assert page.locator("#inventory-body tr").count()==3
    page.locator("#sort").select_option("product")
    page.locator("#inventory-search").fill("no-such-sku")
    assert page.locator(".empty").is_visible()
    page.locator("#clear").click()
    assert page.locator("#inventory-body tr").count()==9
    page.locator("#filters").click()
    assert page.locator("#filter-fields").is_hidden()
    page.locator(".row-open").first.click()
    page.wait_for_url("**/#planning")
    page.locator("#global-search").click()
    page.locator("#find").fill("Kurnool")
    assert page.locator("#matches button").count()==9
    page.locator("#find").fill("B202")
    page.locator("#matches button").last.click()
    assert page.locator("#store").input_value()=="K03"
    page.keyboard.press("Control+k")
    page.locator("#dialog-close").click()
    page.locator("#guide").click()
    assert page.locator("dialog").is_visible()
    page.keyboard.press("Escape")
    page.locator('a[href="#evaluation"]').click()
    page.locator("#eval-store").select_option("K02")
    page.locator("#eval-category").select_option("Beverages")
    assert page.locator("#segments tr").count()==1
    page.locator('[data-theme-set="dark"]').click()
    page.reload()
    assert page.locator("html").get_attribute("data-theme")=="dark"
    page.locator('[data-theme-set="light"]').click()
    page.locator('a[href="#imports"]').click()
    page.locator("#files").set_input_files({"name":"bad.csv","mimeType":"text/csv","buffer":b"hello"})
    assert page.locator("#import-status.error").is_visible()
    with ZipFile(ROOT/"app/assets/example-dataset.zip") as z:
        files=[{"name":n,"mimeType":"text/csv","buffer":z.read(n)} for n in z.namelist()]
    with page.expect_download() as example:
        page.get_by_text("Download runnable example").click()
    assert ZipFile(example.value.path()).testzip() is None
    page.locator("#files").set_input_files(files)
    page.locator('[data-remove="simulation_truth.csv"]').click()
    # Exercise drag and drop through the real DataTransfer interface.
    truth=next(f for f in files if f["name"]=="simulation_truth.csv")
    transfer=page.evaluate_handle("""([name,text])=>{const d=new DataTransfer();d.items.add(new File([text],name,{type:'text/csv'}));return d;}""",[truth["name"],truth["buffer"].decode()])
    page.locator("#drop").dispatch_event("drop",{"dataTransfer":transfer})
    assert page.locator(".file-row").count()==3
    page.locator("#synthetic").check()
    page.locator("#run-import").click()
    page.wait_for_url("**/#overview",timeout=90000)
    assert page.get_by_text("Store snapshot").is_visible()
    page.locator('a[href="#imports"]').click()
    assert "Imported in this tab" in page.locator("main").inner_text()
    page.locator("#restore-demo").click()
    page.locator("#all-alerts").click()
    assert page.locator("#inventory-body tr").count()==9
    page.locator('.brand').click()
    page.get_by_text("Open inventory",exact=True).click()
    assert page.locator("#inventory-body").is_visible()
    page.locator('.brand').click()
    page.locator(".alert-row").first.click()
    assert page.locator("#order-output").is_visible()
    for width in (320,390,768,1024,1440):
        page.set_viewport_size({"width":width,"height":844})
        for route in ("overview","planning","inventory","scenarios","evaluation","imports"):
            page.goto(BASE+"/#"+route)
            page.locator("main h1").wait_for()
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"),(width,route)
    page.set_viewport_size({"width":390,"height":844})
    page.locator("#menu").click()
    page.locator(".nav-link[href='#inventory']").click()
    assert page.locator("#menu").get_attribute("aria-expanded")=="false"
    page.locator("#menu").click()
    page.keyboard.press("Escape")
    assert page.locator("#sidebar").is_hidden()
    assert not errors,errors

if __name__=="__main__":
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH") or None,args=["--no-sandbox"])
        test_browser(browser.new_page(viewport={"width":1440,"height":900},reduced_motion="reduce"))
        browser.close()
    print("Browser workflows and 30 route/viewport checks passed.")
