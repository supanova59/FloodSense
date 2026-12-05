// FloodSense service worker: lets the installed app open without a
// connection and show the last data it loaded.
//
// - Pages: network first, falling back to the last copy (then the overview).
// - Neighbourhood area readings (GET /api/street/areas…): network first,
//   falling back to the last reading.
// - Build assets, fonts, icons and map reference layers: cache first.
// - Never cached: sign-in, account and report requests, anything that is not
//   a GET, other sites (map tiles, routing) and the live update socket.

const VERSION = "v1";
const PAGES = `floodsense-pages-${VERSION}`;
const DATA = `floodsense-data-${VERSION}`;
const ASSETS = `floodsense-assets-${VERSION}`;
const KEEP = [PAGES, DATA, ASSETS];

const ROUTES = [
  "/",
  "/neighbourhood",
  "/risk",
  "/routes",
  "/reports",
  "/operations",
  "/about",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(PAGES)
      .then((cache) => cache.addAll(ROUTES))
      .catch(() => undefined)
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("floodsense-") && !KEEP.includes(k))
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

const isAreaReading = (path) =>
  path === "/api/street/areas" || path.startsWith("/api/street/areas/");

const isStaticAsset = (path) =>
  path.startsWith("/_next/static/") ||
  path.startsWith("/data/") ||
  path.startsWith("/app-icon/") ||
  path === "/icon.svg" ||
  path === "/apple-icon" ||
  path === "/manifest.webmanifest";

async function networkFirst(request, cacheName, fallback) {
  const cache = await caches.open(cacheName);
  try {
    const response = await fetch(request);
    if (response.ok) cache.put(request, response.clone());
    return response;
  } catch (error) {
    const cached =
      (await cache.match(request, { ignoreSearch: true })) ||
      (fallback && (await cache.match(fallback)));
    if (cached) return cached;
    throw error;
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(ASSETS);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) cache.put(request, response.clone());
  return response;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  const path = url.pathname;

  if (request.mode === "navigate") {
    event.respondWith(networkFirst(request, PAGES, "/"));
  } else if (isAreaReading(path)) {
    event.respondWith(networkFirst(request, DATA));
  } else if (isStaticAsset(path)) {
    event.respondWith(cacheFirst(request));
  }
  // Everything else (auth, reports, streets, socket) goes straight to the network.
});

// Focus the app when a flood alert notification is tapped.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = event.notification.data?.url || "/";
  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((windows) => {
        const open = windows.find((w) => "focus" in w);
        if (open) {
          open.navigate?.(target);
          return open.focus();
        }
        return self.clients.openWindow(target);
      }),
  );
});
