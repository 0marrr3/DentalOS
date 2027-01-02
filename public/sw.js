// Keeps a copy of the app's own files so it opens without a connection. Nothing else is ever stored:
// not Supabase, not /api, not sign-in replies, not other sites.
const CACHE = 'dentalos-shell-v13';

const ASSETS = [
  './',
  './index.html',
  './styles.css',
  './vendor/supabase.js',
  './app.js',
  './billing.js',
  './study.js',
  './teeth.js',
  './anatomy.js',
  './config.js',
  './manifest.webmanifest',
  './icon.svg'
];
// Anatomy Lab plates are saved the first time they are seen, so installing the app stays quick.
const PLATES = [
  './anatomy/skull-inferior.webp',
  './anatomy/skull-superior.webp',
  './anatomy/orbit.webp',
  './anatomy/mandible-lateral.webp',
  './anatomy/mandible-medial.webp',
  './anatomy/skull-front.webp',
  './anatomy/muscle-outer.webp',
  './anatomy/muscle-middle.webp',
  './anatomy/muscle-deep.webp',
  './anatomy/muscle-inner.webp',
  './anatomy/muscle-face.webp',
  './anatomy/muscle-neck.webp',
  './anatomy/artery-deep.webp',
  './anatomy/artery-neck.webp',
  './anatomy/vein-deep.webp',
  './anatomy/vein-neck.webp',
  './anatomy/vessels-surface.webp'
];
const PATHS = [...ASSETS, ...PLATES].map(asset => new URL(asset, self.location.href).pathname);

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

// Open pages are not reloaded: someone may be halfway through a quiz or an unsaved note.
// Files come from the network first, so the next visit gets the new version anyway.
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const old = (await caches.keys()).filter(key => key !== CACHE);
    await Promise.all(old.map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (/^\/(api|\.netlify)\//.test(url.pathname) || request.headers.has('authorization')) return;

  const isNavigation = request.mode === 'navigate';
  const isShellAsset = PATHS.includes(url.pathname);
  if (!isNavigation && !isShellAsset) return;

  event.respondWith((async () => {
    try {
      const response = await fetch(request);
      // A redirect can be a login page, and other pages (the founder page) must not replace the app.
      if (isShellAsset && response.ok && !response.redirected) {
        const copy = response.clone();
        event.waitUntil(caches.open(CACHE).then(cache => cache.put(isNavigation ? './index.html' : url.pathname, copy)));
      }
      return response;
    } catch (error) {
      const saved = await caches.match(isNavigation ? './index.html' : url.pathname);
      if (saved) return saved;
      throw error;
    }
  })());
});
