const SHELL = 'ailis-shell-2026-12-14-3';
const ROOT = new URL('./', self.location).href;
const ASSETS=['index.html','offline.js','feeds.js','library-core.js','sync.js','fuse.basic.min.js'];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(SHELL).then(cache => cache.addAll([ROOT,...ASSETS.map(path=>new URL(path,ROOT).href)])));
});
self.addEventListener('message',event=>{if(event.data==='ACTIVATE_UPDATE')self.skipWaiting();});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(names => Promise.all(names.filter(n => n.startsWith('ailis-shell-') && n !== SHELL).map(n => caches.delete(n)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  if (event.request.mode === 'navigate') {
    event.respondWith(fetch(event.request).then(async response=>{
      if(!response.ok){const fallback=await caches.match(ROOT);if(fallback)return fallback;return response;}
      const cache=await caches.open(SHELL);await cache.put(ROOT,response.clone());return response;
    }).catch(() => caches.match(ROOT)));
  } else if (ASSETS.some(path=>url.href===new URL(path,ROOT).href)) {
    event.respondWith(fetch(event.request).catch(() => caches.match(event.request)));
  }
});
