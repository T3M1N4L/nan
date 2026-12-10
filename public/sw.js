const CACHE_PREFIX = "nan-";
const CACHE_NAME = CACHE_PREFIX + "__BUILD_VERSION__";
const APP_FILES = ["__APP_FILES__"];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(APP_FILES.map((url) => new Request(url, { cache: "reload" })));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((name) =>
      name === "simple-notes-v2" || (name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
    ).map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;

  const appFile = url.pathname;
  if (!APP_FILES.includes(appFile)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(appFile);
    return cached && !cached.redirected ? cached : fetch(request);
  })());
});
