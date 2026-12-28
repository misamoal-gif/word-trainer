/* The card fits on a phone, "Next" is always in sight, hints are readable and translated, nothing sticks out of its box.
   Run: node tests/polish.test.js [site folder] */
const { chromium } = require('playwright');
const fs = require('fs'), http = require('http'), path = require('path');
const SITE = path.resolve(process.argv[2] || path.join(__dirname, '..')), KEY = 'woordtrainer-v2';
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.mp3': 'audio/mpeg' };
let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log((c ? '  ok   ' : '  FAIL ') + m); };
process.on('unhandledRejection', (e) => { console.log(e.message); process.exit(1); });
const dict = (l) => JSON.parse(fs.readFileSync(path.join(SITE, 'i18n', l + '.json')));
(async () => {
  const srv = http.createServer((q, r) => fs.readFile(path.join(SITE, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')), (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPE[path.extname(q.url.split('?')[0])] || 'text/html' }); r.end(e ? '' : b); })).listen(0);
  const url = 'http://127.0.0.1:' + srv.address().port + '/', b = await chromium.launch();
  const open = async (native, skin, size) => {
    const c = await b.newContext({ viewport: size, serviceWorkers: 'block', reducedMotion: 'reduce' }), p = await c.newPage(); p.setDefaultTimeout(8000);
    p.err = []; p.on('pageerror', (e) => p.err.push(e.message)); await c.route((u) => u.hostname !== '127.0.0.1', (r) => r.abort());
    await p.addInitScript(([k, s]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, s); }, [KEY, JSON.stringify({ native, target: 'de', skin, play: 'see_cards', goal: 50, flags: { tour: 1, gpick: 1, stats: 0 }, placed: { de: 'A2' }, prog: { de: { t: 0, st: {} } }, days: {} })]);
    await p.goto(url); await p.click('#btnStart'); await p.waitForSelector('#lvlList .tile'); await p.waitForTimeout(400); return p;
  };
  const seen = (p, sel) => p.evaluate((s) => [...document.querySelectorAll(s)].filter((x) => x.checkVisibility()).map((x) => { const r = x.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }), sel);
  const all = (a) => a.length > 0 && a.every(Boolean);

  let p = await open('ru', 'sunset', { width: 375, height: 667 }); const ru = dict('ru');
  const names = ['see_write', 'hear_write', 'see_cards', 'hear_cards', 'sentences', 'articles'];
  for (let i = 0; i < names.length; i++) {
    await p.evaluate((n) => { document.querySelectorAll('#lvlList .tile')[2].click(); document.querySelectorAll('#mpList .mpopt')[n].click(); }, i); await p.waitForTimeout(700);
    const write = /write/.test(names[i]);
    ok(all(await seen(p, write ? '#btnCheck, #btnSkip' : '#opts .opt')), names[i] + ': the whole card is on a 375x667 screen');
    if (write) ok(!/[A-Za-z]{3}/.test(await p.getAttribute('#ans', 'placeholder')), '   the hint in the field is translated');
    await p.evaluate((w) => { if (w) document.getElementById('btnSkip').click(); else document.querySelector('#opts .opt:not([data-right])').click(); }, write);
    await p.waitForSelector('#after:not([hidden])'); ok(all(await seen(p, '#btnNext')), '   "Next" is in sight without scrolling');
    ok(await p.evaluate(() => document.getElementById('fbAns').getBoundingClientRect().bottom <= document.getElementById('btnNext').getBoundingClientRect().top), '   the right answer is not under it');
    if (/hear/.test(names[i])) ok(/^[а-яё /,.;()-]+$/i.test(await p.innerText('#word')), '   a heard word: the answer shows its meaning');
    await p.click('#btnLang');
  }
  ok(await p.evaluate(() => [...document.querySelectorAll('.tile .pc')].filter((x) => x.checkVisibility()).every((x) => x.getBoundingClientRect().right <= x.closest('.tile').getBoundingClientRect().right - 6)), 'menu: every percentage is inside its tile');
  await p.evaluate(() => document.querySelector('#myList .tile').click());
  await p.evaluate(() => { const o = document.querySelectorAll('#wRows .wrow .wib'); o[2].click(); });
  ok(await p.evaluate(() => { const c = (e) => getComputedStyle(e).color; return c(document.querySelector('.wbox .sub2')) !== c(document.querySelector('#wCount')); }), 'word list: the note about groups is not white on cream');
  await p.click('#backWords'); await p.evaluate(() => document.querySelectorAll('#myList .tile')[2].click());
  ok(await p.getAttribute('#ftIn', 'placeholder') === ru['Paste a text here'], 'text field: the hint is translated');
  await p.fill('#ftIn', 'Im Garten'); await p.click('#ftGo'); ok(!/immer/.test(await p.innerText('#ftRows')), '"im" is not taken for "immer"');
  ok(!p.err.length, 'no errors ' + p.err); await p.context().close();

  p = await open('ru', 'night', { width: 375, height: 740 }); await p.evaluate(() => document.querySelector('#myList .tile').click());
  ok(await p.evaluate(() => getComputedStyle(document.getElementById('wNewBtn')).color) === 'rgb(255, 255, 255)', 'dark theme: "Create group" is light on dark'); await p.context().close();

  /* one way of addressing the user */
  const polite = { ru: /(^|[^а-яё])(вы|вас|вам|ваш[а-яё]*)(?![а-яё])/i, uk: /(^|[^а-яіїєґ])(ви|вас|вам|ваш[а-яіїєґ]*)(?![а-яіїєґ])/i, fr: /\b(vous|votre|vos)\b/i, pt: /\b(teus?|tuas?|telemóvel|ecrãs?|palavra-passe)\b/i };
  for (const l in polite) { const x = Object.values(dict(l)).filter((v) => polite[l].test(v)); ok(!x.length, l + ': one form of address everywhere ' + x.slice(0, 2)); }
  await b.close(); srv.close(); console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
})();
