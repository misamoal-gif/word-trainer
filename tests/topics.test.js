/* Menu: topics in folded groups, search, and the window "How do you want to practise?" on every tile that starts a practice.
   Run: node tests/topics.test.js [site folder] */
const { chromium } = require('playwright');
const fs = require('fs'), http = require('http'), path = require('path');
const SITE = path.resolve(process.argv[2] || path.join(__dirname, '..')), SHOTS = process.env.SHOTS;
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp' };
let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log((c ? '  ok   ' : '  FAIL ') + m); };
process.on('unhandledRejection', (e) => { console.log(e.message); process.exit(1); });
(async () => {
  const srv = http.createServer((q, r) => fs.readFile(path.join(SITE, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')), (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPE[path.extname(q.url.split('?')[0])] || 'text/html' }); r.end(e ? '' : b); })).listen(0);
  const url = 'http://127.0.0.1:' + srv.address().port + '/', b = await chromium.launch();
  const open = async (native, target, size, more) => {
    const c = await b.newContext({ viewport: size || { width: 375, height: 740 }, serviceWorkers: 'block', reducedMotion: 'reduce', deviceScaleFactor: SHOTS ? 2 : 1 }), p = await c.newPage(); p.setDefaultTimeout(15000);
    p.err = []; p.on('pageerror', (e) => p.err.push(e.message));
    await p.addInitScript((s) => { if (!localStorage.getItem('woordtrainer-v2')) localStorage.setItem('woordtrainer-v2', s); }, JSON.stringify(Object.assign({ native, target, skin: 'ocean', lvl: 'all', tp: 'all', play: 'see_cards', dir: 'tn', goal: 50, flags: { tour: 1, gpick: 1, stats: 0 }, placed: { [target]: 'skipped' }, prog: { [target]: { t: 0, st: {} } }, days: {} }, more)));
    await p.goto(url); await p.evaluate(() => document.querySelector('.start').click()); await p.waitForSelector('#tpList .fold'); await p.waitForSelector('#talkList .fold'); return p;
  };
  /* opens every group and presses every tile; returns the tiles without the window and the exercises that lead to an empty card */
  const walk = (p) => p.evaluate(() => {
    const $ = (id) => document.getElementById(id), r = { none: [], empty: [], topics: 0, twice: [], long: 0 }, seen = {};
    const folds = (l) => document.querySelectorAll('#' + l + ' .fold').length;
    const press = (find, back, name) => {
      find().click();
      if ($('modePick').hidden) { r.none.push(name); $(back).click(); return; }
      const n = document.querySelectorAll('#mpList .mpopt').length; $('mpCancel').click();
      for (let i = 0; i < n; i++) {
        find().click(); document.querySelectorAll('#mpList .mpopt')[i].click();
        if (back === 'btnLang' && !document.querySelector('#tags').textContent) r.empty.push(name + ' #' + i);
        $(back).click();
      }
    };
    for (const l of ['talkList', 'tpList']) for (let f = 0; f < folds(l); f++) {
      const row = () => document.querySelectorAll('#' + l + ' .fold')[f];
      row().click(); r.long = Math.max(r.long, document.documentElement.scrollHeight);
      if (document.querySelectorAll('#menu .fold[aria-expanded="true"]').length !== 1) r.none.push('more than one group is open');
      const tiles = () => row().nextSibling.querySelectorAll('.tile'), n = tiles().length;
      for (let i = 0; i < n; i++) { const nm = tiles()[i].querySelector('b').textContent; if (l === 'tpList') { r.topics++; if (seen[nm]) r.twice.push(nm); seen[nm] = 1; } press(() => tiles()[i], l === 'talkList' ? 'backTalk' : 'btnLang', nm); }
      row().click();
    }
    const lv = () => document.querySelectorAll('#lvlList .tile'); for (let i = 0; i < lv().length; i++) press(() => lv()[i], 'btnLang', lv()[i].textContent);
    r.shut = document.documentElement.scrollHeight; return r;
  });
  const LANGS = (process.env.LANGS || 'en nl de fr es pt it pl uk tr zh ar hu ru').split(' ');
  for (const t of LANGS) {
    const p = await open(t === 'ru' ? 'uk' : 'ru', t), want = JSON.parse(fs.readFileSync(SITE + '/data/' + t + '.json')), cnt = {};
    want.forEach((w) => String(w[7] || 'other').split(',').forEach((x) => { cnt[x] = (cnt[x] || 0) + 1; }));
    const n = Object.keys(cnt).filter((k) => cnt[k] >= 5).length, r = await walk(p);
    ok(r.topics === n && !r.twice.length, t + ': every topic is in one group: ' + r.topics + ' of ' + n + ' ' + r.twice);
    ok(!r.none.length, '   the choice opens on every topic, level and conversation ' + r.none.join(', '));
    ok(!r.empty.length, '   every exercise starts with a word ' + r.empty.join(', '));
    ok(!p.err.length, '   no errors ' + p.err.join('; ')); await p.context().close();
  }
  if (!process.env.LANGS || process.env.REST) {
    for (const n of ['uk', 'ru', 'en', 'nl', 'de', 'fr', 'es', 'pt', 'it', 'pl', 'tr', 'zh', 'ar', 'hu']) {
      const p = await open(n, n === 'en' ? 'nl' : 'en', { width: 320, height: 640 });
      if (n !== 'en') await p.waitForFunction(() => document.querySelector('#tpFind').placeholder !== 'Find a topic');
      const r = await p.evaluate(() => ({ l: [...document.querySelectorAll('#menu .fold b')].map((x) => x.textContent), wide: document.documentElement.scrollWidth > innerWidth, cut: [...document.querySelectorAll('#menu .fold b')].filter((x) => x.scrollWidth > x.clientWidth + 1).length }));
      ok(r.l.length === 13 && !r.wide && !r.cut && (n === 'en' || !r.l.includes('Nature & animals')), n + ' names of groups: ' + r.l.join(' | ')); await p.context().close();
    }
    const p = await open('uk', 'en');
    await p.fill('#tpFind', 'їж'); ok((await p.textContent('#tpList .tile b')) === 'Їжа', 'search in Ukrainian finds the topic');
    if (SHOTS) await p.screenshot({ path: SHOTS + '/find.png' });
    await p.fill('#tpFind', 'qqq'); ok((await p.locator('#tpList .tile').count()) === 0 && (await p.textContent('#tpList')) === 'Такої теми немає', 'nothing found: it says so');
    await p.fill('#tpFind', ''); ok((await p.locator('#tpList .fold').count()) === 12, 'an empty search shows the groups again');
    const row = p.locator('#tpList .fold').nth(6), last = p.locator('#tpList .fold').nth(9);
    await row.click(); await last.scrollIntoViewIfNeeded(); const y0 = (await last.boundingBox()).y; await last.click(); const y1 = (await last.boundingBox()).y;
    ok(Math.abs(y0 - y1) < 2, 'the tapped row stays in its place while another group closes');
    const tile = last.locator('xpath=following-sibling::div[1]').locator('.tile').nth(1); await tile.scrollIntoViewIfNeeded(); await tile.click(); const y = await p.evaluate(() => scrollY);
    await p.locator('#mpList .on').click(); await p.click('#btnLang');
    const yb = await p.evaluate(() => scrollY); ok(Math.abs(yb - y) < 2 && (await tile.isVisible()), 'back from a topic: the same place, the group is still open ' + y + ' ' + yb);
    ok(!p.err.length, 'no errors ' + p.err.join('; ')); await p.context().close();
  }
  await b.close(); srv.close(); console.log(bad ? bad + ' FAILED' : 'ALL OK'); process.exit(bad ? 1 : 0);
})();
