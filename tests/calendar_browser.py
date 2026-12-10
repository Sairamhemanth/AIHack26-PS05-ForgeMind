"""End-to-end calendar, product entry and first-day pricing checks."""
import csv
import io
import json
import os
from pathlib import Path
from zipfile import ZipFile

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
BASE = os.environ.get("INVENTRIX_URL", "http://127.0.0.1:3000")
START = "2026-09-03"
FESTIVAL = "2026-09-04"


def verify(page):
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    data = json.loads((ROOT / "app/dashboard.json").read_text())
    page.goto(BASE + "/#calendar")
    day = lambda date: page.locator(f'[data-cal-date="{date}"]')
    detail = page.locator(".cal-detail")
    ranks = detail.locator("tbody tr")
    region = page.locator("#cal-region")
    day(FESTIVAL).click()
    assert "Janmashtami" in detail.inner_text() and ranks.count() == 9
    for store in ("K01", "K02"):
        page.select_option("#store", store)
        expected = sorted(
            (s for s in data["series"] if s["store"] == store),
            key=lambda s: -next(r["forecast"] for r in s["daily"] if r["date"] == FESTIVAL),
        )
        assert ranks.locator(".report-sku").all_text_contents() == [s["sku"] for s in expected]
    page.select_option("#store", "K01")
    day("2026-09-14").click()
    assert "Chaturthi" in detail.inner_text()
    region.uncheck()
    assert "Chaturthi" not in detail.inner_text()
    day("2026-09-16").click()
    assert "Model holiday flag" in detail.inner_text()
    day("2026-09-02").click()
    assert "Simulated fulfilled sales" in detail.inner_text()
    assert ranks.nth(0).locator("td").first.inner_text() == ranks.nth(1).locator("td").first.inner_text() == "1"
    page.click("#cal-next")
    assert "No sales records or forecasts" in detail.inner_text()
    page.click("#cal-prev")
    page.fill("#cal-jump", "2026-12-25")
    region.check()
    assert "Christmas" in detail.inner_text()
    page.click("#cal-today")
    today = page.evaluate("async () => (await import('./js/retail.js')).calendarToday()")
    assert page.input_value("#cal-jump") == today
    page.click("#cal-start")
    assert page.input_value("#cal-jump") == START
    for width in (320, 390, 768, 1440):
        page.set_viewport_size({"width": width, "height": 900})
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), width

    # Import a local store festival on a forecast day with overlapping recorded sales.
    page.click('a[href="#imports"]')
    with ZipFile(ROOT / "app/assets/example-dataset.zip") as archive:
        files = []
        for name in archive.namelist():
            raw = archive.read(name)
            if name == "calendar.csv":
                lines = raw.decode().splitlines()
                lines[0] += ",holiday_name,festival"
                for i in range(1, len(lines)):
                    applies = lines[i].startswith(FESTIVAL + ",K01,")
                    lines[i] += ",Store anniversary,Harvest fair" if applies else ",,"
                raw = "\n".join(lines).encode()
            files.append({"name": name, "mimeType": "text/csv", "buffer": raw})
    files.append({"name": "sales.csv", "mimeType": "text/csv",
                  "buffer": f"date,store,sku,units\n{FESTIVAL},K01,B201,71\n".encode()})
    page.locator("#files").set_input_files(files)
    page.click("#run-import")
    page.wait_for_url("**/#overview", timeout=90000)
    page.click('a[href="#calendar"]')
    day(FESTIVAL).click()
    assert not region.is_checked()
    assert "Harvest fair" in detail.inner_text() and "Store anniversary" in detail.inner_text()
    assert "Recorded sales" in detail.inner_text() and ranks.count() == 1
    assert ranks.first.locator("td").last.inner_text() == "71"
    page.select_option("#cal-basis", "forecast")
    assert ranks.count() == 9
    page.select_option("#store", "K02")
    assert "Harvest fair" not in detail.inner_text()
    page.select_option("#store", "K01")

    page.click('a[href="#imports"]')
    page.click("#entry-from-import")
    form = page.locator("#new-product")
    for key, value in {"sku": "B201", "product": "Pear Juice", "category": "Beverages",
                       "price": "10", "position": "0"}.items():
        form.locator(f'[name="{key}"]').fill(value)
    form.get_by_role("button", name="Add product").click()
    assert "already exists" in page.locator("#entry-error").inner_text()
    form.locator('[name="sku"]').fill("NEW100")
    form.get_by_role("button", name="Add product").click()
    page.wait_for_url("**/#inventory")
    page.click('a[href="#pricing"]')
    page.select_option("#plan-sku", "NEW100")
    active = page.locator(".driver-grid strong").last
    page.select_option("#price-mode", "auto")
    assert "10.5" in active.inner_text(), active.inner_text()
    page.fill("#price-stock", "100000")
    page.click("#price-stock-form button")
    assert float(active.inner_text().replace("₹", "").strip()) == 9
    page.select_option("#price-mode", "manual")
    page.fill("#custom-price", "12.50")
    page.click("#custom-price-form button")
    page.fill("#price-stock", "0")
    page.click("#price-stock-form button")
    assert "12.5" in active.inner_text()
    page.click('a[href="#planning"]')
    with page.expect_download() as download:
        page.click("#export")
    rows = list(csv.DictReader(io.StringIO(Path(download.value.path()).read_text())))
    assert len(rows) == 28 and float(rows[0]["price"]) == 12.5
    assert all(float(row["price"]) == 10 for row in rows[1:])
    page.click('a[href="#calendar"]')
    page.click("#cal-start")
    new_row = ranks.filter(has_text="NEW100")
    assert ranks.count() == 10
    assert abs(float(new_row.locator("td").last.inner_text().replace(",", "")) - float(rows[0]["forecast"])) <= 0.06
    assert not errors, errors


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH") or None,
                                     args=["--no-sandbox"])
        verify(browser.new_page(viewport={"width": 1440, "height": 900}, reduced_motion="reduce"))
        browser.close()
    print("Calendar, custom events, daily rankings, manual entry and repricing passed.")
