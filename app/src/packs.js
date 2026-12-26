/* Languages that are downloaded: the recordings and pictures of one language in one go, when the person picks it.
   What is inside the app and how a pack is built: scripts/packs.mjs. The page's texts, words and translations are always inside.
   The parts are kept in IndexedDB as they came; a recording or picture is a slice of a part. */
import inside from 'virtual:packs'; /* {list: packs/index.json of this build}; a language that is not in it is inside the app */

const $ = (id) => document.getElementById(id);
const STALL = 30000;
let db = null, live = null, checked = false, started = false;
const have = {}; /* lang -> {v, blobs, at: {file: [part, start, end]}} */
const urls = {};

const req = (r) => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const done = (t) => new Promise((ok, no) => { t.oncomplete = ok; t.onabort = t.onerror = () => no(t.error || new Error('storage')); });
const partKey = (lang, v, i) => `${lang}-${v}-${i + 1}`;
/* a pack that was only partly downloaded is not in "langs" yet */
const start = (async () => {
  const o = indexedDB.open('wt-packs', 1);
  o.onupgradeneeded = () => { o.result.createObjectStore('langs'); o.result.createObjectStore('parts'); };
  db = await req(o);
  const t = db.transaction(['langs', 'parts']), L = t.objectStore('langs');
  const [names, packs] = await Promise.all([req(L.getAllKeys()), req(L.getAll())]);
  await Promise.all(names.map(async (lang, n) => {
    const p = packs[n], blobs = await Promise.all(Array.from({ length: p.n }, (_, i) => req(t.objectStore('parts').get(partKey(lang, p.v, i)))));
    if (blobs.every(Boolean)) have[lang] = { v: p.v, at: p.at, blobs };
  }));
})().catch(() => {}).then(() => { started = true; });

const pack = (lang) => (live || inside.list)[lang] || inside.list[lang];
const bytes = (p) => p.parts.reduce((a, b) => a + b, 0);
const mb = (n) => (n / 1e6).toFixed(n < 1e7 ? 1 : 0);
const state = (lang) => (!inside.list[lang] ? 'inside' : !have[lang] ? 'missing' : have[lang].v !== pack(lang).v ? 'old' : 'ok');

const askSite = async (signal) => {
  const r = await fetch(PACKS_URL + 'index.json', { cache: 'no-cache', signal });
  if (!r.ok) throw new Error('index ' + r.status);
  live = await r.json(); checked = true;
};

/* one part, with progress; gives up when nothing arrives for a while */
async function part(name, size, signal, progress) {
  const c = new AbortController(), stop = () => c.abort();
  let timer = setTimeout(stop, STALL);
  signal.addEventListener('abort', stop);
  try {
    if (signal.aborted) stop();
    const r = await fetch(PACKS_URL + name + '.bin', { signal: c.signal });
    if (!r.ok) throw new Error(name + ' ' + r.status);
    const buf = new Uint8Array(size), rd = r.body.getReader(); let n = 0;
    for (;;) {
      const { done: end, value } = await rd.read(); if (end) break;
      clearTimeout(timer); timer = setTimeout(stop, STALL);
      if (n + value.length > size) throw new Error(name + ' is too long');
      buf.set(value, n); n += value.length; progress(n);
    }
    if (n !== size) throw new Error(name + ' is cut off');
    return new Blob([buf]);
  } finally { clearTimeout(timer); signal.removeEventListener('abort', stop); }
}

const spaceError = (e) => { e = e || new Error('storage'); return Object.assign(new Error(e.message), { space: true }); };
async function download(lang, signal, progress) {
  await start;
  if (!db) throw spaceError();
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  await askSite(signal);
  const p = pack(lang), total = bytes(p), blobs = [], at = {}; let before = 0;
  for (let i = 0; i < p.parts.length; i++) {
    const key = partKey(lang, p.v, i), size = p.parts[i];
    let b = await req(db.transaction('parts').objectStore('parts').get(key)); /* here already if an earlier download was interrupted */
    if (!b || b.size !== size) {
      b = await part(key, size, signal, (n) => progress(before + n, total));
      try { const t = db.transaction('parts', 'readwrite'); t.objectStore('parts').put(b, key); await done(t); } catch (e) { throw spaceError(e); }
    }
    const head = new DataView(await b.slice(0, 4).arrayBuffer()).getUint32(0, true), list = JSON.parse(await b.slice(4, 4 + head).text());
    let from = 4 + head;
    for (const f of Object.keys(list)) { at[f] = [i, from, from + list[f]]; from += list[f]; }
    if (from !== size) throw new Error(key + ' is damaged');
    blobs.push(b); before += size; progress(before, total);
  }
  if (signal.aborted) throw new Error('canceled');
  const t = db.transaction(['langs', 'parts'], 'readwrite'), P = t.objectStore('parts');
  t.objectStore('langs').put({ v: p.v, n: blobs.length, at }, lang);
  const keep = blobs.map((_, i) => partKey(lang, p.v, i)); /* the previous version goes only now */
  P.getAllKeys().onsuccess = (e) => { for (const k of e.target.result) if (k.startsWith(lang + '-') && !keep.includes(k)) P.delete(k); };
  try { await done(t); } catch (e) { throw spaceError(e); }
  for (const u of Object.keys(urls)) if (u.startsWith(lang + '|')) { URL.revokeObjectURL(urls[u]); delete urls[u]; }
  have[lang] = { v: p.v, at, blobs };
}

