const cacheNome = 'cash-spike-v1';
const assets = ['./index.html', './worker.mjs', './vendor/index.mjs', './vendor/sqlite3.wasm', './vendor/dexie.mjs'];
self.addEventListener('install', evento => {
  evento.waitUntil(caches.open(cacheNome).then(cache => cache.addAll(assets)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', evento => evento.waitUntil(self.clients.claim()));
self.addEventListener('fetch', evento => {
  if (evento.request.method !== 'GET' || new URL(evento.request.url).origin !== self.location.origin) return;
  evento.respondWith(caches.match(evento.request, { ignoreSearch: evento.request.mode === 'navigate' }).then(resposta => resposta || fetch(evento.request)));
});
