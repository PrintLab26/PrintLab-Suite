"""Local-only headless dashboard regression with a synthetic backend."""
import base64, json, time
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

URL="http://127.0.0.1:5192/"
actor="00000000-0000-4000-8000-000000000013"
session_id="00000000-0000-4000-8000-000000000014"
payload=base64.urlsafe_b64encode(json.dumps({"sub":actor,"session_id":session_id,"exp":int(time.time())+3600}).encode()).decode().rstrip("=")
session={"access_token":"test."+payload+".test","refresh_token":"synthetic","expires_at":int(time.time())+3600,"expires_in":3600,"token_type":"bearer","user":{"id":actor,"aud":"authenticated","role":"authenticated","app_metadata":{},"user_metadata":{}}}
snapshot={"serverTime":"2026-12-01T10:00:00Z","products":[{"id":"p","name":"TEST ONLY dashboard","kind":"substrate","threshold":2,"width":330,"stock":1,"changedAt":"2026-11-30T10:00:00Z"}],"orders":[{"id":"o","productId":"p","count":3,"received":1,"expected":"2026-12-01","orderDate":"2026-11-20"}],"variances":[],"activity":[]}
failure=False
with sync_playwright() as playwright:
    browser=playwright.chromium.launch(channel="msedge",headless=True)
    context=browser.new_context(viewport={"width":390,"height":844})
    page=context.new_page()
    errors=[]
    page.on("pageerror",lambda error: errors.append("page error"))
    def route(handler):
        request=handler.request; host=urlparse(request.url).hostname
        if request.url.startswith(URL): handler.continue_();return
        if host=="wfthuzatvwvcfyszyogu.supabase.co" and "/rpc/inventory_dashboard_snapshot" in request.url:
            handler.fulfill(status=503 if failure else 200,content_type="application/json",body=json.dumps({"message":"synthetic failure"} if failure else snapshot));return
        handler.abort()
    context.route("**/*",route)
    page.goto(URL)
    page.evaluate("value => localStorage.setItem('sb-wfthuzatvwvcfyszyogu-auth-token', JSON.stringify(value))",session)
    page.reload()
    page.get_by_role("button",name="Needs attention: 1").wait_for()
    page.get_by_role("button",name="Being handled: 1").wait_for()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.get_by_role("button",name="Switch to dark theme").click()
    page.get_by_role("button",name="Switch to light theme").wait_for()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.get_by_role("button",name="Needs attention: 1").click()
    assert page.get_by_role("article").count()==1
    page.set_viewport_size({"width":1280,"height":720})
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    failure=True
    page.get_by_role("button",name="Refresh",exact=True).click()
    page.get_by_role("alert").get_by_text("Data may be out of date",exact=False).wait_for()
    assert page.get_by_text("No items require attention").count()==0
    assert not errors
    context.close();browser.close()
print("PASS: synthetic desktop/phone dashboard, priority filter and stale refresh")
