const CACHE_NAME = 'exam-platform-v20-pastefix-2';
const CACHE_PREFIX = 'exam-platform-v';

const APP_SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

const APP_SCOPE = new URL(self.registration.scope);
const scopedUrl = path => new URL(path, APP_SCOPE).href;

async function cacheOne(cache, path) {
  const url = scopedUrl(path);
  try {
    const response = await fetch(url, { cache: 'reload' });
    if (response && response.ok) {
      await cache.put(url, response.clone());
    }
  } catch (_) {}
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await Promise.all(APP_SHELL.map(path => cacheOne(cache, path)));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter(key =>
        key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME
      )
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  const scopePath = APP_SCOPE.pathname;
  if (!url.pathname.startsWith(scopePath)) return;

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const response = await fetch(request);
        if (response && response.ok) {
          await cache.put(scopedUrl('./index.html'), response.clone());
          if (url.pathname === APP_SCOPE.pathname) {
            await cache.put(APP_SCOPE.href, response.clone());
          }
        }
        return response;
      } catch (_) {
        const cached =
          await cache.match(request, { ignoreSearch: true })
          || await cache.match(scopedUrl('./index.html'))
          || await cache.match(APP_SCOPE.href);

        return cached || new Response(
          'لا يوجد اتصال بالإنترنت ولم يتم تخزين نسخة من الصفحة بعد.',
          {
            status: 503,
            headers: {
              'Content-Type': 'text/plain; charset=utf-8'
            }
          }
        );
      }
    })());
    return;
  }

  const isManifest = url.pathname.endsWith('/manifest.webmanifest');
  const isIcon = url.pathname.includes('/icons/');

  if (isManifest || isIcon) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(request);
      if (cached) return cached;

      const response = await fetch(request);
      if (response && response.ok) {
        await cache.put(request, response.clone());
      }
      return response;
    })());
  }
});
