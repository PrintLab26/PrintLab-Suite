"""Headless fake-data Development dashboard review; credentials arrive via stdin."""
import base64, hashlib, hmac, json, struct, sys, time
from playwright.sync_api import sync_playwright

fixture=json.load(sys.stdin)
def totp(secret):
    key=base64.b32decode(secret.upper()+"="*(-len(secret)%8))
    digest=hmac.new(key,struct.pack(">Q",int(time.time())//30),hashlib.sha1).digest()
    offset=digest[-1]&15
    return str((struct.unpack(">I",digest[offset:offset+4])[0]&0x7fffffff)%1000000).zfill(6)

with sync_playwright() as playwright:
    browser=playwright.chromium.launch(channel="msedge",headless=True)
    context=browser.new_context(viewport={"width":390,"height":844})
    page=context.new_page();errors=[]
    page.on("pageerror",lambda error: errors.append("page error"))
    page.goto("http://127.0.0.1:5173/#/sign-in")
    page.get_by_label("Username").fill(fixture["username"])
    page.get_by_label("Password").fill(fixture["password"])
    page.get_by_role("button",name="Sign in",exact=True).click()
    page.get_by_text("Named session verified").or_(page.get_by_label("Authenticator code")).first.wait_for()
    if page.get_by_label("Authenticator code").count():
        page.get_by_label("Authenticator code").fill(totp(fixture["secret"]))
        page.get_by_role("button",name="Verify",exact=True).click()
    page.get_by_text("Named session verified").wait_for()
    page.goto("http://127.0.0.1:5173/#/")
    page.get_by_text("Last successful update",exact=False).wait_for()
    card=page.locator("article").filter(has_text="TEST ONLY - Task 19 QR").filter(has_text="Receipt variance")
    card.get_by_text("ordered remaining 2, received 1",exact=False).wait_for()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.set_viewport_size({"width":1280,"height":720})
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    card.get_by_role("button",name="Review variance").click()
    page.get_by_label("Optional note").or_(page.get_by_label("Authenticator code")).first.wait_for()
    if page.get_by_label("Authenticator code").count():
        page.get_by_label("Authenticator code").fill(totp(fixture["secret"]))
        page.get_by_role("button",name="Verify",exact=True).click()
    page.get_by_label("Optional note").fill("TEST ONLY - task 27 variance review")
    page.get_by_role("button",name="Mark reviewed").click()
    card.wait_for(state="hidden")
    if errors: raise AssertionError("Page errors during dashboard test")
    context.close();browser.close()
print("PASS: Development dashboard and MFA-protected variance review on phone and desktop layouts")
