"""Synthetic Development QR rehearsal; credentials arrive via stdin."""
import base64, hashlib, hmac, json, struct, sys, time
from playwright.sync_api import sync_playwright
fixture=json.load(sys.stdin)
def totp(secret):
    key=base64.b32decode(secret.upper()+"="*(-len(secret)%8));digest=hmac.new(key,struct.pack(">Q",int(time.time())//30),hashlib.sha1).digest();offset=digest[-1]&15
    return str((struct.unpack(">I",digest[offset:offset+4])[0]&0x7fffffff)%1000000).zfill(6)
with sync_playwright() as playwright:
    browser=playwright.chromium.launch(channel="msedge",headless=True);page=browser.new_page();errors=[]
    page.on("pageerror",lambda _:errors.append("page error"))
    page.goto("http://127.0.0.1:5173/#/sign-in");page.get_by_label("Username").fill(fixture["username"]);page.get_by_label("Password").fill(fixture["password"]);page.get_by_role("button",name="Sign in",exact=True).click()
    page.get_by_text("Named session verified").or_(page.get_by_label("Authenticator code")).first.wait_for()
    if page.get_by_label("Authenticator code").count():
        page.get_by_label("Authenticator code").fill(totp(fixture["secret"]));page.get_by_role("button",name="Verify",exact=True).click()
    page.get_by_text("Named session verified").wait_for();page.goto("http://127.0.0.1:5173/#/inventory/qr-cutover")
    page.get_by_label("Migrated product").or_(page.get_by_label("Authenticator code")).first.wait_for()
    if page.get_by_label("Authenticator code").count():
        page.get_by_label("Authenticator code").fill(totp(fixture["secret"]));page.get_by_role("button",name="Verify",exact=True).click()
    page.get_by_label("Migrated product").select_option(label=fixture["product"]+" · coating_adhesive")
    page.get_by_role("button",name="Stage QR pair").click();page.get_by_alt_text("receive QR").wait_for()
    for action in ("receive","pick"):
        source=page.get_by_alt_text(action+" QR").get_attribute("src");content=base64.b64decode(source.split(",",1)[1])
        page.get_by_label("Test scan label image").set_input_files({"name":action+".png","mimeType":"image/png","buffer":content});page.get_by_text("Test scan confirmed: "+action).wait_for()
    page.get_by_label("Old Receive code").fill("TEST ONLY OLD RECEIVE "+fixture["username"]);page.get_by_label("Old Pick code").fill("TEST ONLY OLD PICK "+fixture["username"])
    page.get_by_label("Legacy label artifact").set_input_files({"name":"TEST ONLY synthetic.png","mimeType":"image/png","buffer":content})
    page.get_by_role("button",name="Review archive").click();page.get_by_role("button",name="Confirm archive").click();page.get_by_text("Rollback archive saved.").wait_for()
    page.get_by_role("button",name="Record synthetic rehearsal").click();page.get_by_text("Rehearsal recorded. No labels were activated or replaced.").wait_for()
    if errors: raise AssertionError("Page errors during QR rehearsal")
    browser.close()
print("PASS: authenticated synthetic staged scans, rollback archive and rehearsal")
