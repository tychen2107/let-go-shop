const CACHE = 'sudeshop-v1.1.1';
const ASSETS = ['./', './index.html', './style-v1.1.1.css', './app-v1.1.1.js', './manifest-v110.webmanifest',
  './icon-v110-192.png', './icon-v110-512.png', './icon-v110-maskable.png'];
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
