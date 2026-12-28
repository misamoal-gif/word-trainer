/* The first launch as a new person: the language of the phone from the first screen, few questions, the first card soon.
   Run: node tests/firstrun.test.js [site folder]   LANGS="ru ar" for a part, SHOTS=<folder> for pictures */
const { chromium } = require('playwright');
const fs = require('fs'), http = require('http'), path = require('path');
const SITE = path.resolve(process.argv[2] || path.join(__dirname, '..')), SHOTS = process.env.SHOTS, KEY = 'woordtrainer-v2';
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp' };
let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log((c ? '  ok   ' : '  FAIL ') + m); };
process.on('unhandledRejection', (e) => { console.log(e.message); process.exit(1); });
(async () => {
  const srv = http.createServer((q, r) => fs.readFile(path.join(SITE, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')), (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPE[path.extname(q.url.split('?')[0])] || 'text/html' }); r.end(e ? '' : b); })).listen(0);
  const url = 'http://127.0.0.1:' + srv.address().port + '/', b = await chromium.launch();
  const open = async (locale, size, st) => {
    const c = await b.newContext({ viewport: size || { width: 375, height: 740 }, locale, serviceWorkers: 'block', reducedMotion: 'reduce', deviceScaleFactor: SHOTS ? 2 : 1 }), p = await c.newPage(); p.setDefaultTimeout(8000);
    p.err = []; p.on('pageerror', (e) => p.err.push(e.message)); await c.route((u) => u.hostname !== '127.0.0.1', (r) => r.abort());
    if (st) await p.addInitScript(([k, s]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, s); }, [KEY, JSON.stringify(st)]);
    p.now = () => p.evaluate(() => document.querySelector('main > section:not([hidden])').id);
    p.txt = (s) => p.evaluate((q) => document.querySelector(q).textContent.trim(), s);
    p.st = () => p.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY);
    p.shot = async (n) => { if (SHOTS) { await p.waitForTimeout(350); await p.screenshot({ path: SHOTS + '/' + n + '.png' }); } };
    p.fits = () => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
    await p.goto(url); return p;
  };
  const LANGS = (process.env.LANGS || 'ru uk nl de es fr pt it pl tr ar zh hu en').split(' ');
  for (const n of LANGS) {
    const d = n === 'en' ? {} : JSON.parse(fs.readFileSync(SITE + '/i18n/' + n + '.json')), t = (k) => d[k] || k;
    const p = await open(n, { width: 320, height: 640 }); let wide = [];
    const step = async (id) => { await p.waitForSelector('#' + id + ':not([hidden])'); if (!await p.fits()) wide.push(id); await p.shot(n + '-' + id); };
    await p.waitForFunction((x) => document.querySelector('#btnStart').textContent.indexOf(x) === 0, t('Start learning')); await step('welcome');
    ok(await p.evaluate(() => { const r = document.querySelector('#btnStart').getBoundingClientRect(); return r.bottom <= innerHeight; }), n + ': the start button is on a small screen without scrolling');
    await p.click('#btnStart'); await step('natPick');
    ok(await p.txt('#natPick h2') === t('What is your native language?'), n + ': the first question is in the language of the phone');
    await p.click('#natList .lang'); await step('pick'); ok((await p.st()).native === n, '   the language of the phone is first in the list');
    await p.click('#langList .lang'); await step('ltest');
    const intro = await p.evaluate(() => [...document.querySelectorAll('#ltIntro h2, #ltIntro b, #ltIntro small')].map((x) => x.textContent));
    ok(n === 'en' || !intro.some((x) => /^(Have you|No, I am|We begin with|Yes, I know|25 short)/.test(x)), '   the question before the test: ' + intro.join(' | '));
    ok(await p.evaluate(() => document.querySelector('#ltSome').getBoundingClientRect().bottom <= innerHeight), '   both answers are on the screen');
    await p.click('#ltZero'); await step('study'); const s = await p.st();
    ok(s.lvl === 'A0' && await p.isVisible('#opts .opt'), '   from zero: the first card after 4 taps');
    await p.click('#opts .opt'); await p.click('#btnLang'); await step('goalPick'); await p.click('#goalList .mpopt');
    await step('menu'); ok((await p.txt('#btnGo')).indexOf(t('Continue learning') + ' · A0') === 0, '   menu button: ' + await p.txt('#btnGo'));
    await p.waitForSelector('#tourBox:not([hidden])'); const steps = await p.txt('#tourStep');
    let cut = 0; for (let i = 0; i < 3; i++) { cut += await p.evaluate(async () => { const x = document.querySelector('#tourBox'); await Promise.all(x.getAnimations().map((a) => a.finished)); const r = x.getBoundingClientRect(); return r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight || r.width < 280 ? 1 : 0; }); await p.shot(n + '-tour' + i); await p.click('#tourNext'); }
    ok(steps === '1/3' && !cut && await p.isHidden('#tourBox'), '   three tips, all of them inside the screen');
    ok(await p.isHidden('#statAsk'), '   no question about statistics right after the tips');
    ok(!wide.length && !p.err.length, '   nothing wider than the screen, no errors ' + wide + p.err.join('; ')); await p.context().close();
  }
  if (!process.env.LANGS || process.env.REST) {
    let p = await open('ru');
    const toIntro = async (q) => { await q.click('#btnStart'); await q.click('#natList .lang'); await q.click('#langList .lang'); await q.waitForSelector('#ltIntro:not([hidden])'); };
    await toIntro(p);
    await p.click('#backTest'); ok(await p.now() === 'pick', 'Back from the question leads to the languages'); await p.click('#langList .lang'); ok(await p.isVisible('#ltIntro'), 'and the question comes again');
    await p.click('#btnSet'); await p.click('#backSet'); ok(await p.isVisible('#ltIntro'), 'also after Settings');
    await p.reload(); await p.click('#btnStart'); await p.waitForSelector('#ltIntro:not([hidden])'); ok(true, 'and after a restart');
    await p.click('#ltSome'); ok(await p.isVisible('#ltCard') && await p.isHidden('#ltIntro'), 'the test starts');
    for (let i = 0; i < 25; i++) await p.evaluate(() => document.querySelector('#ltSkip').click());
    ok(await p.isVisible('#ltDone'), 'the test ends'); await p.shot('done'); await p.click('#ltGo'); ok(await p.now() === 'study' && (await p.st()).lvl === 'A0', 'and leads straight to the words of the level');
    await p.click('#btnLang'); ok(await p.now() === 'menu', 'no card was answered: the daily goal is not asked yet'); ok(!p.err.length, 'no errors ' + p.err.join('; ')); await p.context().close();

    const old = { native: 'uk', target: 'en', skin: 'ocean', lvl: 'all', tp: 'food', play: 'hear_cards', goal: 100, flags: { tour: 1, gpick: 1, stats: 0 }, placed: { en: 'B1' }, prog: { en: { t: 40, st: {} } }, days: {} };
    p = await open('de', null, old); await p.click('#btnStart'); await p.waitForSelector('#menu:not([hidden])');
    await p.waitForFunction(() => /^Продовжити/.test(document.querySelector('#btnGo').textContent)); ok(await p.isHidden('#tourBox'), 'someone who already learns: straight to the menu, own language: ' + await p.txt('#btnGo'));
    await p.click('#btnGo'); const s = await p.st(); ok(await p.now() === 'study' && s.tp === 'food' && s.play === 'hear_cards' && s.goal === 100, 'the button goes on with the last topic and exercise');
    await p.click('#btnLang'); await p.click('#btnSet'); await p.click('#setAbout'); await p.click('#setTour'); await p.waitForSelector('#tourBox:not([hidden])'); ok(await p.txt('#tourStep') === '1/8', 'the whole tour is still in Settings');
    ok(await p.evaluate(async () => { const x = document.querySelector('#tourBox'); await Promise.all(x.getAnimations().map((a) => a.finished)); const r = x.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.width > 300; }), 'and its first tip is inside the screen'); await p.context().close();

    p = await open('de', null, Object.assign({}, old, { lvl: 'all', tp: 'all', prog: {}, })); await p.click('#btnStart'); await p.waitForSelector('#menu:not([hidden])'); await p.click('#btnGo'); ok((await p.st()).lvl === 'B1', 'no cards yet: the button opens the level from the test'); await p.context().close();
    p = await open('ja-JP'); await p.click('#btnStart'); ok(await p.txt('#natPick h2') === 'What is your native language?', 'a phone in another language: English'); await p.context().close();
  }
  await b.close(); srv.close(); console.log(bad ? bad + ' FAILED' : 'all good'); process.exit(bad ? 1 : 0);
})();
