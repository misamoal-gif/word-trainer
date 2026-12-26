/* Word Trainer service worker: офлайн-режим.
   При изменении файлов сайта поменяйте номер версии CACHE (например, v2),
   чтобы у пользователей обновился кэш.
   PICS хранит картинки слов и при обновлении сайта не стирается. Меняйте его номер, только если перерисована картинка
   со старым именем файла. */
const CACHE = 'woordtrainer-v67';
const PICS = 'wt-pic-1';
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
const isPic = (url) => new URL(url).pathname.indexOf('/pic/') >= 0;
const isOurs = (name) => name.indexOf('woordtrainer-') === 0 || name.indexOf('wt-pic-') === 0;

/* The words, translations and sentences this phone already had must also open without internet after an update:
   take their new version, or keep the copy from the previous version if one cannot be downloaded now. */
async function bringOver(cache) {
  const pics = await caches.open(PICS);
  for (const name of await caches.keys()) {
    if (name.indexOf('woordtrainer-') !== 0 || name === CACHE) continue;
    const old = await caches.open(name);
    await Promise.all((await old.keys()).map(async (req) => {
      if (isPic(req.url)) {
        if (!(await pics.match(req))) await pics.put(req, await old.match(req));
        return;
      }
      if (await cache.match(req, { ignoreSearch: true })) return;
      const res = await fetch(req.url, { cache: 'no-cache' }).catch(() => null);
      if (res && res.ok) await cache.put(req, res);
      else if (!res || res.status >= 500) await cache.put(req, await old.match(req));
    }));
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    /* no-cache: ask the server, so that the new version is never filled with the browser's older copies */
    await cache.addAll(ASSETS.map((a) => new Request(a, { cache: 'no-cache' })));
    await bringOver(cache).catch(() => {}); /* e.g. no space left: the app itself is updated anyway */
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => isOurs(k) && k !== CACHE && k !== PICS).map((k) => caches.delete(k))))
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
    const pic = isPic(req.url);
    const cache = await caches.open(pic ? PICS : CACHE);
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit && pic) return hit; /* pictures do not change: no second download */
    const network = fetch(req)
      .then((res) => {
        if (res && res.ok) event.waitUntil(cache.put(req, res.clone()).catch(() => {}));
        return res;
      })
      .catch(() => null);
    if (hit) {
      event.waitUntil(network);
      return hit;
    }
    /* without internet only a page may be replaced by the app itself; a missing file is an error the app can handle */
    return (await network) || (req.mode === 'navigate' && await cache.match('index.html')) || Response.error();
  })());
});
