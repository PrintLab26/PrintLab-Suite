"""Synthetic restored-project browser test; credentials are read from stdin."""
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
    with page.expect_response(lambda response: "/functions/v1/username-login" in response.url) as sign_in:
        page.get_by_role("button", name="Sign in", exact=True).click()
    assert sign_in.value.ok, f"Username login returned HTTP {sign_in.value.status}"
    page.get_by_text("Named session verified").or_(page.get_by_role("alert")).or_(page.get_by_label("Authenticator code")).first.wait_for(timeout=30000)
    if page.get_by_role("alert").count():
        raise AssertionError("Sign-in showed an alert")
    if page.get_by_label("Authenticator code").count():
        raise AssertionError("Sign-in unexpectedly requires an authenticator")
    page.goto("http://localhost:5173/#/inventory/substrates")
    card = page.locator("article.substrate-card").filter(has_text="TEST ONLY - Task 19 QR")
    card.wait_for(timeout=30000)
    card.get_by_role("button", name="Receive", exact=True).click()
    page.get_by_label("Actual full items").fill("1")
    page.get_by_label("Actual metres per roll").fill("4000")
    page.get_by_role("button", name="Review receipt").click()
    page.get_by_text("Stock increase: 4000 m").wait_for()
    with page.expect_response(lambda response: "/rpc/receive_inventory" in response.url) as received:
        page.get_by_role("button", name="Confirm receipt").click()
    assert received.value.ok, "Receipt API failed"
    page.get_by_role("region", name="Receive stock").wait_for(state="hidden")
    page.get_by_role("button", name="Pick", exact=True).first.wait_for()
    card.get_by_role("button", name="Pick", exact=True).click()
    selection = page.get_by_label("Roll length taken")
    if selection.count():
        selection.select_option("0c8b8240-1502-4d7a-a6fe-b62d63ba0015")
    page.get_by_role("button", name="Review pick").click()
    page.get_by_text("Stock decrease: 1 × 4000 m").wait_for()
    with page.expect_response(lambda response: "/rpc/pick_inventory" in response.url) as picked:
        page.get_by_role("button", name="Confirm pick").click()
    assert picked.value.ok, "Pick API failed"
    page.get_by_role("region", name="Pick stock").wait_for(state="hidden")
    assert not errors, errors
    context.close()
    browser.close()
print("PASS: restored app synthetic Receive and Pick reviewed and confirmed")
