"""Exercise the plan deep links, legacy marker drafts and visible columns."""
import os
from playwright.sync_api import sync_playwright, expect

url = os.getenv("PREVIEW_URL", "http://127.0.0.1:3000")
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM"))
    page = browser.new_page(viewport={"width": 1440, "height": 900})
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    def pick(i, title):
        page.locator(".pick-button").nth(i).click()
        page.get_by_role("menuitem", name=title).first.click()

    for number in [1, 4]:
        page.goto(f"{url}/?table={number}")
        expect(page.locator(".plan-head")).to_contain_text(f"P{number} ·")
        expect(page.locator(".index-grid tbody tr")).to_have_count(151)
        assert page.locator(".index-grid th").all_text_contents()[:11] == [
            "Index", "Trigger", "Action", "Break", "Delay", "Left", "Right",
            "Fan", "Gripper", "Speed A", "Timer A"]
        for width in [1920, 1440, 1280, 1024]:
            page.set_viewport_size({"width": width, "height": 900})
            assert page.evaluate("""() => document.querySelector('th:nth-child(11)').getBoundingClientRect().right
                <= document.querySelector('.plan-scroll').getBoundingClientRect().right""")
        page.set_viewport_size({"width": 390, "height": 844})
        page.locator(".column-jumps").get_by_text("Speed A").click()
        expect(page.get_by_role("columnheader", name="Speed A")).to_be_in_viewport()
        page.locator(".column-jumps").get_by_text("Action").click()
        expect(page.get_by_role("columnheader", name="Break")).to_be_in_viewport()
        assert page.evaluate("document.body.scrollWidth <= innerWidth")
        page.set_viewport_size({"width": 1440, "height": 900})
    page.get_by_label("Perlebar tabel").click()
    expect(page.locator(".map-panel")).to_be_hidden()
    page.get_by_label("Tampilkan lintasan").click()
    pick(0,"Merah")
    pick(1,"P2")
    expect(page.locator(".index-grid tbody tr")).to_have_count(151)
    page.get_by_role("button", name="Break i0", exact=True).click()
    page.get_by_role("spinbutton", name="Break i0", exact=True).fill("12")
    page.keyboard.press("Enter")
    expect(page.locator(".plan-head")).to_contain_text("· Indeks")
    expect(page.get_by_role("button", name="Break i0", exact=True)).to_have_text("12")
    pick(1,"P2")
    expect(page.get_by_role("button", name="Break i0", exact=True)).to_have_text("0")
    assert not errors, errors
    browser.close()
    print("Plan table checks passed")
