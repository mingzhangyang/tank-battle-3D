const scope = self.registration.scope;
const prefix = 'pocket-battlefield:' + scope + ':';
const current = prefix + revision;
const urls = Object.keys(assets).map((path) => new URL(path, scope).href);

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(current)
      .then((cache) =>
        cache.addAll(
          Object.entries(assets).map(
            ([path, integrity]) =>
              new Request(new URL(path, scope), { cache: 'reload', integrity }),
          ),
        ),
      ),
  );
});

// Allow the browser to wait for every running game to close before replacing it.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith(prefix) && key !== current) await caches.delete(key);
      }
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || request.headers.has('range')) return;
  const url = new URL(request.url);
  if (request.mode === 'navigate') {
    url.search = '';
    if (url.href === new URL('index.html', scope).href) url.href = scope;
  }
  if (!urls.includes(url.href)) return;
  event.respondWith(
    caches.match(url.href, { cacheName: current }).then((hit) => hit || fetch(request)),
  );
});
