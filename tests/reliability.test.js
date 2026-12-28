/* Answers, recordings and updates: a late answer counts for its own word, a second tap on "Listen" does not start the phone's
   voice, everything opens without internet after an update, account deletion covers every league list.
   Run: node tests/reliability.test.js [site folder] */
const { chromium } = require('playwright');
const fs = require('fs'), http = require('http'), path = require('path');
const SITE = path.resolve(process.argv[2] || path.join(__dirname, '..')), KEY = 'woordtrainer-v2';
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.mp3': 'audio/mpeg' };
let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log((c ? '  ok   ' : '  FAIL ') + m); };
process.on('unhandledRejection', (e) => { console.log(e.message); process.exit(1); });
(async () => {
  let version = '', down = false;
  const srv = http.createServer((q, r) => {
    const f = path.join(SITE, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'));
    fs.readFile(f, (e, b) => {
      if (down && /\/data\//.test(q.url)) { r.writeHead(503); r.end(); return; }
      r.writeHead(e ? 404 : 200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' });
      r.end(e ? '' : version && f.endsWith('sw.js') ? b.toString().replace(/woordtrainer-v\d+/, version) : b);
    });
  }).listen(0);
  const url = 'http://127.0.0.1:' + srv.address().port + '/', b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const START = { native: 'ru', target: 'nl', skin: 'sunset', lvl: 'all', tp: 'all', play: 'see_cards', dir: 'tn', goal: 50, flags: { tour: 1, gpick: 1, stats: 0 }, placed: { nl: 'skipped' }, prog: { nl: { t: 0, st: {} } }, days: {} };
  const open = async (o = {}) => {
    const c = await b.newContext({ viewport: { width: 375, height: 667 }, serviceWorkers: o.sw ? 'allow' : 'block', reducedMotion: 'reduce' }), p = await c.newPage(); p.setDefaultTimeout(6000);
    p.err = []; p.on('pageerror', (e) => p.err.push(e.message));
    await p.addInitScript(([k, s]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, s); window.spoken = []; speechSynthesis.speak = (u) => window.spoken.push(u.text); }, [KEY, JSON.stringify(Object.assign({}, START, o.state))]);
    if (o.init) await p.addInitScript(o.init);
    await p.goto(url); return p;
  };
  const menu = async (p) => { await p.evaluate(() => document.querySelector('.start').click()); await p.waitForSelector('#lvlList .tile'); };
  const study = async (p) => { await menu(p); await p.evaluate(() => { document.querySelector('#lvlList .tile').click(); document.querySelector('#mpList .on').click(); }); await p.waitForSelector('#opts .opt'); };
  const saved = (p) => p.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY);

  const LEAVE = {
    'another level': () => { const s = document.getElementById('lvl'); s.value = 'B2'; s.dispatchEvent(new Event('change')); },
    'the other direction': () => document.getElementById('dirNT').click(),
    'back to the menu': () => document.getElementById('btnLang').click()
  };
  for (const right of [true, false]) for (const how of Object.keys(LEAVE)) {
    const p = await open(); await study(p); const w = await p.textContent('#word');
    await p.evaluate((r) => document.querySelector(r ? '#opts .opt[data-right]' : '#opts .opt:not([data-right])').click(), right);
    await p.evaluate(LEAVE[how]); await p.waitForTimeout(1200);
    const s = await saved(p), st = s.prog.nl.st, day = Object.values(s.days)[0] || {};
    ok(Object.keys(st).join() === w && st[w].s === (right ? 'done' : 'learn') && day.c === 1 && !p.err.length, (right ? 'right' : 'wrong') + ' answer, then ' + how + ': counted once, for its own word ' + p.err.join('; '));
    await p.context().close();
  }
  {
    const p = await open(); await study(p); await p.evaluate(() => document.querySelector('#opts .opt[data-right]').click());
    await p.waitForSelector('#after:not([hidden])'); const s = await saved(p);
    ok(Object.keys(s.prog.nl.st).length === 1 && s.prog.nl.t === 1, 'usual answer: counted once'); await p.context().close();
  }
  {
    const p = await open(); await study(p);
    await p.evaluate(() => { const x = document.querySelector('[data-speak]'); x.click(); x.click(); x.click(); }); await p.waitForTimeout(700);
    ok(!(await p.evaluate(() => window.spoken.length)), 'three quick taps on "Listen": only the recording is heard');
    await p.route('**/audio/**', (r) => r.abort()); await p.evaluate(() => { const x = document.querySelector('[data-speak]'); x.click(); x.click(); }); await p.waitForTimeout(700);
    ok(await p.evaluate(() => window.spoken.length) === 1, 'no recording: the phone\'s voice says it once'); await p.context().close();
  }
  for (const broken of [false, true]) {
    version = ''; const p = await open({ sw: true }), c = p.context();
    await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForFunction(() => navigator.serviceWorker.controller); await p.reload(); await study(p); await p.waitForTimeout(1000);
    version = 'woordtrainer-v999'; down = broken;
    await p.evaluate(async () => { await (await navigator.serviceWorker.getRegistration()).update(); });
    await p.waitForFunction(async () => (await caches.keys()).join().includes('v999') && !(await caches.keys()).some((k) => /woordtrainer/.test(k) && !/v999/.test(k)));
    await p.waitForFunction(async () => { const a = (await navigator.serviceWorker.getRegistration()).active; return a.state === 'activated' && navigator.serviceWorker.controller === a; }); await p.waitForTimeout(300);
    ok(await p.locator('#study').isVisible() && await p.isVisible('#newVer'), 'update while learning: the page is not reloaded, the new version is offered: ' + await p.textContent('#newVer b'));
    if (!broken) { await p.evaluate(() => { window.before = 1; }); await p.click('#newVerGo'); await p.waitForFunction(() => !window.before && document.querySelector('.start')); ok(!(await p.isVisible('#newVer')), 'the button "Update" loads the new version'); await study(p); }
    const pics = await p.evaluate(async () => (await (await caches.open('wt-pic-1')).keys()).length); ok(pics > 0, 'update keeps the pictures: ' + pics);
    await c.setOffline(true); await p.reload(); let works = true; await study(p).catch(() => { works = false; });
    ok(works, 'without internet after an update' + (broken ? ' whose words could not be downloaded' : '') + ': the words open');
    ok(await p.evaluate(() => fetch('data/zz.json').then(() => false, () => true)), 'a file that is not on the phone is an error, not the start page');
    down = false; await c.close();
  }
  {
    version = ''; const p = await open({ sw: true }); await p.waitForFunction(() => navigator.serviceWorker.controller); await p.evaluate(() => { window.before = 1; });
    version = 'woordtrainer-v999'; await p.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); }); /* coming back to the open page looks for a new version */
    ok(await p.waitForFunction(() => !window.before).then(() => true, () => false), 'update on the welcome screen: the new version shows at once'); await p.waitForTimeout(800);
    await p.evaluate(() => { window.before = 1; }); await p.waitForTimeout(1500); ok(await p.evaluate(() => window.before === 1), 'and the page does not reload again'); await p.context().close(); version = '';
  }
  {
    const init = () => { localStorage.setItem('wt-sync', JSON.stringify({ own: 'u1', uid: 'u1', v: 2, n: 1, mt: 1, st: 1 })); if (window.name) return;
      window.WTFB = { redirectResult() {}, onUser(f) { setTimeout(() => f({ uid: 'u1', email: 'a@b.c', emailVerified: true }), 20); }, save: (u, first, step) => { step(null, null); return Promise.resolve(); }, read: () => Promise.resolve(null),
        signedAt: () => Date.now(), refs: () => Promise.resolve([]), frList: () => Promise.resolve([]), leaguePut: () => Promise.resolve(), wipe: (u, by, periods) => { window.periods = periods; return new Promise(() => {}); } }; };
    const p = await open({ init, state: { days: { '2026-01-01': { c: 5 }, '2026-01-04': { c: 5 } } } }); await p.waitForTimeout(300);
    await p.evaluate(() => { document.getElementById('delYes').click(); }); await p.waitForFunction(() => window.periods);
    const l = await p.evaluate(() => window.periods);
    ok(['d2026-01-01', 'd2026-01-04', '2025-12-29'].every((x) => l.includes(x)) && l.length === new Set(l).size && l.length >= 12, 'deleting the account also clears old league lists: ' + l.length); await p.context().close();
  }
  await b.close(); srv.close(); console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
})();
