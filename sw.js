const SHELL = 'ailis-shell-2026-12-14-1';
const ROOT = new URL('./', self.location).href;
self.addEventListener('install', event => {
  event.waitUntil(caches.open(SHELL).then(cache => cache.addAll([ROOT, new URL('index.html', ROOT).href, new URL('offline.js', ROOT).href, new URL('feeds.js', ROOT).href])));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(names => Promise.all(names.filter(n => n.startsWith('ailis-shell-') && n !== SHELL).map(n => caches.delete(n)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  if (event.request.mode === 'navigate') {
    event.respondWith(fetch(event.request).catch(() => caches.match(ROOT)));
  } else if (url.pathname.endsWith('/offline.js') || url.pathname.endsWith('/feeds.js')) {
    event.respondWith(fetch(event.request).catch(() => caches.match(event.request)));
  }
});
