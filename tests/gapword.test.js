/* "Fill in the missing word": the asked word stands big above the sentence, fits the screen and is gone on other cards.
   Run: node tests/gapword.test.js [site folder]   (SHOTS=<folder> saves pictures) */
const { chromium } = require('playwright');
const fs = require('fs'), http = require('http'), path = require('path');
const SITE = path.resolve(process.argv[2] || path.join(__dirname, '..')), SHOTS = process.env.SHOTS;
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.mp3': 'audio/mpeg' };
let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log((c ? '  ok   ' : '  FAIL ') + m); };
process.on('unhandledRejection', (e) => { console.log(e.message); process.exit(1); });
(async () => {
  const srv = http.createServer((q, r) => fs.readFile(path.join(SITE, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')), (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPE[path.extname(q.url.split('?')[0])] || 'text/html' }); r.end(e ? '' : b); })).listen(0);
  const url = 'http://127.0.0.1:' + srv.address().port + '/', b = await chromium.launch();
  const next = (p) => p.evaluate(() => {
    const d = document.getElementById('mDone'), m = document.getElementById('match');
    if (!m.hidden) { d.hidden = false; d.click(); return; }
    const o = document.querySelector('#opts:not([hidden]) .opt[data-right]'); if (o && o.offsetParent) o.click(); else document.getElementById('btnSkip').click();
  }).then(() => p.waitForTimeout(750)).then(() => p.evaluate(() => { const n = document.getElementById('btnNext'); if (n.offsetParent) n.click(); }));
  const state = (p) => p.evaluate(() => {
    const q = (s) => document.querySelector(s), g = q('#gapW'), w = q('#word'), r = g.getBoundingClientRect(), c = q('#card').getBoundingClientRect(), k = q('#combo').getBoundingClientRect();
    return { cloze: w.classList.contains('cloze') && !w.hidden, shown: !g.hidden, text: g.textContent, sub: !q('#sub').hidden, big: parseFloat(getComputedStyle(g).fontSize),
      above: r.bottom <= w.getBoundingClientRect().top, inside: r.left >= c.left && r.right <= c.right && document.documentElement.scrollWidth <= innerWidth,
      clear: !k.width || r.top >= k.bottom || r.right <= k.left };
  });
  for (const [n, t, width, play] of [['uk', 'en', 375, 'sentences'], ['uk', 'nl', 320, 'sentences'], ['ar', 'de', 375, 'sentences'], ['de', 'ar', 375, 'sentences'], ['ru', 'zh', 800, 'sentences'], ['uk', 'en', 375, 'mix'], ['uk', 'de', 375, 'articles']]) {
    const c = await b.newContext({ viewport: { width, height: 740 }, serviceWorkers: 'block', reducedMotion: 'reduce', deviceScaleFactor: 2 }), p = await c.newPage(); p.setDefaultTimeout(8000);
    const err = []; p.on('pageerror', (e) => err.push(e.message));
    await p.addInitScript((s) => localStorage.setItem('woordtrainer-v2', s), JSON.stringify({ native: n, target: t, skin: 'ocean', lvl: 'all', tp: 'all', play, dir: 'tn', goal: 50, flags: { tour: 1, gpick: 1, stats: 0 }, placed: { [t]: 'skipped' }, prog: { [t]: { t: 0, st: {} } }, days: {} }));
    await p.goto(url); await p.evaluate(() => document.querySelector('.start').click()); await p.waitForSelector('#lvlList .tile');
    await p.evaluate(() => { document.querySelectorAll('#lvlList .tile')[1].click(); document.querySelector('#mpList .on').click(); }); await p.waitForSelector('#word:not([hidden])');
    let gaps = 0, other = 0, wrong = [], shot = 0;
    for (let i = 0; i < 25; i++) {
      const s = await state(p);
      if (s.cloze) { gaps++; if (!(s.shown && s.text && !s.sub && s.big >= 20 && s.above && s.inside && s.clear)) wrong.push(JSON.stringify(s)); if (SHOTS && ++shot === 3) await p.screenshot({ path: `${SHOTS}/gap-${n}-${t}-${width}-${play}.png` }); }
      else { other++; if (s.shown) wrong.push('left over: ' + JSON.stringify(s)); }
      await next(p); await p.waitForTimeout(50);
    }
    ok(!wrong.length && (play === 'articles' ? !gaps && other : gaps), `${n} learns ${t}, ${play}, ${width}px: ${gaps} gap cards, ${other} other ${wrong.slice(0, 2).join(' ')}`);
    ok(!err.length, '   no errors ' + err.join('; ')); await c.close();
  }
  await b.close(); srv.close(); console.log(bad ? bad + ' FAILED' : 'ALL OK'); process.exit(bad ? 1 : 0);
})();
