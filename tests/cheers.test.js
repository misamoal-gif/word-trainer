/* Answer animations and the two quiet themes: captions for a run of right answers, the switch in Settings, both themes in
   Settings with readable text on every main screen, translations. SHOTS=<folder> saves pictures.
   Run: node tests/cheers.test.js [site folder] */
const { chromium } = require('playwright');
const fs = require('fs'), http = require('http'), path = require('path');
const SITE = path.resolve(process.argv[2] || path.join(__dirname, '..')), SHOTS = process.env.SHOTS, KEY = 'woordtrainer-v2';
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.mp3': 'audio/mpeg' };
let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log((c ? '  ok   ' : '  FAIL ') + m); };
process.on('unhandledRejection', (e) => { console.log(e.message); process.exit(1); });
/* contrast of visible text with the colour behind it; texts over a gradient are compared with the page colour */
const contrast = () => {
  const px = (c) => { const m = c.match(/[\d.]+/g).map(Number); return m.length < 4 ? m.concat(1) : m; };
  const lum = (c) => { const f = c.slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]; };
  const over = (a, b) => [0, 1, 2].map((i) => a[i] * a[3] + b[i] * (1 - a[3])).concat(1);
  const page = px(getComputedStyle(document.body).backgroundColor), seen = {}, w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = w.nextNode());) {
    const e = n.parentElement, t = n.nodeValue.trim(); if (!/[\p{L}\d]/u.test(t) || !e.checkVisibility({ opacityProperty: true }) || e.closest('.off, .bubbles, #cheer, option, :disabled')) continue;
    const st = [], cs = getComputedStyle(e); for (let x = e; x; x = x.parentElement) { const c = px(getComputedStyle(x).backgroundColor); st.push(c); if (c[3] === 1) break; }
    let bg = page; st.reverse().forEach((c) => { bg = over(c, bg); });
    const a = lum(bg), b = lum(over(px(cs.color), bg)), r = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    if (r < 4.45) seen[(e.id ? '#' + e.id : e.tagName + '.' + e.className) + ' "' + t.slice(0, 24) + '"'] = r.toFixed(2);
  }
  return seen;
};
(async () => {
  const srv = http.createServer((q, r) => fs.readFile(path.join(SITE, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')), (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPE[path.extname(q.url.split('?')[0])] || 'text/html' }); r.end(e ? '' : b); })).listen(0);
  const url = 'http://127.0.0.1:' + srv.address().port + '/', b = await chromium.launch();
  const open = async (native, extra, motion) => {
    const c = await b.newContext({ viewport: { width: 375, height: 740 }, serviceWorkers: 'block', reducedMotion: motion || 'no-preference', deviceScaleFactor: 2 }), p = await c.newPage(); p.setDefaultTimeout(8000);
    p.err = []; p.on('pageerror', (e) => p.err.push(e.message));
    const target = native === 'en' ? 'nl' : 'en';
    await p.addInitScript(([k, s]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, s); }, [KEY, JSON.stringify(Object.assign({ native, target, skin: 'sunset', lvl: 'all', tp: 'all', play: 'see_cards', dir: 'tn', goal: 50, flags: { tour: 1, gpick: 1, stats: 0 }, placed: { [target]: 'skipped' }, prog: {}, days: {} }, extra))]);
    await p.goto(url); return p;
  };
  const menu = async (p) => { await p.evaluate(() => document.querySelector('.start').click()); await p.waitForSelector('#lvlList .tile'); };
  const study = async (p) => { await menu(p); await p.evaluate(() => { document.querySelectorAll('#lvlList .tile')[1].click(); document.querySelector('#mpList .on').click(); }); await p.waitForSelector('#opts .opt'); };
  const tap = (p, right) => p.evaluate((r) => document.querySelector(r ? '#opts .opt[data-right]' : '#opts .opt:not([data-right])').click(), right !== false);
  /* answers and says which caption came up, '' = none */
  const answer = async (p, right) => { await tap(p, right); await p.waitForSelector('#after:not([hidden])'); await p.waitForTimeout(30); return await p.isVisible('#cheer') ? p.textContent('#cheerT') : ''; };
  const next = async (p) => { await p.evaluate(() => { document.getElementById('btnNext').click(); });
    if (await p.isVisible('#match')) { await p.evaluate(() => { const R = [...document.querySelectorAll('#mR .mb')]; document.querySelectorAll('#mL .mb').forEach((l) => { for (const r of R) { if (l.disabled) break; if (r.disabled) continue; l.click(); r.click(); if (!l.disabled) document.querySelectorAll('.sel').forEach((x) => x.classList.remove('sel')); } }); document.getElementById('mDone').click(); }); }
    await p.waitForSelector('#opts .opt:not([disabled])'); };
  const shot = async (p, n) => { if (SHOTS) await p.screenshot({ path: SHOTS + '/' + n + '.png' }); };
  {
    const p = await open('ru'), t = JSON.parse(fs.readFileSync(path.join(SITE, 'i18n/ru.json'))), got = {}; await study(p);
    await tap(p); ok(await p.locator('#party .spark').count() === 14 && await p.locator('.opt.hit').count() === 1, 'right answer: sparks from the chosen card'); await p.waitForTimeout(180); await shot(p, 'spark'); await p.waitForSelector('#after:not([hidden])');
    ok(!(await p.isVisible('#cheer')), '   no caption after one answer');
    for (let i = 2; i <= 20; i++) { await next(p); if (i === 12) ok(!(await p.isVisible('#cheer')), '   the next card is never covered'); const c = await answer(p); if (c) { got[i] = c; await p.waitForTimeout(450); await shot(p, 'run-' + i); } }
    ok(JSON.stringify(got) === JSON.stringify({ 3: t['Good start!'], 5: t['Great run!'], 10: t['You are on fire!'], 15: t['Unstoppable!'], 20: t['So cool!'] }), 'captions: ' + JSON.stringify(got));
    ok(await p.locator('.card.hot').count() === 1 && await p.locator('.combo.warm').count() === 1, 'the card glows from 10 on');
    ok(await p.evaluate(() => { const r = document.getElementById('btnNext').getBoundingClientRect(), y = Math.min(r.y + 5, innerHeight - 5); return !document.elementFromPoint(r.x + 20, y).closest('#party, #cheer'); }), 'the animation does not catch taps');
    await p.waitForTimeout(3000); ok(await p.locator('#party > *').count() === 0 && !(await p.isVisible('#cheer')), 'everything is gone after 3 seconds');
    await next(p); ok(await answer(p, false) === '' && await p.locator('.card.hot').count() === 0, 'wrong answer: the glow stops');
    ok(!p.err.length, 'no errors ' + p.err.join('; ')); await p.context().close();
  }
  {
    const p = await open('ru'); await menu(p); await p.click('#btnSet'); await p.click('#setStyle'); ok(await p.getAttribute('#setAnim', 'aria-pressed') === 'true', 'Settings: animations are on by default');
    await p.click('#setAnim'); ok((await p.evaluate((k) => JSON.parse(localStorage.getItem(k)).anim, KEY)) === false && !(await p.isVisible('#cheer')), '   switched off and saved');
    await p.reload(); await study(p); let n = 0; for (let i = 1; i <= 10; i++) { if (i > 1) await next(p); if (await answer(p)) n++; n += await p.locator('#party > *').count(); }
    ok(n === 0 && await p.locator('.card.hot').count() === 0 && await p.textContent('#combo') === '🔥 10 подряд', '   after a restart: 10 right answers without animations, the counter stays'); await shot(p, 'off');
    await p.click('#btnSet'); await p.click('#setStyle'); await p.click('#setAnim'); ok(await p.isVisible('#cheer'), '   switched on: shows an example at once'); await p.waitForTimeout(500); await shot(p, 'settings');
    ok(!p.err.length, 'no errors ' + p.err.join('; ')); await p.context().close();
  }
  {
    const p = await open('ru', null, 'reduce'); await study(p); for (let i = 1; i <= 3; i++) { if (i > 1) await next(p); await answer(p); }
    ok(await p.isVisible('#cheer') && await p.locator('#party > *').count() === 0, 'phone set to less motion: only the caption'); await p.context().close();
  }
  for (const k of ['sunset', 'night', 'mono', 'calm']) {
    const p = await open('ru', { skin: k, days: { [new Date().toLocaleDateString('sv')]: { c: 60, ok: 50, l: 20, ms: 0, tk: 0, g: 1 } } }), low = {}, look = async (n) => { await p.waitForTimeout(350); const c = await p.evaluate(contrast); Object.keys(c).forEach((x) => { low[n + ' ' + x] = c[x]; }); if (SHOTS) await p.screenshot({ path: `${SHOTS}/${k}-${n}.png`, fullPage: n === 'settings' }); };
    await look('welcome'); await menu(p); await look('menu'); await p.click('#btnSet'); await look('settings'); for (const g of ['Style', 'Acct', 'Day', 'Langs', 'Sound', 'About', 'Over']) { await p.click('#set' + g); await look('settings'); } await p.goto(url); await study(p); await look('card'); await answer(p); await look('right'); await next(p); await answer(p, false); await look('wrong');
    await p.click('#modeBtn'); await look('modes'); await p.goto(url); await menu(p); await p.evaluate(() => document.getElementById('btnLeague').click()); await look('league');
    await p.goto(url); await menu(p); await p.evaluate(() => { document.getElementById('btnReport').click(); }); await look('report');
    if (k === 'mono' || k === 'calm') ok(!Object.keys(low).length, k + ': all text readable ' + JSON.stringify(low, null, 1)); else console.log('  info ' + k + ': weak contrast in the old theme ' + Object.keys(low).length);
    ok(!p.err.length, k + ': no errors ' + p.err.join('; ')); await p.context().close();
  }
  const keys = ['Black and white', 'Calm', '✨ Answer animations', 'Good start!', 'Great run!', 'You are on fire!', 'Unstoppable!', 'So cool!', 'Word machine!', 'Legend!', 'A hundred! Incredible!'];
  for (const n of fs.readdirSync(path.join(SITE, 'i18n')).map((f) => f.slice(0, 2))) {
    const t = JSON.parse(fs.readFileSync(path.join(SITE, 'i18n', n + '.json'))), p = await open(n); await menu(p); await p.click('#btnSet'); await p.click('#setStyle'); await p.click('#setAnim'); await p.click('#setAnim'); await p.waitForTimeout(500);
    const r = await p.evaluate(() => { const q = (s) => document.querySelector(s), c = q('#cheer').getBoundingClientRect(); return [q('#setSkins').textContent, q('#setAnim').textContent, q('#cheerT').textContent, c.left >= 0 && c.right <= innerWidth]; });
    ok(keys.every((k) => t[k]) && r[0].includes(t[keys[0]]) && r[0].includes(t.Calm) && r[1].includes(t[keys[2]]) && r[2] === t[keys[5]] && r[3], n + ': ' + r[1] + ' | ' + r[2]);
    if (n === 'ar') await shot(p, 'ar'); await p.context().close();
  }
  await b.close(); srv.close(); console.log(bad ? bad + ' FAILED' : 'ALL OK'); process.exit(bad ? 1 : 0);
})();
