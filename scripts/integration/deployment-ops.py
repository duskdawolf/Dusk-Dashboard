"""Phone workflows against a disposable Next/Auth/PostgREST/Postgres stack."""
from pathlib import Path
import os
import shutil
from playwright.sync_api import sync_playwright, expect
from donk_stack import stack, application, APP

screens = os.environ.get("OPS_SCREENSHOTS")
with stack() as (sql,users), application(public_enabled=True), sync_playwright() as w:
    sql(Path("scripts/fixtures/deployment-ops.sql").read_text())
    sql(Path("supabase/migrations/20261222_pending_editions.sql").read_text())
    assert sql("select relrowsecurity and not has_table_privilege('anon',oid,'select') and not has_table_privilege('authenticated',oid,'select,insert,update,delete') from pg_class where oid='public.pending_editions'::regclass")=="t"
    sql("update con_preps set owner_user_id='00000000-0000-4000-8000-000000000002';notify pgrst,'reload schema';")
    browser=w.chromium.launch(executable_path=shutil.which("chromium"))
    errors=[]
    def tab(n):
        t=browser.new_page(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,service_workers='block')
        t.route("**/*",lambda r:r.continue_() if r.request.url.startswith(('http://127.0.0.1:','data:','blob:')) else r.abort())
        t.set_default_timeout(8500)
        t.set_default_navigation_timeout(35000)
        t.on('pageerror',lambda e: errors.append(str(e)))
        if n is not None:
            t.goto(APP+'/login')
            t.locator("input[type=email]").fill(users[n]["email"])
            t.locator("input[type=password]").fill(users[n]["password"])
            t.get_by_role("button",name="Sign in",exact=True).click()
            t.wait_for_function("document.cookie.includes('auth-token')")
        return t

    p=tab(0)
    def snap(name):
        p.wait_for_timeout(280)
        if screens:
            p.screenshot(path=str(Path(screens)/(name+'.png')))
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),name
    def button(name):
        return p.get_by_role('button',name=name,exact=True)
    def edition(name):
        return sql(f"select id from convention_editions where edition_key='{name}'")
    def activate(t,id):
        return t.request.post(APP+'/api/alpha8/deployments',data={'event_type':'convention','convention_edition_id':id,'published':True})
    p.goto(APP+'/dashboard')
    snap('home')
    p.get_by_role('link',name='Find a convention').click()
    dialog=p.get_by_role('dialog')
    expect(dialog).to_be_visible()
    p.get_by_role('searchbox').fill('winter')
    go=button('Going · Winter Harbor 1 · 2098')
    expect(go).to_be_visible(timeout=9000)
    snap('finder')
    go.click()
    expect(dialog).not_to_be_visible(timeout=9000)
    expect(p.get_by_role('combobox',name='Switch deployment')).to_be_visible()
    expect(button('Task')).to_be_visible(timeout=9000)
    snap('ops')
    button('Edit plan').click()
    expect(dialog.get_by_text('Montréal',exact=False).first).to_be_visible()
    expect(dialog.locator('[name=start_at], [name=latitude], [name=longitude]')).to_have_count(0)
    p.keyboard.press("Escape")
    first=p.locator('header select').first.input_value()
    assert activate(p,edition('wh-1')).json()['prep']['id']==first
    assert sql("select count(*) from events where title='Winter Harbor 1' and not published and not route_visible")=='1'
    button('Task').click()
    dialog.locator('[name=title]').fill('Charge referee phones')
    snap('task')
    dialog.get_by_role('button',name='Add',exact=True).click()
    expect(dialog).not_to_be_visible()
    button('Mark done').click()
    expect(button('Mark incomplete')).to_be_visible()
    p.reload()
    expect(button('Mark incomplete')).to_be_visible()
    task=sql(f"select id from prep_tasks where con_prep_id='{first}'")
    assert sql(f"select status from prep_tasks where id='{task}'")=='done'
    invalid={'resource':'task','recordId':task,'values':{'status':'invented'}}
    route=APP+'/api/alpha8/con-preps/'+first+'/records'
    assert p.request.patch(route,data=invalid).status==400
    button('Pack').click()
    dialog.locator('[name=label]').fill('Spare paws')
    dialog.get_by_role('button',name='Add',exact=True).click()
    expect(dialog).not_to_be_visible()
    p.locator('summary').filter(has_text="Packing").first.click()
    button('Mark packed').click()
    expect(button('Mark unpacked')).to_be_visible()
    snap('saved')
    event_id=sql(f"select event_id from con_preps where id='{first}'")
    expect(p.get_by_role('link',name='Draft post')).to_have_attribute('href','/dashboard/posts?eventId='+event_id+'#compose')
    expect(p.get_by_role('link',name='View public page')).to_have_count(0)
    button('Pack').click()
    dialog.locator('[name=label]').fill('Spare batteries')
    dialog.get_by_role('button',name='Add another').click()
    expect(dialog.locator('[name=label]')).to_have_value('')
    dialog.locator('[name=label]').fill('Score sheets')
    dialog.get_by_role('button',name='Add',exact=True).click()
    expect(dialog).not_to_be_visible()
    button('Hide completed tasks and packing').click()
    expect(button('Mark packed')).to_have_count(2)
    expect(button('Mark unpacked')).to_have_count(0)
    button('Show completed tasks and packing').click()
    expect(button('Mark unpacked')).to_have_count(1)
    print('Empty first plan, private Going, replay, quick entry, task persistence and packing passed',flush=True)
    responses=p.evaluate("""async id=>Promise.all(Array.from({length:5},async()=>{
        const r=await fetch('/api/alpha8/deployments',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({event_type:'convention',convention_edition_id:id})});
        return [r.status,(await r.json()).prep?.id]}))""",edition('wh-2'))
    assert len(set(r[1] for r in responses))==1 and all(r[0]==200 for r in responses) and responses[0][1]!=first,responses
    assert sql("select count(*) from events where title='Winter Harbor 2'")=='1'
    sql("create function reject_prep() returns trigger language plpgsql as $$ begin raise exception 'fixture interrupted';end $$; create trigger reject_prep before insert on con_preps for each row execute function reject_prep();")
    assert activate(p,edition('wh-3')).status>=400
    sql("drop trigger reject_prep on con_preps")
    assert activate(p,edition('wh-3')).status==200
    assert sql("select count(*) from events where title='Winter Harbor 3'")=='1'
    assert activate(p,edition('pending')).status==400
    assert activate(tab(None),edition('wh-4')).status==401
    assert activate(tab(2),edition('wh-4')).status==401
    other=tab(1)
    assert activate(other,edition('wh-1')).status==403
    assert other.request.patch(route,data={**invalid,'values':{'status':'todo'}}).status==403
    assert sql(f"select status from prep_tasks where id='{task}'")=='done'
    assert sql("select count(*) from sessions")=='0'
    print('Concurrency, interrupted writes, unverified, signed-out, viewer and cross-owner denial passed',flush=True)
    p.goto(APP+'/dashboard/con-prep?prep='+first)
    expect(button('Mark incomplete')).to_be_visible()
    for width in [320,390,430,1024,1440]:
        p.set_viewport_size({'width':width,'height':844})
        snap('plan-'+str(width))
    button('More').click()
    expect(dialog.get_by_role("link",name="Events",exact=True)).to_be_visible()
    p.keyboard.press('Escape')
    expect(dialog).not_to_be_visible()
    p.set_viewport_size({"width":390,"height":844})
    p.goto(APP+'/dashboard/events')
    p.get_by_role('button',name='Find a convention',exact=True).click()
    search=p.get_by_role("searchbox")
    search.fill("WH 2100")
    expect(button("Look up Winter Harbor · 2100")).to_be_visible()
    search.fill("Winter Harbor 2099")
    # Stub only the paid external research response. Admin approval and
    # subsequent activation use the real app handlers and disposable DB.
    def research(route):
        route.fulfill(json={"ok":True,"found":{"official_url":"https://example.org/con","start_at":"2099-01-01","end_at":"2099-01-02","location":"Demo Hall"}})
    p.route("**/api/alpha9/deployments/discover",research)
    button("Going · Winter Harbor · 2099").click()
    expect(button("I verified the source · Open plan")).to_be_visible()
    assert sql("select verification_status from convention_editions where edition_key='pending'")=="needs_review"
    button("Keep pending").click()
    endpoint=APP+"/api/deployments/pending"
    key=edition("pending")
    uid=users[0]["id"]
    assert p.request.get(endpoint).json()["ids"]==[key]
    assert other.request.get(endpoint).json()["ids"]==[]
    assert other.request.post(endpoint,data={"action":"set","key":key,"pending":False,"userId":uid}).status==403
    assert tab(None).request.get(endpoint).status==401
    assert tab(2).request.get(endpoint).status==401
    second=tab(0)
    second.goto(APP+"/dashboard/con-prep?add=1")
    expect(second.get_by_role('button',name="Check · Winter Harbor · 2099")).to_be_visible()
    button("Cancel request").click()
    expect(button("Going · Winter Harbor · 2099")).to_be_visible()
    # A stale old device cannot resurrect a cancellation, but its other
    # selections migrate successfully, once, to the same account.
    legacy=edition("wh-4")
    second.evaluate("(args)=>localStorage.setItem('pending-editions:'+args[0], JSON.stringify(args.slice(1)))",[uid,key,legacy,legacy])
    second.goto(APP+'/dashboard')
    second.wait_for_function("uid=>!localStorage.getItem('pending-editions:'+uid)",arg=uid)
    assert p.request.get(endpoint).json()["ids"]==[legacy]
    assert second.request.post(endpoint,data={"action":"set","userId":uid,"key":legacy,"pending":False}).ok
    lookup="lookup:"+sql("select id from convention_series where slug='winter-harbor'")+":2100"
    for state in (True,False):
        assert p.request.post(endpoint,data={"action":"set","key":lookup,"userId":uid,"pending":state}).ok
        assert (lookup in second.request.get(endpoint).json()["ids"])==state
    print("Legacy import, independent devices, cancellation, lookup and account isolation passed",flush=True)
    button("Going · Winter Harbor · 2099").click()
    button("I verified the source · Open plan").click()
    expect(p.get_by_role("combobox",name="Switch deployment")).to_be_visible(timeout=10000)
    assert sql("select count(*) from events where convention_edition_id='"+edition('pending')+"' and not published")=='1'
    assert sql("select count(*) from sessions")=='0'
    print("Unverified source, keep pending, cancel and admin approval passed with synthetic research",flush=True)
    assert p.request.get(endpoint).json()["ids"]==[]
    sql(Path('scripts/fixtures/edition-presentation.sql').read_text())
    public=tab(None)
    public.wait_for_timeout(450)
    result=public.goto(APP+'/deployments/winter-harbor')
    assert result.status==200
    html=result.text()
    for token in ['Parade Inn', 'example.org/book', 'PRIVATE_', 'Charge referee phones','Spare paws','RAW_SENTINEL','field_name','verified_at','read-only','Deployment default']:
        assert token not in html,token
    main=public.locator('main')
    for label in ["Bring your paws!","Festival Hall","Biscuit Break","Wolf parade","1:00 PM","Photo meet","Registration","Official schedule","Convention policies"]:
        expect(main).to_contain_text(label)
    assert 'America/Toronto' not in main.inner_text()
    private=public.request.get(APP+'/deployments/private-harbor')
    assert 'PRIVATE_PLAN' not in private.text() and 'Winter Harbor 2' not in private.text()
    sql("update convention_editions set public_hotels=true where edition_key='wh-1'")
    again=public.reload()
    assert 'PRIVATE_' not in again.text()
    public.get_by_text('Official hotels',exact=False).first.click()
    expect(public.get_by_text('Parade Inn')).to_be_visible()
    assert public.get_by_role('link',name='Booking information').get_attribute('href')=='https://example.org/book'
    sql("update prep_tasks set status='todo' where title='Charge referee phones'")
    p.goto(APP+'/dashboard')
    button('Complete Charge referee phones').click()
    expect(p.get_by_text('Task completed',exact=True)).to_be_visible()
    assert sql(f"select status from prep_tasks where id='{task}'")=='done'

    # Overview and Ops share a planner and the same saved rows.
    snap('overview-quick')
    for mode,field,value in [('Pack','label','Spare tail'),('Cost','amount','9.75'),('Task','title','Charge radio')]:
        button(mode).click()
        expect(dialog).to_contain_text("Winter Harbor 1")
        dialog.locator(f'[name="{field}"]').fill(value)
        dialog.get_by_role("button",name="Add",exact=True).click()
        expect(dialog).not_to_be_visible()
        assert p.url==APP+'/dashboard'
    assert sql(f"select count(*) from cost_entries where con_prep_id='{first}' and event_id='{event_id}' and owner_user_id='{uid}' and amount_cents=975")=='1'
    assert sql(f"select count(*) from packing_items where con_prep_id='{first}' and label='Spare tail'")=='1'
    p.goto(APP+'/dashboard/con-prep?prep='+first)
    expect(p.get_by_text('Charge radio',exact=True)).to_be_visible()
    expect(p.get_by_role('link',name="Venue map")).to_have_attribute('href','https://maps.apple.com/?q=Festival%20Hall%2C%20Montr%C3%A9al')
    expect(p.get_by_role('link',name="Con schedule",exact=True)).to_have_attribute('href','https://example.org/schedule')
    snap("phone-shortcuts")
    button("My schedule").click()
    expect(p.locator("#schedule summary").first).to_be_focused()
    button("Travel & badge").click()
    expect(p.locator("#travel summary").first).to_be_focused()
    expect(p.get_by_text("PRIVATE_CODE",exact=True)).not_to_be_visible()
    p.locator("#travel summary").filter(has_text="Confirmation").click()
    expect(p.get_by_text("PRIVATE_CODE",exact=True)).to_be_visible()
    p.context.grant_permissions(['clipboard-read','clipboard-write'])
    button("Copy").click()
    expect(p.get_by_text('Copied',exact=True)).to_be_visible()
    assert p.evaluate("navigator.clipboard.readText()")=="PRIVATE_CODE"
    print("Overview task, packing, cost, map, schedule and private hotel shortcuts passed",flush=True)
    # A corrected Directory edition must win over the older event copy everywhere.
    sql("update events set start_at='2001-01-01',end_at='2001-01-02',location='STALE_CITY',latitude=45.5,longitude=-73.5 where slug='winter-harbor'")
    for path in ["/", "/deployments/future", "/deployments/winter-harbor"]:
        response=public.goto(APP+path)
        assert response.status==200
        for token in ['STALE_CITY','PRIVATE_', 'Spare tail', 'Charge radio','RAW_SENTINEL','field_name','verified_at']:
            assert token not in response.text(),(path, token)
        expect(main).to_contain_text('Winter Harbor 1')
        expect(main).to_contain_text('Montréal')
        if path!="/deployments/winter-harbor":
            expect(main.locator('a[href="/deployments/winter-harbor"]').first).to_be_visible()
        if screens:
            public.wait_for_timeout(450)
            public.screenshot(path=str(Path(screens)/('public-'+(path.split('/')[-1] or 'home')+'.png')))
    public.goto(APP+'/deployments/past')
    expect(main).not_to_contain_text("Winter Harbor 1")

    print("Signed-out public edition, local schedule, structured content and private data denial passed",flush=True)
    assert not errors,errors
    browser.close()
    print("Responsive layout and More dialog passed",flush=True)
