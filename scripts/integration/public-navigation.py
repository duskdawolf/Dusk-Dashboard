"""Run against local Next on port 3561 with the bundled public sample data.
No outbound provider requests or actual quotes are allowed.
"""
import os
import shutil
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

base = "http://127.0.0.1:3561"
screens = os.environ.get("OPS_SCREENSHOTS")
with sync_playwright() as w:
    browser = w.chromium.launch(executable_path=shutil.which("chromium"))
    p = browser.new_page(viewport={"width":390,"height":844}, has_touch=True, is_mobile=True,
                         service_workers="block", reduced_motion="reduce")
    errors, requests = [], []
    p.on("pageerror", lambda error: errors.append(str(error)))
    p.set_default_timeout(18000)
    p.route("**/*", lambda r: r.continue_() if r.request.url.startswith(base + "/") else r.abort())

    def quote(route):
        requests.append(route.request.post_data_json)
        if len(requests) == 1:
            route.fulfill(status=500, json={"error":"Please retry"})
        else:
            route.fulfill(json={"ok":True, "message":"Sample received"})

    p.route("**/api/quotes", quote)
    p.add_init_script("Object.defineProperty(navigator,'share',{value: async payload=>window.shared=payload})")

    def page(path):
        response = p.goto(base+path, wait_until="domcontentloaded", timeout=60000)
        assert response.status == 200, (path, response.status)
        p.add_style_tag(content="nextjs-portal {display:none!important}")
        expect(p.locator("main h1").first).to_be_visible()
        p.evaluate("document.fonts.ready")
        p.wait_for_timeout(400)

    def snap(label):
        p.wait_for_timeout(220)
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth"), label
        if screens:
            p.screenshot(path=str(Path(screens)/(label+".png")))

    def sweep(label):
        for width in [320,375,390,430,768,900,1024,1440]:
            p.set_viewport_size({"width":width,"height":920 if width>=900 else 844})
            nav=p.get_by_role("navigation",name="Main",exact=True)
            expect(nav).to_have_count(1)
            sizes=nav.locator("a,button").evaluate_all("items => items.map(el => [el.offsetWidth,el.offsetHeight])")
            assert all(min(size)>=44 for size in sizes), (label,width,sizes)
            snap(f"{label}-{width}")
        p.set_viewport_size({"width":390,"height":844})
        print(label, "layout and target sizes passed", flush=True)

    page("/")
    sweep("home")
    more = p.get_by_role("button", name="More", exact=True)
    dialog = p.get_by_role("dialog", name="More")
    more.focus()
    p.keyboard.press("Enter")
    expect(dialog).to_be_visible()
    snap("more")
    p.keyboard.press("Escape")
    expect(more).to_be_focused()
    more.click()
    dialog.get_by_role("link", name="Pawprint map").click()
    expect(dialog).not_to_be_visible()
    expect(p.locator("#travel-map")).to_be_in_viewport()
    p.get_by_label("Zoom into Northeast",exact=False).click()
    p.get_by_role("button", name="Anthro New England").click()
    expect(p.locator("#travel-map a[href='/deployments/anthro-new-england-2026']")).to_be_visible()
    p.get_by_role("combobox",name="Find a stop on the map").select_option("mp-2026")
    expect(p.locator("#travel-map a[href='/deployments/megaplex-2026']")).to_be_visible()
    snap("map-selection")
    more.click()
    dialog.get_by_role("link", name="Case studies").click()
    p.wait_for_url("**/deployments/past")
    expect(dialog).not_to_be_visible()
    page("/deployments/past?tag=convention")
    sweep("archive")
    p.get_by_role("link",name="Upcoming",exact=True).click()
    p.wait_for_url("**/deployments/future?tag=convention")
    p.get_by_role("link",name="Clear filter",exact=False).click()
    p.wait_for_url("**/deployments/future")
    page("/deployments/anthro-new-england-2026?private=example#top")
    sweep("edition")
    p.get_by_role("button", name="Share",exact=True).click()
    assert p.evaluate("window.shared.url") == base + "/deployments/anthro-new-england-2026"
    page("/donk-toss")
    sweep("donk")
    page("/shop")
    sweep("shop")
    page("/sticker-factory")
    sweep("factory")
    p.get_by_role("slider").fill("375")
    p.get_by_role("button",name="Holographic Laminate",exact=False).click()
    p.get_by_role("button",name="Rush Shipping",exact=False).click()
    p.get_by_role("link", name="Use this estimate", exact=False).click()
    name=p.get_by_label("Name",exact=True)
    name.fill("Demo")
    expect(more).not_to_be_visible()
    p.get_by_label("Email or Telegram").fill("demo@example.invalid")
    send=p.get_by_role("button", name="Request quote")
    send.click()
    expect(p.get_by_text("Please retry",exact=True)).to_be_visible()
    expect(name).to_have_value("Demo")
    assert requests[0]["quantity"]==375 and "holographic laminate" in requests[0]["notes"] and "rush shipping" in requests[0]["notes"]
    p.get_by_role("checkbox",name="Use my estimate",exact=False).uncheck()
    p.get_by_role("spinbutton").fill("43")
    send.click()
    expect(p.get_by_text("Sample received",exact=True)).to_be_visible()
    assert len(requests)==2 and requests[1]["quantity"]==43 and not requests[1]["notes"]
    assert not errors,errors
    print("More, map, archive, share, keyboard and stubbed quote handoff/recovery passed")
    browser.close()
