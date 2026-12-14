// Run after npm run build. Exercise the generated worker without a browser.
import { readFileSync, existsSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { strict as assert } from "node:assert";

const listeners = {};
const entries = new Map();
const scope = "https://offline-test.invalid/";
const store = {
  addAll: async urls => { for (const url of urls) {
    const name = new URL(url).pathname.slice(1);
    assert(existsSync(`build/${name}`), `Missing precached asset: ${name}`);
    entries.set(url, readFileSync(`build/${name}`));
  } },
  match: async (request, options) => options?.ignoreVary ? entries.get(typeof request === "string" ? request : request.url) : undefined,
};
const caches = { open: async () => store, keys: async () => [], delete: async () => true };
const self = { registration: { scope }, clients: { claim: async () => {} }, addEventListener: (name, handler) => { listeners[name] = handler; } };
runInNewContext(readFileSync("build/service-worker.js","utf8"), { self, caches, URL, fetch: () => { throw new Error("Unexpected network fetch"); }, Promise });
let install;
listeners.install({waitUntil: promise => {install = promise;}});
await install;
const html = readFileSync("build/index.html","utf8");
const js = html.match(/src="([^"]+\.js)"/)?.[1];
const css = html.match(/href="([^"]+\.css)"/)?.[1];
assert(js && css, "Built page must reference the application assets");
async function cached(url, mode = "no-cors") {
  let response;
  listeners.fetch({request:{method:"GET",url,mode},respondWith: promise => {response = promise;}});
  assert(response, `Worker did not handle ${url}`);
  return await response;
}
assert((await cached(scope,"navigate")).includes(Buffer.from('<div id="root">')), "Navigation must return the built shell");
assert((await cached(scope+"?test=1","navigate")).includes(Buffer.from('<div id="root">')), "Navigation with a query must return the built shell");
assert((await cached(new URL(js,scope).href)).length > 0, "Script must be cached");
assert((await cached(new URL(css,scope).href)).length > 0, "Styles must be cached");
let intercepted = false;
listeners.fetch({request:{method:"GET",url:"https://example.invalid/private",mode:"cors"},respondWith: () => {intercepted = true;}});
assert(!intercepted, "Remote API responses must not be cached");
console.log("PASS: generated worker caches shell, script and styles and excludes remote responses");
