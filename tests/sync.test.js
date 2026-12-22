/* Sync between devices: opens the real app in Chromium as several phones that share one cloud document.

   Default: the cloud is simulated in this script (no network, no Firebase account):
     node tests/sync.test.js [site folder]
   With the real Firebase code (fb-entry.js) and the local Firestore emulator on port 8089:
     FB=<bundle made from fb-entry.js> firebase emulators:exec --only firestore --project demo-wt "node tests/sync.test.js"
     The bundle must connect to the emulator and take the user from window.name; it never talks to the live project.
   Needs the playwright package. */
const { chromium } = require('playwright');
const fs = require('fs'), http = require('http'), path = require('path');
const SITE = path.resolve(process.argv[2] || path.join(__dirname, '..')), FB = process.env.FB;
const KEY = 'woordtrainer-v2', OLD_PAGE = !/cloudRun/.test(fs.readFileSync(path.join(SITE, 'index.html'), 'utf8'));
const NOW = Date.now(), SEC = Math.floor(NOW / 1000), T = NOW - 3600e3, DAY = new Date().toLocaleDateString('sv');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const words = (p, n, e) => { const o = {}; for (let i = 0; i < n; i++) o[p + i] = Object.assign({ s: 'done' }, e); return o; };
const state = (st, extra) => Object.assign({ native: 'ru', target: 'nl', skin: 'sunset', play: 'see_cards', flags: { tour: 1, gpick: 1, stats: 0 },
  placed: { nl: 'skipped' }, prog: { nl: { t: 50, st: st } }, days: {} }, extra);
const synced = { uid: 'U1', mt: T, st: T };

/* ---------- cloud ---------- */
/* Real transactions are kept apart by user id, simulated ones by scenario. */
const BASE = 'http://127.0.0.1:8089/v1/projects/demo-wt/databases/(default)/documents/users/', OWN = { Authorization: 'Bearer owner', 'content-type': 'application/json' };
function memCloud() {
  const docs = {};
  return { docs, beforeCommit: null, offline: false,
    get: async (u) => docs[u] || null, set: async (u, d) => { docs[u] = d; } };
}
function emuCloud(id) {
  return { offline: false,
    get: async (u) => { const r = await fetch(BASE + id + u, { headers: OWN }); if (r.status === 404) return null; const f = (await r.json()).fields, o = {};
      Object.keys(f).forEach((k) => { o[k] = f[k].stringValue !== undefined ? f[k].stringValue : +f[k].integerValue; }); return o; },
    set: async (u, d) => { const f = {}; Object.keys(d).forEach((k) => { f[k] = typeof d[k] === 'string' ? { stringValue: d[k] } : { integerValue: String(d[k]) }; });
      const r = await fetch(BASE + id + u, { method: 'PATCH', headers: OWN, body: JSON.stringify({ fields: f }) }); if (!r.ok) throw new Error(await r.text()); } };
}
const FAKE = `window.WTFB = { onUser: (cb) => setTimeout(() => cb({ uid: window.name, email: 'x', emailVerified: true }), 50), redirectResult: () => 0,
  load: (u) => cGet(u), put: (u, d) => cPut(u, d, -1),
  sync: async (u, step) => { for (;;) { const c = await cGet(u), d = step(c); if (!d || await cPut(u, d, c ? c.t : 0)) return; } },
  refs: async () => [], frList: async () => [], leaguePut: async () => {}, out: async () => {}, signedAt: () => Date.now() };`;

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
    if (seen >= 0 && cloud.beforeCommit) { const f = cloud.beforeCommit; cloud.beforeCommit = null; await f(); }
    const cur = await cloud.get(u); if (seen >= 0 && (cur ? cur.t : 0) !== seen) return false; /* changed meanwhile: run the step again */
    await cloud.set(u, d); return true;
  });
  await c.route(/\/fb\.js/, (r) => r.fulfill({ contentType: 'text/javascript', body: FB ? fs.readFileSync(FB, 'utf8') : FAKE }));
  await c.route(/127\.0\.0\.1:8089/, (r) => (o.offline ? r.abort() : r.continue()));
  await p.goto(`http://127.0.0.1:${port}/README.md`);
  await p.evaluate(([k, st, sy, uid]) => { window.name = uid; if (st) localStorage.setItem(k, JSON.stringify(st)); if (sy) localStorage.setItem('wt-sync', JSON.stringify(sy)); },
    [KEY, st, sy && sy.uid ? Object.assign({}, sy, { uid: id + sy.uid }) : sy, id + 'U1']);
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

