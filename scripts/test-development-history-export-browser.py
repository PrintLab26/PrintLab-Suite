"""Authenticated fake-Development download; credentials arrive only on stdin."""
import base64
import csv
import hashlib
import hmac
import io
import json
import struct
import sys
import time
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

fixture = json.load(sys.stdin)
product = "19000000-0000-4000-8000-000000000001"

def totp(secret):
    key = base64.b32decode(secret.upper() + "=" * (-len(secret) % 8))
    digest = hmac.new(key, struct.pack(">Q", int(time.time()) // 30), hashlib.sha1).digest()
    offset = digest[-1] & 15
    return str((struct.unpack(">I", digest[offset:offset + 4])[0] & 0x7fffffff) % 1000000).zfill(6)

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(channel="msedge", headless=True)
    context = browser.new_context(accept_downloads=True)
    context.route("**/*", lambda route: route.continue_() if urlparse(route.request.url).hostname in ("127.0.0.1", "wfthuzatvwvcfyszyogu.supabase.co") else route.abort())
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda _: errors.append("page error"))
    page.goto("http://127.0.0.1:5174/#/sign-in")
    page.get_by_label("Username").fill(fixture["username"])
    page.get_by_label("Password").fill(fixture["password"])
    page.get_by_role("button", name="Sign in", exact=True).click()
    page.get_by_text("Named session verified").or_(page.get_by_label("Authenticator code")).first.wait_for()
    if page.get_by_label("Authenticator code").count():
        page.get_by_label("Authenticator code").fill(totp(fixture["secret"]))
        page.get_by_role("button", name="Verify", exact=True).click()
    page.get_by_text("Named session verified").wait_for()
    page.goto("http://127.0.0.1:5174/#/inventory/history")
    page.get_by_role("option", name="TEST ONLY - Task 19 QR · 330 mm").wait_for(state="attached")
    page.locator('label:has(> span:text-is("Product")) select').select_option(product)
    page.locator('label:has(> span:text-is("Category")) select').select_option("substrate")
    page.locator('label:has(> span:text-is("Movement type")) select').select_option("receive")
    page.get_by_role("link", name="Export history CSV").click()
    page.get_by_role("button", name="Download CSV").or_(page.get_by_label("Authenticator code")).first.wait_for()
    if page.get_by_label("Authenticator code").count():
        page.get_by_label("Authenticator code").fill(totp(fixture["secret"]))
        page.get_by_role("button", name="Verify", exact=True).click()
    with page.expect_download() as info:
        page.get_by_role("button", name="Download CSV").click()
    download = info.value
    name = download.suggested_filename
    prefix = "printlab-inventory-history-"
    assert name.startswith(prefix) and name.endswith(".csv")
    rows = list(csv.DictReader(io.StringIO(download.path().read_text(encoding="utf-8"))))
    assert rows and all(row["product_id"] == product and row["category"] == "substrate" and row["movement_type"] == "receive" for row in rows)
    assert not errors
    export_id = name[len(prefix):-4]
    context.close()
    browser.close()
print(export_id)
