"""Real Development authentication with synthetic credentials supplied on stdin."""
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
    page.on("pageerror", lambda _: errors.append("pageerror"))
    page.goto("http://127.0.0.1:5173/#/sign-in", wait_until="domcontentloaded")
    page.get_by_label("Username").fill(fixture["username"])
    page.get_by_label("Password").fill(fixture["password"])
    page.get_by_role("button", name="Sign in", exact=True).click()
    page.get_by_role("heading", name="Named session verified").wait_for()
    assert page.get_by_label("Authenticator code").count() == 0
    page.goto("http://127.0.0.1:5173/#/access-management", wait_until="domcontentloaded")
    page.get_by_role("heading", name="Set up an authenticator").wait_for()
    assert page.get_by_role("heading", name="Users and active sessions").count() == 0
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    secret = page.locator(".totp-enrollment code").inner_text()
    page.get_by_label("Authenticator code").fill(code(secret))
    page.get_by_role("button", name="Verify", exact=True).click()
    page.get_by_role("heading", name="Users and active sessions").wait_for()
    page.set_viewport_size({"width": 1280, "height": 720})
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    assert not errors, errors
    context.close()
    browser.close()
print("Development browser: password-only sign-in and protected TOTP step-up passed.")
