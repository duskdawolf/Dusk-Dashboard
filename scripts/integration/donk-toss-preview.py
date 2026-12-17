"""Optional browser rehearsal against a locally built synthetic exhibition only.

Requires Python Playwright and Chromium. No hosted site or operator credentials.
"""
import os
import re
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect

url = os.getenv("EXHIBITION_URL", "http://127.0.0.1:3000/donk-toss/preview")
assert urlparse(url).hostname in ("localhost", "127.0.0.1")
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM") or None)
    page = browser.new_page()
    page.set_default_timeout(6000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(url)
    find = page.locator

    def button(label):
        return page.get_by_role("button", name=re.compile("^" + re.escape(label) + "$", re.I))

    def click(label):
        button(label).click()

    def assert_ready():
        expect(find(".dt-tile").first).to_be_visible()
        expect(button("Score")).to_be_enabled()
        expect(find(".dt-error")).to_have_count(0)

    def select(label, value):
        page.get_by_label(label, exact=True).select_option(str(value))

    def scene(name):
        select("Scene", name)
        expect(page.get_by_label("Scene", exact=True)).to_have_value(name)

    assert_ready()
    page.evaluate("document.fonts.ready")
    for width, height in [(1280, 720), (1920, 1080)]:
        page.set_viewport_size({"width": width, "height": height})
        for n in range(1, 5):
            select("Court layout", n)
            tiles = find(".dt-tile")
            expect(tiles).to_have_count(n)
            assert_ready()
            rects = [tile.bounding_box() for tile in tiles.all()]
            for i, rect in enumerate(rects):
                assert tiles.nth(i).get_attribute("data-court") == str(i + 1)
                assert rect["y"] == rects[0]["y"] and rect["y"] + rect["height"] <= height
                assert not i or rects[i-1]["x"] + rects[i-1]["width"] < rect["x"]
            assert find(".dt-alias,.dt-side,.dt-tile,.dt-match").evaluate_all(
                "els=>els.every(e=>e.scrollWidth<=e.clientWidth+1 && e.scrollHeight<=e.clientHeight+1)"
            ), (width, n)
        print("Ordered and unclipped", width, height, flush=True)
    scene("idle")
    expect(find('[data-court="2"] .dt-idle')).to_be_visible()
    scene("bracket")
    expect(find(".dt-tree section")).to_have_count(4)
    click("16 players · Switch")
    expect(find(".dt-tree section")).to_have_count(5)
    click("Start play")
    assert_ready()
    click("Reset preview")
    assert_ready()
    c1 = find('[data-court="1"]')
    c2 = find('[data-court="2"]')
    c3 = find('[data-court="3"]')
    fixed = c3.bounding_box()
    click("Immaculate")
    expect(c1.locator(".immaculate")).to_be_visible()
    select("Target court", 2)
    click("Sitting")
    expect(c2.locator(".win")).to_be_visible()
    expect(c1.locator(".immaculate")).to_be_visible()
    select("Target court", 3)
    click("Score")
    expect(c3.locator(".dt-add")).to_be_visible()
    expect(c1.locator(".immaculate")).to_have_count(0)
    expect(c1.locator(".dt-line")).to_contain_text("Farewell")
    select("Target court", 1)
    click("Defend")
    expect(c1.locator(".defense")).to_be_visible()
    expect(c1.locator(".dt-line")).not_to_contain_text("Farewell")
    expect(c2.locator(".dt-idle")).to_be_visible(timeout=8000)
    assert fixed == c3.bounding_box()
    click("Skunk")
    expect(c1.locator(".win strong")).to_contain_text("Skunk")
    scene("overtime")
    expect(c1.locator(".dt-line")).to_contain_text("Sudden death")
    click("Final")
    expect(find(".dt-final .dt-tile")).to_have_count(1)
    expect(find(".dt-match")).to_contain_text("15")
    page.reload()
    expect(find(".dt-final .dt-tile")).to_have_count(1)
    click("Sitting")
    expect(find(".champion i")).to_have_count(48)
    expect(find(".dt-bracket-title")).to_be_visible(timeout=8000)
    page.reload()
    expect(find(".dt-bracket-title")).to_be_visible()
    expect(find(".dt-burst")).to_have_count(0)
    click("Exit final")
    assert_ready()
    click("Immaculate")
    click("Defend")
    expect(c1.locator(".defense")).to_be_visible()
    expect(c1.locator(".immaculate")).to_have_count(0)
    print("Court-local effects, hold, final, early defense and replay passed", flush=True)

    click("Reset preview")
    assert_ready()
    page.set_viewport_size({"width": 390, "height": 844})
    page.emulate_media(reduced_motion="reduce")
    click("Referee")
    click("Feet down")
    click("Middle Hex")
    click("Style")
    expect(find(".dt-adjust")).to_contain_text("5 provisional")
    click("Confirm throw")
    expect(find(".dt-turn")).to_contain_text("Second throw")
    click("Snout down")
    click("Knock-Out")
    click("Feet")
    click("Final hex")
    click("Confirm throw")
    expect(find(".dt-feedback")).to_contain_text("Retrieve")
    click("Undo")
    find(".dt-confirm input").fill("Observed wrong landing")
    click("Confirm undo")
    expect(find(".dt-turn")).to_contain_text("Second throw")
    click("Immaculate")
    expect(find(".dt-turn")).to_contain_text("Clear mat")
    expect(button("Leaner defense")).to_have_count(0)
    click("Simulate disconnect")
    expect(button("Miss")).to_be_disabled()
    click("Simulate disconnect")
    click("Immaculate")
    expect(find(".dt-feedback")).to_contain_text("Score restored")
    click("Pause")
    find(".dt-confirm input").fill("Check mat")
    click("Confirm pause")
    expect(button("Resume")).to_be_enabled()
    click("Resume")
    find(".dt-confirm input").fill("Ready")
    click("Confirm resume")
    click("Sitting Donk")
    click("Confirm result")
    expect(find(".dt-turn")).to_contain_text("wins")
    click("Live Center")
    click("Bracket")
    click("Next bracket page")
    expect(find(".dt-bracket-title")).to_contain_text("Page 2")
    click("Play-by-play")
    select("Filter plays", "court-1")
    expect(find(".dt-feed")).to_contain_text("Correction")
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    assert not errors, errors
    print("Mobile adjustments, review, interruption, terminal confirmation and public views passed")
    browser.close()