/* ---------- the window with the progress ---------- */
let job = null;
function box() {
  let b = $('packBox'); if (b) return b;
  b = document.createElement('div'); b.className = 'mpwrap'; b.id = 'packBox'; b.hidden = true;
  b.innerHTML = `<div class="mpbox" role="dialog" aria-modal="true" aria-labelledby="packLang">
    <h2 class="q" id="packLang"></h2>
    <span id="packText"></span>
    <div class="bar" id="packBar" role="progressbar" aria-labelledby="packText" aria-valuemin="0" aria-valuemax="100"><span></span></div>
    <b id="packSize" translate="no" dir="ltr"></b>
    <span id="packErr" role="alert" hidden></span>
    <button type="button" class="primary" id="packAgain" hidden>Try again</button>
    <button type="button" class="ghost" id="packSkip" hidden>Continue without recordings</button>
    <button type="button" class="ghost" id="packNo">Cancel</button></div>`;
  document.body.appendChild(b);
  $('packAgain').addEventListener('click', () => run());
  $('packSkip').addEventListener('click', () => close(true));
  $('packNo').addEventListener('click', () => close(false));
  return b;
}
function close(go) {
  const j = job; if (!j) return;
  job = null; j.stop.abort(); $('packBox').hidden = true;
  if (go) j.next();
}
function show(got, total) {
  const p = Math.floor(100 * got / total);
  $('packBar').firstChild.style.width = p + '%'; $('packBar').setAttribute('aria-valuenow', p);
  $('packSize').textContent = mb(got) + ' / ' + mb(total) + ' MB';
}
async function run() {
  const j = job, mine = () => job === j; j.stop = new AbortController();
  $('packErr').hidden = $('packAgain').hidden = $('packSkip').hidden = true;
  $('packText').hidden = $('packBar').hidden = $('packSize').hidden = false;
  $('packText').textContent = 'Downloading recordings and pictures. After that they work without internet.';
  show(0, bytes(pack(j.lang)));
  try {
    await download(j.lang, j.stop.signal, (n, total) => { if (mine()) show(n, total); });
    if (mine()) close(true);
  } catch (e) {
    if (!mine()) return;
    $('packText').hidden = $('packBar').hidden = $('packSize').hidden = true;
    $('packErr').textContent = e && e.space ? 'There is not enough free space on the phone.' : 'Could not download. Check your internet connection and try again.';
    $('packErr').hidden = $('packAgain').hidden = false; $('packSkip').hidden = !j.first;
  }
}
/* first: the person is only now starting this language, and may also go on without the recordings */
function open(lang, name, first, next) {
  if (job) return;
  box().hidden = false; $('packLang').textContent = name; job = { lang, first, next }; run();
}

/* ---------- what the page calls (the edits are in scripts/build-www.mjs) ---------- */
window.WTPACK = {
  state,
  /* the page waits with its first screen until the downloaded languages are known */
  wait: (again) => { if (started) return false; start.then(again); return true; },
  /* a language was picked: go on when it is on the phone */
  pick: (lang, name, next) => { if (state(lang) === 'missing') open(lang, name, true, next); else next(); },
  /* in the list of languages: how much there is to download, or that it is already here */
  label: (lang, meta) => {
    const s = state(lang), e = document.createElement('span'); e.className = 'pack' + (s === 'missing' ? '' : ' here');
    e.textContent = s === 'missing' ? '⬇ ' + mb(bytes(pack(lang))) + ' MB' : '✓ On your phone';
    if (s === 'missing') e.setAttribute('translate', 'no');
    meta.appendChild(e);
  },
  /* in the menu of a language whose recordings are not here (progress from an older app or another phone) or have become better */
  menu: (lang, name) => {
    let b = $('packAsk');
    if (!b) {
      b = document.createElement('button'); b.type = 'button'; b.id = 'packAsk'; b.className = 'mpopt';
      b.innerHTML = '<span class="mpi" aria-hidden="true">⬇</span><span><b></b><small translate="no"></small></span>';
      $('menuTitle').after(b);
    }
    const s = state(lang); b.dataset.lang = lang; b.hidden = s !== 'missing' && s !== 'old';
    if (!b.hidden) {
      b.querySelector('b').textContent = s === 'old' ? 'Download the new recordings and pictures' : 'Download recordings and pictures';
      b.querySelector('small').textContent = mb(bytes(pack(lang))) + ' MB';
    }
    b.onclick = () => open(lang, name, false, () => window.WTPACK.menu(lang, name));
    if (s === 'ok' && !checked) { checked = true; askSite().then(() => { if (state(lang) === 'old' && b.dataset.lang === lang) window.WTPACK.menu(lang, name); }, () => { checked = false; }); }
  },
  audio: (dir, key) => slice(dir, 'a/' + key, 'audio/mpeg') || 'audio/' + dir + '/' + key + '.mp3',
  pic: (f) => { for (const l of Object.keys(have)) { const u = slice(l, 'p/' + f, 'image/webp'); if (u) return u; } return 'pic/' + f + '.webp'; }
};
function slice(lang, file, type) {
  const h = have[lang], a = h && h.at[file]; if (!a) return '';
  const k = lang + '|' + file;
  return urls[k] || (urls[k] = URL.createObjectURL(h.blobs[a[0]].slice(a[1], a[2], type)));
}
