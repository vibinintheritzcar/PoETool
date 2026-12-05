"""Verify repair, save recovery, patch compatibility and local ranking with Chromium."""

import base64
import json
import os
from pathlib import Path
import re
from time import perf_counter
import zlib

from playwright.sync_api import expect, sync_playwright


BASE = os.environ.get("POETOOL_TEST_URL", "http://127.0.0.1:5180").rstrip("/") + "/"
CORPUS = Path(__file__).resolve().parents[1] / "golden" / "builds"
XML = next(CORPUS.glob("01-*.xml")).read_bytes()
SUGGESTIONS = [
    {"kind": "gear", "title": "First Ruby Ring", "why": "More life.", "slot": "Ring 1", "base": "Ruby Ring", "mods": ["+100 to maximum Life"]},
    {"kind": "gear", "title": "Second Ruby Ring", "why": "Another life roll.", "slot": "Ring 1", "base": "Ruby Ring", "mods": ["+140 to maximum Life"]},
]


def build_code(xml):
    return base64.urlsafe_b64encode(zlib.compress(xml)).decode()


def with_tree(version):
    modified = re.sub(rb'(<Spec\b[^>]*\btreeVersion=")[^"]+', rb'\g<1>' + version, XML, count=1)
    assert modified != XML
    return build_code(modified)


def go(page, route):
    page.evaluate("(route) => { location.hash = '/' + route; }", route)


def import_character(page):
    page.goto(BASE + "#/start")
    page.get_by_role("textbox", name="Open your character").fill(build_code(XML))
    started = perf_counter()
    page.get_by_role("button", name="Open character").click()
    expect(page.get_by_role("heading", name="How your character is doing")).to_be_visible(timeout=25000)
    print(f"Cold fixture import at 390 px took {perf_counter() - started:.2f} s.")


def mock_openrouter(route):
    path = route.request.url.rsplit("/", 1)[-1]
    if path == "models":
        payload = {"data": []}
    elif path == "key":
        payload = {"data": {"limit": 1, "limit_remaining": 1, "usage": 0}}
    else:
        answer = json.dumps({"answer": "Pick one ring.", "steps": SUGGESTIONS})
        payload = {"choices": [{"message": {"content": answer}}]}
    route.fulfill(json=payload)


def check_plan_and_recovery(page):
    page.route("https://openrouter.ai/**", mock_openrouter)
    import_character(page)
    life = page.get_by_role("button", name=re.compile(r"^Life "))
    original = life.inner_text()
    go(page, "ai")
    page.get_by_label("OpenRouter key", exact=True).fill("sk-or-v1-audit-fixture")
    page.get_by_role("button", name="Save key").click()
    go(page, "plan")
    page.get_by_role("button", name="Ask", exact=True).click()
    expect(page.get_by_text("Pick one ring.", exact=True)).to_be_visible(timeout=25000)
    first = page.get_by_role("article", name="Step 1: First Ruby Ring")
    first.get_by_role("button", name="Preview in my build").click()
    expect(page.locator(".compare-col .crow-value").filter(has_text="1,898")).to_be_visible()
    for number, suggestion in enumerate(SUGGESTIONS, start=1):
        step = page.get_by_role("article", name=f"Step {number}: {suggestion['title']}")
        done = step.get_by_role("button", name="Mark as done", exact=True)
        if not done.is_visible():
            step.get_by_role("button", name=re.compile(suggestion["title"])).first.click()
        done.click()
    go(page, "character")
    assert life.inner_text() == original

    page.route("**/engine/pob2.bundle.bin", lambda route: route.abort())
    page.reload()
    retry = page.get_by_role("button", name="Retry saved builds")
    expect(retry).to_be_visible(timeout=25000)
    assert page.evaluate("JSON.parse(localStorage.getItem('poetool.journey.v1')).character.code") == build_code(XML)
    page.unroute("**/engine/pob2.bundle.bin")
    retry.click()
    expect(page.get_by_role("heading", name="How your character is doing")).to_be_visible(timeout=25000)
    assert life.inner_text() == original
    assert page.evaluate("JSON.parse(localStorage.getItem('poetool.journey.v1')).done.length") == 2
    print("Single-change preview, unchanged real life after checklist completion, and outage recovery passed.")


