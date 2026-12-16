/**
 * Service Worker Pizza Hub OS PWA (Mobile, POS & Borne)
 * Cache réseau-d'abord pour les shells HTML sans jamais mettre en cache /api/ ni /socket.io/.
 */
const CACHE_NAME = 'pizza-hub-pwa-v4.14-kioskpill';
const SHELL_ASSETS = [
  '/app.html',
  '/pos.html',
  '/kiosk.html',
  '/track.html',
  '/assets/css/tailwind.min.css',
  '/whitelabel.js',
  '/assets/motion-system.css',
  '/assets/motion-system.js',
  '/assets/merchandising-engine.js',
  '/assets/js/mobile-order-app.js',
  '/assets/js/pos-app.js',
  '/assets/js/kiosk-app.js',
  '/assets/js/track-app.js',
  '/icon-app.svg',
  '/manifest-mobile.json',
  '/manifest-pos.json',
  '/manifest-kiosk.json'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_ASSETS).catch(() => {}))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/socket.io/')) return;

  const isHtmlNav = req.mode === 'navigate' || url.pathname.endsWith('.html') || url.pathname === '/';
  event.respondWith(
    fetch(isHtmlNav ? new Request(req, { cache: 'no-store' }) : req)
      .then((res) => {
        if (res && res.status === 200) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req))
  );
});

// Module 8 : Réception Notifications Web Push « Commande Prête »
self.addEventListener('push', (event) => {
  let data = { title: 'Pizza Hub OS', body: 'Votre commande est prête au comptoir !', url: '/track.html' };
  try {
    if (event.data) data = Object.assign(data, event.data.json());
  } catch (e) {
    if (event.data) data.body = event.data.text();
  }
  event.waitUntil(
    self.registration.showNotification(data.title || 'Commande prête !', {
      body: data.body || 'Présentez-vous au comptoir retrait.',
      icon: '/icon-app.svg',
      badge: '/icon-app.svg',
      vibrate: [200, 100, 200],
      tag: 'ph-order-' + (data.order_id || 'ready'),
      data: { url: data.url || '/track.html' }
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) ? event.notification.data.url : '/track.html';
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if (client.url.includes(targetUrl) && 'focus' in client) return client.focus();
      }
      if (clients.openWindow) return clients.openWindow(targetUrl);
    })
  );
});
