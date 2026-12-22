
const cacheName = "printlab-shell-9232a19fe64d6292";
const assets = ["assets/index-C3c5YDxD.js","assets/DieCreatePage-BdK-vPxX.js","assets/DieCutDesigner-SR-AskDF.js","assets/DieDraftsPage-CNUHVzMO.js","assets/DieLibraryPage-wmhWLo_k.js","assets/DieProfilesPage-ZmPqYxHA.js","assets/DieRecordDesignerPage-Cqh6cNj_.js","assets/draftStore-C8TbRv1V.js","assets/libraryModel-k0B7VsvN.js","assets/libraryText-DKEMMIfv.js","assets/DieCutDesigner-IKe5OU0O.css","assets/index-ByhaBdQO.css","assets/libraryText-3MNLlsNy.css","index.html","brand/favicon.svg","brand/printlab-small-dark.svg","brand/printlab-app-icon.svg","fonts/PublicSans-Regular.ttf","fonts/PublicSans-SemiBold.ttf","fonts/PublicSans-Bold.ttf","fonts/PublicSans-ExtraBold.ttf"].map(path => new URL(path, self.registration.scope).href);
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
