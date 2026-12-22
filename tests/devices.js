/* Shared by the tests: opens the real app in Chromium as several phones with one cloud. How to run: see sync.test.js. */
const { chromium } = require('playwright');
const fs = require('fs'), http = require('http'), path = require('path');
const SITE = path.resolve(process.argv[2] || path.join(__dirname, '..')), FB = process.env.FB;
const KEY = 'woordtrainer-v2', OLD_PAGE = !/cloudRun/.test(fs.readFileSync(path.join(SITE, 'index.html'), 'utf8'));
const NOW = Date.now(), SEC = Math.floor(NOW / 1000), T = NOW - 3600e3, DAY = new Date().toLocaleDateString('sv');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const words = (p, n, e) => { const o = {}; for (let i = 0; i < n; i++) o[p + i] = Object.assign({ s: 'done' }, e); return o; };
const state = (st, extra) => Object.assign({ native: 'ru', target: 'nl', skin: 'sunset', play: 'see_cards', flags: { tour: 1, gpick: 1, stats: 0 },
  placed: { nl: 'skipped' }, prog: { nl: { t: 50, st: st } }, days: {} }, extra);

/* ---------- cloud ---------- */
/* Real transactions are kept apart by user id, simulated ones by scenario. */
const BASE = 'http://127.0.0.1:8089/v1/projects/demo-wt/databases/(default)/documents/users/', OWN = { Authorization: 'Bearer owner', 'content-type': 'application/json' };
function memCloud() {
  const docs = {};
  return { docs, log: [], beforeCommit: null, offline: false,
    get: async (u) => docs[u] || null, set: async (u, d) => { docs[u] = d; } };
}
function emuCloud(id) {
  return { log: [], offline: false,
    get: async (u) => { const r = await fetch(BASE + id + u, { headers: OWN }); if (r.status === 404) return null; const f = (await r.json()).fields, o = {};
      Object.keys(f).forEach((k) => { o[k] = f[k].stringValue !== undefined ? f[k].stringValue : +f[k].integerValue; }); return o; },
    set: async (u, d) => { const f = {}; Object.keys(d).forEach((k) => { f[k] = typeof d[k] === 'string' ? { stringValue: d[k] } : { integerValue: String(d[k]) }; });
      const r = await fetch(BASE + id + u, { method: 'PATCH', headers: OWN, body: JSON.stringify({ fields: f }) }); if (!r.ok) throw new Error(await r.text()); } };
}
const FAKE = `window.WTFB = { ...(() => { /* the signed-in user: window.name, or in account tests the one kept in fake-user */
    let cb = null; const K = 'fake-user', acc = window.name === 'accounts', user = () => { const u = acc ? localStorage.getItem(K) : window.name; return u ? { uid: u, email: u, emailVerified: true } : null; };
    const set = (u) => { u ? localStorage.setItem(K, u) : localStorage.removeItem(K); setTimeout(() => cb(user()), 5); };
    addEventListener('storage', (e) => { if (e.key === K && cb) cb(user()); });
    return { onUser: (f) => { cb = f; setTimeout(() => f(user()), 50); }, signIn: async (e) => set(e), signUp: async (e) => set(e), out: async () => set(''), delUser: async () => set('') }; })(), redirectResult: () => 0, wipe: (u) => cPut(u, null, -1),
  load: (u) => cGet(u), put: (u, d) => cPut(u, d, -1),
  sync: async (u, step) => { for (;;) { const c = await cGet(u), d = step(c); if (!d || await cPut(u, d, c ? c.t : 0)) return; } },
  refs: async () => [], frList: async () => [], leaguePut: async () => {}, signedAt: () => Date.now() };`;

