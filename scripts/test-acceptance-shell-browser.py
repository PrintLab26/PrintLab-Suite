"""Local-only shell checks; no external provider requests or credentials."""
from playwright.sync_api import sync_playwright

URL = "http://127.0.0.1:5196/"

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(channel="msedge", headless=True)
    for viewport in ({"width": 390, "height": 844}, {"width": 1280, "height": 720}):
        context = browser.new_context(viewport=viewport)
        context.route("**/*", lambda route: route.continue_() if route.request.url.startswith(URL) else route.abort())
        page = context.new_page()
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(URL, wait_until="load")
        page.get_by_role("heading", name="Operational attention").wait_for()
        page.keyboard.press("Tab")
        assert page.get_by_role("link", name="Skip to main content").evaluate("el => document.activeElement === el")
        page.keyboard.press("Enter")
        assert page.get_by_role("main").evaluate("el => document.activeElement === el")
        page.get_by_role("button", name="DA", exact=True).click()
        page.get_by_role("heading", name="Driftsoversigt").wait_for()
        assert page.locator("html").get_attribute("lang") == "da"
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        page.goto(URL + "#/sign-in")
        page.get_by_role("textbox", name="Brugernavn").wait_for()
        page.get_by_label("Adgangskode").wait_for()
        page.get_by_role("button", name="EN", exact=True).click()
        page.get_by_role("textbox", name="Username").wait_for()
        page.get_by_label("Password").wait_for()
        assert page.locator("html").get_attribute("lang") == "en"
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert not errors, errors
        context.close()
    browser.close()

print("PASS: local shell language, skip-link keyboard focus and desktop/mobile sign-in layout")
