"""Synthetic offline restore check; credentials enter through stdin only."""
import json
import sys
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

fixture = json.load(sys.stdin)
allowed = {"localhost", "fobffznfdhijvjuoxmde.supabase.co"}
with sync_playwright() as playwright:
    browser = playwright.chromium.launch(channel="msedge", headless=True, args=["--host-resolver-rules=MAP localhost [::1]"])
    context = browser.new_context()
    context.route("**/*", lambda route: route.continue_() if urlparse(route.request.url).hostname in allowed else route.abort())
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda _: errors.append("page error"))
    page.goto("http://localhost:5173/#/sign-in")
    page.get_by_label("Username").fill(fixture["username"])
    page.get_by_label("Password").fill(fixture["password"])
    page.get_by_role("button", name="Sign in", exact=True).click()
    page.get_by_text("Named session verified").wait_for(timeout=30000)
    page.goto("http://localhost:5173/#/inventory/offline")
    page.get_by_role("button", name="Prepare this device while online").click()
    page.get_by_text("Prepared for:", exact=False).wait_for(timeout=30000)
    page.wait_for_function("navigator.serviceWorker.controller !== null")
    context.set_offline(True)
    page.locator("label").filter(has_text="Product").locator("select").select_option(fixture["product"])
    page.get_by_label("Actual full items").fill("1")
    page.get_by_label("Actual metres per roll").fill("4000")
    page.get_by_role("button", name="Review pending movement").click()
    page.get_by_role("button", name="Save pending movement").click()
    pending = "TEST ONLY - Task 19 QR · receive · 1 × 4000 m · Pending"
    page.get_by_text(pending, exact=False).wait_for()
    page.reload()
    page.get_by_text(pending, exact=False).wait_for()
    context.set_offline(False)
    page.get_by_text("TEST ONLY - Task 19 QR · receive · 1 × 4000 m · Synced", exact=False).wait_for(timeout=30000)
    page.get_by_role("button", name="Sync now").click()
    page.get_by_text("TEST ONLY - Task 19 QR · receive · 1 × 4000 m · Synced", exact=False).wait_for()
    assert not errors, errors
    context.close()
    browser.close()
print("PASS: restored app offline receipt survives reload and synchronizes")
