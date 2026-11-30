// Marrow service worker. Caches the app shell so a bill can be checked offline.
// It only handles same-origin GET requests. Uploads are local files and never pass through here.
const VERSION = "v1";
const CACHE = `marrow-${VERSION}`;
const PRECACHE = [
  "/",
  "/samples",
  "/firebase-logic",
  "/marrow-mark.png",
  "/manifest.webmanifest",
  "/ocr-assets/worker.min.js",
  "/ocr-assets/tesseract-core-lstm.wasm.js",
  "/ocr-assets/eng.traineddata.gz",
  "/samples/manifest.json",
];
const CACHE_FIRST = ["/_next/static/", "/ocr-assets/", "/samples/", "/diagrams/", "/media/"];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // One missing file should not stop the rest from being cached.
    await Promise.allSettled(PRECACHE.map((url) => cache.add(url)));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((name) => name.startsWith("marrow-") && name !== CACHE).map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

async function cacheFirst(request) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(request);
  if (hit) return hit;
  const response = await fetch(request);
  if (response.ok) await cache.put(request, response.clone());
  return response;
}

async function navigate(request) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request);
    if (response.ok) await cache.put(request, response.clone());
    return response;
  } catch {
    return (await cache.match(request, { ignoreSearch: true })) ?? (await cache.match("/")) ?? Response.error();
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (request.mode === "navigate") {
    event.respondWith(navigate(request));
  } else if (CACHE_FIRST.some((prefix) => url.pathname.startsWith(prefix)) || request.destination === "image") {
    event.respondWith(cacheFirst(request));
  }
});
