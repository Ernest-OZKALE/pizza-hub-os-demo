const CACHE_NAME = 'pizza-hub-pos-v12-localcss';
const SHELL_ASSETS = [
  '/pos.html',
  '/assets/css/tailwind.min.css',
  '/whitelabel.js?v=900',
  '/assets/motion-system.css',
  '/assets/motion-system.js',
  '/assets/merchandising-engine.js',
  '/assets/js/pos-offline-queue.js?v=1000',
  '/assets/js/pos-app.js',
  '/manifest-pos.json'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_ASSETS).catch(() => {})).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Network-first with cache fallback for POS shell & products catalog
  if (url.pathname === '/pos.html' || url.pathname === '/api/products' || url.pathname.startsWith('/assets/')) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req))
    );
  }
});
