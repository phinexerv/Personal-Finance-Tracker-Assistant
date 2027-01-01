const CACHE_NAME = 'finance-fleur-static-v2';
const STATIC_ASSETS = ['/manifest.json', '/offline.html', '/icon-192.png', '/logo-mark.png', '/logo.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(STATIC_ASSETS))
      .catch(() => undefined),
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // Never intercept cross-origin API calls or live FX endpoints
  if (url.origin !== self.location.origin) return;

  // Cache-first only for static brand icons & manifest
  if (STATIC_ASSETS.includes(url.pathname)) {
    event.respondWith(
      caches.match(req).then((cached) => cached || fetch(req)),
    );
    return;
  }

  // Network-first for all pages & chunks so updates appear immediately
  event.respondWith(
    fetch(req).catch(() => caches.match(req)),
  );
});
