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
/* Two places, as in firestore.rules: old = users/{uid}, written by app versions before v59 and frozen since; now = progress/{uid}.
   set() puts a document where its version would have put it: with a save counter n into now, without one into old.
   get() gives what the account has: now, or old while there is no new document. Both act as an administrator. */
/* Real transactions are kept apart by user id, simulated ones by scenario. */
const BASE = 'http://127.0.0.1:8089/v1/projects/demo-wt/databases/(default)/documents/', OWN = { Authorization: 'Bearer owner', 'content-type': 'application/json' };
const modern = (d) => (d.n ? Object.assign({ from: 0 }, d, { v: 2 }) : d);
function memCloud() {
  const docs = {}, old = {};
  return { log: [], beforeCommit: null, offline: false,
    now: async (u) => docs[u] || null, old: async (u) => old[u] || null, get: async (u) => docs[u] || old[u] || null,
    set: async (u, d) => { (d.n ? docs : old)[u] = modern(d); }, put: async (u, d) => { docs[u] = d; }, del: async (u) => { delete docs[u]; delete old[u]; } };
}
function emuCloud(id) {
  const get = (c) => async (u) => { const r = await fetch(BASE + c + '/' + id + u, { headers: OWN }); if (r.status === 404) return null; const f = (await r.json()).fields, o = {};
    Object.keys(f).forEach((k) => { o[k] = f[k].stringValue !== undefined ? f[k].stringValue : +f[k].integerValue; }); return o; };
  const now = get('progress'), old = get('users');
  return { log: [], offline: false, now, old, get: async (u) => await now(u) || old(u),
    set: async (u, d) => { const f = {}; d = modern(d); Object.keys(d).forEach((k) => { f[k] = typeof d[k] === 'string' ? { stringValue: d[k] } : { integerValue: String(d[k]) }; });
      const r = await fetch(BASE + (d.n ? 'progress/' : 'users/') + id + u, { method: 'PATCH', headers: OWN, body: JSON.stringify({ fields: f }) }); if (!r.ok) throw new Error(await r.text()); } };
}
const FAKE = `window.WTFB = { ...(() => { /* the signed-in user: window.name, or in account tests the one kept in fake-user */
    let cb = null; const K = 'fake-user', acc = window.name === 'accounts', user = () => { const u = acc ? localStorage.getItem(K) : window.name; return u ? { uid: u, email: u, emailVerified: true } : null; };
    const set = (u) => { u ? localStorage.setItem(K, u) : localStorage.removeItem(K); setTimeout(() => cb(user()), 5); };
    addEventListener('storage', (e) => { if (e.key === K && cb) cb(user()); });
    return { onUser: (f) => { cb = f; setTimeout(() => f(user()), 50); }, signIn: async (e) => set(e), signUp: async (e) => set(e), out: async () => set(''), delUser: async () => set('') }; })(), redirectResult: () => 0, wipe: (u) => cDel(u), read: (u) => cGet(u, 'now'),
  save: async (u, first, step) => { let old = first ? await cGet(u, 'old') : undefined;
    for (;;) { const c = await cGet(u, 'now'); if (!c && old === undefined) old = await cGet(u, 'old'); const d = step(c, old || null); if (!d || await cPut(u, d, c ? c.n : 0)) return; } },
  refs: async () => [], frList: async () => [], leaguePut: async () => {}, signedAt: () => Date.now() };`;

/* what a request of the real Firebase code is for: old = the old copy, now = the new place, save = writing */
const kind = (q) => { const t = q.url() + (q.postData() || ''); return /:runQuery/.test(t) ? 'old' : /:batchGet/.test(t) ? 'now' : /:commit/.test(t) ? 'save' : ''; };

