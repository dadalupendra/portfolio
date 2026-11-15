/* Only these non-personal assets may be cached. Never cache account/API responses. */
const CACHE = 'npl-static-v1';
const STATIC = ['/offline.html', '/archive.html', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/icon-512.png', '/icons/icon-maskable-512.png'];
self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    for (const path of STATIC) {
      const response = await fetch(new Request(path, { credentials: 'same-origin', cache: 'reload' }));
      if (!response.ok || response.redirected || new URL(response.url).pathname !== path) throw new Error('Offline file unavailable: ' + path);
      await cache.put(path, response);
    }
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => { for (const key of await caches.keys()) if (key.startsWith('npl-static-') && key !== CACHE) await caches.delete(key); await self.clients.claim(); })());
});
self.addEventListener('fetch', (event) => {
  const request = event.request, url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/') || /^\/(signin-with-chatgpt|signout-with-chatgpt|callback)(\/|$)/.test(url.pathname)) return;
  if (STATIC.includes(url.pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      try { const response = await fetch(request); if (response.ok && !response.redirected && new URL(response.url).pathname === url.pathname) { await cache.put(url.pathname, response.clone()); return response; } return await cache.match(url.pathname) || response; }
      catch { return await cache.match(url.pathname) || new Response('Offline file not downloaded yet.', { status: 503 }); }
    })());
  } else if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(async () => await caches.match('/offline.html') || new Response('Connect once to download the offline archive.', { status: 503 })));
  }
});
