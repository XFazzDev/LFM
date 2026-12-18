"""Run with npm run dev on localhost:5173 in a second terminal."""
import os
from pathlib import Path

from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM"))
    page = browser.new_page()
    page.goto("http://127.0.0.1:5173/")
    page.wait_for_selector(".lcd")
    print(page.evaluate(Path(__file__).with_suffix(".mjs").read_text()))
    browser.close()
