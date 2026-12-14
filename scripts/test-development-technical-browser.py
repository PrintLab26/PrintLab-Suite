"""Headless Development verification; credentials arrive only through stdin."""
import base64, hashlib, hmac, json, struct, sys, time
from playwright.sync_api import sync_playwright

fixture = json.load(sys.stdin)
def totp(secret):
    key = base64.b32decode(secret.upper() + "=" * (-len(secret) % 8))
    digest = hmac.new(key, struct.pack(">Q", int(time.time()) // 30), hashlib.sha1).digest()
    offset = digest[-1] & 15
    return str((struct.unpack(">I", digest[offset:offset+4])[0] & 0x7fffffff) % 1000000).zfill(6)

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(channel="msedge", headless=True)
    page = browser.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append("page error"))
    page.goto("http://127.0.0.1:5173/#/sign-in")
    page.get_by_label("Username").fill(fixture["username"])
    page.get_by_label("Password").fill(fixture["password"])
    page.get_by_role("button", name="Sign in", exact=True).click()
    page.get_by_text("Named session verified").or_(page.get_by_label("Authenticator code")).first.wait_for()
    if page.get_by_label("Authenticator code").count():
        page.get_by_label("Authenticator code").fill(totp(fixture["secret"]))
        page.get_by_role("button", name="Verify", exact=True).click()
    page.get_by_text("Named session verified").wait_for()
    page.goto("http://127.0.0.1:5173/#/technical-events")
    page.get_by_text("Critical incidents").or_(page.get_by_label("Authenticator code")).first.wait_for()
    if page.get_by_label("Authenticator code").count():
        page.get_by_label("Authenticator code").fill(totp(fixture["secret"]))
        page.get_by_role("button", name="Verify", exact=True).click()
    page.get_by_text("Critical incidents").wait_for()
    page.get_by_label("Severity").select_option("critical")
    page.get_by_role("button", name="Search", exact=True).click()
    page.goto("http://127.0.0.1:5173/#/technical-recipients")
    page.get_by_label("Email address").or_(page.get_by_label("Authenticator code")).first.wait_for()
    if page.get_by_label("Authenticator code").count():
        page.get_by_label("Authenticator code").fill(totp(fixture["secret"]))
        page.get_by_role("button", name="Verify", exact=True).click()
    page.get_by_label("Email address").wait_for()
    if page.get_by_role("alert").count() or errors:
        raise AssertionError("Protected page reported an error")
    browser.close()
print("PASS: protected event search and technical-recipient settings opened with MFA")
