"""Run after npm run preview on port 3000 with Python Playwright and Chromium."""
import os
from pathlib import Path
from tempfile import TemporaryDirectory

from playwright.sync_api import expect, sync_playwright


def exercise(page, directory):
    errors = []
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
    page.goto(os.getenv("PREVIEW_URL", "http://127.0.0.1:3000"))
    page.set_default_timeout(6000)

    def button(name):
        return page.get_by_role("button", name=name, exact=True)

    def select(index, name):
        page.locator(".pick-button").nth(index).click()
        page.get_by_role("menuitem", name=name).first.click()

    def table():
        page.get_by_role("tab", name="Tabel plan").click()

    lcd = page.locator(".lcd")
    expect(lcd).to_contain_text("ULTIMATE 5 MAX")
    expect(page.locator(".signal")).to_have_count(14)
    button("OKR").click(delay=680)
    expect(button("Jeda")).to_be_visible()
    button("Jeda").click()
    button("Reset").click()
    button("Langkah").click()
    expect(page.locator(".telemetry")).to_contain_text("00:00.10")
    button("Free Move").click()
    button("↷ Kanan").click()
    expect(page.locator(".lane-stats")).to_contain_text("10°")
    button("Reset").click()
    select(1, "P3")
    button("2×").click()
    button("Jalankan").click()
    expect(page.locator(".telemetry")).to_contain_text("Selesai")
    expect(page.locator(".telemetry")).to_contain_text("00:00.50")
    select(0, "Oval Latihan")
    expect(page.locator(".signal.on")).to_have_text(["S8", "S7"])
    select(0, "Technowars 5")
    expect(page.locator(".signal.on")).to_have_text(["S12", "S8", "S7", "S3"])
    expect(page.locator(".lcd-graph .detect")).to_have_count(4)
    expect(lcd).to_contain_text("Stop i:002")
    page.keyboard.down("Enter")
    page.wait_for_timeout(680)
    page.keyboard.up("Enter")
    expect(lcd).to_contain_text("I:000")
    page.keyboard.press("ArrowRight")
    expect(lcd).to_contain_text("I:001")
    page.keyboard.press("Escape")
    expect(lcd).to_contain_text("SET PLAN 4")
    table()
    expect(page.locator("tbody tr")).to_have_count(151)
    button("Edit indeks 1").click()
    page.get_by_label("Timer A (ms)").fill("533")
    button("Simpan").click()
    expect(page.locator("tbody tr").nth(1)).to_contain_text("533 ms")
    with page.expect_download() as saved:
        button("Export Excel").click()
    workbook = Path(directory) / "plan.xlsx"
    saved.value.save_as(workbook)
    page.get_by_label("Import Excel LFM").set_input_files(workbook)
    expect(page.locator(".plan-head")).to_contain_text("P5")
    page.reload()
    expect(lcd).to_contain_text("SET PLAN 5")
    table()
    expect(page.locator("tbody tr").nth(1)).to_contain_text("533 ms")
    page.set_viewport_size({"width": 390, "height": 844})
    assert page.evaluate("document.body.scrollWidth <= innerWidth")
    assert not errors, errors


if __name__ == "__main__":
    with sync_playwright() as pw, TemporaryDirectory() as directory:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM"))
        exercise(browser.new_page(viewport={"width": 1440, "height": 900}), directory)
        browser.close()
        print("Simulator checks passed")
