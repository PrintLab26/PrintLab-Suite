"""Local browser check; synthetic credentials are received only through stdin."""
import base64
import hashlib
import hmac
import json
import struct
import sys
import time

from playwright.sync_api import sync_playwright

fixture = json.load(sys.stdin)


def code(secret):
    key = base64.b32decode(secret.upper() + "=" * (-len(secret) % 8))
    digest = hmac.new(key, struct.pack(">Q", int(time.time()) // 30), hashlib.sha1).digest()
    offset = digest[-1] & 15
    return str((struct.unpack(">I", digest[offset:offset + 4])[0] & 0x7fffffff) % 1000000).zfill(6)


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(channel="msedge", headless=True)
    context = browser.new_context(viewport={"width": 390, "height": 844})
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append("pageerror"))
    page.goto("http://127.0.0.1:5173/#/sign-in", wait_until="domcontentloaded")
    page.get_by_label("Username").fill(fixture["username"])
    page.get_by_label("Password").fill(fixture["password"])
    page.get_by_role("button", name="Sign in", exact=True).click()
    if fixture.get("backup_secret"):
        page.get_by_role("heading", name="Verify your remaining authenticator").wait_for()
        assert page.get_by_label("Authenticator code").count() == 1
        page.get_by_label("Authenticator code").fill(code(fixture["backup_secret"]))
        page.get_by_role("button", name="Verify", exact=True).click()
    page.get_by_role("heading", name="Set up the replacement authenticator").wait_for()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    assert page.get_by_label("Authenticator code").count() == 1
    page.get_by_label("Authenticator code").focus()
    assert page.evaluate("document.activeElement.getAttribute('autocomplete')") == "one-time-code"
    secret = page.locator(".totp-enrollment code").inner_text()
    correct_code = code(secret)
    page.get_by_label("Authenticator code").fill("999999" if correct_code == "000000" else "000000")
    page.get_by_role("button", name="Verify", exact=True).click()
    page.get_by_role("alert").wait_for()
    page.get_by_label("Authenticator code").fill(code(secret))
    page.get_by_role("button", name="Verify", exact=True).click()
    page.get_by_role("heading", name="Authenticator replaced").wait_for()
    page.get_by_role("button", name="Return to sign in").click()
    page.get_by_role("heading", name="Sign in to PrintLab Suite").wait_for()
    page.set_viewport_size({"width": 1280, "height": 720})
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    assert not errors
    context.close()
    browser.close()

print("Real browser recovery passed at phone width; desktop sign-in has no horizontal overflow.")
