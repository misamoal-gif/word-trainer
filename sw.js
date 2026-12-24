/* Word Trainer service worker: офлайн-режим.
   При изменении файлов сайта поменяйте номер версии CACHE (например, v2),
   чтобы у пользователей обновился кэш. */
const CACHE = 'woordtrainer-v61';
const ASSETS = [
  './',
  'index.html',
  'privacy.html',
  'terms.html',
  'dialogs.json',
  'manifest.webmanifest',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  /* word recordings: let the browser cache them (iPhone needs real range requests for audio) */
  if (url.pathname.indexOf('/audio/') >= 0 || url.pathname.indexOf('/asr') >= 0) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req, { ignoreSearch: true });
    const network = hit && url.pathname.indexOf('/pic/') >= 0 ? null : fetch(req)
      .then((res) => {
        if (res && res.ok) cache.put(req, res.clone());
        return res;
      })
      .catch(() => null);
    /* word pictures do not change within a version: no second download */
    if (hit && url.pathname.indexOf('/pic/') >= 0) return hit;
    if (hit) {
      event.waitUntil(network);
      return hit;
    }
    const res = await network;
    return res || cache.match('index.html');
  })());
});
