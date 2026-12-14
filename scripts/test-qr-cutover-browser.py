"""Synthetic QR rehearsal in headless Edge with intercepted backend."""
import base64, json, time
from playwright.sync_api import sync_playwright
def encode(value): return base64.urlsafe_b64encode(json.dumps(value).encode()).decode().rstrip("=")
token=".".join([encode({"alg":"none"}),encode({"sub":"00000000-0000-4000-8000-000000000001","aal":"aal2","exp":int(time.time())+3600}),"synthetic"])
user={"id":"00000000-0000-4000-8000-000000000001","aud":"authenticated","role":"authenticated","app_metadata":{},"user_metadata":{}}
session={"access_token":token,"refresh_token":"synthetic","expires_at":int(time.time())+3600,"expires_in":3600,"token_type":"bearer","user":user}
product="11111111-1111-4111-8111-111111111111";receive="22222222-2222-4222-8222-222222222222";pick="33333333-3333-4333-8333-333333333333"
with sync_playwright() as playwright:
    browser=playwright.chromium.launch(channel="msedge",headless=True);context=browser.new_context(viewport={"width":390,"height":844});page=context.new_page();errors=[];state={"stage":None,"archive":None,"receive":False,"pick":False}
    page.on("pageerror",lambda _:errors.append("page error"))
    def handle(route):
        url=route.request.url;data=route.request.post_data_json if route.request.method=="POST" else None
        if url.startswith("http://127.0.0.1:5173/"): route.continue_()
        elif "/rest/v1/rpc/get_my_access_context" in url: route.fulfill(status=200,json=[{"permission_codes":["inventory.qr_replace"],"assurance_level":"aal2"}])
        elif "/rest/v1/rpc/import_preview_access" in url: route.fulfill(status=200,json="ready")
        elif "/rest/v1/rpc/list_migration_qr_products" in url: route.fulfill(status=200,json=[{"id":product,"display_name":"TEST ONLY cutover","product_kind":"substrate"}])
        elif "/rest/v1/rpc/list_migration_qr" in url: route.fulfill(status=200,json=[] if not state["stage"] else [{"id":state["stage"],"product_id":product,"receive_id":receive,"pick_id":pick,"receive_tested":state["receive"],"pick_tested":state["pick"]}])
        elif "/rest/v1/rpc/stage_migration_qr" in url: state["stage"]=data["p_id"];route.fulfill(status=200,json=state["stage"])
        elif "/rest/v1/rpc/test_migration_qr" in url:
            action="receive" if data["p_code"]==receive else "pick";state[action]=True;route.fulfill(status=200,json=action)
        elif "/rest/v1/rpc/archive_legacy_qr" in url: state["archive"]=data["p_id"];route.fulfill(status=200,json=state["archive"])
        elif "/rest/v1/rpc/list_legacy_qr" in url: route.fulfill(status=200,json=[{"id":state["archive"],"product_id":product,"created_at":"TEST ONLY"}])
        elif "/rest/v1/rpc/rehearse_qr_cutover" in url: route.fulfill(status=200,json=data["p_id"])
        elif "/auth/v1/user" in url: route.fulfill(status=200,json=user)
        else: route.abort()
    page.route("**/*",handle);page.add_init_script("localStorage.setItem('sb-wfthuzatvwvcfyszyogu-auth-token',"+json.dumps(json.dumps(session))+");")
    page.goto("http://127.0.0.1:5173/#/inventory/qr-cutover");page.get_by_label("Migrated product").select_option(product);page.get_by_role("button",name="Stage QR pair").click()
    page.get_by_alt_text("receive QR").wait_for()
    for action in ("receive","pick"):
        source=page.get_by_alt_text(action+" QR").get_attribute("src");content=base64.b64decode(source.split(",",1)[1])
        page.get_by_label("Test scan label image").set_input_files({"name":action+".png","mimeType":"image/png","buffer":content})
        page.get_by_text("Test scan confirmed: "+action).wait_for()
    page.get_by_label("Old Receive code").fill("TEST ONLY OLD RECEIVE");page.get_by_label("Old Pick code").fill("TEST ONLY OLD PICK")
    page.get_by_label("Legacy label artifact").set_input_files({"name":"TEST ONLY.png","mimeType":"image/png","buffer":content})
    page.get_by_role("button",name="Review archive").click();page.get_by_role("button",name="Confirm archive").click();page.get_by_text("Rollback archive saved.").wait_for()
    page.get_by_role("button",name="Record synthetic rehearsal").click();page.get_by_text("Rehearsal recorded. No labels were activated or replaced.").wait_for()
    assert not errors and page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    context.close();browser.close()
print("PASS: staged QR image scans, protected archive and synthetic rehearsal with mocked backend")
