// Service Worker – Dienstplaner 089
// Handles: push notifications + offline caching

const CACHE_NAME = 'dienstplaner-v3';
// Only cache truly static assets (icons, manifest) – NOT HTML pages
// HTML pages are always fetched fresh to avoid stale bundle references after restarts
const STATIC_ASSETS = [
  '/manifest.json',
  '/logo-089.jpg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
];

// ── Install: pre-cache static assets ──────────────────────────────────────────
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS))
  );
  self.skipWaiting();
});

// ── Activate: purge old caches ─────────────────────────────────────────────────
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// ── Fetch: network-first for API, cache-first for static ──────────────────────
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Skip non-GET and cross-origin requests
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  // API requests: network only (never cache)
  if (url.pathname.startsWith('/api/')) return;

  // Next.js internals: skip
  if (url.pathname.startsWith('/_next/')) {
    event.respondWith(
      fetch(request).catch(() => caches.match(request))
    );
    return;
  }

  // HTML pages: network-first (always get fresh HTML to avoid stale bundles)
  if (request.headers.get('accept')?.includes('text/html')) {
    event.respondWith(
      fetch(request).catch(() => caches.match('/icons/icon-192.png') && new Response('Offline', { status: 503 }))
    );
    return;
  }

  // Static assets (icons, manifest): cache-first, fallback to network
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (response.ok) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
        }
        return response;
      });
    }).catch(() => undefined)
  );
});

// ── Push Notifications ────────────────────────────────────────────────────────
self.addEventListener('push', function (event) {
  if (!event.data) return;

  let data = {};
  try {
    data = event.data.json();
  } catch {
    data = { title: 'Dienstplaner', body: event.data.text() };
  }

  const { title = 'Dienstplaner 089', body = '', url = '/swap' } = data;

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      data: { url },
      requireInteraction: true,
      vibrate: [200, 100, 200],
    })
  );
});

// ── Notification Click ────────────────────────────────────────────────────────
self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  const targetPath = event.notification.data?.url || '/';

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then(function (clientList) {
        // If any window is open: navigate it to the target URL
        if (clientList.length > 0) {
          const client = clientList[0];
          if ('navigate' in client) {
            client.navigate(targetPath);
            return client.focus();
          }
          return client.focus();
        }
        // No window open: open new one
        return self.clients.openWindow(targetPath);
      })
  );
});
