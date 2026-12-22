
const cacheName = "printlab-shell-5a238812f0b1d36a";
const assets = ["assets/index-CHm_Kdgf.js","assets/DieCreatePage-DqTUTyug.js","assets/DieCutDesigner-B3U0uRci.js","assets/DieDraftsPage-Bi-OTA0E.js","assets/DieLibraryPage-DUwMBznz.js","assets/DieProfilesPage-CkE1gUSO.js","assets/DieRecordDesignerPage-BmdY9qBY.js","assets/draftStore-C8TbRv1V.js","assets/libraryModel-k0B7VsvN.js","assets/libraryText-rDcl8lRR.js","assets/DieCutDesigner-IKe5OU0O.css","assets/index-mKpSe_Xa.css","assets/libraryText-3MNLlsNy.css","index.html","brand/favicon.svg","brand/printlab-small-dark.svg","brand/printlab-app-icon.svg","fonts/PublicSans-Regular.ttf","fonts/PublicSans-SemiBold.ttf","fonts/PublicSans-Bold.ttf","fonts/PublicSans-ExtraBold.ttf"].map(path => new URL(path, self.registration.scope).href);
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
