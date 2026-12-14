"""Synthetic import approval and withdrawal; credentials arrive via stdin."""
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
    page=browser.new_page();errors=[]
    page.on("pageerror",lambda _:errors.append("page error"))
    page.goto("http://127.0.0.1:5173/#/sign-in")
    page.get_by_label("Username").fill(fixture["username"]);page.get_by_label("Password").fill(fixture["password"])
    page.get_by_role("button",name="Sign in",exact=True).click()
    page.get_by_text("Named session verified").or_(page.get_by_label("Authenticator code")).first.wait_for()
    if page.get_by_label("Authenticator code").count():
        page.get_by_label("Authenticator code").fill(totp(fixture["secret"]));page.get_by_role("button",name="Verify",exact=True).click()
    page.get_by_text("Named session verified").wait_for()
    page.goto("http://127.0.0.1:5173/#/inventory/import")
    page.get_by_label("Material type").or_(page.get_by_label("Authenticator code")).first.wait_for()
    if page.get_by_label("Authenticator code").count():
        page.get_by_label("Authenticator code").fill(totp(fixture["secret"]));page.get_by_role("button",name="Verify",exact=True).click()
    page.get_by_label("Material type").select_option("coating_adhesive")
    source=f'name,place,min,count,kg\n{fixture["product"]},TEST,1,2,5'.encode()
    page.get_by_label("CSV file").set_input_files({"name":"synthetic.csv","mimeType":"text/csv","buffer":source})
    page.get_by_text("Map columns").wait_for()
    for label,index in [("Product name","0"),("Storage location","1"),("Low-stock threshold","2"),("Full rolls or containers","3"),("Kilograms per container","4")]:
        page.locator("label").filter(has=page.locator("span",has_text=label)).locator("select").select_option(index)
    page.get_by_label("Physical count (row 2)").fill("3")
    page.get_by_role("button",name="Review approval").click();page.get_by_role("button",name="Approve import").click()
    page.get_by_text("Import approved. Reload the catalogue to see the opening stock.").wait_for()
    page.get_by_role("button",name="Load import records").click()
    row=page.locator("li").filter(has_text="Approved").first
    row.get_by_role("button",name="Review evidence").click()
    page.get_by_label("Withdrawal reason").fill("TEST ONLY synthetic withdrawal")
    page.get_by_role("button",name="Review withdrawal").click();page.get_by_role("button",name="Confirm withdrawal").click()
    page.get_by_text("Withdrawn",exact=False).first.wait_for()
    if errors: raise AssertionError("Page errors during import test")
    browser.close()
print("PASS: real Development import approval, evidence view and withdrawal")
