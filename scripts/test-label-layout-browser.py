"""Local layout checks using a synthetic preset response; no real backend access."""
from playwright.sync_api import sync_playwright

URL = "http://127.0.0.1:5174/"
PRESET = {"id": "synthetic", "label": "TEST ONLY Standard", "max_lanes": 8,
          "labels_per_click": 240, "extra_clicks": 15, "calculation_type": "standard",
          "active": True, "version": 1}
PENTA = {"id": "penta", "label": "TEST ONLY Penta", "max_lanes": 6,
         "labels_per_click": 24, "extra_clicks": 18, "calculation_type": "penta-petit",
         "active": True, "version": 1}

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(channel="msedge", headless=True)
    for viewport in ({"width": 320, "height": 800}, {"width": 390, "height": 844}, {"width": 1280, "height": 800}):
        context = browser.new_context(viewport=viewport)
        def route_request(route):
            if route.request.url.startswith(URL):
                route.continue_()
            elif "/rpc/list_label_calculator_presets" in route.request.url:
                route.fulfill(status=200, json=[PRESET, PENTA], headers={"access-control-allow-origin": "*"})
            else:
                route.abort()
        context.route("**/*", route_request)
        page = context.new_page()
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(URL + "#/calculators/labels", wait_until="load")
        page.get_by_role("option", name="TEST ONLY Standard").wait_for(state="attached")
        page.locator(".label-calculator-page select").select_option("synthetic")
        page.get_by_label("Total labels").fill("10000")
        page.get_by_label("Lanes for this design").fill("1")
        assert page.get_by_text("500", exact=True).is_visible()
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        inputs = page.locator(".label-calculator-design input")
        assert inputs.count() == 2
        first, second = inputs.nth(0).bounding_box(), inputs.nth(1).bounding_box()
        assert first and second
        assert first["x"] + first["width"] <= second["x"] or first["y"] + first["height"] <= second["y"]
        table = page.get_by_role("region", name="Calculation results")
        assert table.evaluate("el => el.scrollWidth >= el.clientWidth")
        page.locator(".label-calculator-page select").select_option("penta")
        page.get_by_label("Total labels").fill("10000")
        page.get_by_label("Lanes for this design").fill("2")
        assert "1.270" in page.locator(".label-calculator-page").inner_text()
        assert page.get_by_text("5.080", exact=True).count() == 2
        page.get_by_role("button", name="Switch to dark theme").click()
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert not errors, errors
        context.close()
    browser.close()
print("PASS: synthetic standard and Penta calculator layouts at 320px, 390px and 1280px; no document overflow")
