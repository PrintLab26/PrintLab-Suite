"""Local-only rendering check using intercepted synthetic provider responses."""
import base64
import json
import time

from playwright.sync_api import sync_playwright


def encode(value):
    return base64.urlsafe_b64encode(json.dumps(value).encode()).decode().rstrip("=")


token = ".".join([encode({"alg": "none"}), encode({
    "sub": "00000000-0000-4000-8000-000000000001", "aal": "aal1",
    "exp": int(time.time()) + 3600,
}), "synthetic"])
user = {
    "id": "00000000-0000-4000-8000-000000000001", "aud": "authenticated",
    "role": "authenticated", "app_metadata": {}, "user_metadata": {},
    "factors": [{"id": "synthetic-factor", "factor_type": "totp",
                 "status": "verified", "created_at": "2026-01-01T00:00:00Z",
                 "updated_at": "2026-01-01T00:00:00Z"}],
}
session = {"access_token": token, "refresh_token": "synthetic",
           "expires_at": int(time.time()) + 3600, "expires_in": 3600,
           "token_type": "bearer", "user": user}

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(channel="msedge", headless=True)
    context = browser.new_context(viewport={"width": 390, "height": 844})
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda _: errors.append("pageerror"))

    def route_handler(route):
        url = route.request.url
        if url.startswith("http://127.0.0.1:5173/"):
            route.continue_()
        elif "/rest/v1/rpc/get_my_access_context" in url:
            route.fulfill(status=200, json=[{"permission_codes": ["users.manage"], "assurance_level": "aal1"}])
        elif "/auth/v1/user" in url:
            route.fulfill(status=200, json=user)
        else:
            route.abort()

    page.route("**/*", route_handler)
    page.add_init_script(
        "localStorage.setItem('sb-wfthuzatvwvcfyszyogu-auth-token', "
        + json.dumps(json.dumps(session)) + ");"
    )
    page.goto("http://127.0.0.1:5173/#/access-management", wait_until="domcontentloaded")
    page.get_by_role("heading", name="Authenticator verification").wait_for()
    assert page.get_by_label("Authenticator code").count() == 1
    assert page.get_by_role("button", name="Verify").count() == 1
    assert not page.get_by_text("Users and active sessions").count()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.get_by_label("Authenticator code").focus()
    assert page.get_by_label("Authenticator code").evaluate("(element) => document.activeElement === element")
    page.set_viewport_size({"width": 1280, "height": 720})
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    assert not errors, errors
    context.close()
    browser.close()
print("Local mocked protected challenge passed phone/desktop, focus, labels, and page-error checks.")
