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

    def keys(sequence):
        controls = dict(u="UPL", d="DWNL", o="OKL", b="OKR", p="UPR", m="DWNR")
        for key in sequence:
            button(controls[key]).click()

    def run(seconds):
        button("Jalankan").click()
        expect(page.locator(".stop-result")).to_contain_text("Plan selesai", timeout=35000)
        expect(page.locator(".stop-result")).to_contain_text(seconds + " s")

    lcd = page.locator(".lcd")
    expect(lcd).to_contain_text("ULTIMATE 5 MAX")
    expect(page.locator(".signal")).to_have_count(14)
    button("OKR").click(delay=680)
    expect(button("Jeda")).to_be_visible()
    button("Jeda").click()
    button("Reset").click()
    button("Langkah").click()
    expect(page.locator(".telemetry").first).to_contain_text("00:00.10")
    button("Reset").click()
    button("Free Move").click()
    button("↷ Kanan").click()
    expect(page.locator(".lane-stats")).to_contain_text("10°")
    button("Reset").click()
    select(1, "P3")
    button("2×").click()
    button("Jalankan").click()
    expect(page.locator(".telemetry").first).to_contain_text("Selesai")
    expect(page.locator(".telemetry").first).to_contain_text("00:00.50")
    for lane in ["Merah", "Biru"]:
        select(0, lane)
        select(1, "P4")
        run("0.22")
        expect(page.locator(".odo")).to_contain_text("100.")
        select(1, "P5")
        run("2.91")
        expect(lcd).to_contain_text("CP 01")
        expect(page.locator(".telemetry").first).to_contain_text("i:003")
        for plan, mode, seconds in [
            ("P6", "LQR", "22.20" if lane == "Merah" else "23.43"),
            ("P7", "PID", "20.88" if lane == "Merah" else "21.19"),
        ]:
            select(1, plan)
            expect(page.locator(".odo")).to_contain_text(mode)
            run(seconds)
            expect(lcd).to_contain_text("FINISH")
    button("Reset").click()
    keys("dddoddodo")
    expect(lcd).to_contain_text("Motor DC")
    keys("dddo")
    expect(lcd).to_contain_text("Motor Testing Process")
    expect(page.locator(".telemetry").first).to_contain_text("Test Done")
    keys("bdo")
    expect(lcd).to_contain_text("PPR")
    expect(lcd).to_contain_text("168mm")
    keys("o")
    expect(lcd).to_contain_text("0.00mm")
    select(0, "Zona Warna")
    keys("dmm")
    expect(lcd).to_contain_text("Stop i:000")
    run("1.53")
    keys("pp")
    run("4.93")
    keys("ddoddo")
    expect(lcd).to_contain_text("Hardware Menu")
    keys("dddddo")
    expect(lcd).to_contain_text("LQR Setting")
    expect(lcd).to_contain_text("7150")
    keys("bupdo")
    expect(lcd).to_contain_text("PID Setting")
    expect(lcd).to_contain_text("Kd")
    keys("bbb")
    expect(page.locator(".odo")).to_contain_text("PID")
    run("4.95")
    page.reload()
    expect(page.locator(".odo")).to_contain_text("PID")
    table()
    pid_panel = page.locator("fieldset").filter(has_text="PID Setting")
    expect(pid_panel.get_by_label("Kp", exact=True)).to_have_value("8")
    pid_panel.get_by_label("Ki", exact=True).fill("-17")
    page.keyboard.press("Enter")
    page.reload()
    table()
    expect(pid_panel.get_by_label("Ki", exact=True)).to_have_value("-17")
    button("Reset slot 3").click()
    expect(pid_panel.get_by_label("Ki", exact=True)).to_have_value("10")
    page.get_by_role("tab", name="Layar robot").click()
    select(0, "Oval Latihan")
    expect(page.locator(".signal.on")).to_have_text(["S8", "S7"])
    select(0, "Technowars 5")
    expect(page.locator(".signal.on")).to_have_text(["S12", "S8", "S7", "S3"])
    expect(page.locator(".lcd-graph .detect")).to_have_count(4)
    expect(lcd).to_contain_text("Stop i:008")
    page.keyboard.down("Enter")
    page.wait_for_timeout(680)
    page.keyboard.up("Enter")
    expect(lcd).to_contain_text("I:000")
    page.keyboard.press("ArrowRight")
    expect(lcd).to_contain_text("I:001")
    page.keyboard.press("Escape")
    expect(lcd).to_contain_text("SET PLAN 4")
    table()
    select(1,"P1")
    expect(page.locator(".plan-head")).to_contain_text("Oval ikut garis")
    expect(button("Left i1")).to_have_text("110")
    expect(button("Right i1")).to_have_text("-80")
    expect(page.locator("tbody tr")).to_have_count(151)
    select(1,"P4")
    expect(button("Left i1")).to_have_text("150")
    expect(button("Right i1")).to_have_text("-180")
    expect(page.locator("tbody tr")).to_have_count(151)
    expect(page.locator("tbody tr").nth(3)).to_contain_text("If Line Sensor (15)")
    page.get_by_role("button", name="Left i3", exact=True).click()
    page.get_by_role("spinbutton", name="Left i3", exact=True).fill("-76")
    page.keyboard.press("Enter")
    expect(page.locator("tbody tr").nth(3)).to_contain_text("-76")
    button("Edit indeks 1").click()
    page.get_by_label("Timer A", exact=True).fill("533")
    button("Simpan").click()
    expect(page.locator("tbody tr").nth(1)).to_contain_text("533 mS")
    with page.expect_download() as saved:
        button("Export Excel").click()
    workbook = Path(directory) / "plan.xlsx"
    saved.value.save_as(workbook)
    page.get_by_label("Import Excel LFM").set_input_files(workbook)
    expect(page.locator(".plan-head")).to_contain_text("P5")
    page.reload()
    expect(lcd).to_contain_text("SET PLAN 5")
    table()
    expect(page.locator("tbody tr").nth(1)).to_contain_text("533 mS")
    page.set_viewport_size({"width": 390, "height": 844})
    assert page.evaluate("document.body.scrollWidth <= innerWidth")
    assert not errors, errors


if __name__ == "__main__":
    with sync_playwright() as pw, TemporaryDirectory() as directory:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM"))
        exercise(browser.new_page(viewport={"width": 1440, "height": 900}), directory)
        browser.close()
        print("Simulator checks passed")
