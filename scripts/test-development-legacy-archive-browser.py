"""Synthetic Development archive workflow; credentials arrive via stdin."""
import base64, hashlib, hmac, json, struct, sys, time
from playwright.sync_api import sync_playwright
fixture=json.load(sys.stdin)
def totp(secret):
    key=base64.b32decode(secret.upper()+"="*(-len(secret)%8));digest=hmac.new(key,struct.pack(">Q",int(time.time())//30),hashlib.sha1).digest();offset=digest[-1]&15
    return str((struct.unpack(">I",digest[offset:offset+4])[0]&0x7fffffff)%1000000).zfill(6)
with sync_playwright() as playwright:
    browser=playwright.chromium.launch(channel="msedge",headless=True);page=browser.new_page();errors=[]
    page.on("pageerror",lambda _:errors.append("page error"))
    page.goto("http://127.0.0.1:5173/#/sign-in")
    page.get_by_label("Username").fill(fixture["username"]);page.get_by_label("Password").fill(fixture["password"]);page.get_by_role("button",name="Sign in",exact=True).click()
    page.get_by_text("Named session verified").or_(page.get_by_label("Authenticator code")).first.wait_for()
    if page.get_by_label("Authenticator code").count():
        page.get_by_label("Authenticator code").fill(totp(fixture["secret"]));page.get_by_role("button",name="Verify",exact=True).click()
    page.get_by_text("Named session verified").wait_for();page.goto("http://127.0.0.1:5173/#/inventory/legacy-history")
    page.get_by_label("Source export date").or_(page.get_by_label("Authenticator code")).first.wait_for()
    if page.get_by_label("Authenticator code").count():
        page.get_by_label("Authenticator code").fill(totp(fixture["secret"]));page.get_by_role("button",name="Verify",exact=True).click()
    source=f'category,product,amount\nTEST ONLY,{fixture["username"]},3\n'.encode()
    page.get_by_label("Source export date").fill("2026-01-02")
    page.get_by_label("History CSV file").set_input_files({"name":fixture["filename"],"mimeType":"text/csv","buffer":source})
    page.get_by_role("button",name="Review archive").click();page.get_by_role("button",name="Confirm archive").click();page.get_by_text("Archive saved.").wait_for()
    page.get_by_role("button",name="Load archives").click();row=page.locator("li").filter(has_text=fixture["filename"])
    with page.expect_download() as download: row.get_by_role("button",name="Download original").click()
    assert download.value.suggested_filename==fixture["filename"]
    with open(download.value.path(),"rb") as saved: assert saved.read()==source
    if errors: raise AssertionError("Page errors during archive test")
    browser.close()
print("PASS: authenticated Development archive upload and exact-byte download")
