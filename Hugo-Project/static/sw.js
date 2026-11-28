/* Offline shell: stale-while-revalidate for same-origin GETs.
   First visit populates the cache; later loads (and the Android
   WebView) serve straight from cache with background refresh.
   No cross-origin requests are ever cached or made from here. */
const CACHE = "atlas-v1";
const SHELL = [
  "/",
  "/manifest.webmanifest",
  "/art/logo-128.png",
  "/art/icon-192.png",
  "/art/logo.png",
  "/atlas.css",
  "/living.css",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((c) => Promise.allSettled(SHELL.map((u) => c.add(u))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // never touch the network for CDNs
  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const hit = await cache.match(req, { ignoreSearch: false });
      const refresh = fetch(req)
        .then((res) => {
          if (res && res.ok && res.type === "basic") cache.put(req, res.clone());
          return res;
        })
        .catch(() => hit);
      return hit || refresh;
    }),
  );
});
