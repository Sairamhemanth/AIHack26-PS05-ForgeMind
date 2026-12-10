"""Integration checks for dated rankings, pricing changes and the store assistant."""
import csv
import io
import json
import os
from pathlib import Path
from zipfile import ZipFile

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
BASE = os.environ.get("INVENTRIX_URL", "http://127.0.0.1:3000")


def verify(page):
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    original = json.loads((ROOT/"app/dashboard.json").read_text())
    mango = next(s for s in original["series"] if s["store"]=="K01" and s["sku"]=="B202")
    page.goto(BASE+"/#reports")
    page.get_by_role("heading",name="Sales leaderboard").wait_for()
    assert page.locator("#report-clock").input_value()=="dataset"
    for n in (1,3,7):
        page.locator(f'[data-report-days="{n}"]').click()
        actual = page.locator(".report-pair article").last.locator("tbody tr").first.inner_text()
        best = max((s for s in original["series"] if s["store"]=="K01"), key=lambda s:sum(r["forecast"] for r in s["daily"][:n]))
        assert best["product"] in actual
    page.locator('[data-sales-day="yesterday"]').click()
    with page.expect_download() as out:
        page.locator("#report-export").click()
    rows=list(csv.DictReader(io.StringIO(Path(out.value.path()).read_text())))
    assert len(rows)==45 and rows[0]["start"]=="2026-09-01"
    assert rows[0]["source"]=="Simulated fulfilled sales"
    for i,n in enumerate((1,3,7)):
        values=[float(r["units"]) for r in rows[18+i*9:27+i*9]]
        assert values==sorted(values,reverse=True)
    page.locator("#report-clock").select_option("calendar")
    # The sample dates are historical. Never fill absent current records with zeros.
    clock = page.evaluate("async () => (await import('./js/retail.js')).calendarToday()")
    if clock > max(row["date"] for row in mango["daily"]):
        assert page.locator(".report-empty").count()==2
    page.locator("#report-clock").select_option("dataset")
    page.locator('a[href="#pricing"]').click()
    page.locator("#plan-sku").select_option("B202")
    for stock,rule in [(0,"scarce"),(1000000,"surplus")]:
        page.locator("#price-stock").fill(str(stock))
        page.locator("#price-stock-form button").click()
        page.locator("#apply-price").click()
        choice=mango["price_options"][rule]
        assert not page.locator("#apply-price").is_enabled()
        page.locator('a[href="#planning"]').click()
        with page.expect_download() as out:
            page.locator("#export").click()
        records=list(csv.DictReader(io.StringIO(Path(out.value.path()).read_text())))
        assert float(records[0]["price"])==choice["price"]
        assert float(records[0]["forecast"])==round(choice["forecast"],2)
        assert float(records[1]["price"])==mango["daily"][1]["price"]
        page.locator('a[href="#pricing"]').click()
    page.locator("#reset-price").click()
    assert not page.locator("#reset-price").is_enabled()
    page.locator('a[href="#assistant"]').click()
    for prompt,expected in [("show top 3 tomorrow","3 Sept 2026"),("B202 price","Mango Drink"),("What sold most today?","Simulated fulfilled sales"),("weather today","I can rank")]:
        page.locator("#question").fill(prompt)
        page.locator("#ask-form button").click()
        assert expected in page.locator(".bubble.bot").last.inner_text()
    page.locator("[data-prompt]").nth(2).click()
    assert "5 Sept 2026" in page.locator(".bubble.bot").last.inner_text()
    page.locator("#store").select_option("K03")
    assert page.locator(".bubble").count()==0

    # Use actual sales CSV alongside the original raw files through the normal import UI.
    page.locator('a[href="#imports"]').click()
    with ZipFile(ROOT/"app/assets/example-dataset.zip") as z:
        files=[{"name":n,"mimeType":"text/csv","buffer":z.read(n)} for n in z.namelist()]
    files.append({"name":"sales.csv","mimeType":"text/csv","buffer":b"date,store,sku,units\n2026-09-02,K01,B202,12\n2026-09-02,K01,B201,0\n2026-09-01,K01,B201,99\n"})
    page.locator("#files").set_input_files(files)
    page.locator("#run-import").click()
    page.wait_for_url("**/#overview",timeout=90000)
    page.locator('a[href="#reports"]').click()
    assert page.locator("#report-clock").input_value()=="calendar"
    page.locator("#report-clock").select_option("dataset")
    page.locator('[data-sales-day="today"]').click()
    card=page.locator(".report-pair article").first
    assert "Recorded sales" in card.inner_text()
    table=card.locator("tbody tr")
    assert "Mango Drink" in table.nth(0).inner_text()
    assert table.nth(1).locator("td").last.inner_text()=="0"
    assert table.nth(2).locator("td").last.inner_text()=="Unavailable"
    for width in (320,390,768,1440):
        page.set_viewport_size({"width":width,"height":844})
        for path in ("reports","pricing","assistant"):
            page.evaluate("location.hash="+json.dumps(path))
            page.wait_for_function("document.title.endsWith("+json.dumps({"reports":"Sales reports","pricing":"Stock pricing","assistant":"Ask Inventrix"}[path])+")")
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth+1"),(path,width)
    assert not errors,errors


if __name__=="__main__":
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH") or None,args=["--no-sandbox"])
        verify(browser.new_page(viewport={"width":1440,"height":900},reduced_motion="reduce"))
        browser.close()
    print("Retail report, pricing, chat, import and responsive checks passed.")
