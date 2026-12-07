const CACHE = 'sudeshop-v1.0.3';
const ASSETS = ['./', './index.html', './style-v1.0.3.css', './app-v1.0.3.js', './manifest.webmanifest',
  './icon-192.png', './icon-512.png'];
self.addEventListener('install', event => event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS)).then(() => self.skipWaiting())));
self.addEventListener('activate', event => event.waitUntil((async () => {
  for (const name of await caches.keys()) {
    if (name.startsWith('sudeshop-') && name !== CACHE) await caches.delete(name);
  }
  await self.clients.claim();
})()));
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || !url.href.startsWith(self.registration.scope)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    if (event.request.mode === 'navigate') {
      return fetch(event.request).catch(() => cache.match('./index.html'));
    }
    return (await cache.match(event.request)) || fetch(event.request);
  })());
});
