"""Headless localhost-only regression for the built service worker."""
import base64
import json
import tempfile
import time
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright

URL = "http://127.0.0.1:5192/"

with sync_playwright() as playwright:
    profile = tempfile.TemporaryDirectory(prefix="printlab-offline-test-")
    context = playwright.chromium.launch_persistent_context(profile.name, channel="msedge", headless=True)
    context.route("**/*", lambda route: route.continue_() if route.request.url.startswith(URL) else route.abort())
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("console", lambda message: errors.append(message.text) if message.type == "error" else None)
    page.on("requestfailed", lambda request: errors.append(f"{request.url}: {request.failure}"))
    page.goto(URL, wait_until="load")
    page.get_by_role("heading", name="Operational attention").wait_for()
    page.wait_for_function("navigator.serviceWorker.controller !== null")
    context.set_offline(True)
    page.reload(wait_until="load")
    try:
        page.get_by_role("heading", name="Operational attention").wait_for(timeout=10000)
    except Exception:
        print(f"Offline reload errors: {errors}")
        raise
    if errors:
        raise AssertionError(f"Browser errors: {errors}")
    print("PASS: app shell reloads offline in headless Edge")
    context.close()
    profile.cleanup()

# A separate context uses synthetic HTTP responses, never a real login or backend.
with sync_playwright() as playwright:
    profile = tempfile.TemporaryDirectory(prefix="printlab-offline-test-")
    context = playwright.chromium.launch_persistent_context(profile.name, channel="msedge", headless=True)
    page = context.new_page()
    context.set_offline(False)
    calls = []
    sync_calls = []
    product_id = "00000000-0000-4000-8000-000000000011"
    group_id = "00000000-0000-4000-8000-000000000012"
    actor = "00000000-0000-4000-8000-000000000013"
    session_id = "00000000-0000-4000-8000-000000000014"
    coating_id = "00000000-0000-4000-8000-000000000015"
    coating_pick = "00000000-0000-4000-8000-000000000016"
    def backend(route):
        request = route.request
        parsed = urlparse(request.url)
        if request.url.startswith(URL):
            route.continue_()
            return
        if parsed.hostname != "wfthuzatvwvcfyszyogu.supabase.co":
            route.abort()
            return
        calls.append(parsed.path)
        query = parse_qs(parsed.query)
        if parsed.path.endswith("/auth/v1/logout"):
            route.fulfill(status=204, body="")
            return
        if parsed.path.endswith("/rpc/sync_offline_movement"):
            capture = json.loads(request.post_data)["p_capture"]
            sync_calls.append(capture)
            if len(sync_calls) == 1:
                route.fulfill(status=503, content_type="application/json", body=json.dumps({"message":"synthetic interruption"}))
            elif capture["productId"] == coating_id:
                route.fulfill(status=400, content_type="application/json", body=json.dumps({"code":"22023","message":"PRINTLAB_STOCK_UNAVAILABLE"}))
            else:
                route.fulfill(status=200, content_type="application/json", body=json.dumps({"status":"synced","movementId":1}))
            return
        if parsed.path.endswith("/rpc/inventory_dashboard_snapshot"):
            data = {"serverTime":"2026-12-01T10:00:00Z","products":[],"orders":[],"variances":[],"activity":[]}
        elif parsed.path.endswith("/rpc/get_my_access_context"):
            data = [{"username":"synthetic", "session_reference":session_id}]
        elif parsed.path.endswith("/material_products") and query.get("product_kind") == ["eq.substrate"]:
            data = [{"id":product_id,"version":1,"display_name":"TEST ONLY offline","storage_location":"TEST","low_stock_count":0,"is_archived":False,"supplier_manufacturer":"","supplier_product_code":"","reporting_group":"","technical_notes":"","substrate_specifications":{"width_mm":330,"material_family":"","appearance":"","thickness_micrometres":None,"grammage_g_per_m2":None,"treatment_specification":"","core_diameter_mm":None,"face_material_code":"","adhesive_code":"","liner_code":"","substrate_stock_groups":[{"id":group_id,"metres_per_roll":4000,"full_roll_count":2}]}}]
        elif parsed.path.endswith("/substrate_stock_groups"):
            data = [{"id":group_id,"product_id":product_id,"metres_per_roll":4000,"full_roll_count":2,"version":7}]
        elif parsed.path.endswith("/material_products") and query.get("product_kind") == ["eq.coating_adhesive"]:
            data = [{"id":coating_id,"version":2,"display_name":"TEST ONLY coating","storage_location":"TEST","low_stock_count":0,"is_archived":False,"coating_adhesive_specifications":{"kilograms_per_container":5,"coating_adhesive_stock":{"full_container_count":2}}}]
        elif parsed.path.endswith("/coating_adhesive_stock"):
            data = [{"product_id":coating_id,"full_container_count":2,"version":9}]
        elif parsed.path.endswith("/material_qr_pairs"):
            data = [{"product_id":coating_id,"receive_id":"00000000-0000-4000-8000-000000000017","pick_id":coating_pick}]
        elif any(parsed.path.endswith("/"+name) for name in ["material_products","inventory_orders"]):
            data = []
        else:
            raise AssertionError(f"Unexpected synthetic backend request: {parsed.path}")
        route.fulfill(status=200,content_type="application/json",body=json.dumps(data))
    context.route("**/*", backend)
    page.goto(URL)
    payload = base64.urlsafe_b64encode(json.dumps({"sub":actor,"session_id":session_id,"exp":int(time.time())+3600}).encode()).decode().rstrip("=")
    session = {"access_token":"test."+payload+".test","refresh_token":"synthetic","expires_at":int(time.time())+3600,"expires_in":3600,"token_type":"bearer","user":{"id":actor,"aud":"authenticated","role":"authenticated","app_metadata":{},"user_metadata":{}}}
    page.evaluate("(value) => localStorage.setItem('sb-wfthuzatvwvcfyszyogu-auth-token', JSON.stringify(value))", session)
    page.goto(URL+"#/inventory/offline")
    page.get_by_role("button",name="Prepare this device while online").click()
    page.get_by_text("Prepared for: synthetic", exact=False).wait_for()
    assert "/rest/v1/rpc/get_my_access_context" in calls
    page.wait_for_function("navigator.serviceWorker.controller !== null")
    online_call_count = len(calls)
    context.set_offline(True)
    page.reload(wait_until="load")
    page.get_by_text("Prepared for: synthetic", exact=False).wait_for()
    page.locator("label").filter(has_text="Product").locator("select").select_option(product_id)
    page.locator("label").filter(has_text="Action").locator("select").select_option("pick")
    page.locator("label").filter(has_text="Roll length").locator("select").select_option(group_id)
    page.get_by_role("button",name="Review pending movement").click()
    page.get_by_role("button",name="Save pending movement").click()
    page.get_by_text("TEST ONLY offline · pick · 1 × 4000 m", exact=False).wait_for()
    page.reload(wait_until="load")
    page.get_by_text("TEST ONLY offline · pick · 1 × 4000 m", exact=False).wait_for()
    page.locator("label").filter(has_text="Product").locator("select").select_option(product_id)
    page.locator("label").filter(has_text="Action").locator("select").select_option("receive")
    page.get_by_label("Actual full items").fill("2")
    page.get_by_label("Actual metres per roll").fill("4000")
    page.get_by_role("button",name="Review pending movement").click()
    page.get_by_role("button",name="Save pending movement").click()
    page.get_by_text("TEST ONLY offline · receive · 2 × 4000 m", exact=False).wait_for()
    page.get_by_label("Scanner input").fill("printlab-material:v1:"+coating_pick)
    page.get_by_role("button",name="Open cached code").click()
    page.get_by_role("button",name="Review pending movement").click()
    page.get_by_role("button",name="Save pending movement").click()
    page.get_by_text("TEST ONLY coating · pick · 1 × 5 kg", exact=False).wait_for()
    page.get_by_role("button",name="Sign out",exact=True).click()
    dialog = page.get_by_role("alertdialog",name="Pending movements before sign out")
    dialog.get_by_text("Some movements are not synchronized", exact=False).wait_for()
    dialog.get_by_role("button",name="Back").click()
    page.get_by_text("TEST ONLY coating · pick · 1 × 5 kg", exact=False).wait_for()
    context.close()
    context = playwright.chromium.launch_persistent_context(profile.name, channel="msedge", headless=True)
    context.set_offline(True)
    page = context.pages[0]
    page.goto(URL+"#/inventory/offline")
    page.get_by_text("TEST ONLY offline · pick · 1 × 4000 m", exact=False).wait_for()
    page.get_by_text("TEST ONLY offline · receive · 2 × 4000 m", exact=False).wait_for()
    page.get_by_text("TEST ONLY coating · pick · 1 × 5 kg", exact=False).wait_for()
    stored = page.evaluate("""async () => {
      const db = await new Promise((resolve, reject) => {
        const req = indexedDB.open('printlab-offline-v1');
        req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error);
      });
      const rows = await new Promise((resolve, reject) => {
        const req = db.transaction('queue').objectStore('queue').getAll();
        req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error);
      });
      db.close(); return rows;
    }""")
    assert len(stored) == 3
    assert len(calls) == online_call_count, "Offline capture must not call the backend"
    assert len({item["operationId"] for item in stored}) == 3
    for item in stored:
        assert item["userId"] == actor and item["sessionId"] == session_id
        assert (item["productId"],item["groupVersion"]) in [(product_id,7),(coating_id,9)]
        assert item["status"] == "pending" and item["deviceId"] and item["capturedAt"]
        assert "access_token" not in item and "refresh_token" not in item
    assert any(item["qrId"] == coating_pick for item in stored)
    print("PASS: mocked named-session snapshot, substrate Receive/Pick, coating QR Pick, and persistence after browser restart")
    page.goto(URL+"#/")
    context.route("**/*", backend)
    context.set_offline(False)
    page.wait_for_function("() => navigator.onLine")
    page.wait_for_timeout(500)
    assert len(sync_calls) == 1, "Reconnect on another page must attempt synchronization"
    page.goto(URL+"#/inventory/offline")
    page.get_by_text("TEST ONLY offline · pick · 1 × 4000 m · Synced", exact=False).wait_for()
    page.get_by_text("TEST ONLY offline · receive · 2 × 4000 m · Synced", exact=False).wait_for()
    page.get_by_text("TEST ONLY coating · pick · 1 × 5 kg · Needs review", exact=False).wait_for()
    assert sync_calls[0] == sync_calls[1], "Retry must preserve the entire operation"
    page.reload(wait_until="load")
    page.get_by_text("TEST ONLY coating · pick · 1 × 5 kg · Needs review", exact=False).wait_for()
    page.get_by_role("button",name="Sign out",exact=True).click()
    page.get_by_role("button",name="Leave pending and sign out").click()
    page.get_by_text("Sign in and prepare this device online first.").wait_for()
    retained = page.evaluate("""async () => {
      const db = await new Promise((resolve, reject) => { const req = indexedDB.open('printlab-offline-v1'); req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });
      const rows = await new Promise((resolve, reject) => { const req = db.transaction('queue').objectStore('queue').getAll(); req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });
      db.close(); return rows;
    }""")
    assert any(item.get("syncStatus") == "review" for item in retained), "Sign out must retain unresolved movements"
    print("PASS: reconnect, interrupted retry with identical operation, conflict and restart persistence (mocked backend)")
    context.close()
    profile.cleanup()