/* ---------- phones ---------- */
let browser, port;
async function phone(cloud, id, st, sy, opt) {
  opt = opt || {};
  const c = await browser.newContext({ serviceWorkers: 'block' }), p = await c.newPage();
  p.setDefaultTimeout(8000); p.errors = []; p.on('pageerror', (e) => p.errors.push(e.message));
  if (opt.clock) await p.addInitScript((ms) => { const n = Date.now; Date.now = () => n() + ms; }, opt.clock);
  await c.exposeFunction('cGet', async (u, where) => { if (o.offline || (o.fail && o.fail(where))) throw new Error('offline'); return cloud[where](u); });
  await c.exposeFunction('cDel', async (u) => { if (o.offline) throw new Error('offline'); await cloud.del(u); });
  await c.exposeFunction('cPut', async (u, d, seen) => {
    if (o.offline || (o.fail && o.fail('save'))) throw new Error('offline');
    cloud.log.push([u, d]); if (cloud.beforeCommit) { const f = cloud.beforeCommit; cloud.beforeCommit = null; await f(); }
    const cur = await cloud.now(u), old = await cloud.old(u); if ((cur ? cur.n : 0) !== seen) return false; /* changed meanwhile: run the step again */
    if (d.v !== 2 || d.n !== seen + 1 || d.from !== (cur ? cur.from : old ? old.t : 0)) throw new Error('refused by the rules'); /* same conditions as in firestore.rules */
    if (opt.slow) await wait(opt.slow); await cloud.put(u, d); if (o.fail && o.fail('saved')) throw new Error('offline'); return true;
  });
  await c.route(/\/fb\.js/, (r) => r.fulfill({ contentType: 'text/javascript', body: FB ? fs.readFileSync(FB, 'utf8') : FAKE }));
  await c.route(/127\.0\.0\.1:(8089|9099)/, async (r) => (!o.offline && o.fail && kind(r.request()) === 'save' && o.fail('saved') ? r.fetch().then(() => r.abort()) : o.offline || (o.fail && FB && o.fail(kind(r.request()))) ? r.abort() : r.continue()));
  await p.goto(`http://127.0.0.1:${port}/README.md`);
  await p.evaluate(([k, st, sy, uid]) => { window.name = uid; if (st) localStorage.setItem(k, JSON.stringify(st)); if (sy) localStorage.setItem('wt-sync', JSON.stringify(sy)); },
    [KEY, st, sy && sy.uid ? Object.assign(sy.n ? { v: 2 } : {}, sy, { uid: id + sy.uid }) : sy, opt.accounts ? 'accounts' : id + 'U1']);
  const click = (sel) => p.evaluate((s) => { const e = document.querySelector(s); if (e) e.click(); return !!e; }, sel);
  const o = { p, click, url: `http://127.0.0.1:${port}/`, offline: false, tile: 1, /* 1 = all words, 2 = A0, 3 = A1 ... */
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
        /* a tapped card is saved only when the answer screen opens: 0.7 s after a right answer, 1.1 s after a wrong one */
        await p.waitForFunction(() => !document.getElementById('after').hidden); await wait(50);
      }
    },
    /* the question about progress that the account does not have */
    asked: () => p.evaluate(() => { const q = document.getElementById('ownAsk'); return q.hidden ? null : { why: !document.getElementById('ownWhy').hidden, list: document.getElementById('ownList').textContent }; }),
    reply: async (yes) => { if (!await o.asked()) throw new Error('no question on the screen'); await click(yes ? '#ownYes' : '#ownNo'); await wait(FB ? 2500 : 1700); },
    aside: (u) => p.evaluate((k) => JSON.parse(localStorage.getItem(k) || '[]'), 'wt-old:' + id + (u || 'U1')),
    /* the app saves 4 seconds after an answer; on a busy computer it may take longer, so an online phone gets time to finish */
    pushed: async () => {
      await wait(FB ? 5200 : 4600); if (o.offline) return;
      for (let i = 0; i < 20 && await p.evaluate(() => { const y = JSON.parse(localStorage.getItem('wt-sync')) || {}; return (y.mt || 0) > (y.st || 0); }); i++) await wait(200);
    },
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
