"""Authenticated fake-Development label preset test; credentials via stdin only."""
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
    context = browser.new_context(viewport={"width": 1280, "height": 800})
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append("page error"))
    page.goto("http://127.0.0.1:5174/#/sign-in")
    page.get_by_label("Username").fill(fixture["username"])
    page.get_by_label("Password").fill(fixture["password"])
    page.get_by_role("button", name="Sign in", exact=True).click()
    page.get_by_text("Named session verified").or_(page.get_by_label("Authenticator code")).first.wait_for()
    if page.get_by_label("Authenticator code").count():
        page.get_by_label("Authenticator code").fill(totp(fixture["secret"]))
        page.get_by_role("button", name="Verify", exact=True).click()
    page.get_by_text("Named session verified").wait_for()
    page.goto("http://127.0.0.1:5174/#/calculators/labels/settings")
    page.get_by_label("Product name").or_(page.get_by_label("Authenticator code")).first.wait_for()
    if page.get_by_label("Authenticator code").count():
        page.get_by_label("Authenticator code").fill(totp(fixture["secret"]))
        page.get_by_role("button", name="Verify", exact=True).click()
    page.get_by_label("Product name").fill(fixture["label"])
    page.get_by_label("Max lanes").fill("6")
    page.get_by_label("Labels per click").fill("24")
    page.get_by_label("Extra setup clicks").fill("18")
    with page.expect_response(lambda response: "/rpc/save_label_calculator_preset" in response.url and response.request.method == "POST") as saved:
        page.get_by_role("button", name="Save preset").click()
    assert saved.value.ok
    row = page.locator("li").filter(has_text=fixture["label"])
    row.get_by_text("Active", exact=False).wait_for()
    row.get_by_role("button", name="Edit").click()
    page.get_by_label("Extra setup clicks").fill("30")
    with page.expect_response(lambda response: "/rpc/save_label_calculator_preset" in response.url and response.request.method == "POST") as saved:
        page.get_by_role("button", name="Save preset").click()
    assert saved.value.ok
    page.get_by_role("heading", name="New preset").wait_for()
    page.reload()
    row.get_by_role("button", name="Edit").click()
    assert page.get_by_label("Extra setup clicks").input_value() == "30"
    page.get_by_label("Active", exact=True).uncheck()
    with page.expect_response(lambda response: "/rpc/save_label_calculator_preset" in response.url and response.request.method == "POST") as saved:
        page.get_by_role("button", name="Save preset").click()
    assert saved.value.ok
    row.get_by_text("Inactive", exact=False).wait_for()
    page.goto("http://127.0.0.1:5174/#/calculators/labels")
    page.get_by_role("heading", name="Label Calculator").wait_for()
    assert page.locator(".label-calculator-page option").filter(has_text=fixture["label"]).count() == 0
    page.goto("http://127.0.0.1:5174/#/calculators/labels/settings")
    row.get_by_role("button", name="Edit").click()
    page.get_by_label("Active", exact=True).check()
    with page.expect_response(lambda response: "/rpc/save_label_calculator_preset" in response.url and response.request.method == "POST") as saved:
        page.get_by_role("button", name="Save preset").click()
    assert saved.value.ok
    row.get_by_text("Active", exact=False).wait_for()
    page.reload()
    row.get_by_role("button", name="Edit").click()
    assert page.get_by_label("Extra setup clicks").input_value() == "30"
    for width in (1280, 390):
        page.set_viewport_size({"width": width, "height": 844})
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        inputs = page.locator(".label-preset-form input:not([type=checkbox])")
        for i in range(inputs.count() - 1):
            a, b = inputs.nth(i).bounding_box(), inputs.nth(i + 1).bounding_box()
            assert a and b and a["y"] + a["height"] <= b["y"]
    if errors: raise AssertionError("Page errors during preset test")
    context.close(); browser.close()
print("PASS: authenticated create, edit, reload, deactivation, reactivation and desktop/phone form checks")
