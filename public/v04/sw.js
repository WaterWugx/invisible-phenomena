const cacheName = 'sculpted-hanzi-v04'
const home = new URL('./', self.location.href).href

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.add(new Request(home, { cache: 'reload' }))).then(() => self.skipWaiting()))
})

self.addEventListener('activate', event => {
  event.waitUntil(self.clients.claim())
})

self.addEventListener('fetch', event => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (request.mode === 'navigate' && url.href.startsWith(home)) {
    event.respondWith(fetch(request).then(async response => {
      if (response.ok && (url.pathname === new URL(home).pathname || url.pathname.endsWith('/index.html'))) {
        const cache = await caches.open(cacheName)
        await cache.put(home, response.clone())
      }
      return response
    }).catch(async () => (await caches.match(home)) ?? Response.error()))
  } else if (url.origin === 'https://cdn.jsdelivr.net' && url.pathname.startsWith('/npm/hanzi-writer-data@2.0.1/')) {
    event.respondWith(fetch(request).then(async response => {
      if (response.ok) {
        const cache = await caches.open(cacheName)
        await cache.put(request, response.clone())
      }
      return response
    }).catch(async () => (await caches.match(request)) ?? Response.error()))
  }
})
