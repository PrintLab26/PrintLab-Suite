"""Real local browser flow. Synthetic secrets arrive through stdin only."""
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
    security_context = browser.new_context(viewport={"width": 390, "height": 844})
    security_page = security_context.new_page()
    session_json = json.dumps(fixture["owner_session"])
    security_page.add_init_script(
        "localStorage.setItem('sb-wfthuzatvwvcfyszyogu-auth-token', " + json.dumps(session_json) + ");"
    )
    security_page.goto("http://127.0.0.1:5173/#/owner-security", wait_until="domcontentloaded")
    security_page.get_by_text("Replacing the pack immediately invalidates the current pack.", exact=False).wait_for()
    assert security_page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    security_page.get_by_role("button", name="Replace pack").focus()
    assert security_page.get_by_role("button", name="Replace pack").evaluate("(element) => document.activeElement === element")
    security_page.set_viewport_size({"width": 1280, "height": 720})
    assert security_page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    security_context.close()
    context = browser.new_context(viewport={"width": 390, "height": 844})
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda _: errors.append("pageerror"))
    page.on("console", lambda message: errors.append(message.text) if message.type == "error" else None)
    page.goto("http://127.0.0.1:5173/#/owner-emergency-recovery", wait_until="domcontentloaded")
    page.get_by_role("heading", name="Use the sealed recovery pack").wait_for()
    page.get_by_label("Username").fill(fixture["username"])
    page.get_by_label("Pack identifier").fill(fixture["pack_identifier"])
    page.get_by_label("One-time recovery key").fill(fixture["recovery_key"])
    page.get_by_role("button", name="Consume pack and start recovery").click()
    page.get_by_label("New password", exact=True).wait_for()
    page.get_by_label("New password", exact=True).fill(fixture["replacement_password"])
    page.get_by_label("Confirm new password").fill(fixture["replacement_password"])
    page.get_by_role("button", name="Save new password").click()
    page.get_by_role("link", name="Continue recovery sign-in").click()
    page.get_by_label("Username").fill(fixture["username"])
    page.get_by_label("Password").fill(fixture["replacement_password"])
    page.get_by_role("button", name="Sign in", exact=True).click()
    page.get_by_role("heading", name="Set up a new owner authenticator").wait_for()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    secret = page.locator(".totp-enrollment code").inner_text()
    correct = code(secret)
    page.get_by_label("Authenticator code").fill("999999" if correct == "000000" else "000000")
    page.get_by_role("button", name="Verify", exact=True).click()
    page.get_by_role("alert").wait_for()
    page.get_by_label("Authenticator code").fill(code(secret))
    page.get_by_role("button", name="Verify", exact=True).click()
    page.get_by_role("heading", name="Print and seal the replacement pack").wait_for()
    assert page.locator("output").count() == 2
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.get_by_role("button", name="I printed, sealed, and stored it").click()
    page.get_by_role("heading", name="Owner recovery completed").wait_for()
    page.get_by_role("button", name="Return to sign in").click()
    page.get_by_role("heading", name="Sign in to PrintLab Suite").wait_for()
    page.set_viewport_size({"width": 1280, "height": 720})
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    unexpected_errors = [message for message in errors if "400" not in message]
    assert not unexpected_errors, unexpected_errors
    context.close()
    browser.close()

print("Owner replacement warning and recovery passed browser checks at phone and desktop widths.")
