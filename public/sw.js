/* Campfire firewood — offline asset cache */
const CF_CACHE = "campfire-firewood-v2";
const CF_PRECACHE = [
  "./",
  "./index.html",
  "./assets/index.js",
  "./assets/index.css",
  "./assets/favico-gVEU8cwR.png",
  "./basis/basis_transcoder.js",
  "./basis/basis_transcoder.wasm",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CF_CACHE)
      .then((cache) => cache.addAll(CF_PRECACHE).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k !== CF_CACHE).map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  // Never cache live weather API — network only, fail soft in app
  if (url.hostname.includes("open-meteo.com")) return;
  event.respondWith(
    caches.match(req).then((cached) => {
      const fetchPromise = fetch(req)
        .then((res) => {
          if (res && res.ok && url.origin === self.location.origin) {
            const copy = res.clone();
            caches.open(CF_CACHE).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || fetchPromise;
    })
  );
});
