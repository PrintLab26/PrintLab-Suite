"""Synthetic browser workflow; all backend responses are intercepted."""
import base64, json, time
from playwright.sync_api import sync_playwright
def encode(value): return base64.urlsafe_b64encode(json.dumps(value).encode()).decode().rstrip("=")
token=".".join([encode({"alg":"none"}),encode({"sub":"00000000-0000-4000-8000-000000000001","aal":"aal2","exp":int(time.time())+3600}),"synthetic"])
user={"id":"00000000-0000-4000-8000-000000000001","aud":"authenticated","role":"authenticated","app_metadata":{},"user_metadata":{}}
session={"access_token":token,"refresh_token":"synthetic","expires_at":int(time.time())+3600,"expires_in":3600,"token_type":"bearer","user":user}
with sync_playwright() as playwright:
    browser=playwright.chromium.launch(channel="msedge",headless=True)
    context=browser.new_context(viewport={"width":390,"height":844});page=context.new_page();saved=[];errors=[]
    page.on("pageerror",lambda _:errors.append("page error"))
    def handle(route):
        url=route.request.url
        if url.startswith("http://127.0.0.1:5173/"): route.continue_()
        elif "/rest/v1/rpc/import_preview_access" in url: route.fulfill(status=200,json="ready")
        elif "/rest/v1/rpc/archive_legacy_history" in url:
            data=route.request.post_data_json;saved.append(data);route.fulfill(status=200,json=data["p_id"])
        elif "/rest/v1/rpc/list_legacy_history_archives" in url: route.fulfill(status=200,json=[{"id":saved[0]["p_id"],"source_date":"2026-01-02","archived_at":"TEST ONLY","original_filename":"synthetic.csv"}])
        elif "/rest/v1/rpc/read_legacy_history_archive" in url: route.fulfill(status=200,json=[{"original_filename":"synthetic.csv","file_base64":base64.b64encode(b"name\nTEST ONLY\n").decode()}])
        elif "/auth/v1/user" in url: route.fulfill(status=200,json=user)
        else: route.abort()
    page.route("**/*",handle)
    page.add_init_script("localStorage.setItem('sb-wfthuzatvwvcfyszyogu-auth-token',"+json.dumps(json.dumps(session))+");")
    page.goto("http://127.0.0.1:5173/#/inventory/legacy-history")
    page.get_by_label("Source export date").fill("2026-01-02")
    page.get_by_label("History CSV file").set_input_files({"name":"synthetic.csv","mimeType":"text/csv","buffer":b"name\nTEST ONLY\n"})
    page.get_by_role("button",name="Review archive").click();assert not saved
    page.get_by_role("button",name="Confirm archive").click();page.get_by_text("Archive saved.").wait_for()
    assert saved[0]["p_file"]=="\\x"+b"name\nTEST ONLY\n".hex()
    page.get_by_role("button",name="Load archives").click()
    with page.expect_download() as info: page.get_by_role("button",name="Download original").click()
    assert info.value.suggested_filename=="synthetic.csv"
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth") and not errors
    context.close();browser.close()
print("PASS: synthetic dated archive, confirmation and original download with mocked backend")
