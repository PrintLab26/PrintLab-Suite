"""Local synthetic scanner-input workflow; no camera or provider requests."""
from playwright.sync_api import sync_playwright

URL = "http://127.0.0.1:5197/"
QR = "11111111-1111-4111-8111-111111111111"
RECEIVE_QR = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
PRODUCT = "22222222-2222-4222-8222-222222222222"
GROUP = "33333333-3333-4333-8333-333333333333"
product = {"id": PRODUCT, "version": 1, "display_name": "TEST ONLY substrate",
           "storage_location": "TEST", "low_stock_count": 0, "is_archived": False,
           "substrate_specifications": {"width_mm": 330, "substrate_stock_groups": [
               {"id": GROUP, "metres_per_roll": 4000, "full_roll_count": 2},
               {"id": "44444444-4444-4444-8444-444444444444", "metres_per_roll": 8000, "full_roll_count": 1}]}}

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(channel="msedge", headless=True)
    context = browser.new_context(viewport={"width": 375, "height": 812})
    page = context.new_page()
    calls = []
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))

    def handle(route):
        url = route.request.url
        if url.startswith(URL):
            route.continue_()
        elif "/rpc/resolve_material_qr" in url:
            calls.append("resolve")
            action = "receive" if route.request.post_data_json["qr_id"] == RECEIVE_QR else "pick"
            route.fulfill(status=200, json=[{"product_id": PRODUCT, "product_kind": "substrate", "action": action}])
        elif "/rest/v1/material_products" in url:
            route.fulfill(status=200, json=[product])
        elif "/rpc/pick_inventory_qr" in url:
            data = route.request.post_data_json
            assert data["qr_id"] == QR and data["product_id"] == PRODUCT and data["stock_group_id"] == GROUP
            calls.append("pick")
            route.fulfill(status=200, json=1)
        elif "/rest/v1/inventory_orders" in url:
            route.fulfill(status=200, json=[])
        elif "/rpc/receive_inventory_qr" in url:
            data = route.request.post_data_json
            assert data["qr_id"] == RECEIVE_QR and data["product_id"] == PRODUCT and data["item_count"] == 2 and data["metres_per_roll"] == 4000
            calls.append("receive")
            route.fulfill(status=200, json=2)
        else:
            route.abort()

    context.route("**/*", handle)
    page.goto(URL + "#/inventory/scan", wait_until="load")
    page.get_by_label("Scanner input").fill("invalid")
    page.get_by_role("button", name="Open scanned code").click()
    page.get_by_role("alert").get_by_text("No stock was changed", exact=False).wait_for()
    assert calls == []
    page.get_by_label("Scanner input").fill("printlab-material:v1:" + QR)
    page.get_by_role("button", name="Open scanned code").click()
    page.get_by_role("button", name="Review pick").wait_for()
    pick_label = page.get_by_label("Roll length taken").locator("..").locator("span").bounding_box()
    pick_control = page.get_by_label("Roll length taken").bounding_box()
    assert pick_label and pick_control and pick_control["y"] >= pick_label["y"] + pick_label["height"]
    assert pick_control["width"] >= 200 and pick_control["height"] >= 44
    page.get_by_label("Roll length taken").select_option(GROUP)
    assert calls == ["resolve"]
    page.get_by_role("button", name="Review pick").click()
    page.get_by_text("Stock decrease: 1 × 4000 m").wait_for()
    assert calls == ["resolve"]
    page.get_by_role("button", name="Confirm pick").click()
    page.get_by_role("status").get_by_text("Movement confirmed.").wait_for()
    assert calls == ["resolve", "pick"] and not errors
    page.get_by_label("Scanner input").fill("printlab-material:v1:" + RECEIVE_QR)
    page.get_by_role("button", name="Open scanned code").click()
    page.get_by_label("Actual full items").wait_for()
    fields = page.locator('[aria-label="Receive stock"] > label')
    assert fields.count() == 3
    previous_bottom = 0
    for field in fields.all():
        label = field.locator("span").bounding_box()
        control = field.locator("input, select").bounding_box()
        assert label and control
        assert label["y"] >= previous_bottom and control["y"] >= label["y"] + label["height"]
        assert control["width"] >= 200 and control["height"] >= 44
        assert control["x"] >= 0 and control["x"] + control["width"] <= 375
        previous_bottom = control["y"] + control["height"]
    page.get_by_label("Actual full items").fill("2")
    page.get_by_label("Actual metres per roll").fill("4000")
    page.get_by_role("button", name="Review receipt").click()
    page.get_by_text("Stock increase: 8000 m").wait_for()
    assert calls == ["resolve", "pick", "resolve"]
    page.get_by_role("button", name="Confirm receipt").click()
    page.get_by_role("status").get_by_text("Movement confirmed.").wait_for()
    assert calls == ["resolve", "pick", "resolve", "receive"] and not errors
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    nav = page.locator(".mobile-navigation").bounding_box()
    assert nav and page.evaluate("parseFloat(getComputedStyle(document.body).paddingBottom)") >= nav["height"]
    assert all(link.bounding_box()["height"] >= 44 for link in page.locator(".mobile-navigation a").all())
    context.close()
    browser.close()

print("PASS: invalid scanner input and explicit synthetic QR Pick and Receive confirmations")