/* ---------- scenarios ---------- */
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: ${JSON.stringify(a)}, expected ${JSON.stringify(b)}`); };
const count = (st) => Object.keys(st).length;
const tests = {
  'AUDIT: A learns 4 words, B stays open with old data and answers 1 card': async ({ cloud, dev, cw }) => {
    const st = state(words('x', 5)); await cloud.set('U1', { s: JSON.stringify(st), t: T, v: 1 });
    const B = await dev(st, synced), A = await dev(st, synced); await B.open(); await A.open();
    await A.answer(4); await A.pushed(); const learned = Object.keys(await A.prog()); eq(learned.length, 9, 'A words');
    await B.answer(1, true); await B.pushed();
    const wrong = Object.entries(await B.prog()).filter((e) => e[1].s === 'learn').map((e) => e[0]);
    eq(wrong.length, 1, "B's answer on B"); const all = [...new Set(learned.concat(wrong))].sort();
    eq(Object.keys(await cw()).sort(), all, 'cloud: all 4 words of A and the answer of B');
    eq((await cw())[wrong[0]].s, 'learn', "B's answer in the cloud");
    eq(Object.keys(await B.prog()).sort(), all, 'B'); await A.open(); eq(Object.keys(await A.prog()).sort(), all, 'A after reopening'); eq((await A.prog())[wrong[0]].s, 'learn', "B's answer on A");
  },
  'AUDIT, another word: A learns 4 words, B with old data learns a word A has not seen': async ({ cloud, dev, cw }) => {
    const st = state(words('x', 5)); await cloud.set('U1', { s: JSON.stringify(st), t: T, v: 1 });
    const B = await dev(st, synced), A = await dev(st, synced); B.tile = 4; await B.open(); await A.open();
    await A.answer(4); await A.pushed(); await B.answer(1); await B.pushed();
    eq([count(await cw()), count(await B.prog())], [10, 10], 'words in cloud and on B: 5 old + 4 of A + 1 of B'); await A.open(); eq(count(await A.prog()), 10, 'A after reopening');
  },
  'Different words on two offline phones are all kept': async ({ cloud, dev, cw }) => {
    await cloud.set('U1', { s: JSON.stringify(state(words('b', 20))), t: T, v: 1 });
    const A = await dev(state(words('a', 30)), { uid: 'U1', mt: T + 1000, st: T - 9e6 }); await A.open();
    eq([count(await A.prog()), count(await cw())], [50, 50], 'words on phone and in cloud');
  },
  'Later mistake beats older higher progress; later progress beats older mistake': async ({ cloud, dev, cw }) => {
    await cloud.set('U1', { s: JSON.stringify(state({ p: { s: 'learn', lv: 4, at: T, m: SEC - 5000 }, q: { s: 'learn', lv: 0, due: 55, m: SEC - 100 } })), t: T, v: 1, n: 7 });
    const A = await dev(state({ p: { s: 'learn', lv: 0, due: 56, m: SEC - 60 }, q: { s: 'done', m: SEC - 9000 } }), { uid: 'U1', mt: T + 1000, st: T - 9e6, n: 3 }); await A.open();
    const w = await cw(); eq([w.p.lv, w.q.lv], [0, 0], 'levels'); eq((await A.prog()).p.lv, 0, 'phone');
  },
  'Phone offline for a long time: its old answers do not undo newer ones, its new words are added': async ({ cloud, dev, cw }) => {
    await cloud.set('U1', { s: JSON.stringify(state(Object.assign(words('x', 40, { m: SEC - 500 }), { k: { s: 'learn', lv: 1, due: 60, m: SEC - 400 } }))), t: T, v: 1, n: 30 });
    const A = await dev(state(Object.assign(words('y', 6, { m: SEC - 9e5 }), { k: { s: 'done', m: SEC - 9e5 } })), { uid: 'U1', mt: T - 8e8, st: T - 9e8, n: 2 }); await A.open();
    const w = await cw(); eq([count(w), w.k.s], [47, 'learn'], 'cloud'); eq(count(await A.prog()), 47, 'phone');
  },
  'Offline while answering, then back online': async ({ cloud, dev, cw }) => {
    const st = state(words('x', 5)); await cloud.set('U1', { s: JSON.stringify(st), t: T, v: 1 });
    const A = await dev(st, synced), B = await dev(st, synced); await A.open(); await B.open();
    A.offline = true; await A.answer(2); await A.pushed(); await B.answer(1, true); await B.pushed();
    A.offline = false; await A.visible(true); const bad = Object.entries(await B.prog()).filter((e) => e[1].s === 'learn')[0][0], w = await cw();
    eq(Object.keys(w).sort(), [...new Set(Object.keys(await A.prog()).concat(bad))].sort(), 'cloud'); if (count(w) < 7) throw new Error('answers lost: ' + count(w));
  },
  'Phone clock 10 minutes behind: nothing is lost': async ({ cloud, dev, cw }) => {
    await cloud.set('U1', { s: JSON.stringify(state(words('x', 25))), t: T - 600e3, v: 1 });
    const A = await dev(state(words('x', 5)), { uid: 'U1', mt: T + 1000, st: T }); await A.open(); eq([count(await cw()), count(await A.prog())], [25, 25], 'words');
    const S = await dev(null, { pend: 1 }, { clock: -600e3 }); await S.open(); await S.answer(1); await S.pushed(); const n = count(await S.prog()); await S.open();
    eq([n, count(await S.prog()), count(await cw())], [26, 26, 26], 'words after an answer on the slow phone');
  },
  'Slow clock: a later mistake on the same word still counts': async ({ cloud, dev, cw }) => {
    const st = state({}); st.lvl = 'MY'; st.mine = { nl: [1, 2, 3, 4, 5].map((i) => ({ id: 'w' + i, w: 'woord' + i, tr: 'слово' + i })) };
    for (let i = 1; i < 6; i++) st.prog.nl.st['my:w' + i] = { s: 'learn', lv: 3, at: T - 9e6, m: SEC };
    await cloud.set('U1', { s: JSON.stringify(st), t: T, v: 1, n: 4 }); const A = await dev(null, { pend: 1 }, { clock: -600e3 }); await A.open();
    await A.answer(1, true); await A.pushed(); const x = Object.values(await cw()).filter((e) => e.m > SEC); eq(x.length, 1, 'answers later than the previous one'); eq(x[0].lv, 0, 'level');
  },
  'Repeated syncs add nothing: no duplicates, no extra cards': async ({ cloud, dev }) => {
    const mk = (p, n) => state(words(p, n, { m: SEC - 50 }), { days: { [DAY]: { c: n, ok: n, l: n, ms: 9, tk: 0 } }, mine: { nl: [{ id: 'm1', w: 'huisje', tr: 'домик' }] }, groups: { nl: [{ id: 'g1', n: 'G', w: ['a1', 'b1'] }] }, frz: p === 'a' ? { n: 1, d: { '2026-12-01': 1 }, e: '2026-11-30' } : { n: 2, d: {}, e: '2026-11-30' } });
    await cloud.set('U1', { s: JSON.stringify(mk('b', 20)), t: T, v: 1, n: 2 });
    const A = await dev(mk('a', 30), { uid: 'U1', mt: T + 1000, st: T - 9e6, n: 1 }); await A.open(); const one = JSON.stringify((await A.st()));
    for (let i = 0; i < 3; i++) await A.open(); await A.visible(true); await A.visible(true); const s = await A.st(); eq(JSON.stringify(s), one, 'state after more syncs');
    eq([count(s.prog.nl.st), s.days[DAY].c, s.mine.nl.length, s.groups.nl.length, s.groups.nl[0].w.length, s.frz.n], [50, 30, 1, 1, 2, 1], 'words, cards, own words, groups, words in group, freezes left');
  },
  'Cards left before a word returns stay the same after joining': async ({ cloud, dev, cw }) => {
    const c = state(words('x', 3)); c.prog.nl.t = 400; await cloud.set('U1', { s: JSON.stringify(c), t: T, v: 1 });
    const a = state({ k: { s: 'learn', lv: 0, due: 16 } }); a.prog.nl.t = 10; const A = await dev(a, { uid: 'U1', mt: T + 1000, st: T - 9e6 }); await A.open();
    const s = (await A.st()).prog.nl; eq([s.t, s.st.k.due], [400, 406], 'counter and due'); await A.open(); eq((await cw()).k.due, 406, 'due after another sync');
  },
  'Existing account: old document and old phone data are taken as they are': async ({ cloud, dev, cw }) => {
    const old = state(Object.assign(words('x', 8), { k: { s: 'learn', lv: 2, due: 70 } })); await cloud.set('U1', { s: JSON.stringify(old), t: T, v: 1 });
    const A = await dev(old, synced); await A.open(); eq(await cw(), old.prog.nl.st, 'cloud words'); eq(await A.prog(), old.prog.nl.st, 'phone words');
    const d = await cloud.get('U1'); if (typeof d.s !== 'string' || !(d.t >= T) || d.v !== 1) throw new Error('old app versions could not read this document'); 
    const N = await dev(null, { pend: 1 }); await N.open(); eq(await N.prog(), old.prog.nl.st, 'new phone');
  },
  'A phone with the old app version overwrites the cloud: the updated phone restores it': async ({ cloud, dev, cw }) => {
    const st = state(words('x', 5)); await cloud.set('U1', { s: JSON.stringify(st), t: T, v: 1 }); const A = await dev(st, synced); await A.open(); await A.answer(4); await A.pushed();
    const o = JSON.parse(JSON.stringify(st)); o.prog.nl.st.z = { s: 'done' }; await cloud.set('U1', { s: JSON.stringify(o), t: Date.now() + 5000, v: 1 });
    await A.visible(true); eq([count(await A.prog()), count(await cw())], [10, 10], 'words');
  },
  'Coming back to the app picks up the other phone and keeps the card on screen': async ({ cloud, dev }) => {
    const st = state(words('x', 5)); await cloud.set('U1', { s: JSON.stringify(st), t: T, v: 1 }); const A = await dev(st, synced), B = await dev(st, synced); await A.open(); await B.open();
    await B.answer(1); await B.pushed(); await B.click('#btnNext'); await wait(300); const card = await B.p.evaluate(() => document.getElementById('study').innerText); await B.visible(false);
    await A.answer(3); await A.visible(false); await B.p.evaluate(() => { window.stay = 1; }); await B.visible(true);
    const all = new Set(Object.keys(await A.prog()).concat(Object.keys(await B.prog()))); eq(count(await B.prog()), all.size, 'B words'); eq(await B.p.evaluate(() => window.stay), 1, 'page not reloaded');
    const q = (t) => t.split('\n').filter((x) => !/\d/.test(x)).join(); eq(q(await B.p.evaluate(() => document.getElementById('study').innerText)), q(card), 'card'); await B.p.evaluate(() => document.querySelector('#opts [data-right]').click());
  },
  'Start from scratch stays a reset, also for a phone with old data': async ({ cloud, dev, cw }) => {
    const st = state(words('x', 9)); await cloud.set('U1', { s: JSON.stringify(st), t: T, v: 1 }); const A = await dev(st, synced), B = await dev(st, synced); await A.open(); await B.open();
    await A.click('#wipeYes'); await wait(2000); eq(JSON.parse((await cloud.get('U1')).s).prog, {}, 'cloud after reset'); await wait(1100);
    await B.answer(1); await B.pushed(); await wait(1500); eq(count(await cw()), 1, 'cloud: only the answer after the reset'); eq(count(await B.prog()), 1, 'B'); await A.open(); eq(count(await A.prog()), 1, 'A');
  },
  'Reset of one language reaches the other phone and old words do not return': async ({ cloud, dev, cw }) => {
    const st = state(words('x', 9)); st.prog.de = { t: 3, st: words('d', 3) }; await cloud.set('U1', { s: JSON.stringify(st), t: T, v: 1 }); const A = await dev(st, synced), B = await dev(st, synced); await A.open(); await B.open();
    await A.click('#btnResetYes'); await A.pushed(); eq(count(await cw()), 0, 'cloud'); await wait(1100); await B.answer(1); await B.pushed();
    eq([count(await cw()), Object.keys(JSON.parse((await cloud.get('U1')).s).prog.de.st).length], [1, 3], 'Dutch, German');
  },
  'Reset before signing in does not erase the account': async ({ cloud, dev, cw }) => {
    await cloud.set('U1', { s: JSON.stringify(state(words('x', 12))), t: T, v: 1, n: 3 }); const st = state(words('n', 2, { m: SEC })); st.prog.nl.r = SEC - 5; st.rs = SEC - 9;
    const A = await dev(st, { pend: 1, mt: T }); await A.open(); eq([count(await A.prog()), count(await cw())], [14, 14], 'words');
  },
  'Removing a star or an own word is saved when nobody else changed the account': async ({ cloud, dev }) => {
    const st = state(words('x', 5), { star: { nl: { x1: 1 } }, mine: { nl: [{ id: 'm1', w: 'huisje', tr: 'домик' }] } }); await cloud.set('U1', { s: JSON.stringify(st), t: T, v: 1, n: 3 });
    const now = JSON.parse(JSON.stringify(st)); now.star.nl = {}; now.mine.nl = []; const A = await dev(now, { uid: 'U1', mt: T + 1000, st: T, n: 3 }); await A.open();
    const s = await A.st(), c = JSON.parse((await cloud.get('U1')).s); eq([s.star.nl, s.mine.nl, c.star.nl, c.mine.nl], [{}, [], {}, []], 'removed');
  },
  'Both phones save at the same moment': async ({ cloud, dev, cw }) => {
    const st = state(words('x', 5)); await cloud.set('U1', { s: JSON.stringify(st), t: T, v: 1 }); const A = await dev(st, synced), B = await dev(st, synced); await A.open(); await B.open();
    B.tile = 4; await A.answer(1); await B.answer(2); await wait(500);
    if (!FB && !OLD_PAGE) cloud.beforeCommit = async () => { await B.visible(false); }; /* B saves between A's read and A's write */
    await Promise.all([A.visible(false), FB ? B.visible(false) : 0]); await wait(1500); if (OLD_PAGE) await B.visible(false);
    const all = new Set(Object.keys(await A.prog()).concat(Object.keys(await B.prog()))); eq(Object.keys(await cw()).sort(), [...all].sort(), 'cloud');
    eq(all.size, 8, 'words');
  },
  'Answer given while a sync is running is kept': async ({ cloud, dev, cw }) => {
    if (FB) return 'skipped'; const st = state(words('x', 5)); await cloud.set('U1', { s: JSON.stringify(st), t: T, v: 1 }); const A = await dev(st, synced); await A.open(); await A.answer(1);
    const o = JSON.parse(JSON.stringify(st)); o.prog.nl.st.z = { s: 'done', m: SEC }; await cloud.set('U1', { s: JSON.stringify(o), t: NOW + 1000, v: 1, n: 9 });
    await A.click('#btnNext'); await wait(200); cloud.beforeCommit = async () => { await A.click('#opts [data-right]'); await wait(300); }; if (OLD_PAGE) await A.click('#opts [data-right]');
    await A.visible(false); await wait(800); const n = Object.keys(await A.prog()); await A.pushed(); eq(n.includes('z'), true, 'word of the other phone'); if (n.length < 7) throw new Error('answers on phone ' + n.length); eq(count(await cw()), n.length, 'cloud');
  }
};

(async () => {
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
    const n = i++, id = FB ? 't' + NOW + n + '-' : '', cloud = FB ? emuCloud(id) : memCloud(), phones = [];
    const dev = async (st, sy, opt) => { const p = await phone(cloud, id, st, sy, opt); phones.push(p); return p; };
    const cw = async () => JSON.parse((await cloud.get('U1')).s).prog.nl.st;
    try {
      const r = await list[n][1]({ cloud, dev, cw }); const er = phones.flatMap((p) => p.p.errors); if (er.length) throw new Error('page error: ' + er[0]);
      if (r) skipped++; console.log(r ? 'SKIP' : 'ok  ', list[n][0]);
    } catch (e) { bad++; console.log('FAIL', list[n][0], '\n       ', e.message.slice(0, 260)); }
    for (const p of phones) await p.p.context().close();
  } };
  await Promise.all([run(), run(), run()]);
  console.log(`${list.length - bad - skipped} passed, ${bad} failed, ${skipped} skipped`); await browser.close(); srv.close(); process.exit(bad ? 1 : 0);
})();
