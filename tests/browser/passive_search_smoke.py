"""Verify keyboard passive search and canvas centering with Chromium."""

import os
import re

from playwright.sync_api import expect, sync_playwright


BASE = os.environ.get("POETOOL_TEST_URL", "http://127.0.0.1:5180").rstrip("/") + "/"


def check_passive_search(page):
    page.goto(BASE + "#/tree")
    search = page.get_by_role("textbox", name="Search passives")
    results = page.get_by_role("list", name="Passive search results")
    count = page.locator(".passive-search").get_by_role("status")
    search.fill("cold resistance")
    expect(count).to_have_text(re.compile(r"^[1-9]\d* found$"))
    first = results.get_by_role("button").first
    search.press("Tab")
    expect(first).to_be_focused()
    first.press("Enter")
    expect(first).to_have_attribute("aria-expanded", "true")
    expect(results.get_by_role("list", name=re.compile(r"^Modifiers for "))).to_contain_text("Cold Resistance")

    initial = results.get_by_role("button").count()
    for _ in range(initial):
        page.keyboard.press("Tab")
    more = page.get_by_role("button", name="Show more passives")
    expect(more).to_be_focused()
    more.press("Enter")
    expect(results.get_by_role("button").nth(initial)).to_be_focused()
    page.keyboard.press("Escape")
    expect(search).to_be_focused()
    expect(results).to_have_count(0)

    search.fill("no such passive zz999")
    expect(count).to_have_text("0 found")
    expect(results).to_have_count(0)
    search.fill("resolute technique")
    expect(count).to_have_text("1 found")
    search.press("Tab")
    expect(results.get_by_role("button", name=re.compile(r"^Resolute Technique"))).to_be_focused()
    page.keyboard.press("Enter")
    expect(results.get_by_role("list", name="Modifiers for Resolute Technique")).to_contain_text("Accuracy Rating is Doubled")
    page.keyboard.press("Escape")

    canvas = page.locator("canvas").first
    expect(canvas).to_be_visible(timeout=25000)
    box = canvas.bounding_box()
    page.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
    expect(page.locator(".tooltip-title")).to_have_text("Resolute Technique")
    assert page.locator("body").evaluate("(body) => body.scrollWidth <= window.innerWidth")
    print(f"Keyboard passive search, modifiers and canvas centering passed at {page.viewport_size['width']} px.")


with sync_playwright() as playwright:
    chromium = os.environ.get("PLAYWRIGHT_CHROMIUM_EXECUTABLE")
    browser = playwright.chromium.launch(executable_path=chromium)
    for width in (320, 390, 1280):
        page = browser.new_page(viewport={"width": width, "height": 844})
        check_passive_search(page)
        page.context.close()
    browser.close()
