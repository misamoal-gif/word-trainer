/* British and American English are two courses: each has its own progress, words, sentences and recordings. Progress made before
   there were two stays with British English. A person whose own language is English is offered neither.
   Run: node tests/english.test.js [site folder]   (SHOTS=<folder> saves screenshots) */
const { chromium } = require('playwright');
const fs = require('fs'), http = require('http'), path = require('path');
const SITE = path.resolve(process.argv[2] || path.join(__dirname, '..')), SHOTS = process.env.SHOTS;
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.mp3': 'audio/mpeg' };
let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log((c ? '  ok   ' : '  FAIL ') + m); };
process.on('unhandledRejection', (e) => { console.log(e.message); process.exit(1); });
(async () => {
  const srv = http.createServer((q, r) => fs.readFile(path.join(SITE, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')), (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPE[path.extname(q.url.split('?')[0])] || 'text/html' }); r.end(e ? '' : b); })).listen(0);
  const url = 'http://127.0.0.1:' + srv.address().port + '/', b = await chromium.launch();
  const old = { hello: { s: 'done', m: 5 }, flat: { s: 'done', m: 6 }, colour: { s: 'learn', lv: 2, due: 3, m: 7 } };
  const open = async (native, target) => {
    const c = await b.newContext({ viewport: { width: 375, height: 740 }, serviceWorkers: 'block', reducedMotion: 'reduce', deviceScaleFactor: 2 }), p = await c.newPage(); p.setDefaultTimeout(8000);
    p.err = []; p.on('pageerror', (e) => p.err.push(e.message)); p.mp3 = []; p.on('request', (q) => { if (/\.mp3/.test(q.url())) p.mp3.push(q.url().split('/audio/')[1]); });
    await p.addInitScript((s) => { if (!localStorage.getItem('woordtrainer-v2')) localStorage.setItem('woordtrainer-v2', s); },
      JSON.stringify({ native, target, skin: 'sunset', lvl: 'all', tp: 'all', play: 'see_cards', dir: 'tn', goal: 50, flags: { tour: 1, gpick: 1, stats: 0 }, placed: { en: 'skipped', us: 'skipped', nl: 'skipped' }, prog: { en: { t: 3, st: old } }, days: {} }));
    await p.goto(url); await p.evaluate(() => document.querySelector('.start').click()); return p;
  };
  const prog = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('woordtrainer-v2')).prog);
  const lesson = async (p) => { await p.evaluate(() => { document.querySelectorAll('#lvlList .tile')[1].click(); document.querySelector('#mpList .on').click(); }); await p.waitForSelector('#opts .opt'); };
  const names = (p) => p.locator('#langList .lang .nm').allTextContents();
  {
    const p = await open('ru', 'en'); await p.waitForSelector('#lvlList .tile');
    ok(/🇬🇧/.test(await p.textContent('#menuTitle')), 'an old English learner opens British English: ' + await p.textContent('#menuTitle'));
    await p.evaluate(() => document.getElementById('tgtChip') ? document.getElementById('tgtChip').click() : document.getElementById('setTgt').click()); await p.waitForSelector('#langList .lang');
    const list = await p.locator('#langList .lang').allInnerTexts(); console.log('       ' + list.slice(0, 3).map((t) => t.replace(/\n+/g, ' | ')).join('  //  '));
    ok(/Британский английский/.test(list[0]) && /✓[^0-9]*2/.test(list[0]) && /Американский английский/.test(list[1]) && !/✓/.test(list[1]) && list.length === 14, 'both are in the list, only British has progress');
    if (SHOTS) await p.screenshot({ path: SHOTS + '/list.png' });
    await p.locator('#langList .lang').nth(1).click(); await p.waitForSelector('#lvlList .tile'); if (SHOTS) await p.screenshot({ path: SHOTS + '/menu-us.png' });
    await lesson(p); await p.evaluate(() => document.querySelector('#opts .opt[data-right]').click()); await p.waitForSelector('#after:not([hidden])'); await p.waitForTimeout(300);
    let g = await prog(p); ok(Object.keys(g.us.st).length === 1 && JSON.stringify(g.en.st) === JSON.stringify(old), 'a word learned in American English is not counted in British English');
    p.mp3.length = 0; await p.evaluate(() => document.querySelector('#listenAfter [data-speak]').click()); await p.waitForTimeout(300); await p.evaluate(() => document.getElementById('exSay').click()); await p.waitForTimeout(300);
    ok(p.mp3.length >= 2 && /^en-US\//.test(p.mp3[0]) && p.mp3.some((u) => /^en-US-ex\//.test(u)), 'American recordings: ' + [...new Set(p.mp3)].join(', '));
    if (SHOTS) await p.screenshot({ path: SHOTS + '/card-us.png' });
    await p.reload(); g = await prog(p); ok(Object.keys(g.us.st).length === 1 && JSON.stringify(g.en.st) === JSON.stringify(old), 'both are kept after a restart');
    ok(!p.err.length, 'no errors ' + p.err.join('; ')); await p.context().close();
  }
  for (const [t, dir] of [['en', 'en-GB'], ['us', 'en-US']]) {
    const p = await open('uk', t); await p.waitForSelector('#lvlList .tile'); await lesson(p); await p.evaluate(() => document.querySelector('#opts .opt').click()); await p.waitForSelector('#after:not([hidden])');
    p.mp3.length = 0; await p.evaluate(() => document.querySelector('#listenAfter [data-speak]').click()); await p.waitForTimeout(300);
    ok(p.mp3.length && p.mp3.every((u) => u.startsWith(dir + '/')), t + ' plays ' + dir + ': ' + p.mp3[0]); await p.context().close();
  }
  {
    const p = await open('en', 'us'); await p.waitForSelector('#langList .lang'); const n = await names(p);
    ok(n.length === 13 && !n.some((x) => /English/.test(x)), 'an English speaker is offered 13 other languages'); await p.context().close();
  }
  await b.close(); srv.close(); console.log(bad ? bad + ' FAILED' : 'ALL OK'); process.exit(bad ? 1 : 0);
})();
