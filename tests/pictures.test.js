/* Word pictures: never on the card before the answer when they would give it away, always there after it.
   Run: node tests/pictures.test.js [folder for screenshots] */
const { chromium } = require('playwright');
const fs = require('fs'), http = require('http'), path = require('path');
const SITE = path.join(__dirname, '..'), OUT = process.argv[2], KEY = 'woordtrainer-v2';
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp' };
let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log((c ? '  ok   ' : '  FAIL ') + m); };
process.on('unhandledRejection', (e) => { console.log(e.message); process.exit(1); });
(async () => {
  const srv = http.createServer((q, r) => { const f = path.join(SITE, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'));
    fs.readFile(f, (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream' }); r.end(e ? '' : b); }); }).listen(0);
  const url = 'http://127.0.0.1:' + srv.address().port + '/', b = await chromium.launch();
  /* A1 words without a picture count as learned, so that the cards asked are the ones with a picture */
  const PX = JSON.parse(fs.readFileSync(path.join(SITE, 'pics/nl.json'))), DONE = {};
  JSON.parse(fs.readFileSync(path.join(SITE, 'data/nl.json'))).forEach((r) => { if (r[1] === 'A1' && !PX[r[0]]) DONE[r[0]] = { s: 'done' }; });
  /* mode, direction, may the picture be there before the answer */
  const CASES = [['see_cards', 'tn'], ['see_write', 'tn', false], ['see_write', 'nt', true], ['hear_cards', 'tn', false], ['hear_write', 'tn', false], ['sentences', 'tn', false], ['articles', 'tn', true]];
  for (const [play, dir, before] of CASES) for (const fail of play === 'see_write' && dir === 'tn' ? [false, true] : [false]) {
    const c = await b.newContext({ viewport: { width: 375, height: 667 }, deviceScaleFactor: 2, serviceWorkers: 'block', reducedMotion: 'reduce' }), p = await c.newPage(), err = []; p.setDefaultTimeout(6000);
    p.on('pageerror', (e) => err.push(e.message)); if (fail) await p.route('**/pic/*.webp', (r) => r.abort());
    await p.addInitScript(([k, s]) => { localStorage.setItem(k, s); }, [KEY, JSON.stringify({ native: 'ru', target: 'nl', skin: 'sunset', lvl: 'A1', play, dir, goal: 50, flags: { tour: 1, gpick: 1, stats: 0 }, placed: { nl: 'skipped' }, prog: { nl: { t: 0, st: DONE } }, days: {} })]);
    await p.goto(url); await p.evaluate(() => document.querySelector('.start').click());
    await p.waitForSelector('#lvlList .tile'); await p.waitForTimeout(300);
    await p.evaluate(() => [...document.querySelectorAll('#lvlList .tile')].find((x) => /^\W*A1/.test(x.textContent)).click());
    await p.waitForSelector('#modePick:not([hidden])'); await p.evaluate(() => document.querySelector('#mpList .on').click());
    await p.waitForSelector('#study:not([hidden])'); await p.waitForTimeout(700);
    const seen = [], shot = (n) => OUT && p.screenshot({ path: path.join(OUT, play + '-' + dir + (fail ? '-nofile' : '') + '-' + n + '.png') });
    for (let i = 0; i < 6; i++) {
      const q = await p.evaluate(() => ({ vis: !document.getElementById('pic').hidden, img: !!document.querySelector('#pic img'), mode: document.getElementById('prompt').textContent, form: !document.getElementById('form').hidden }));
      if (q.mode.includes('→') || await p.locator('#ask').isHidden()) break;
      if (i === 0) await shot(1);
      if (q.form) { await p.fill('#ans', 'zzz'); await p.press('#ans', 'Enter'); } else await p.locator('#opts .opt').first().click();
      await p.waitForSelector('#after:not([hidden])'); await p.waitForTimeout(400);
      const a = await p.evaluate(() => { const m = document.querySelector('#pic img'); return { vis: !document.getElementById('pic').hidden, img: !!m, loaded: !!m && m.complete && m.naturalWidth === 400, wide: document.documentElement.scrollWidth > innerWidth || (!!m && (Math.abs(m.offsetWidth - m.offsetHeight) > 1 || m.offsetWidth > 170)) }; });
      if (i === 0) await shot(2);
      seen.push({ q, a }); await p.evaluate(() => { document.getElementById('btnNext').click(); }); await p.waitForTimeout(150);
    }
    const w = seen.filter((x) => x.a.img), name = play + ' ' + dir + (fail ? ' (picture file missing)' : '') + ': ';
    ok(seen.length >= 4, name + seen.length + ' cards answered, ' + w.length + ' with a picture');
    if (before === false) ok(seen.every((x) => !x.q.vis), name + 'nothing shown before the answer');
    if (before === true) ok(w.some((x) => x.q.vis), name + 'picture is there with the question');
    ok(fail ? !w.length : w.length === seen.length && w.every((x) => x.a.vis && x.a.loaded), name + (fail ? 'no broken picture left' : 'picture shown after the answer'));
    ok(!err.length && seen.every((x) => !x.a.wide), name + 'no errors, square picture, fits the screen ' + err.join('; ')); await c.close();
  }
  await b.close(); srv.close(); console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
})();
