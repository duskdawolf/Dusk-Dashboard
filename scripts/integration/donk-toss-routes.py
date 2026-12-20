"""Chromium navigation and recovery checks using local synthetic HTTP responses.

Run against the full local Next build. Real authorization is tested separately
in tournaments.test.mjs. Do not set provider or hosted database credentials.
"""
import os
import re
from urllib.parse import parse_qs, urlparse
from playwright.sync_api import sync_playwright, expect

root = "http://127.0.0.1:" + str(int(os.getenv("PORT", "3000")))
project = root + "/donk-toss"
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM") or None)
    context = browser.new_context(viewport={"width": 390, "height": 844}, service_workers="block")
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))

    def exhibition(scene, actions):
        resp = context.request.post(root + "/api/donk-toss/preview", data={
            "count": 4, "scene": scene, "elapsed": 0, "size": 16, "actions": actions,
        })
        assert resp.ok, resp.status
        return resp.json()

    def toss(kind, action_id):
        return {"command": {"kind": "toss", "observation": {"kind": kind}, "confirmed": True},
                "court": 1, "elapsed": 0, "id": action_id}

    final = exhibition("final", [toss("sitting", "end")])["board"]
    live = exhibition("arena", [])
    samples = {}
    rows = []
    for i, edition in enumerate(["north", "north", "south"]):
        session = "s" + str(i)
        date = f"202{7 if i < 2 else 6}-01-1{i+1}T14:00:00Z"
        row = dict(id=session, edition=edition, linkId=edition+"-link", editionId=edition+"-id",
                   start=date, end=date, room="A", title="Open "+str(i), status="completed", signed=True)
        rows.append(row)
        samples[session] = dict(final, sessionId=session, finalized=True, **{
            k: row[k] for k in ("title", "edition", "linkId", "editionId")
        })
    blocked = False
    attempts = []
    state = live
    venue = live["board"]

    def route(r):
        global state
        path = urlparse(r.request.url)
        sid = parse_qs(path.query).get("sessionId", [""])[0]
        if path.path.endswith("/directory"):
            r.fulfill(json=[] if blocked else rows)
        elif blocked:
            r.fulfill(status=404, json={"error": "Tournament unavailable."})
        elif path.path.endswith("/live"):
            r.fulfill(json=samples[sid])
        elif path.path.endswith("/venue"):
            r.fulfill(json=venue)
        elif path.path.endswith("/court"):
            if r.request.method == "GET":
                r.fulfill(json=state["remotes"][0])
            else:
                attempts.append(r.request.post_data_json)
                if len(attempts) == 1:
                    r.abort()
                else:
                    state = exhibition("arena", [toss("miss", attempts[-1]["id"])])
                    r.fulfill(json=state["last"])
        else:
            r.fulfill(status=404, json={})

    context.route("**/api/**", route)
    find = page.locator
    page.goto(project)
    expect(find(".dt-archive-card")).to_have_count(2)
    assert find(".dt-archive-card h3").all_text_contents()[1:3] == ["Open 1", "Open 0"]
    for row in rows:
        link, edition = row["linkId"], row["editionId"]
        find(f'.dt-archive a[href="/donk-toss/deployments/{link}"]').first.click()
        find(f'a[href="/donk-toss/live/{row["id"]}"]').click()
        expect(find(".dt-title h1")).to_have_text(row["title"])
        expect(find(".dt-medal")).to_contain_text(final["champion"])
        expect(find(".dt-medal")).to_contain_text(final["runnerUp"])
        find(".dt-center nav button").nth(1).click()
        find(".dt-tree section:last-child button").click()
        expect(page).to_have_url(re.compile("match=m1$"))
        page.reload()
        expect(find(".dt-match-title")).to_contain_text("#1")
        expect(find(".dt-feed")).to_contain_text("wins by sitting")
        find(".dt-spectator a").click()
        find(f'.dt-archive a[href="/donk-toss/editions/{edition}"]').click()
        expect(find(".dt-archive-card")).to_have_count(1)
        expect(find(f'.dt-archive-hero a[href="/donk-toss/deployments/{link}"]')).to_be_visible()
        find('.dt-archive a[href="/donk-toss"]').first.click()
    print("Passed archive, three historical sessions across two editions, deep links and return paths", flush=True)
    page.goto(project + "/live/s1")
    expect(find(".dt-medal")).to_be_visible()
    blocked = True
    expect(find(".dt-wait")).to_contain_text("Access unavailable", timeout=7500)
    expect(find(".dt-center")).to_have_count(0)
    page.goto(project + "/deployments/north-link")
    expect(find(".dt-archive")).to_contain_text("No published")
    page.goto(project + "/editions/north-id")
    expect(find(".dt-archive")).to_contain_text("No published")
    blocked = False
    page.set_viewport_size({"width": 1280, "height": 720})
    page.goto(project + "/arena?sessionId=synthetic")
    expect(find(".dt-tile")).to_have_count(4)
    score = find(".dt-side > strong").all_text_contents()
    context.set_offline(True)
    expect(find(".dt-tile.stale")).to_have_count(4)
    assert score == find(".dt-side > strong").all_text_contents()
    venue = exhibition("arena", [toss("immaculate", "pending")])["board"]
    context.set_offline(False)
    expect(find(".farewell .dt-line")).to_contain_text("Farewell")
    expect(find(".dt-burst")).to_have_count(0)
    blocked = True
    expect(find(".dt-wait")).to_contain_text("Access unavailable")
    expect(find(".dt-tile")).to_have_count(0)
    print("Passed access withdrawal, stale projection and reconnect during Farewell", flush=True)
    blocked = False
    page.set_viewport_size({"width": 390, "height": 844})
    page.goto(project + "/referee?sessionId=synthetic&court=1")
    page.get_by_role("button", name=re.compile("^miss$", re.I)).dblclick()
    expect(find(".dt-confirm")).to_contain_text("Unconfirmed")
    page.reload()
    page.get_by_text("Retry same action").click()
    expect(find(".dt-turn")).to_contain_text("Second throw")
    assert len(attempts) == 2 and attempts[0] == attempts[1]
    assert not page.evaluate('sessionStorage.getItem("donk-pending/synthetic/1")')
    blocked = True
    expect(find(".dt-wait")).to_contain_text("Access unavailable")
    expect(find(".dt-pad")).to_have_count(0)
    assert not errors, errors
    print("Passed lost acknowledgement, double tap, reload, retry by original ID and revoked controls")
    browser.close()