def check_versions_and_ranking(page):
    provider_calls = []
    page.on("request", lambda request: provider_calls.append(request.url) if "openrouter.ai" in request.url else None)
    import_character(page)
    page.get_by_role("link", name="Paste or switch build").click()
    page.get_by_role("textbox", name="Path of Building code").fill(with_tree(b"future"))
    page.get_by_role("button", name="Open character").click()
    expect(page.get_by_role("alert")).to_contain_text("newer passive tree")
    assert page.evaluate("JSON.parse(localStorage.getItem('poetool.journey.v1')).character.code") == build_code(XML)

    go(page, "target")
    expect(page.get_by_role("link", name="Open poe.ninja")).to_have_attribute("href", "https://poe.ninja/poe2")
    page.get_by_role("textbox", name="Paste the target build's code").fill(with_tree(b"0_4"))
    page.get_by_role("button", name="Set as target").click()
    expect(page.get_by_text("These builds use different passive tree versions.", exact=True)).to_be_visible()
    expect(page.get_by_role("table", name="You compared with the target build")).to_be_visible()
    go(page, "plan")
    card = page.get_by_role("region", name="Find your next passive")
    card.get_by_label("Points to plan for").select_option("6")
    button = card.get_by_role("button", name="Measure passives")
    for goal in ("dps", "toughness"):
        card.get_by_label("Goal").select_option(goal)
        button.focus()
        started = perf_counter()
        page.keyboard.press("Enter")
        expect(card.get_by_role("link", name="Show on tree")).to_have_count(3, timeout=25000)
        print(f"Three local {goal} options measured in {perf_counter() - started:.2f} s.")
    assert not provider_calls
    assert page.locator("body").evaluate("(body) => body.scrollWidth <= window.innerWidth")
    card.get_by_role("link", name="Show on tree").first.click()
    expect(page).to_have_url(re.compile(r"#/tree\?focus=\d+$"))
    expect(page.locator("canvas").first).to_be_visible(timeout=25000)
    print("Versioned imports, mobile layout, keyboard ranking and tree navigation passed.")


def check_profile_switch(page):
    import_character(page)
    go(page, "target")
    target_code = build_code(next(CORPUS.glob("03-*.xml")).read_bytes())
    page.get_by_role("textbox", name="Paste the target build's code").fill(target_code)
    page.get_by_role("button", name="Set as target").click()
    expect(page.get_by_role("table", name="You compared with the target build")).to_be_visible(timeout=25000)
    go(page, "profiles")
    page.get_by_role("textbox", name="Profile name").fill("Witch and target")
    page.get_by_role("button", name="Save profile").click()
    expect(page.get_by_role("status")).to_have_text("Saved Witch and target.")
    other_code = build_code(next(CORPUS.glob("02-*.xml")).read_bytes())
    page.get_by_role("textbox", name="Path of Building code").fill(other_code)
    page.get_by_role("button", name="Open character").click()
    expect(page.get_by_role("complementary", name="Summary")).to_contain_text("Blood Mage", timeout=25000)
    go(page, "profiles")
    page.reload()
    page.get_by_role("button", name="Open Witch and target").click()
    expect(page.get_by_role("complementary", name="Summary")).to_contain_text("Infernalist", timeout=25000)
    assert page.evaluate("JSON.parse(localStorage.getItem('poetool.journey.v1')).target.code") == target_code
    print("A saved profile reopened both original builds after a replacement and reload.")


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
    for check in (check_plan_and_recovery, check_versions_and_ranking, check_profile_switch):
        page = browser.new_page(viewport={"width": 390, "height": 844})
        check(page)
        page.context.close()
    for width in (320, 390, 1280):
        page = browser.new_page(viewport={"width": width, "height": 844})
        check_passive_search(page)
        page.context.close()
    browser.close()
