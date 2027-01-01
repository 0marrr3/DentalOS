
const CACHE = 'dentalos-shell-v2';

const ASSETS = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './manifest.webmanifest',
  './icon.svg'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys =>
        Promise.all(
          keys.filter(key => key !== CACHE)
            .map(key => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
      .then(() => self.clients.matchAll({ type: 'window' }))
      .then(clients =>
        Promise.all(
          clients.map(client => client.navigate(client.url))
        )
      )
  );
});

self.addEventListener('fetch', event => {
  const request = event.request;

  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Never cache requests to Supabase or other external services.
  if (url.origin !== self.location.origin) return;

  const isNavigation = request.mode === 'navigate';

  const isShellAsset = ASSETS.some(asset =>
    new URL(asset, self.location.href).pathname === url.pathname
  );

  if (!isNavigation && !isShellAsset) return;

  event.respondWith(
    fetch(request)
      .then(response => {
        if (response.ok) {
          const copy = response.clone();

          caches.open(CACHE).then(cache => {
            cache.put(
              isNavigation ? './index.html' : request,
              copy
            );
          });
        }

        return response;
      })
      .catch(async () => {
        if (isNavigation) {
          return await caches.match('./index.html');
        }

        return await caches.match(request);
      })
  );
});
