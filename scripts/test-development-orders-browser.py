"""Headless fake-data Development order test; credentials are read from stdin."""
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
    context=browser.new_context()
    page=context.new_page()
    errors=[]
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
    page.goto("http://127.0.0.1:5173/#/inventory/orders?product="+fixture["product"])
    page.get_by_text("Register order",exact=True).or_(page.get_by_label("Authenticator code")).first.wait_for()
    if page.get_by_label("Authenticator code").count():
        page.get_by_label("Authenticator code").fill(totp(fixture["secret"]))
        page.get_by_role("button",name="Verify",exact=True).click()
    if not fixture["reuse"]:
        page.get_by_label("Rolls ordered").fill("2")
        page.get_by_label("Metres per roll").fill("4000")
        page.get_by_label("Expected delivery").fill("2099-12-01")
        page.get_by_label("Supplier reference").fill(fixture["reference"])
        page.get_by_label("Notes").fill("TEST ONLY - Task 24 synthetic order")
        page.get_by_role("button",name="Review order").click()
        page.get_by_role("button",name="Confirm",exact=True).click()
    page.locator("article").filter(has_text=fixture["reference"]).get_by_text("Awaiting delivery",exact=False).wait_for()
    print("STAGE created",flush=True)
    page.goto("http://127.0.0.1:5173/#/inventory/substrates")
    card=page.locator("article").filter(has_text="TEST ONLY - Task 19 QR")
    card.get_by_role("button",name="Receive",exact=True).click()
    select=page.get_by_label("Pending order (optional)")
    select.locator("option").filter(has_text=fixture["reference"]).wait_for(state="attached")
    select.select_option(label=select.locator("option").filter(has_text=fixture["reference"]).inner_text())
    page.get_by_label("Actual full items").fill("1")
    page.get_by_role("button",name="Review receipt").click()
    page.get_by_role("button",name="Confirm receipt").click()
    page.get_by_role("heading",name="Receive · TEST ONLY - Task 19 QR",exact=False).wait_for(state="hidden")
    print("STAGE received",flush=True)
    page.goto("http://127.0.0.1:5173/#/inventory/orders")
    order=page.locator("article").filter(has_text=fixture["reference"])
    order.get_by_text("Partially received",exact=False).wait_for()
    page.get_by_role("button",name="Manage orders").click()
    page.get_by_label("Reason").fill("TEST ONLY - remainder not delivered")
    page.locator("div").filter(has_text=fixture["reference"]).filter(has=page.get_by_role("button",name="Close remainder")).last.get_by_role("button",name="Close remainder").click()
    page.get_by_role("button",name="Confirm",exact=True).click()
    order.get_by_text("Remainder closed",exact=False).wait_for()
    if errors: raise AssertionError("Page errors during order test")
    context.close();browser.close()
print("PASS: protected order creation, partial receipt and remainder closure")
