/* Visit counter: what the page sends, on the site and in the phone app. The page is served under the site's real address from
   this folder, and every request to the internet is answered here, so nothing reaches the live project.
   With the local emulators the requests also go through tests/firestore.rules:
     firebase emulators:exec --only auth,firestore --project demo-wt "EMU=1 node tests/visits.test.js"
   Run without them: node tests/visits.test.js [site folder] */
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const SITE = path.resolve(process.argv[2] || path.join(__dirname, '..')), HOME = 'https://misamoal-gif.github.io/word-trainer/';
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.webmanifest': 'application/json' };
let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log((c ? '  ok   ' : '  FAIL ') + m); };
process.on('unhandledRejection', (e) => { console.log(e.message); process.exit(1); });
(async () => {
  const b = await chromium.launch();
  const settle = async (p) => { do await p.waitForTimeout(250); while (p.answered < p.sent.length); await p.waitForTimeout(100); };
  const open = async ({ native, stats, status = 200, base = HOME } = {}) => {
    const c = await b.newContext({ serviceWorkers: 'block' }), p = await c.newPage(); p.sent = []; p.answered = 0; p.status = status; p.err = []; p.on('pageerror', (e) => p.err.push(e.message));
    await c.route(/.*/, async (r) => {
      const q = r.request(), u = new URL(q.url());
      if (u.hostname === 'firestore.googleapis.com') {
        p.sent.push({ body: q.postData(), headers: q.headers(), method: q.method() }); if (!p.status) { p.answered++; return r.abort(); }
        let s = p.status; if (process.env.EMU && s === 200) s = (await fetch('http://127.0.0.1:8089/v1/projects/demo-wt/databases/(default)/documents:commit', { method: 'POST', body: q.postData().split('word-trainer-f1cde').join('demo-wt') })).status;
        p.answered++; return r.fulfill({ status: s, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: '{}' });
      }
      if (!q.url().startsWith(base)) return r.abort();
      const f = path.join(SITE, decodeURIComponent(q.url().slice(base.length).split(/[?#]/)[0]) || 'index.html');
      return fs.existsSync(f) ? r.fulfill({ contentType: TYPE[path.extname(f)] || 'text/plain', body: fs.readFileSync(f) }) : r.fulfill({ status: 404 });
    });
    await p.addInitScript(([native, stats]) => {
      if (native) window.WTNATIVE = {};
      if (!localStorage.getItem('woordtrainer-v2')) localStorage.setItem('woordtrainer-v2', JSON.stringify({ native: 'ru', target: 'en', flags: Object.assign({ tour: 1, gpick: 1 }, stats === undefined ? {} : { stats }), prog: {}, days: {} }));
    }, [native, stats]);
    await p.goto(base); await settle(p); return p;
  };
  const what = (p) => p.sent.map((s) => JSON.parse(s.body).writes[0].transform.fieldTransforms.map((f) => f.fieldPath).join('+')).join(' ');
  const back = (p, min) => p.evaluate((min) => {
    const now = Date.now, set = (h) => { Object.defineProperty(document, 'hidden', { value: h, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); };
    set(true); Date.now = () => now() + min * 6e4; set(false); Date.now = now; delete document.hidden;
  }, min).then(() => settle(p));
  const TODAY = new Date().toISOString().slice(0, 10);

  let p = await open();
  ok(what(p) === 'site_opens+site_people', 'site, first opening today: one person and one opening: ' + what(p));
  const s = p.sent[0], w = JSON.parse(s.body);
  ok(w.writes.length === 1 && w.writes[0].transform.document.endsWith('/visits/' + TODAY) && w.writes[0].transform.fieldTransforms.every((f) => f.increment.integerValue === '1' && Object.keys(f).length === 2), 'only "add 1" for ' + TODAY + ' is sent');
  ok(!s.headers.cookie && !s.headers.authorization, 'no cookie and no account in the request');
  ok(await p.evaluate(() => localStorage.getItem('wt-visit')) === TODAY, 'the phone remembers only the day');
  await p.reload(); await settle(p); ok(what(p) === 'site_opens+site_people site_opens', 'second opening: the same person: ' + what(p));
  await back(p, 5); ok(p.sent.length === 2, 'back after 5 minutes: not a new opening');
  await back(p, 40); ok(p.sent.length === 3 && what(p).endsWith(' site_opens'), 'back after 40 minutes: a new opening');
  await p.evaluate(() => localStorage.setItem('wt-visit', '2026-01-01')); await p.reload(); await settle(p); ok(what(p).endsWith('site_opens+site_people'), 'next day: counted as a person again');
  await p.evaluate(() => document.getElementById('statNo').click()); await p.reload(); await settle(p); ok(p.sent.length === 4, 'after "No" to the statistics: not counted');
  ok(!p.err.length, 'no errors on the page ' + p.err);

  p = await open({ native: true, base: 'https://localhost/' }); ok(what(p) === 'app_opens+app_people', 'phone app: counted apart from the site: ' + what(p));
  p = await open({ stats: 0 }); ok(!p.sent.length, 'statistics switched off: nothing is sent');
  p = await open({ stats: 1 }); ok(p.sent.length === 1, 'statistics switched on: counted');
  p = await open({ base: 'http://localhost/' }); ok(!p.sent.length, 'on a developer\'s computer: nothing is sent');
  p = await open({ status: 0 }); ok(await p.evaluate(() => localStorage.getItem('wt-visit')) === null && !p.err.length, 'no internet: the page works, the day is not marked');
  p.status = 200; await back(p, 1); ok(what(p).endsWith('site_opens+site_people'), 'internet is back: counted on return');
  p = await open({ status: 403 }); ok(await p.evaluate(() => localStorage.getItem('wt-visit')) === null && !p.err.length, 'refused by the database: the page works, the day is not marked');
  await b.close(); console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
})();
