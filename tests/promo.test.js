/* Promo code: typed into Send feedback it opens unlimited cards for a week; Settings shows it only then.
   Run: node tests/promo.test.js   (SHOTS=<folder> saves screenshots) */
const { chromium } = require('playwright');
const fs = require('fs'), http = require('http'), path = require('path');
const SITE = path.join(__dirname, '..'), SHOTS = process.env.SHOTS, DAY = 864e5, KEY = 'woordtrainer-v2';
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.mp3': 'audio/mpeg' };
let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log((c ? '  ok   ' : '  FAIL ') + m); };
process.on('unhandledRejection', (e) => { console.log(e.message); process.exit(1); });
(async () => {
  const srv = http.createServer((q, r) => fs.readFile(path.join(SITE, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')), (e, x) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPE[path.extname(q.url.split('?')[0])] || 'text/html' }); r.end(e ? '' : x); })).listen(0);
  const url = 'http://127.0.0.1:' + srv.address().port + '/', br = await chromium.launch(), day = new Date().toLocaleDateString('sv');
  const FAKE = 'window.WTFB = { onUser: (f) => setTimeout(() => f(null), 5), redirectResult: () => 0, feedback: async (d) => { (window.sent = window.sent || []).push(d.m); } };';
  const open = async (native, prem, app) => {
    const x = await br.newContext({ viewport: { width: 375, height: 740 }, serviceWorkers: 'block', reducedMotion: 'reduce', deviceScaleFactor: 2, userAgent: app || undefined }), p = await x.newPage(); p.setDefaultTimeout(9000);
    p.err = []; p.on('pageerror', (e) => p.err.push(e.message));
    await x.route((u) => u.hostname !== '127.0.0.1', (r) => r.abort()); await x.route(/\/fb\.js/, (r) => r.fulfill({ contentType: 'text/javascript', body: FAKE }));
    if (app) await p.addInitScript(() => { window.WTNATIVE = {}; });
    const st = { native, target: native === 'en' ? 'nl' : 'en', skin: 'ocean', play: 'see_cards', flags: { tour: 1, gpick: 1, stats: 0 }, placed: { nl: 'skipped', en: 'skipped' }, prog: {}, days: { [day]: { c: 200, ok: 200, l: 0, ms: 0, tk: 0 } }, prem };
    await p.addInitScript(([k, s]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, s); }, [KEY, JSON.stringify(st)]);
    p.prem = () => p.evaluate((k) => JSON.parse(localStorage.getItem(k)).prem || {}, KEY); p.days = async () => ((await p.prem()).until - Date.now()) / DAY;
    p.send = async (t) => { if (!await p.isVisible('#setFb')) await p.click('#setAbout'); if (!await p.isVisible('#fbBox')) await p.click('#setFb'); await p.fill('#fbText', t); await p.click('#fbSend'); await p.waitForTimeout(150); return p.innerText('#fbMsg'); };
    p.row = async () => { if (await p.getAttribute('#setAcct', 'aria-expanded') !== 'true') await p.click('#setAcct'); return p.isVisible('#promoRow'); };
    p.sent = () => p.evaluate(() => (window.sent || []).length);
    p.settings = async () => { if (await p.isVisible('#btnStart')) await p.click('#btnStart'); await p.waitForTimeout(400); await p.click('#btnSet'); };
    await p.goto(url); await p.settings(); return p;
  };
  const shot = async (p, sel, n) => { if (SHOTS) { await p.locator(sel).evaluate((e) => e.scrollIntoView({ block: 'center' })); await p.waitForTimeout(300); await p.screenshot({ path: path.join(SHOTS, n + '.png') }); } };
  const study = async (p) => { await p.click('#backSet'); await p.click('#lvlList .tile'); await p.click('#modePick .mpopt'); await p.waitForTimeout(500); return p.isVisible('#study'); };

  let p = await open('ru');
  ok(!/Промокод/i.test(await p.innerText('#settings')), 'nothing about promo codes in Settings');
  ok(!await study(p) && await p.isVisible('#limit'), '200 cards today: the limit screen'); await p.click('#btnSet');
  await p.click('#setAbout'); await p.click('#setFb'); await p.waitForTimeout(300);
  ok(/Спасибо/.test(await p.send('Word trainer is great')) && await p.sent() === 1 && !(await p.prem()).until, 'feedback that only mentions the name is sent as before');
  let t = await p.send(' Word  Trainer '), d = await p.days(); ok(/Код работает! Безлимит до \d/.test(t) && d > 6.99 && d < 7.01, 'the code, without an account: ' + t);
  ok(await p.sent() === 1, 'the code is not sent as feedback'); await shot(p, '#fbMsg', 'code-entered');
  ok(/Промокод[\s\S]*Безлимит до/.test((await p.row(), await p.innerText('#promoRow'))), 'now Settings shows it'); await shot(p, '#promoRow', 'code-row');
  await p.send('word trainer'); ok(await p.days() < 7.01, 'entered twice: a week from today, not two');
  await p.goto(url); await p.settings(); ok(await p.row() && await study(p), 'after reopening it is still there and cards open'); ok(!p.err.length, 'no errors ' + p.err); await p.context().close();
  p = await open('en', { until: Date.now() - 1000, promo: 1 }); ok(!await p.row(), 'the week is over: the row is gone'); await p.context().setOffline(true); await p.send('wordtrainer'); ok(await p.days() > 6.9, 'works again, also without internet'); await p.context().close();
  p = await open('en', { until: Date.now() + 90 * DAY, ref: 1 }); await p.send('word trainer'); ok(await p.days() > 89.9 && (await p.prem()).ref === 1, '3 months for invites are not shortened'); await p.context().close();
  p = await open('en', {}, 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)'); await p.click('#setAbout'); await p.click('#setFb'); await p.waitForTimeout(300); await p.send('word trainer'); ok(!(await p.prem()).until, 'not in the iPhone app'); await p.context().close();
  p = await open('en', {}, 'Mozilla/5.0 (Linux; Android 15)'); await p.send('word trainer'); ok(await p.days() > 6.9, 'in the Android app'); await p.context().close();
  for (const l of ['uk', 'de', 'nl', 'es', 'fr', 'it', 'pt', 'pl', 'tr', 'hu', 'zh', 'ar']) {
    p = await open(l); t = await p.send('word trainer'); const r = (await p.row(), await p.innerText('#promoRow')), wide = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    if (wide || p.err.length) console.log('    ', wide, p.err, await p.evaluate(() => [...document.querySelectorAll('body *')].filter((e) => e.getBoundingClientRect().right > innerWidth + 1).slice(0, 5).map((e) => e.tagName + '#' + e.id + '.' + e.className)));
    ok(!wide && !p.err.length && !/code works|Unlimited until/.test(t + r), l + ': ' + t + ' | ' + r.replace(/\n+/g, ' ')); await p.context().close();
  }
  await br.close(); srv.close(); console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
})();
