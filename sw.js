/* Word Trainer service worker: офлайн-режим.
   При изменении файлов сайта поменяйте номер версии CACHE (например, v2),
   чтобы у пользователей обновился кэш.
   PICS хранит картинки слов и при обновлении сайта не стирается. Меняйте его номер, только если перерисована картинка
   со старым именем файла. */
const CACHE = 'woordtrainer-v73';
const PICS = 'wt-pic-1';
const REMINDER = 'wt-reminder'; /* written by index.html: what to say on each day */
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

/* Reminder of the site installed on the home screen: the browser wakes this up now and then, at a time of its own choice.
   At most one notification a day, none at night, and none on a day the page left out (the goal is already reached). */
async function remind() {
  const now = new Date(), two = (n) => ('0' + n).slice(-2), day = now.getFullYear() + '-' + two(now.getMonth() + 1) + '-' + two(now.getDate());
  if (now.getHours() < 9 || now.getHours() > 21 || !(await caches.has(REMINDER))) return;
  const cache = await caches.open(REMINDER), plan = await cache.match('plan'), shown = await cache.match('shown');
  const text = plan && (await plan.json())[day];
  if (!text || (shown && (await shown.text()) === day)) return;
  if ((await self.clients.matchAll({ type: 'window' })).some((c) => c.visibilityState === 'visible')) return;
  await self.registration.showNotification(text.title, { body: text.body, tag: 'words', icon: 'icons/icon-192.png' });
  await cache.put('shown', new Response(day));
}
self.addEventListener('periodicsync', (event) => { if (event.tag === 'words') event.waitUntil(remind()); });
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(self.clients.matchAll({ type: 'window' }).then((all) => (all.length ? all[0].focus() : self.clients.openWindow('./'))));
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
