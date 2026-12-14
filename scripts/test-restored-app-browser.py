"""Synthetic rehearsal only. Credentials enter through stdin, not logs."""
import json
import sys
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

fixture = json.load(sys.stdin)
allowed = {"127.0.0.1", "xztpwmxluqtuvglnswoc.supabase.co"}
with sync_playwright() as playwright:
    browser = playwright.chromium.launch(channel="msedge", headless=True)
    context = browser.new_context()
    context.route("**/*", lambda route: route.continue_() if urlparse(route.request.url).hostname in allowed else route.abort())
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda _: errors.append("page error"))
    page.goto("http://127.0.0.1:5174/#/sign-in")
    page.get_by_label("Username").fill(fixture["username"])
    page.get_by_label("Password").fill(fixture["password"])
    page.get_by_role("button", name="Sign in", exact=True).click()
    page.get_by_text("Named session verified").wait_for(timeout=30000)
    page.goto("http://127.0.0.1:5174/#/inventory/substrates")
    page.get_by_text("TEST ONLY - Task 19 QR", exact=False).first.wait_for(timeout=30000)
    assert not errors
    context.close()
    browser.close()
print("PASS: synthetic named sign-in and restored inventory visible in headless app")