/* ---------- phones ---------- */
let browser, port;
async function phone(cloud, id, st, sy, opt) {
  opt = opt || {};
  const c = await browser.newContext({ serviceWorkers: 'block' }), p = await c.newPage();
  p.setDefaultTimeout(8000); p.errors = []; p.on('pageerror', (e) => p.errors.push(e.message));
  if (opt.clock) await p.addInitScript((ms) => { const n = Date.now; Date.now = () => n() + ms; }, opt.clock);
  await c.exposeFunction('cGet', async (u) => { if (o.offline) throw new Error('offline'); return cloud.get(u); });
  await c.exposeFunction('cPut', async (u, d, seen) => {
    if (o.offline) throw new Error('offline');
    cloud.log.push([u, d]); if (seen >= 0 && cloud.beforeCommit) { const f = cloud.beforeCommit; cloud.beforeCommit = null; await f(); }
    const cur = await cloud.get(u); if (seen >= 0 && (cur ? cur.t : 0) !== seen) return false; /* changed meanwhile: run the step again */
    if (opt.slow) await wait(opt.slow); await cloud.set(u, d); return true;
  });
  await c.route(/\/fb\.js/, (r) => r.fulfill({ contentType: 'text/javascript', body: FB ? fs.readFileSync(FB, 'utf8') : FAKE }));
  await c.route(/127\.0\.0\.1:(8089|9099)/, (r) => (o.offline ? r.abort() : r.continue()));
  await p.goto(`http://127.0.0.1:${port}/README.md`);
  await p.evaluate(([k, st, sy, uid]) => { window.name = uid; if (st) localStorage.setItem(k, JSON.stringify(st)); if (sy) localStorage.setItem('wt-sync', JSON.stringify(sy)); },
    [KEY, st, sy && sy.uid ? Object.assign({}, sy, { uid: id + sy.uid }) : sy, opt.accounts ? 'accounts' : id + 'U1']);
  const click = (sel) => p.evaluate((s) => { const e = document.querySelector(s); if (e) e.click(); return !!e; }, sel);
  const o = { p, click, offline: false, tile: 1, /* 1 = all words, 2 = A0, 3 = A1 ... */
    open: async () => { await p.goto(`http://127.0.0.1:${port}/`); await wait(FB ? 2200 : 1400); },
    st: () => p.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY),
    prog: async () => (await o.st()).prog.nl.st,
    /* answer n cards: right (default) or wrong */
    answer: async (n, wrong) => {
      if (await p.evaluate(() => document.getElementById('study').hidden)) {
        await click('#btnStart'); await wait(700); await click('#lvlList .tile:nth-child(' + o.tile + ')'); await wait(400);
        await click('#modePick:not([hidden]) .mpopt.on'); await wait(400);
      } else if (await p.evaluate(() => !document.getElementById('after').hidden)) { await click('#btnNext'); await wait(150); }
      for (let i = 0; i < n; i++) {
        if (i) { await click('#btnNext'); await wait(150); }
        if (!await click(wrong ? '#opts button:not([data-right])' : '#opts [data-right]')) throw new Error('no card on screen');
        await wait(550);
      }
    },
    pushed: () => wait(FB ? 5200 : 4600), /* the app saves 4 seconds after an answer */
    visible: async (v) => { await p.evaluate((v) => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => !v }); document.dispatchEvent(new Event('visibilitychange')); }, v); await wait(FB ? 900 : 400); } };
  return o;
}

const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: ${JSON.stringify(a)}, expected ${JSON.stringify(b)}`); };
const count = (st) => Object.keys(st).length;

/* ---------- runner ---------- */
async function runTests(tests) {
  const srv = http.createServer((q, a) => {
    let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html';
    fs.readFile(path.join(SITE, path.normalize(u)), (e, b) => {
      if (e) { a.writeHead(404); return a.end(); }
      a.writeHead(200, { 'content-type': { '.html': 'text/html', '.js': 'text/javascript', '.mp3': 'audio/mpeg', '.json': 'application/json' }[path.extname(u)] || 'text/plain' }); a.end(b);
    });
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r)); port = srv.address().port; browser = await chromium.launch();
  let bad = 0, skipped = 0, i = 0; const list = Object.entries(tests).filter((t) => !process.env.ONLY || t[0].includes(process.env.ONLY));
  const run = async () => { while (i < list.length) {
    const n = i++, id = FB && !process.env.AUTH ? 't' + NOW + n + '-' : '', cloud = FB ? emuCloud(id) : memCloud(), phones = [];
    const dev = async (st, sy, opt) => { const p = await phone(cloud, id, st, sy, opt); phones.push(p); return p; };
    const cw = async () => JSON.parse((await cloud.get('U1')).s).prog.nl.st;
    try {
      const r = await list[n][1]({ cloud, dev, cw }); const er = phones.flatMap((p) => p.p.errors); if (er.length) throw new Error('page error: ' + er[0]);
      if (r) skipped++; console.log(r ? 'SKIP' : 'ok  ', list[n][0]);
    } catch (e) { bad++; console.log('FAIL', list[n][0], '\n       ', e.message.slice(0, 260)); }
    for (const p of phones) await p.p.context().close();
  } };
  await Promise.all([run(), run(), run(), run(), run(), run()]);
  console.log(`${list.length - bad - skipped} passed, ${bad} failed, ${skipped} skipped`); await browser.close(); srv.close(); process.exit(bad ? 1 : 0);
}
module.exports = { runTests, wait, words, state, eq, count, KEY, NOW, SEC, T, DAY, FB, OLD_PAGE };
