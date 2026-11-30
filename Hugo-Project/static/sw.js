/* Offline-after-first-load shell. Documents, styles and the unhashed Vite
   entry use network-first so a deploy cannot mix old CSS with new markup;
   content-hashed assets remain stale-while-revalidate. */
const CACHE = "atlas-v10";
const SHELL = [
  "/", "/manifest.webmanifest", "/art/logo-128.png", "/art/icon-192.png",
  "/art/logo.png", "/atlas.css", "/living.css", "/lobby.css",
  "/art/lobby-village.jpg", "/art/loading-scene.jpg", "/art/lobby-reference-scene.jpg",
];
self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE)
    .then(cache => Promise.allSettled(SHELL.map(url => cache.add(url))))
    .then(() => self.skipWaiting()));
});
self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(key => key.startsWith("atlas-") && key !== CACHE).map(key => caches.delete(key)),
  )).then(() => self.clients.claim()));
});
self.addEventListener("fetch", event => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req);
    const networkFirst = req.mode === "navigate" || url.pathname === "/dist/entry.js" ||
      req.destination === "style" || url.pathname.endsWith(".css");
    const refresh = fetch(networkFirst ? new Request(req, { cache: "no-cache" }) : req).then(res => {
      if (res.ok && res.type === "basic") event.waitUntil(cache.put(req, res.clone()));
      return res;
    });
    if (networkFirst) {
      try { return await refresh; } catch (err) { if (hit) return hit; throw err; }
    }
    if (hit) { event.waitUntil(refresh.catch(() => {})); return hit; }
    return refresh;
  })());
});
