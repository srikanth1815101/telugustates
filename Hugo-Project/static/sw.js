/* Offline-after-first-load shell. Navigations and the Vite entry are
   network-first so a deployed game update is visible on the next launch;
   content-hashed assets remain stale-while-revalidate. */
const CACHE = "atlas-v2";
const SHELL = [
  "/", "/manifest.webmanifest", "/art/logo-128.png", "/art/icon-192.png",
  "/art/logo.png", "/atlas.css", "/living.css", "/lobby.css",
  "/art/lobby-world.jpg",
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
    const refresh = fetch(req).then(res => {
      if (res.ok && res.type === "basic") event.waitUntil(cache.put(req, res.clone()));
      return res;
    });
    if (req.mode === "navigate" || url.pathname === "/dist/entry.js") {
      try { return await refresh; } catch (err) { if (hit) return hit; throw err; }
    }
    if (hit) { event.waitUntil(refresh.catch(() => {})); return hit; }
    return refresh;
  })());
});
