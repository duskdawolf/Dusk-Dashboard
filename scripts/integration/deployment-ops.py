"""Phone workflows against a disposable Next/Auth/PostgREST/Postgres stack."""
from pathlib import Path
import os
import shutil
from playwright.sync_api import sync_playwright, expect
from donk_stack import stack, application, APP

screens = os.environ.get("OPS_SCREENSHOTS")
with stack() as (sql,users), application(public_enabled=True), sync_playwright() as w:
    sql(Path("scripts/fixtures/deployment-ops.sql").read_text())
    sql("update con_preps set owner_user_id='00000000-0000-4000-8000-000000000002';notify pgrst,'reload schema';")
    browser=w.chromium.launch(executable_path=shutil.which("chromium"))
    errors=[]
    def tab(n):
        t=browser.new_page(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,service_workers='block')
        t.route("**/*",lambda r:r.continue_() if r.request.url.startswith(('http://127.0.0.1:','data:','blob:')) else r.abort())
        t.set_default_timeout(8500)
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
    button("Cancel request").click()
    button("Going · Winter Harbor · 2099").click()
    button("I verified the source · Open plan").click()
    expect(p.get_by_role("combobox",name="Switch deployment")).to_be_visible(timeout=10000)
    assert sql("select count(*) from events where convention_edition_id='"+edition('pending')+"' and not published")=='1'
    assert sql("select count(*) from sessions")=='0'
    print("Unverified source, keep pending, cancel and admin approval passed with synthetic research",flush=True)
    assert not errors,errors
    browser.close()
    print("Responsive layout and More dialog passed",flush=True)
