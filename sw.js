// Minimal service worker for PWA installability
const CACHE_NAME = 'wikivoice-v1';
const ASSETS = ['/', '/style.css', '/app.js', '/icon-192.png', '/icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (e) => {
  // Network-first for all requests (app needs network to send to Telegram)
  e.respondWith(
    fetch(e.request).catch(() => caches.match(e.request))
  );
});
