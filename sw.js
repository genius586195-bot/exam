/* sw.js — منصة الاختبارات الإلكترونية
   v2: يجيب الـHTML الجديد من الشبكة فورًا، ويخدم نسخة محفوظة لو النت قطع،
   وما يخزّنش أي طلب من Apps Script في الكاش. */

const CACHE_NAME = 'exam-site-v2';
const SHELL = ['./index.html', './StudentPortal.html', './manifest.webmanifest'];

const abs = path => new URL(path, self.location.href).href;
const SHELL_INDEX = abs('./index.html');

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await Promise.all(SHELL.map(async path => {
      try {
        const response = await fetch(abs(path), { cache: 'reload' });
        if (response && response.ok) await cache.put(abs(path), response.clone());
      } catch (error) {
        /* الملف مش موجود في المستودع — نتخطاه */
      }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name !== CACHE_NAME).map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

function isBackendCall(url) {
  return url.pathname.endsWith('/exec')
    || url.pathname.endsWith('/sw.js')
    || url.searchParams.has('action');
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (isBackendCall(url)) return;
  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request));
    return;
  }
  event.respondWith(cacheFirst(request));
});

async function networkFirst(request) {
  const cache = await caches.open(CACHE_NAME);
  const url = new URL(request.url);
  const isPortal = url.pathname.endsWith('/') || url.pathname.endsWith('/index.html');
  try {
    const response = await fetch(request);
    if (response && response.ok) await cache.put(isPortal ? SHELL_INDEX : request, response.clone());
    return response;
  } catch (error) {
    const cached = await cache.match(request, { ignoreSearch: true }) || await cache.match(SHELL_INDEX);
    if (cached) return cached;
    throw error;
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response && response.ok && response.type === 'basic') await cache.put(request, response.clone());
  return response;
}
