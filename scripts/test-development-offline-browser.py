"""Headless Development-only offline workflow; synthetic credentials arrive via stdin."""
import base64
import hashlib
import hmac
import json
import struct
import sys
import time
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

fixture = json.load(sys.stdin)
def totp(secret):
    key = base64.b32decode(secret.upper() + "=" * (-len(secret) % 8))
    digest = hmac.new(key, struct.pack(">Q", int(time.time()) // 30), hashlib.sha1).digest()
    offset = digest[-1] & 15
    return str((struct.unpack(">I", digest[offset:offset+4])[0] & 0x7fffffff) % 1000000).zfill(6)

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(channel="msedge", headless=True)
    context = browser.new_context()
    page = context.new_page()
    failures = []
    page.on("pageerror", lambda error: failures.append("page error"))
    page.on("response", lambda response: print("AUTH RESPONSE", response.status, flush=True) if "/functions/v1/username-login" in response.url else None)
    page.on("console", lambda message: print("BROWSER CONSOLE ERROR", flush=True) if message.type == "error" else None)
    page.on("requestfailed", lambda request: print("REQUEST FAILED", urlparse(request.url).hostname, request.failure, flush=True))
    page.goto("http://127.0.0.1:5173/#/sign-in")
    page.get_by_label("Username").fill(fixture["username"])
    page.get_by_label("Password").fill(fixture["password"])
    page.get_by_role("button", name="Sign in", exact=True).click()
    page.get_by_text("Named session verified").or_(page.get_by_label("Authenticator code")).or_(page.get_by_role("alert")).first.wait_for()
    if page.get_by_role("alert").count(): raise AssertionError("Sign-in displayed an error")
    if page.get_by_label("Authenticator code").count():
        page.get_by_label("Authenticator code").fill(totp(fixture["secret"]))
        page.get_by_role("button", name="Verify", exact=True).click()
    page.get_by_text("Named session verified").wait_for()
    page.goto("http://127.0.0.1:5173/#/inventory/offline")
    page.get_by_role("button", name="Prepare this device while online").click()
    page.get_by_text("Prepared for:", exact=False).wait_for()
    page.wait_for_function("navigator.serviceWorker.controller !== null")
    context.set_offline(True)
    page.locator("label").filter(has_text="Product").locator("select").select_option(fixture["product"])
    page.get_by_label("Actual full items").fill("1")
    page.get_by_label("Actual metres per roll").fill("4000")
    page.get_by_role("button", name="Review pending movement").click()
    page.get_by_role("button", name="Save pending movement").click()
    page.get_by_text("TEST ONLY - Task 19 QR · receive · 1 × 4000 m · Pending", exact=False).wait_for()
    page.reload()
    page.get_by_text("TEST ONLY - Task 19 QR · receive · 1 × 4000 m · Pending", exact=False).wait_for()
    context.set_offline(False)
    page.get_by_text("TEST ONLY - Task 19 QR · receive · 1 × 4000 m · Synced", exact=False).wait_for(timeout=30000)
    page.get_by_role("button", name="Sync now").click()
    page.get_by_text("TEST ONLY - Task 19 QR · receive · 1 × 4000 m · Synced", exact=False).wait_for()
    if failures: raise AssertionError("Browser reported a page error")
    context.close(); browser.close()
print("PASS: real Development sign-in, offline capture, reload, reconnect and sync")
