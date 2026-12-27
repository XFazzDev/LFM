"""Check Chios 6 race links and independent PID settings with a fresh browser."""
import os
from playwright.sync_api import sync_playwright, expect

url = os.getenv("PREVIEW_URL", "http://127.0.0.1:3000")
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM"))
    page = browser.new_page(viewport={"width": 1440, "height": 900})
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    version = page.get_by_label("Versi Chios")
    for lane in ("red", "blue"):
        page.goto(f"{url}/?chios=6&lane={lane}")
        expect(version).to_have_value("6")
        expect(page.locator(".pick-button").nth(1)).to_contain_text("TechCup Finish Chios 6")
        page.get_by_role("button", name="2×", exact=True).click()
        page.get_by_role("button", name="Jalankan", exact=True).click()
        expect(page.locator(".stop-result")).to_contain_text("Plan selesai", timeout=40000)
        expect(page.locator(".lcd")).to_contain_text("FINISH")
        print(lane, page.locator(".stop-result").inner_text(), flush=True)

    page.goto(f"{url}/?chios=6&table=4")
    panel = page.locator("fieldset").filter(has_text="PID Setting")
    expect(panel).to_contain_text("Chios 6.4.7")
    ki = panel.get_by_label("Ki", exact=True)
    expect(ki).to_have_value("20")
    ki.fill("21")
    page.keyboard.press("Enter")
    version.select_option("8")
    page.reload()
    expect(version).to_have_value("8")
    version.select_option("6")
    page.get_by_role("tab",name="Tabel plan").click()
    expect(ki).to_have_value("21")
    page.get_by_role("button", name="Reset slot 3").click()
    expect(ki).to_have_value("20")
    assert not errors, errors
    browser.close()
    print("Chios 6 browser checks passed")
