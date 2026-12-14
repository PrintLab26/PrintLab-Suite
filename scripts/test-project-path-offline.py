"""Verify a locally built project-path shell with no provider requests."""
import functools
import http.server
import pathlib
import threading
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[1] / "tmp" / "project-path-build"
PREFIX = "/PrintLab-Suite/"


class Handler(http.server.SimpleHTTPRequestHandler):
    def translate_path(self, path):
        if not path.startswith(PREFIX):
            return str(ROOT / "nonexistent-root-path")
        return super().translate_path("/" + path[len(PREFIX):])

    def log_message(self, _format, *args):
        pass


server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Handler, directory=str(ROOT)))
thread = threading.Thread(target=server.serve_forever, daemon=True)
thread.start()
url = f"http://127.0.0.1:{server.server_port}{PREFIX}"
try:
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel="msedge", headless=True)
        for viewport in ({"width": 1280, "height": 720}, {"width": 390, "height": 844}):
            context = browser.new_context(viewport=viewport)
            context.route("**/*", lambda route: route.continue_() if route.request.url.startswith(url) else route.abort())
            page = context.new_page()
            errors = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.goto(url, wait_until="load")
            page.get_by_role("heading", name="Operational attention").wait_for()
            page.wait_for_function("navigator.serviceWorker.controller !== null")
            assert page.evaluate("navigator.serviceWorker.controller.scriptURL.endsWith('/PrintLab-Suite/service-worker.js')")
            assert page.locator(".sidebar .brand img").evaluate("img => img.complete && img.naturalWidth > 0 && new URL(img.src).pathname === '/PrintLab-Suite/brand/printlab-small-dark.svg'")
            assert page.locator(".mobile-brand img").evaluate("img => img.complete && img.naturalWidth > 0 && new URL(img.src).pathname === '/PrintLab-Suite/brand/printlab-app-icon.svg'")
            context.set_offline(True)
            page.goto(url + "#/sign-in", wait_until="load")
            page.get_by_role("textbox", name="Username").wait_for()
            page.reload(wait_until="load")
            page.get_by_role("textbox", name="Username").wait_for()
            assert page.locator(".sidebar .brand img").evaluate("img => img.complete && img.naturalWidth > 0")
            assert page.locator(".mobile-brand img").evaluate("img => img.complete && img.naturalWidth > 0")
            assert not errors, errors
            context.close()
        browser.close()
finally:
    server.shutdown()
    server.server_close()
print("PASS: project-path worker and brand images load online and after offline navigation on desktop and mobile")
