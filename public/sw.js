/* Gridfinity Collection PWA service worker.
   BUILD_VERSION is replaced at build time by vite.config.ts. */
const BUILD_VERSION = "__BUILD_VERSION__";
const CACHE_PREFIX = "gridfinity-";
const STATIC_CACHE = `${CACHE_PREFIX}static-${BUILD_VERSION}`;
const DATA_CACHE = `${CACHE_PREFIX}data-${BUILD_VERSION}`;

const PRECACHE_STATIC = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./favicon.svg",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-512.png",
  "./icons/apple-touch-icon.png",
];

function scopedUrl(path) {
  return new URL(path, self.registration.scope).href;
}

async function cacheUrl(cache, url, options) {
  try {
    const response = await fetch(url, options);
    if (response && response.ok) {
      await cache.put(url, response.clone());
      return response;
    }
  } catch {
    // Ignore individual precache failures; runtime handlers retry later.
  }
  return undefined;
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const staticCache = await caches.open(STATIC_CACHE);
      const dataCache = await caches.open(DATA_CACHE);

      await Promise.allSettled([
        ...PRECACHE_STATIC.map((path) =>
          cacheUrl(staticCache, scopedUrl(path), { cache: "reload" }),
        ),
        cacheUrl(dataCache, scopedUrl("./data/catalog.json"), { cache: "reload" }),
      ]);

      // Parse the built index.html to precache hashed JS/CSS and module assets.
      try {
        const indexUrl = scopedUrl("./index.html");
        const response =
          (await staticCache.match(indexUrl)) || (await cacheUrl(staticCache, indexUrl));
        if (response) {
          const html = await response.clone().text();
          const assetPaths = new Set();
          const re = /(?:src|href)="(\.\/[^"#?]+)"/g;
          let match;
          while ((match = re.exec(html)) !== null) {
            if (!/^\.\/(icons|favicon)/.test(match[1])) {
              assetPaths.add(match[1]);
            }
          }
          await Promise.allSettled(
            Array.from(assetPaths).map((path) =>
              cacheUrl(staticCache, new URL(path, scopedUrl("./")).href, { cache: "reload" }),
            ),
          );
        }
      } catch {
        // Precaching of discovered assets is best effort.
      }

      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      const active = new Set([STATIC_CACHE, DATA_CACHE]);
      await Promise.all(
        keys
          .filter((key) => key.startsWith(CACHE_PREFIX) && !active.has(key))
          .map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});

async function networkFirst(request, cacheName, fallbackUrl) {
  const cache = await caches.open(cacheName);
  try {
    const response = await fetch(request, { cache: "no-cache" });
    if (response && response.ok) {
      await cache.put(request, response.clone());
    }
    return response;
  } catch {
    const cached =
      (await cache.match(request)) ||
      (fallbackUrl ? await cache.match(fallbackUrl) : undefined);
    if (cached) return cached;
    if (request.mode === "navigate") {
      return new Response(
        "<!doctype html><html><head><meta charset=\"utf-8\"><title>Offline</title></head><body><h1>Offline</h1><p>This page has not been cached yet.</p></body></html>",
        { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } },
      );
    }
    return Response.error();
  }
}

async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  const network = fetch(request)
    .then(async (response) => {
      if (response && response.ok) {
        await cache.put(request, response.clone());
      }
      return response;
    })
    .catch(() => undefined);
  if (cached) {
    return cached;
  }
  const response = await network;
  return response || Response.error();
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  const scopeUrl = new URL(self.registration.scope);
  if (!url.pathname.startsWith(scopeUrl.pathname)) return;

  const relativePath = url.pathname.slice(scopeUrl.pathname.length);

  // Never intercept or cache large model downloads; the browser fetches them
  // only when the user explicitly clicks a download link.
  if (/\.(stl|step|stp|3mf|obj|amf|f3d|fcstd|scad)$/i.test(url.pathname)) {
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(networkFirst(request, STATIC_CACHE, scopedUrl("./index.html")));
    return;
  }

  if (relativePath === "data/catalog.json") {
    event.respondWith(networkFirst(request, DATA_CACHE, scopedUrl("./data/catalog.json")));
    return;
  }

  if (/\.(txt|md)$/i.test(url.pathname)) {
    return;
  }

  event.respondWith(staleWhileRevalidate(request, STATIC_CACHE));
});
