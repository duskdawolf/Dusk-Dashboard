"""Exercise the actual app, Auth, PostgREST, RLS and SQL over loopback.
No browser request interception or synthetic API responses.
"""

import argparse
import json
import os
import re
import shutil
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import parse_qs, urlparse
from uuid import uuid4

from donk_stack import ANON, APP, application, request, stack
from playwright.sync_api import expect, sync_playwright


def button(page, text):
    return page.get_by_role("button", name=re.compile("^" + re.escape(text), re.IGNORECASE)).first


def run(sql, users, protected):
    checks = sql(Path(__file__).with_name("donk-toss-staging-check.sql").read_text()).splitlines()
    failed = [row for row in checks if not row.endswith("|t")]
    assert len(checks) == 32 and not failed, (len(checks), failed)
    print("32 role and schema checks passed in the local fixture")
    ane = sql("select id from convention_editions where name like 'Anthro%' limit 1")
    other = sql("select id from convention_editions where name like 'Test%' and edition_year=2027 limit 1")
    assert ane and other and ane != other
    old = "select md5(jsonb_agg(to_jsonb(q) order by id)::text) from "

    def personal():
        return sql(old + "events q;" + old + "con_preps q;")

    # Bind the seeded operator's events to the actual disposable Auth user.
    # A null legacy prep owner no longer grants access to someone else's event.
    sql(f"update events set owner_user_id='{users[0]['id']}' where owner_user_id='00000000-0000-4000-8000-000000000001'")
    before = personal()
    sql(
        "update convention_editions set verification_status='official',verified_at=now(),website_url='https://example.invalid' where id='"
        + other
        + "'"
    )
    series = sql("select series_id from convention_editions where id='" + ane + "'")
    source = "https://www.anthronewengland.com/"
    sql(f"update convention_series set official_url='{source}' where id='{series}'")
    assert not sql("select id from projects where slug='donk-toss'")
    errors = []
    with sync_playwright() as pw:
        browser = pw.chromium.launch(
            executable_path=os.getenv("CHROMIUM") or shutil.which("chromium"),
            args=["--disable-background-timer-throttling", "--disable-renderer-backgrounding"],
        )

        def page(user=None, mobile=False):
            p = browser.new_page(
                service_workers="block",
                viewport={"width": 390, "height": 844} if mobile else {"width": 1280, "height": 720},
            )
            p.set_default_timeout(11000)
            p.on("pageerror", lambda e: errors.append(str(e)[:150]))
            p.on(
                "dialog",
                lambda dialog: dialog.accept("Paper A") if dialog.type == "prompt" else dialog.accept(),
            )
            if user is not None:
                p.goto(APP + "/login" + ("?next=/donk-toss/referee" if mobile else ""))
                expect(p.locator("input[type=email]")).to_be_visible()
                p.locator("input[type=email]").fill(users[user]["email"])
                p.locator("input[type=password]").fill(users[user]["password"])
                with p.expect_response(lambda r: "/auth/v1/token" in r.url) as auth:
                    button(p, "Sign in").click()
                assert auth.value.status == 200
                p.wait_for_function("document.cookie.includes('auth-token')")
                if mobile:
                    p.wait_for_url(APP + "/donk-toss/referee")
            return p

        admin = page(0)
        public = page()
        endpoint = "/api/admin/donk-toss"
        projects = "/api/admin/projects"

        def api(path, p=admin, body=None, status=200):
            args = {"data": body} if body is not None else {}
            res = (p.request.post if body is not None else p.request.get)(APP + path, **args)
            assert res.status == status, (
                path,
                res.status,
                res.text()[:120] if res.status >= 400 else "unexpected success",
            )
            return res.json()

        def press(control):
            with admin.expect_response(
                lambda r: r.request.method == "POST" and ("donk-toss" in r.url or r.url.endswith(projects))
            ) as result:
                control.click()
            r = result.value
            assert r.status == 200, (urlparse(r.url).path, r.status, r.text()[:120])
            expect(admin.locator("main > fieldset, main fieldset").first).to_be_enabled()
            expect(admin.locator("p[role=alert]")).to_have_count(0)
            return r.json()

        def setup(edition, name, count, courts, audience="all", save_draft=False):
            admin.goto(APP + "/dashboard/donk-toss")
            print("Opening", name, flush=True)
            expect(admin.locator("select[name=edition] option[value='" + edition + "']")).to_have_count(1)
            if not admin.locator("select[name=edition]").is_visible():
                admin.get_by_text("Choose another edition", exact=True).click()
            admin.locator("select[name=edition]").select_option(edition)
            button(admin, "Open or activate").click()
            button(admin, "New Tournament Deployment").click()
            link = parse_qs(urlparse(admin.url).query)["linkId"][0]
            day = "2027-01-15" if edition == ane else "2027-02-01"
            if save_draft:
                admin.set_viewport_size({"width": 390, "height": 844})
                admin.locator("input[name=title]").fill(name)
                save = button(admin, "Save draft")
                expect(button(admin, "Preview bracket")).to_be_disabled()
                press(save)
                expect(admin.get_by_text("Draft saved privately")).to_be_visible()
                draft_id = parse_qs(urlparse(admin.url).query)["sessionId"][0]
                query = endpoint + "?sessionId=" + draft_id
                saved = api(query)
                assert saved["session"]["visibility"] == "private" and saved["session"]["submission"] == "draft"
                assert not saved["matches"] and not saved["courts"] and not saved["players"]
                state = saved["tournament"]
                assert not state["broadcast"] and not state["draw_id"] and "token" not in state["preview"]
                original = {"sessionId": draft_id, "seq": 0, "command": dict(state["preview"], link=link)}
                assert api(endpoint, body=original)["seq"] == state["seq"]
                api(endpoint, public, original, status=404)
                api(endpoint, body=dict(original, seq=state["seq"],
                    command={"kind": "initialize", "token": str(uuid4())}), status=409)
                api("/api/donk-toss/live?sessionId=" + draft_id, public, status=404)
                assert draft_id not in json.dumps(api("/api/donk-toss/directory", public))
                admin.goto(APP + "/dashboard/donk-toss?linkId=" + link)
                button(admin, name + " · Private draft").click()
                expect(admin.locator("input[name=title]")).to_have_value(name)
                expect(admin.locator("input[name=start]")).to_have_value("")
                assert len([x for x in api(endpoint + "?linkId=" + link) if x["id"] == draft_id]) == 1
            for k, v in {
                "title": name,
                "room": "Rehearsal",
                "start": day + "T17:00",
                "end": day + "T19:00",
                "courts": str(courts),
            }.items():
                admin.locator("input[name=" + k + "]").fill(v)
            for k, v in {"audience": audience, "seeding": "manual"}.items():
                admin.locator("select[name=" + k + "]").select_option(v)
            admin.locator("textarea").fill("\n".join(f"{name} P{i}" for i in range(1, count + 1)))
            if save_draft:
                # Blurring the textarea must not move navigation over the tap.
                expect(admin.locator(".ops-tabs")).to_be_visible()
            button(admin, "Add players").click()
            expect(admin.get_by_label("Checked in", exact=True)).to_have_count(count)
            if save_draft:
                admin.get_by_label("Checked in", exact=True).first.check()
                admin.get_by_label("Alias consent", exact=True).last.check()
                admin.locator("textarea").fill("Pending player")
                press(save)
                api(endpoint, body=dict(original, seq=state["seq"]), status=409)
                admin.reload()
                expect(admin.locator("textarea")).to_have_value("Pending player")
                expect(admin.locator("input[name=start]")).to_have_value(day + "T17:00")
                expect(admin.locator("select[name=audience]")).to_have_value(audience)
                expect(admin.locator("select[name=seeding]")).to_have_value("manual")
                expect(admin.get_by_label("Checked in", exact=True).first).to_be_checked()
                expect(admin.get_by_label("Checked in", exact=True).last).not_to_be_checked()
                expect(admin.get_by_label("Alias consent", exact=True).last).to_be_checked()
                admin.locator("textarea").fill("")
                admin.set_viewport_size({"width": 1280, "height": 720})
            for box in (
                admin.get_by_label("Checked in", exact=True).all()
                + admin.get_by_label("Alias consent", exact=True).all()[1:]
            ):
                box.check()
            press(button(admin, "Preview bracket"))
            expect(button(admin, "Initialize Tournament")).to_be_visible()
            sid = parse_qs(urlparse(admin.url).query)["sessionId"][0]
            admin.reload()
            press(button(admin, "Initialize Tournament"))
            snapshot = api(endpoint + "?sessionId=" + sid)
            if save_draft:
                assert sid == draft_id
                expect(button(admin, "Save draft")).to_have_count(0)
                api(endpoint, body=dict(original, seq=snapshot["tournament"]["seq"]), status=409)
                print("Private mobile draft, retry, reload, stale edits and initialized draw protection passed")
            assert not snapshot["tournament"]["broadcast"] and snapshot["session"]["visibility"] == "private"
            assert len(snapshot["players"]) == count and all(not m["setup"] for m in snapshot["matches"])
            assert snapshot["editionId"] == edition and snapshot["session"]["project_deployment_id"] == link
            assert api("/api/donk-toss/live?sessionId=" + sid, public, status=404) == {
                "error": "Tournament unavailable."
            }
            return link, sid

        def assign(i, ref):
            field = admin.get_by_label("Referee for court " + str(i))
            if not field.is_visible():
                admin.get_by_text("Manage referee · Court " + str(i), exact=True).click()
            field.fill(users[ref]["id"])
            press(field.locator("..").locator("button").first)

        def wave(n):
            press(button(admin, "Assign ready matches"))
            for _ in range(n):
                press(button(admin, "Start ·"))

        def display(mode):
            admin.locator("select[name=mode]").select_option(mode)
            press(button(admin, "Apply mode"))

        assert not api(projects)["projects"]
        admin.goto(APP + "/dashboard")
        menu = admin.locator("main nav")
        control = menu.get_by_role("link", name="Donk Toss", exact=True)
        expect(control).to_have_attribute("href", "/dashboard/donk-toss")
        control.click()
        expect(control).to_have_attribute("aria-current", "page")
        create = button(admin, "Create private Furry Donk Toss project")
        expect(create).to_be_visible()
        assert sql("select count(*) from projects") == "0"
        project = press(create)["id"]
        expect(create).to_have_count(0)
        assert sql("select id from projects where slug='donk-toss' and not published") == project
        assert sql("select count(*) from sessions") == sql("select count(*) from project_deployments") == "0"
        assert sql("select count(*) from toss.tournaments") == "0"
        admin.reload()
        expect(button(admin, "Open or activate")).to_be_visible()
        assert api(endpoint)["project"]["id"] == project
        expect(create).to_have_count(0)
        print("Explicit private project creation and recovery without automatic activation passed")
        # Only this isolated test fixture opts in to the public spectator exercises.
        if not protected:
            sql("update projects set published=true where slug='donk-toss'")
        # Local official-source fixture only. No ingest or external fetch.
        facts = {
            "edition_key": "catalog:10000000-0000-4000-8000-000000000010",
            "edition_year": 2027,
            "name": "Anthro New England 2027",
            "website_url": source,
            "theme": "Sleepytime",
            "location": "Boston, MA",
            "timezone": "America/New_York",
            "date_precision": "date_only",
            "status": "scheduled",
            "start_at": "2027-01-14T00:00:00-05:00",
            "end_at": "2027-01-17T00:00:00-05:00",
            "sources": [
                {"field_name": f, "url": source} for f in ("theme", "location", "start_at", "end_at")
            ],
        }
        review = {
            "action": "edition",
            "seriesId": series,
            "sourceUrl": source,
            "confirmedOfficial": True,
            "facts": facts,
        }
        directory = "/api/admin/convention-directory"
        api(directory, body=dict(review, sourceUrl="https://example.com/"), status=400)
        for _ in range(2):
            assert api(directory, body=review)["id"] == ane
        anon = {"apikey": ANON, "Authorization": "Bearer " + ANON}
        status, data, _ = request(
            3572, "GET", "/rest/v1/public_convention_editions?id=eq." + ane, headers=anon
        )
        assert status == 200 and [x["id"] for x in json.loads(data)] == [ane]
        for table in ["sessions", "session_referees", "project_deployments"]:
            code, data, _ = request(3572, "GET", "/rest/v1/" + table + "?select=*", headers=anon)
            assert code in (401, 403, 404)
        assert request(
            3572,
            "POST",
            "/rest/v1/rpc/donk_directory",
            "{}",
            dict(anon, **{"Content-Type": "application/json"}),
        )[0] in (401, 403, 404)
        assert personal() == before
        print("R1 local directory source rejection, idempotent approval and anonymous grants passed")
        admin.goto(APP + "/dashboard")
        expect(admin.get_by_role("link", name="New Tournament Deployment · Donk Toss")).to_have_count(0)
        shortcut = admin.get_by_role("link", name="Set Up Donk Toss", exact=True)
        expect(shortcut).to_have_count(0)
        admin.set_viewport_size({"width": 390, "height": 844})
        menu.get_by_role("link", name="Deployment Ops", exact=True).click()
        picker = admin.locator("header select").first
        prep_ids = {}
        for edition in (ane, other):
            prep = sql(
                "select c.id from con_preps c join events e on c.event_id=e.id "
                f"where e.convention_edition_id='{edition}' limit 1"
            )
            prep_ids[edition] = prep
            picker.select_option(prep)
            expect(shortcut).to_have_attribute("href", "/dashboard/donk-toss?editionId=" + edition)
        box = shortcut.bounding_box()
        assert box and 0 <= box["x"] and box["x"] + box["width"] <= 390
        shortcut.click()
        expect(admin.locator("select[name=edition]")).to_have_value(other)
        admin.goto(APP + "/dashboard/donk-toss?editionId=" + str(uuid4()))
        expect(button(admin, "Open or activate")).to_be_visible()
        assert api(endpoint)["project"]["id"] == project
        expect(admin.locator("select[name=edition]")).to_have_value("")
        assert sql("select count(*) from sessions") == sql("select count(*) from project_deployments") == "0"
        admin.set_viewport_size({"width": 1280, "height": 720})
        print("Deployment Ops shortcut followed the selected edition without activation")

        def check_edition_actions(link):
            ops = page(0, mobile=False)
            ops.set_viewport_size({"width": 390, "height": 844})
            ops.goto(APP + "/dashboard/con-prep?prep=" + prep_ids[ane])
            manage_link = ops.get_by_role("link", name="Manage Donk Toss", exact=True)
            setup_link = ops.get_by_role("link", name="Set Up Donk Toss", exact=True)
            expected = "/dashboard/donk-toss?linkId=" + link
            expect(manage_link).to_have_attribute("href", expected)
            expect(setup_link).to_have_count(0)
            direct = expected + "&sessionId=" + sid
            shortcut = ops.locator(f'a[href="{direct}"]')
            expect(shortcut).to_contain_text("5:00 PM EST")
            assert ops.evaluate("document.documentElement.scrollWidth <= innerWidth")
            shortcut.click()
            expect(ops).to_have_url(APP + direct)
            expect(button(ops, "Assign me · Court 1")).to_be_visible()
            ops.goto(APP + "/dashboard/donk-toss")
            expect(shortcut).to_have_count(1)
            ops.goto(APP + "/dashboard/con-prep?prep=" + prep_ids[ane])
            ops.locator("header select").first.select_option(prep_ids[other])
            expect(setup_link).to_have_attribute("href", "/dashboard/donk-toss?editionId=" + other)
            expect(manage_link).to_have_count(0)
            ops.locator("header select").first.select_option(prep_ids[ane])
            manage_link.click()
            expect(ops).to_have_url(APP + expected)
            expect(button(ops, "New Tournament Deployment")).to_be_visible()
            assert sql("select count(*) from project_deployments") == "1"
            assert sql("select count(*) from sessions") == "1"
            api(endpoint + "?editionId=" + ane, public, status=404)
            ops.close()
            print("ANE alone has management access, the other edition stays inactive")

        if protected:
            assert not api(endpoint)["publicEnabled"]
            link, sid = setup(ane, "Private", 2, 1, "restricted", save_draft=True)
            check_edition_actions(link)
            press(button(admin, "Assign me · Court 1"))
            expect(admin.get_by_role("link", name="Open remote · Court 1")).to_have_attribute(
                "href", "/donk-toss/referee?sessionId=" + sid + "&court=1")
            assert api(endpoint + "?sessionId=" + sid)["courts"][0]["referee"] == users[0]["id"]
            assign(1, 2)
            wave(1)
            display("championship")
            snapshot = api(endpoint + "?sessionId=" + sid)
            api(
                endpoint,
                body={
                    "sessionId": sid,
                    "seq": snapshot["tournament"]["seq"],
                    "command": {"kind": "broadcast", "enabled": True},
                },
                status=403,
            )
            venue = page(0)
            venue.goto(APP + "/donk-toss/arena?sessionId=" + sid)
            expect(venue.locator(".dt-tile")).to_have_count(1)
            ref = page(2, True)
            ref.locator(f'.dt-remote a[href*="sessionId={sid}&court=1"]').click()
            button(ref, "Sitting Donk").click()
            button(ref, "Confirm result").click()
            expect(ref.locator(".dt-turn")).to_contain_text("wins")
            expect(venue.locator(".champion")).to_be_visible(timeout=8000)
            assert api("/api/donk-toss/directory", public) == []
            assert public.request.post(APP + "/api/donk-toss/preview", data={}).status == 404
            api("/api/donk-toss/venue?sessionId=" + sid, public, status=404)
            for suffix in ["", "&court=1&after=0", "&matchId=" + snapshot["matches"][0]["id"]]:
                api("/api/donk-toss/live?sessionId=" + sid + suffix, public, status=404)
            assert sql("select count(*) from public_project_sessions") == "0"
            assert sql("select count(*) from toss.actions where kind='score'") == "1"
            assert not errors and personal() == before
            print("Closed release: private admin, mobile scoring, venue access and anonymous denials passed")
            browser.close()
            return
        link, sid = setup(ane, "Open", 8, 4)
        check_edition_actions(link)
        if not button(admin, "Publish edition link").is_visible():
            admin.locator("summary").filter(has_text="Edition visibility").click()
        press(button(admin, "Publish edition link"))
        assert api(projects + "?linkId=" + link)["links"][0]["visibility"] == "public"
        press(button(admin, "Publish schedule"))
        press(button(admin, "Authorize provisional coverage"))
        for i in range(1, 5):
            assign(i, i + 1)
        wave(4)
        display("auto")
        print("Four live courts", flush=True)
        editor = page(1)
        scoped = "/api/donk-toss/venue?sessionId=" + sid
        api(scoped, editor, status=404)
        api(projects, body={"action": "assignOperator", "linkId": link, "operatorId": users[1]["id"]})
        assert api(scoped, editor)["sessionId"] == sid
        assert api(endpoint, editor)["active"][0]["sessions"][0]["id"] == sid
        assert not api(endpoint + "?sessionId=" + sid, editor)["canAssign"]
        api(
            projects,
            editor,
            body={"action": "setVisibility", "linkId": link, "visibility": "private"},
            status=403,
        )
        api(projects, body={"action": "assignOperator", "linkId": link, "operatorId": None})
        api(scoped, editor, status=404)
        assert not api(endpoint, editor)["active"]
        editor.close()
        print("Editor scoped venue read, blocked link mutation and grant withdrawal passed")

        venue = page(0)

        def cast(session, n):
            venue.goto(APP + "/donk-toss/arena?sessionId=" + session)
            expect(venue.locator(".dt-tile")).to_have_count(n)
            assert venue.locator(".dt-tile").evaluate_all("els=>els.map(e=>e.dataset.court)") == [
                str(i + 1) for i in range(n)
            ]

        cast(sid, 4)
        public.goto(APP + "/donk-toss/live/" + sid)
        expect(public.locator(".dt-live-card")).to_have_count(4)
        press(button(admin, "Hide edition link"))
        api("/api/donk-toss/live?sessionId=" + sid, public, status=404)
        expect(public.locator(".dt-wait")).to_contain_text("Access unavailable", timeout=8000)
        expect(venue.locator(".dt-tile")).to_have_count(4)
        if not button(admin, "Publish edition link").is_visible():
            admin.locator("summary").filter(has_text="Edition visibility").click()
        press(button(admin, "Publish edition link"))
        expect(public.locator(".dt-live-card")).to_have_count(4, timeout=8500)
        refs = [page(i, True) for i in range(2, 7)]

        def pair(p, session, court):
            p.goto(APP + "/donk-toss/referee")
            p.locator(f'.dt-remote a[href*="sessionId={session}&court={court}"]').click()
            expect(button(p, "Miss")).to_be_enabled()

        for i in range(4):
            pair(refs[i], sid, i + 1)

        def click(p, label):
            button(p, label).click()

        def point(p, label):
            with p.expect_response(
                lambda r: r.request.method == "POST" and r.url.endswith("/donk-toss/court")
            ) as ack:
                click(p, label)
            assert ack.value.status == 200, (label, ack.value.status, ack.value.text()[:120])
            return ack.value.json()

        def sitting(p):
            click(p, "Sitting Donk")
            point(p, "Confirm result")
            expect(p.locator(".dt-turn")).to_contain_text("wins")

        court = "/api/donk-toss/court"

        def remote(i, p):
            return api(court + "?sessionId=" + sid + "&court=" + str(i), p)

        def payload(snapshot, ident):
            return {
                "sessionId": sid,
                "court": snapshot["court"],
                "assignment": snapshot["assignment"],
                "id": ident,
                "matchId": snapshot["game"]["id"],
                "expectedRevision": snapshot["game"]["revision"],
                "rulesHash": snapshot["rules"]["hash"],
                "rulesVersion": snapshot["rules"]["version"],
                "command": {"kind": "toss", "observation": {"kind": "miss"}},
            }

        # Simultaneous independent requests through the actual Next handler.
        # Each worker gets the cookie for its own signed-in browser, never a service key.
        def post(pair):
            cookie, body = pair
            code, data, _ = request(
                3571,
                "POST",
                court,
                json.dumps(body),
                {"Cookie": cookie, "Content-Type": "application/json"},
            )
            return code, json.loads(data)

        cookies = ["; ".join(c["name"] + "=" + c["value"] for c in p.context.cookies(APP)) for p in refs]
        frames = [remote(i + 1, p) for i, p in enumerate(refs[:4])]
        started = time.monotonic()
        with ThreadPoolExecutor(max_workers=8) as pool:
            for rev in range(8):
                common = str(uuid4())
                burst = [
                    (cookies[i], {**payload(s, common), "expectedRevision": rev})
                    for i, s in enumerate(frames)
                ]
                if rev in (0, 4):
                    for _, body in burst:
                        body["command"] = {"kind": "toss", "observation": {"kind": "feet"}}
                results = list(pool.map(post, burst + burst))
                for i in range(4):
                    pair_results = results[i::4]
                    assert all(
                        status == 200 and resp["state"]["revision"] == rev + 1
                        for status, resp in pair_results
                    ), (rev, i, [r[0] for r in pair_results])
                    assert sorted(resp["duplicate"] for _, resp in pair_results) == [False, True]
                    assert pair_results[0][1]["seq"] == pair_results[1][1]["seq"]
            challenge = [
                (cookies[0], dict(burst[0][1], expectedRevision=8, id=str(uuid4()))) for _ in range(2)
            ]
            assert sorted(status for status, _ in pool.map(post, challenge)) == [200, 409]
        print(
            "Four courts, 64 posts, 32 effects, 32 duplicate receipts, one contested revision",
            round(time.monotonic() - started, 2),
            "s",
        )
        assert [remote(i + 1, p)["game"]["revision"] for i, p in enumerate(refs[:4])] == [9, 8, 8, 8]
        live = "/api/donk-toss/live?sessionId=" + sid
        view = api(live, public)
        plays = view["feed"]["items"]
        assert len(plays) == 37 and len({p["seq"] for p in plays}) == 37
        assert all(m["score"] == {"A": 4, "B": 0} for m in view["matches"] if m["court"])
        assert "Open P1" not in json.dumps(view)
        for p, sel in [(venue, ".dt-side.A > strong"), (public, ".dt-live-card .A strong")]:
            expect(p.locator(sel)).to_have_text(["4"] * 4, timeout=8500)
        # Change one eligibility input at a time in disposable fixture data.
        # Leave the broadcast bit, signed-in projector and previously open tab intact.
        game_id = next(m["id"] for m in view["matches"] if str(m["court"]) == "1")
        for table, key, field, denied, allowed in [
            ("sessions", sid, "audience", "restricted", "all"),
            ("sessions", sid, "visibility", "private", "public"),
            ("projects", project, "published", "false", "true"),
        ]:
            sql(f"update {table} set {field}='{denied}' where id='{key}'")
            assert api(endpoint + "?sessionId=" + sid)["tournament"]["broadcast"]
            board = api(scoped, venue)
            assert [(m["id"], m["score"]) for m in board["matches"]] == [
                (m["id"], m["score"]) for m in view["matches"]
            ]
            for suffix in ["", "&matchId=" + game_id, "&court=1&after=0", "&before=999"]:
                assert api(live + suffix, public, status=404) == {"error": "Tournament unavailable."}
            assert sid not in {r["id"] for r in api("/api/donk-toss/directory", public)}
            expect(public.locator(".dt-wait")).to_contain_text("Access unavailable", timeout=8500)
            expect(public.locator(".dt-center")).to_have_count(0)
            expect(venue.locator(".dt-side.A > strong")).to_have_text(["4"] * 4)
            sql(f"update {table} set {field}='{allowed}' where id='{key}'")
            expect(public.locator(".dt-live-card .A strong")).to_have_text(["4"] * 4, timeout=8500)
        print("Independent audience, schedule and parent withdrawal cleared the open feed")
        assert (
            post((cookies[0], dict(burst[0][1], command={"kind": "toss", "observation": {"kind": "snout"}})))[
                0
            ]
            == 409
        )
        api(court + "?sessionId=" + sid + "&court=2", refs[0], status=404)
        expect(refs[0].locator(".dt-remote-title")).to_contain_text("Rev 9")
        click(refs[0], "Undo")
        refs[0].locator(".dt-confirm input").fill("Spotter review")
        point(refs[0], "Confirm undo")
        assert api(live, public)["feed"]["items"][-1]["corrects"] == plays[-1]["seq"]
        expect(button(refs[0], "Miss")).to_be_enabled()
        point(refs[0], "Immaculate")
        expect(venue.locator('[data-court="1"]')).to_have_class(re.compile("farewell"), timeout=8000)
        for p in [venue, refs[0]]:
            p.context.set_offline(True)
        expect(venue.locator(".dt-tile.stale")).to_have_count(4)
        expect(button(refs[0], "Miss")).to_be_disabled()
        for p in [venue, refs[0]]:
            p.context.set_offline(False)
        expect(button(refs[0], "Leaner defense")).to_be_enabled()
        expect(venue.locator(".dt-tile.stale")).to_have_count(0)
        expect(venue.locator(".dt-burst")).to_have_count(0)
        point(refs[0], "Leaner defense")
        expect(refs[0].locator(".dt-feedback")).to_contain_text("Score restored")
        old_request = payload(remote(4, refs[3]), str(uuid4()))
        assign(4, 6)
        assert post((cookies[3], old_request))[0] == 404
        expect(refs[3].locator(".dt-wait")).to_contain_text("Access unavailable", timeout=7500)
        pair(refs[4], sid, 4)
        print("Undo, Farewell interruption, defense, stale authority and replacement passed")
        for i in [0, 1, 2, 4]:
            sitting(refs[i])

        def refresh():
            press_refresh = button(admin, "Refresh")
            with admin.expect_response(
                lambda r: r.url.endswith("sessionId=" + sid) and "admin/donk-toss" in r.url
            ):
                press_refresh.click()
            expect(press_refresh).to_be_enabled()

        def adjudicate(slot, decision=None):
            panel = admin.locator(f'details[aria-label="Match review {slot}"]')
            if decision:
                panel.get_by_label("Supervisor decision").select_option(decision)
            else:
                panel.locator("summary").click()
            panel.locator("textarea").fill("PRIVATE umpire evidence")
            button(panel, "Preview impact").click()
            expect(panel.locator("li").last).to_contain_text("#1 ")
            press(button(panel, "Confirm decision" if decision else "Confirm review hold"))

        refresh()
        wave(2)
        # Slot 3 is assigned first. Disputing its feeder pauses only Court 1.
        adjudicate(6)
        expect(refs[0].locator(".dt-feedback")).to_contain_text("Under review", timeout=8000)
        expect(venue.locator('[data-court="1"]')).to_contain_text("Under review", timeout=8000)
        expect(public.locator(".dt-status").first).to_contain_text("under review", timeout=9000)
        expect(button(refs[1], "Miss")).to_be_enabled()
        for path, reader in [
            (live, public),
            (scoped, venue),
            (court + "?sessionId=" + sid + "&court=1", refs[0]),
        ]:
            assert "PRIVATE umpire evidence" not in json.dumps(api(path, reader))
        admin.reload()
        adjudicate(6, "uphold")
        click(refs[0], "Resume")
        refs[0].locator(".dt-confirm input").fill("Review settled")
        point(refs[0], "Confirm resume")
        print("Supervised hold, anonymous and venue safety, operator recovery and explicit resume passed")
        for i in range(2):
            expect(button(refs[i], "Miss")).to_be_enabled(timeout=7000)
            sitting(refs[i])
        refresh()
        wave(1)
        display("championship")
        expect(venue.locator(".dt-final .dt-tile")).to_have_count(1, timeout=6500)
        sitting(refs[0])
        expect(venue.locator(".champion")).to_be_visible(timeout=6500)
        refresh()
        # Supersede the already completed final after explicitly reviewing a semifinal.
        adjudicate(2)
        adjudicate(2, "correct")
        assert not api(live, public)["champion"]
        wave(1)
        adjudicate(1)
        adjudicate(1, "replay")
        wave(1)
        display("championship")
        # The same slot can show an enabled revision-zero screen for an older
        # attempt until the next poll. Confirm the new attempt and live lease.
        expect(refs[0].locator(".dt-remote-title")).to_contain_text("Attempt 3", timeout=8000)
        expect(button(refs[0], "Miss")).to_be_enabled(timeout=8000)
        sitting(refs[0])
        refresh()
        print("Confirmed correction, downstream replay and second final passed")
        press(button(admin, "Sign reviewed bracket"))
        api(live, public, status=404)
        press(button(admin, "Release signed results"))
        history = api(live, public)
        assert history["finalized"] and history["champion"] and history["runnerUp"]
        assert all(m["winner"] for m in history["matches"])
        expect(public.locator(".dt-medal")).to_contain_text(history["champion"], timeout=8500)
        print("Complete seven-match bracket signed and rereleased")

        first = sid
        first_matches = history["matches"]
        finished = {sid}
        # Run another bracket in the same edition. An odd-sized field must
        # advance a real bye. Rehearse a supervised paper entry on its first game.
        other_link, sid = setup(ane, "Encore", 3, 1, save_draft=True)
        assert link == other_link and sid != first
        press(button(admin, "Publish schedule"))
        press(button(admin, "Authorize provisional coverage"))
        assign(1, 2)
        wave(1)
        display("auto")
        cast(sid, 1)
        pair(refs[0], sid, 1)
        stale = payload(remote(1, refs[0]), str(uuid4()))
        press(button(admin, "Freeze for paper review"))
        expect(button(refs[0], "Miss")).to_be_disabled(timeout=7500)
        expect(venue.locator(".dt-tile.stale")).to_have_count(1, timeout=7000)
        press(button(admin, "Authorize supervised entry"))
        refs[0].get_by_label("Supervised entry", exact=False).fill("Sheet A / 1")
        point(refs[0], "Miss")
        refresh()
        expect(refs[0].get_by_label("Supervised entry", exact=False)).to_have_value("")
        press(button(admin, "Verify replay and restore"))
        expect(refs[0].get_by_label("Supervised entry", exact=False)).to_have_count(0, timeout=7500)
        assert post((cookies[0], stale))[0] in (404, 409)
        expect(button(refs[0], "Miss")).to_be_enabled(timeout=7000)
        sitting(refs[0])
        refresh()
        wave(1)
        display("championship")
        expect(button(refs[0], "Miss")).to_be_enabled(timeout=7000)
        sitting(refs[0])
        refresh()
        press(button(admin, "Sign reviewed bracket"))
        press(button(admin, "Release signed results"))
        second = api("/api/donk-toss/live?sessionId=" + sid, public)
        assert second["finalized"] and any(m["method"] == "bye" for m in second["matches"])
        assert "Sheet A" not in json.dumps(second)
        finished.add(sid)
        print("Second independent signed bracket, bye and supervised paper hold passed")

        restricted_link, sid = setup(ane, "Night", 2, 1, "restricted")
        assert link == restricted_link and sid not in finished
        expect(button(admin, "Publish schedule")).to_be_disabled()
        expect(button(admin, "Authorize provisional coverage")).to_be_disabled()
        assign(1, 3)
        wave(1)
        display("championship")
        cast(sid, 1)
        pair(refs[1], sid, 1)
        click(refs[1], "Feet down")
        point(refs[1], "Confirm throw")
        expect(refs[1].locator(".dt-turn")).to_contain_text("Second throw")
        point(refs[1], "Miss")
        expect(venue.locator(".dt-side.A > strong")).to_have_text("2", timeout=8000)
        projection = api("/api/donk-toss/venue?sessionId=" + sid, venue)
        final = projection["matches"][0]
        assert final["score"] == {"A": 2, "B": 0} and projection["feed"]["items"][-1]["net"]["points"] == 2
        assert "Night P1" not in json.dumps(projection)
        private_path = "/api/donk-toss/live?sessionId=" + sid
        for suffix in ["", "&matchId=" + final["id"], "&court=1&after=0", "&before=999"]:
            assert api(private_path + suffix, public, status=404) == {"error": "Tournament unavailable."}
        for outsider in [public, refs[1]]:
            api("/api/donk-toss/venue?sessionId=" + sid, outsider, status=404)
        public.goto(APP + "/donk-toss/live/" + sid + "?match=" + final["id"])
        expect(public.locator(".dt-wait")).to_contain_text("Access unavailable")
        expect(public.locator(".dt-center")).to_have_count(0)
        display("off")
        expect(venue.locator(".dt-wait")).to_contain_text("Access unavailable", timeout=7000)
        sitting(refs[1])
        refresh()
        press(button(admin, "Sign reviewed bracket"))
        restricted = sid
        print("Restricted projector 2–0, public denial, deep-link and revocation passed")

        new_link, sid = setup(other, "Guest", 2, 1)
        assert new_link != link and sid not in finished and sid != restricted
        if not button(admin, "Publish edition link").is_visible():
            admin.locator("summary").filter(has_text="Edition visibility").click()
        press(button(admin, "Publish edition link"))
        press(button(admin, "Publish schedule"))
        press(button(admin, "Authorize provisional coverage"))
        assign(1, 2)
        wave(1)
        display("auto")
        cast(sid, 1)
        pair(refs[0], sid, 1)
        sitting(refs[0])
        refresh()
        press(button(admin, "Sign reviewed bracket"))
        press(button(admin, "Release signed results"))
        finished.add(sid)
        assert api(live, public)["matches"] == first_matches and api(live, public)["feed"] == history["feed"]
        rows = api("/api/donk-toss/directory", public)
        assert finished <= {r["id"] for r in rows if r["signed"]}
        assert restricted not in {r["id"] for r in rows}
        assert all(r["timezone"] == "America/New_York" for r in rows if r["editionId"] == ane)
        links = {l["edition"]["id"]: l["sessions"] for l in api(endpoint)["active"]}
        assert {r["id"] for r in links[ane]} == {first, second["sessionId"], restricted}
        assert [r["id"] for r in links[other]] == [sid]
        public.goto(APP + "/donk-toss")
        archive = public.locator(".dt-archive")
        for row in rows:
            if row["id"] not in finished:
                continue
            expect(archive).not_to_contain_text("Night")
            owner = f'a[href="/donk-toss/deployments/{row["linkId"]}"]'
            archive.locator(owner).first.click()
            expect(archive).not_to_contain_text("Night")
            archive.locator(f'a[href="/donk-toss/live/{row["id"]}"]').click()
            result = api("/api/donk-toss/live?sessionId=" + row["id"], public)
            for place in ["champion", "runnerUp"]:
                expect(public.locator(".dt-medal")).to_contain_text(result[place])
            public.locator(".dt-center nav button").nth(1).click()
            public.locator(".dt-tree section:last-child button").click()
            expect(public).to_have_url(re.compile("match=" + result["matches"][0]["id"] + "$"))
            public.reload()
            expect(public.locator(".dt-match-title")).to_contain_text("#1")
            expect(public.locator(".dt-feed")).to_contain_text("wins by sitting")
            public.locator(".dt-spectator a").click()
            archive.locator(f'a[href="/donk-toss/editions/{row["editionId"]}"]').click()
            expect(public.locator(".dt-archive-hero").locator(owner)).to_be_visible()
            expect(archive).not_to_contain_text("Night")
            archive.locator('a[href="/donk-toss"]').first.click()
        for key, ident in [("projectId", project), ("editionId", ane), ("linkId", link)]:
            row = next(x for x in api(projects + "?" + key + "=" + ident)["links"] if x["id"] == link)
            assert {first, second["sessionId"], restricted} == {x["id"] for x in row["sessions"]}
        assert personal() == before
        assert sql("select count(*) from toss.tournaments where signed_at is not null") == "4"
        assert sql("select count(*) from project_deployments") == "2"
        assert sql("select count(*) from toss.matches where winner is null") == "0"
        assert not errors, errors
        print("Separate edition, historical feed, bracket and personal plans preserved")
        browser.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--protected", action="store_true", help="Exercise private operations with no public switch")
    args = parser.parse_args()
    with stack() as (sql, users), application(public_enabled=not args.protected):
        run(sql, users, args.protected)
