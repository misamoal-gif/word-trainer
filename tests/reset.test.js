/* "Reset progress" is only in Settings, and both questions there say what will be erased.
   Run: node tests/reset.test.js [site folder]   (SHOTS=<folder> saves screenshots) */
const { chromium } = require('playwright');
const fs = require('fs'), http = require('http'), path = require('path');
const SITE = path.resolve(process.argv[2] || path.join(__dirname, '..')), SHOTS = process.env.SHOTS;
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.mp3': 'audio/mpeg' };
let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log((c ? '  ok   ' : '  FAIL ') + m); };
process.on('unhandledRejection', (e) => { console.log(e.message); process.exit(1); });
(async () => {
  const srv = http.createServer((q, r) => fs.readFile(path.join(SITE, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')), (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPE[path.extname(q.url.split('?')[0])] || 'text/html' }); r.end(e ? '' : b); })).listen(0);
  const url = 'http://127.0.0.1:' + srv.address().port + '/', b = await chromium.launch(), KEY = 'woordtrainer-v2';
  const day = new Date().toLocaleDateString('sv');
  const open = async (native, target, sync) => {
    const c = await b.newContext({ viewport: { width: 375, height: 740 }, serviceWorkers: 'block', reducedMotion: 'reduce', deviceScaleFactor: 2 }), p = await c.newPage(); p.setDefaultTimeout(8000);
    p.err = []; p.on('pageerror', (e) => p.err.push(e.message));
    await c.route((u) => u.hostname !== '127.0.0.1', (r) => r.abort());
    const st = { native, target, skin: 'sunset', play: 'see_cards', flags: { tour: 1, gpick: 1, stats: 0 }, placed: { nl: 'A1', de: 'skipped', en: 'skipped', ru: 'skipped' },
      prog: { nl: { t: 9, st: { huis: { s: 'done' }, boek: { s: 'done' } } }, de: { t: 4, st: { Haus: { s: 'done' } } } }, days: { [day]: { c: 5, ok: 5, l: 2, ms: 0, tk: 0 } }, mine: { nl: [{ id: 'k1', w: 'eigen', t: 'own' }] }, star: { nl: ['huis'] } };
    await p.addInitScript(([k, s, y]) => { if (!localStorage.getItem(k)) { localStorage.setItem(k, s); if (y) localStorage.setItem('wt-sync', y); } }, [KEY, JSON.stringify(st), sync ? JSON.stringify(sync) : '']);
    p.S = () => p.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY);
    await p.goto(url); await p.click('#btnStart'); await p.waitForSelector('#menu:not([hidden])'); await p.waitForTimeout(400); return p;
  };
  const shot = async (p, n) => { if (SHOTS) { await p.waitForTimeout(300); await p.screenshot({ path: path.join(SHOTS, n + '.png') }); } };

  let p = await open('ru', 'nl');
  await p.click('#lvlList .tile'); await p.click('#modePick .mpopt'); await p.waitForSelector('#study:not([hidden])'); await p.waitForTimeout(400);
  ok(!/Сбросить прогресс/.test(await p.innerText('body')) && !await p.$('#study #btnReset'), 'no reset button on the study screen');
  await p.click('#btnSet'); await p.click('#setOver'); ok(await p.isVisible('#btnReset') && /Сбросить прогресс[\s\S]*Нидерландский/.test(await p.innerText('#btnReset')), 'Settings: the button names the language');
  await p.click('#btnReset'); let t = await p.innerText('#resetBox'); await shot(p, 'reset-ru');
  ok(/Нидерландский\?/.test(t) && /0%/.test(t) && /останутся/.test(t) && !/аккаунт/.test(t) && !/[A-Za-z]/.test(t), 'the question explains, without an account line: ' + t.replace(/\n+/g, ' | '));
  await p.click('#btnResetNo'); ok(!await p.isVisible('#resetBox') && Object.keys((await p.S()).prog.nl.st).length === 2, 'Cancel erases nothing');
  await p.click('#btnReset'); await p.click('#wipeBtn'); await shot(p, 'wipe-ru'); ok(!await p.isVisible('#resetBox') && await p.isVisible('#wipeBox'), 'only one question at a time');
  await p.click('#backSet'); await p.click('#btnSet'); await p.click('#setOver'); ok(!await p.isVisible('#wipeBox') && !await p.isVisible('#resetBox'), 'a question left open is closed when coming back');
  await p.click('#btnReset'); await p.click('#btnResetYes'); let s = await p.S();
  ok(!Object.keys(s.prog.nl.st).length && s.prog.nl.r > 0, 'this language is erased');
  ok(Object.keys(s.prog.de.st).length === 1 && s.days[day].c === 5 && s.mine.nl.length === 1 && s.star.nl.length === 1 && s.placed.nl === 'A1', 'the other language, days, own words and marks stay');
  ok(/сброшен/.test(await p.innerText('#toast')), 'a message says it is done');
  await p.click('#backSet'); ok(await p.isVisible('#menu'), 'Back opens the menu, not the card from before the reset'); ok(!p.err.length, 'no errors ' + p.err);
  await p.context().close();

  p = await open('ru', 'nl', { uid: 'U1', own: 'U1', mt: 1, st: 1 }); await p.click('#btnSet'); await p.click('#setOver'); await p.click('#btnReset');
  ok(await p.isVisible('#resetAcc'), 'with an account: other devices are mentioned'); await shot(p, 'reset-ru-account');
  await p.click('#wipeBtn'); ok(await p.isVisible('#wipeAcc'), 'the same for Start from scratch'); await p.context().close();

  for (const l of ['en', 'uk', 'de', 'nl', 'es', 'fr', 'it', 'pt', 'pl', 'tr', 'hu', 'zh', 'ar', 'ru']) {
    p = await open(l, l === 'en' ? 'nl' : 'en', { uid: 'U1', own: 'U1', mt: 1, st: 1 }); await p.click('#btnSet'); await p.click('#setOver');
    const en = l === 'en' ? null : await p.evaluate(() => [...document.querySelectorAll('#btnReset, #resetBox, #wipeBox')].length);
    await p.click('#btnReset'); const a = await p.innerText('#resetBox'), wide = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth); if (l === 'ar' || l === 'de') await shot(p, 'reset-' + l);
    await p.click('#wipeBtn'); const w = await p.innerText('#wipeBox');
    if (wide || p.err.length) console.log('    ', wide, p.err); ok(!wide && (en === null || !/This cannot|Your progress|Yes, |will be|Reset progress|English/.test(a + w)) && !p.err.length, l + ': ' + a.split('\n')[0]); await p.context().close();
  }
  await b.close(); srv.close(); console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
})();
