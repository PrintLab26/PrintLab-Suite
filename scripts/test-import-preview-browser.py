"""Local headless preview test with synthetic, intercepted provider responses."""
import base64, json, time
from playwright.sync_api import sync_playwright

def encode(value):
    return base64.urlsafe_b64encode(json.dumps(value).encode()).decode().rstrip("=")
token = ".".join([encode({"alg":"none"}),encode({"sub":"00000000-0000-4000-8000-000000000001","aal":"aal2","exp":int(time.time())+3600}),"synthetic"])
user={"id":"00000000-0000-4000-8000-000000000001","aud":"authenticated","role":"authenticated","app_metadata":{},"user_metadata":{}}
session={"access_token":token,"refresh_token":"synthetic","expires_at":int(time.time())+3600,"expires_in":3600,"token_type":"bearer","user":user}
with sync_playwright() as playwright:
    browser=playwright.chromium.launch(channel="msedge",headless=True)
    context=browser.new_context(viewport={"width":390,"height":844})
    page=context.new_page(); errors=[]; imports=[]
    page.on("pageerror",lambda _:errors.append("page error"))
    def handle(route):
        url=route.request.url
        if url.startswith("http://127.0.0.1:5173/"): route.continue_()
        elif "/rest/v1/rpc/import_preview_access" in url: route.fulfill(status=200,json="ready")
        elif "/rest/v1/rpc/withdrawn_import_product_ids" in url: route.fulfill(status=200,json=[])
        elif "/rest/v1/rpc/approve_inventory_import" in url:
            request=route.request.post_data_json
            assert request["p_counts"]==[3] and request["p_skips"]==[None]
            imports.append(request)
            route.fulfill(status=200,json=request["p_id"])
        elif "/rest/v1/rpc/list_inventory_imports" in url: route.fulfill(status=200,json=[{"id":imports[0]["p_id"],"approved_at":"TEST ONLY","withdrawn_at":None,"summary":{}}] if imports else [])
        elif "/rest/v1/rpc/read_inventory_import" in url: route.fulfill(status=200,json={"file_base64":"U1lOVEhFVElD","mapping":{},"validation":{},"reconciliation":{},"summary":{},"withdrawal_reason":None})
        elif "/rest/v1/rpc/withdraw_inventory_import" in url: route.fulfill(status=200,json=True)
        elif "/rest/v1/material_products" in url: route.fulfill(status=200,json=[])
        elif "/auth/v1/user" in url: route.fulfill(status=200,json=user)
        else: route.abort()
    page.route("**/*",handle)
    page.add_init_script("localStorage.setItem('sb-wfthuzatvwvcfyszyogu-auth-token',"+json.dumps(json.dumps(session))+");")
    page.goto("http://127.0.0.1:5173/#/inventory/import")
    page.get_by_label("Material type").select_option("coating_adhesive")
    page.get_by_label("CSV file").set_input_files({"name":"synthetic.csv","mimeType":"text/csv","buffer":b"name,place,min,count,kg\nTEST ONLY,X,1,2,5"})
    page.get_by_text("Map columns").wait_for()
    for label,index in [("Product name","0"),("Storage location","1"),("Low-stock threshold","2"),("Full rolls or containers","3"),("Kilograms per container","4")]: page.locator("label").filter(has=page.locator("span",has_text=label)).locator("select").select_option(index)
    page.get_by_text("Ready for review").wait_for()
    assert page.get_by_text("Proposed create: 1",exact=False).count()==1
    page.get_by_label("Physical count (row 2)").fill("3")
    page.get_by_role("button",name="Review approval").click()
    assert not imports
    page.get_by_role("button",name="Approve import").click()
    page.get_by_text("Import approved. Reload the catalogue to see the opening stock.").wait_for()
    assert len(imports)==1
    page.get_by_role("button",name="Load import records").click()
    page.get_by_role("button",name="Review evidence").click()
    page.get_by_label("Withdrawal reason").fill("TEST ONLY correction")
    page.get_by_role("button",name="Review withdrawal").click()
    page.get_by_role("button",name="Confirm withdrawal").click()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.get_by_role("button",name="Discard preview").click()
    assert page.get_by_text("Product name: TEST ONLY",exact=True).count()==0
    assert not errors,errors
    context.close();browser.close()
print("PASS: synthetic CSV mapping, physical count, approval, evidence, withdrawal and mobile layout with mocked backend")
