import { configDefaults, defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

export default defineConfig({
  plugins: [react(), {
    name: "printlab-offline-shell",
    apply: "build",
    generateBundle(_options, bundle) {
      const assets = [...new Set([...Object.keys(bundle), "index.html", "brand/favicon.svg", "brand/printlab-small-dark.svg", "brand/printlab-app-icon.svg", "fonts/PublicSans-Regular.ttf", "fonts/PublicSans-SemiBold.ttf", "fonts/PublicSans-Bold.ttf", "fonts/PublicSans-ExtraBold.ttf"])];
      const digestSource = createHash("sha256").update("offline-shell-v3-navigation");
      for (const [name, item] of Object.entries(bundle)) {
        digestSource.update(name).update(item.type === "chunk" ? item.code : item.source);
      }
      for (const name of assets.filter(name => !(name in bundle))) digestSource.update(readFileSync(name === "index.html" ? name : `public/${name}`));
      const digest = digestSource.digest("hex").slice(0, 16);
      const worker = `
const cacheName = ${JSON.stringify(`printlab-shell-${digest}`)};
const assets = ${JSON.stringify(assets)}.map(path => new URL(path, self.registration.scope).href);
self.addEventListener("install", event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(assets)));
});
self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith("printlab-shell-") && key !== cacheName).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  const scope = new URL(self.registration.scope);
  if (request.method === "GET" && request.mode === "navigate" && url.origin === scope.origin && url.pathname === scope.pathname) {
    event.respondWith(caches.open(cacheName).then(cache => cache.match(new URL("index.html", self.registration.scope).href, { ignoreVary: true }).then(response => response || fetch(request))));
    return;
  }
  if (request.method !== "GET" || !assets.includes(request.url)) return;
  event.respondWith(caches.open(cacheName).then(cache => cache.match(request, { ignoreVary: true }).then(response => response || fetch(request))));
});
`;
      this.emitFile({ type: "asset", fileName: "service-worker.js", source: worker });
    },
  }],
  build: {
    // The approved static prototype remains in /dist. Production builds use a
    // separate directory so Slice 1 cannot overwrite that protected baseline.
    outDir: "build",
    emptyOutDir: true,
  },
  test: {
    exclude: [...configDefaults.exclude, "scripts/backup-*.test.mjs", "scripts/restore-guarded.test.mjs", "scripts/restore-storage-policies.test.mjs", "src/domain/die-cut/legacy/tests/**"],
    pool: "threads",
    environment: "jsdom",
    setupFiles: "./src/shared/testing/setupTests.ts",
    css: true,
  },
});
