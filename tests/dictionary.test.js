/* Dictionary in the menu: finds a word in both directions, adds it for extra practice.
   Run: node tests/dictionary.test.js [site folder] */
const { chromium } = require('playwright');
const fs = require('fs'), http = require('http'), path = require('path');
const SITE = path.resolve(process.argv[2] || path.join(__dirname, '..')), SHOTS = process.env.SHOTS;
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp' };
let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log((c ? '  ok   ' : '  FAIL ') + m); };
process.on('unhandledRejection', (e) => { console.log(e.message); process.exit(1); });
(async () => {
  const srv = http.createServer((q, r) => fs.readFile(path.join(SITE, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')), (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPE[path.extname(q.url.split('?')[0])] || 'text/html' }); r.end(e ? '' : b); })).listen(0);
  const url = 'http://127.0.0.1:' + srv.address().port + '/', b = await chromium.launch();
  const open = async (native, target, more, size) => {
    const c = await b.newContext({ viewport: size || { width: 390, height: 844 }, serviceWorkers: 'block', reducedMotion: 'reduce', deviceScaleFactor: SHOTS ? 2 : 1 }), p = await c.newPage(); p.setDefaultTimeout(15000);
    p.err = []; p.on('pageerror', (e) => p.err.push(e.message));
    p.heard = []; p.on('request', (r) => { if (/\/audio\//.test(r.url())) p.heard.push(r.url()); });
    await p.addInitScript((s) => { if (!localStorage.getItem('woordtrainer-v2')) localStorage.setItem('woordtrainer-v2', s); }, JSON.stringify(Object.assign({ native, target, skin: 'night', lvl: 'all', tp: 'all', play: 'see_cards', dir: 'tn', goal: 50, flags: { tour: 1, gpick: 1, stats: 0 }, placed: { [target]: 'skipped' }, prog: { [target]: { t: 0, st: {} } }, days: {} }, more)));
    await p.goto(url); await p.evaluate(() => document.querySelector('.start').click()); await p.waitForSelector('#tpList .fold');
    if (native !== 'en') await p.waitForFunction(() => document.querySelector('#dfQ').placeholder !== 'A word or its translation');
    await p.focus('#dfQ'); await p.waitForLoadState('networkidle'); return p;
  };
  const find = async (p, q) => { await p.fill('#dfQ', q); return p.$$eval('#dfRows .wrow .wtxt', (l) => l.map((x) => x.querySelector('b').textContent + ' = ' + x.querySelector('span').textContent)); };
  const state = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('woordtrainer-v2')));

  /* [native, target, typed, the first result contains] */
  const CASES = [
    ['uk', 'en', 'собака', 'dog'], ['uk', 'en', 'dog', 'собака'], ['uk', 'en', 'The Dog', 'собака'], ['uk', 'en', "п'ять", 'five'], ['uk', 'en', 'пять', 'five'],
    ['ru', 'nl', 'hond', 'собака'], ['ru', 'nl', 'de hond', 'собака'], ['ru', 'nl', 'ребенок', 'kind'], ['ru', 'nl', 'ging', 'gaan'], ['ru', 'nl', 'идти', 'gaan'],
    ['ru', 'de', 'madchen', 'Mädchen'], ['de', 'en', 'der Hund', 'dog'], ['ru', 'es', 'manana', 'mañana'], ['ru', 'fr', "l'eau", 'eau'], ['ru', 'fr', 'eau', 'вода'],
    ['ru', 'zh', '狗', 'собака'], ['ru', 'zh', 'gou', '狗'], ['ru', 'zh', 'pengyou', '朋友'], ['ru', 'ar', 'كلب', 'собака'], ['zh', 'en', '水', 'water'], ['ar', 'en', 'ماء', 'water'],
    ['en', 'uk', 'water', 'вода'], ['pl', 'en', 'pies', 'dog'], ['tr', 'en', 'köpek', 'dog'], ['tr', 'en', 'kopek', 'dog'], ['hu', 'en', 'kutya', 'dog'], ['uk', 'us', 'вода', 'water'], ['ru', 'it', 'acqua', 'вода'], ['ru', 'pt', 'agua', 'вода'], ['uk', 'ru', 'собака', 'собака']
  ];
  let p, pair = '';
  for (const [n, t, q, want] of CASES) {
    if (pair !== n + t) { if (p) { ok(!p.err.length, '   no errors ' + p.err.join('; ')); await p.context().close(); } p = await open(n, t); pair = n + t; }
    const r = await find(p, q); ok((r[0] || '').includes(want), `${n}>${t} "${q}" finds: ${r.slice(0, 3).join(' | ')}`);
  }
  await p.context().close();

  p = await open('ru', 'en', { prog: { en: { t: 30, st: { dog: { s: 'done', m: 5 } } } } });
  await find(p, 'собака'); const add = p.locator('#dfRows .dfadd').first();
  if (SHOTS) await p.screenshot({ path: SHOTS + '/found.png' });
  ok((await add.textContent()) === '➕ Добавить', 'the button offers to add');
  await add.click(); let s = await state(p);
  ok(s.star.en.dog === 1 && s.prog.en.st.dog.s === 'learn' && s.prog.en.st.dog.m > 5, 'added: marked, and a learned word is repeated again');
  ok((await add.textContent()) === 'Добавлено ✓' && (await p.textContent('#toast')).includes('Отмеченные слова'), 'the button and the note say so');
  ok(/(^|: )1( |$)/.test(await p.locator('#myList .tile', { hasText: 'Отмеченные' }).locator('small').textContent()), 'the tile "Marked words" counts it at once');
  if (SHOTS) await p.screenshot({ path: SHOTS + '/added.png' });
  await add.click(); s = await state(p); ok(!s.star.en.dog && s.prog.en.st.dog.s === 'done', 'a second tap takes it back, the word is learned again');
  await add.click(); await p.locator('#dfRows .wib').first().click(); await p.waitForTimeout(300); ok(p.heard.some((u) => /audio\/en-GB\//.test(u)), 'the word is read aloud with its recording');
  await p.locator('#myList .tile', { hasText: 'Отмеченные' }).click(); await p.locator('#mpList .mpopt').first().click();
  ok(/dog|собака/.test(await p.textContent('#word')), 'practice of the marked words asks it'); await p.click('#btnLang');

  await find(p, 'dgo'); await find(p, 'elefant'); ok((await p.textContent('#dfRows')).includes('elephant') && (await p.textContent('#dfRows')).includes('Возможно'), 'a typing mistake: a similar word is offered');
  await find(p, 'elep'); ok(/^elephant/.test(await p.textContent('#dfRows .wrow')) && (await p.locator('#dfRows .dfnone').count()) === 1, 'the beginning of a word: longer words, and below them the way to add it');
  ok((await find(p, 'qwrtz')).length === 0 && (await p.textContent('#dfRows')).includes('пока нет'), 'nothing found: it says so');
  if (SHOTS) await p.screenshot({ path: SHOTS + '/none.png' });
  await p.locator('#dfRows .dfadd').click(); ok((await p.inputValue('#awWord')) === 'qwrtz', 'the typed word is already in the form');
  await p.click('#backAdd'); await find(p, 'йцукенг'); await p.locator('#dfRows .dfadd').click();
  ok((await p.inputValue('#awTr')) === 'йцукенг' && (await p.inputValue('#awWord')) === '', 'a word of the native language goes to the translation');
  await p.fill('#awWord', 'gizmo'); await p.press('#awWord', 'Enter'); await p.click('#backAdd');
  ok((await find(p, 'gizmo'))[0] === 'gizmo = йцукенг', "the person's own word is found too");
  await p.click('#dfClear'); ok((await p.inputValue('#dfQ')) === '' && await p.locator('#dfRows').isHidden() && await p.locator('#dfClear').isHidden(), '✕ clears the search');
  ok(!(await find(p, '???')).length && await p.locator('#dfRows').isHidden(), 'only signs: nothing happens');
  const ms = await p.evaluate(() => { const i = document.querySelector('#dfQ'), t = performance.now(); i.value = 'st'; i.dispatchEvent(new Event('input')); return performance.now() - t; }); ok(ms < 150, 'one letter takes ' + Math.round(ms) + ' ms');
  ok((await p.locator('#dfRows .wrow').count()) === 8, 'eight results first'); await p.locator('#dfRows > .ghost').click(); ok((await p.locator('#dfRows .wrow').count()) === 28, '"Show more" adds');
  ok(!p.err.length, 'no errors ' + p.err.join('; ')); await p.context().close();

  /* a word known only from the sentences */
  const F = JSON.parse(fs.readFileSync(SITE + '/forms/nl.json')), form = Object.keys(F.g).find((k) => /^[a-z]{6,}$/.test(k) && Array.isArray((F.c || {})[F.g[k]]) && F.c[F.g[k]][0]);
  p = await open('ru', 'nl'); const r = await find(p, form); ok(r[0] && r[0].startsWith(form + ' = '), 'a word from the sentences is translated: ' + r[0]);
  await p.locator('#dfRows .dfadd').first().click(); s = await state(p);
  ok(s.mine.nl.length === 1 && s.star.nl['my:' + s.mine.nl[0].id] === 1 && (await p.locator('#dfRows .dfadd').first().textContent()) === 'Добавлено ✓', '   and can be added');
  ok(!p.err.length, '   no errors ' + p.err.join('; ')); await p.context().close();

  for (const n of ['uk', 'ru', 'en', 'nl', 'de', 'fr', 'es', 'pt', 'it', 'pl', 'tr', 'zh', 'ar', 'hu']) {
    p = await open(n, n === 'en' ? 'nl' : 'en', { skin: n === 'pl' ? 'calm' : n === 'de' ? 'mono' : 'night' }, { width: 320, height: 640 }); await find(p, n === 'en' ? 'huis' : 'house'); await p.locator('#dfRows .dfadd').first().click();
    const o = await p.evaluate(() => ({ wide: document.documentElement.scrollWidth > innerWidth, cut: [...document.querySelectorAll('#dfRows .dfadd')].some((x) => x.scrollWidth > x.clientWidth + 1), text: Math.min(...[...document.querySelectorAll('#dfRows .wtxt')].map((x) => x.clientWidth)), ph: document.querySelector('#dfQ').placeholder }));
    ok(!o.wide && !o.cut && o.text > 80, `${n}: fits a small phone (${o.ph}, ${o.text}px for the word)`);
    if (SHOTS && ['ar', 'de', 'pl'].includes(n)) await p.screenshot({ path: SHOTS + '/small-' + n + '.png' });
    await p.context().close();
  }
  await b.close(); srv.close(); console.log(bad ? bad + ' FAILED' : 'ALL OK'); process.exit(bad ? 1 : 0);
})();
