/* Settings: folded groups that fit on one phone screen, every row still reachable, small theme samples.
   Run: node tests/settings.test.js [site folder]   (SHOTS=<folder> saves screenshots) */
const { chromium } = require('playwright');
const fs = require('fs'), http = require('http'), path = require('path');
const SITE = path.resolve(process.argv[2] || path.join(__dirname, '..')), SHOTS = process.env.SHOTS, KEY = 'woordtrainer-v2';
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp' };
let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log((c ? '  ok   ' : '  FAIL ') + m); };
process.on('unhandledRejection', (e) => { console.log(e.message); process.exit(1); });
/* what must be reachable in each group; the rest of the rows appear only in some situations */
const GROUPS = { setAcct: ['acctBtn', 'setInvite'], setStyle: ['setSkins', 'setAnim', 'setNext'], setDay: ['setGoal', 'setRem'], setLangs: ['setNat', 'setTgt'], setSound: ['setSfx', 'setAuto'], setAbout: ['setTour', 'setFb', 'setPrivacy', 'setTerms', 'setStats'], setOver: ['btnReset', 'wipeBtn'] };
(async () => {
  const srv = http.createServer((q, r) => fs.readFile(path.join(SITE, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')), (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPE[path.extname(q.url.split('?')[0])] || 'text/html' }); r.end(e ? '' : b); })).listen(0);
  const url = 'http://127.0.0.1:' + srv.address().port + '/', b = await chromium.launch();
  const open = async (native, size) => {
    const c = await b.newContext({ viewport: size, serviceWorkers: 'block', reducedMotion: 'reduce', deviceScaleFactor: SHOTS ? 2 : 1 }), p = await c.newPage(); p.setDefaultTimeout(9000);
    p.err = []; p.on('pageerror', (e) => p.err.push(e.message)); await c.route((u) => u.hostname !== '127.0.0.1', (r) => r.abort());
    const target = native === 'en' ? 'nl' : 'en';
    await p.addInitScript(([k, s]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, s); }, [KEY, JSON.stringify({ native, target, skin: 'night', play: 'see_cards', goal: 200, flags: { tour: 1, gpick: 1, stats: 0 }, placed: { [target]: 'skipped' }, prog: { [target]: { t: 0, st: {} } }, days: {} })]);
    await p.goto(url); await p.click('#btnStart'); await p.waitForSelector('#menu:not([hidden])'); await p.waitForTimeout(400); await p.click('#btnSet'); await p.waitForTimeout(200); return p;
  };
  const shot = async (p, n) => { if (SHOTS) { await p.waitForTimeout(250); await p.screenshot({ path: path.join(SHOTS, n + '.png') }); } };
  const opened = (p) => p.evaluate(() => [...document.querySelectorAll('#setList > .fold[aria-expanded="true"]')].map((x) => x.id).join());

  let p = await open('ru', { width: 375, height: 740 });
  const h = await p.evaluate(() => document.documentElement.scrollHeight); ok(h <= 740, 'folded, all of Settings is on one screen: ' + h + ' px'); await shot(p, 'folded');
  for (const g of Object.keys(GROUPS)) {
    await p.click('#' + g); const miss = []; for (const id of GROUPS[g]) if (!await p.isVisible('#' + id)) miss.push(id);
    const row = await p.locator('#' + g).boundingBox(), body = await p.locator('#' + g + 'In').boundingBox(), tall = body.y + body.height > 740;
    ok(!miss.length && await opened(p) === g && row.y >= 0 && (!tall || row.y < 40), g + ': opens alone, everything is there and on the screen ' + miss); await shot(p, g);
  }
  await p.click('#setOver'); ok(await opened(p) === '', 'a second tap folds the group');
  await p.click('#setStyle'); await p.click('#setSkins .skin:nth-child(7)');
  ok(await p.getAttribute('html', 'data-skin') === 'mono' && await p.innerText('#setStyleV') === 'Чёрно-белая' && await opened(p) === 'setStyle', 'a theme is chosen, its name is in the row, the group stays open');
  await p.click('#setDay'); await p.click('#setGoal'); await p.click('#goalList .mpopt'); ok(await opened(p) === 'setDay' && /^50 /.test(await p.innerText('#setDayV')), 'after choosing a goal: the same group, the new number in the row');
  await p.click('#backSet'); await p.click('#btnSet'); ok(await opened(p) === '', 'opened again from the menu: everything is folded');
  await p.click('#backSet'); await p.evaluate(() => document.getElementById('refNote').click()); ok(await p.isVisible('#acctGoogle'), 'an invitation to sign in opens the sign-in form'); ok(!p.err.length, 'no errors ' + p.err); await p.context().close();

  for (const l of ['uk', 'ru', 'en', 'nl', 'de', 'fr', 'es', 'pt', 'it', 'pl', 'tr', 'zh', 'ar', 'hu']) {
    p = await open(l, { width: 320, height: 640 }); let wide = 0;
    const names = await p.evaluate(() => [...document.querySelectorAll('#setList > .fold b')].map((x) => x.textContent)), small = await p.evaluate(() => [...document.querySelectorAll('#setList > .fold small')].map((x) => x.textContent).join(' '));
    for (const g of Object.keys(GROUPS)) { await p.click('#' + g); if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth || [...document.querySelectorAll('#setSkins b, #setList > .fold b')].some((x) => x.offsetParent && x.scrollWidth > x.clientWidth + 1))) wide++; if (g === 'setStyle' && (l === 'ar' || l === 'de')) await shot(p, 'style-' + l); }
    ok(!wide && !p.err.length && (l === 'en' || !/Reset progress|Delete everything|cards a day|Night|Game sounds|Keep your|Daily reminder|Privacy policy|How to use/.test(small)), l + ': ' + names.join(' | ')); await p.context().close();
  }
  for (const w of [320, 375, 390, 440]) { /* no theme name is cut in the middle of a word; the two very long ones are hyphenated by the phone's browser */
    const cut = []; for (const l of ['uk', 'ru', 'en', 'nl', 'de', 'fr', 'es', 'pt', 'it', 'pl', 'tr', 'ar', 'hu']) {
      p = await open(l, { width: w, height: 800 }); await p.click('#setStyle');
      cut.push(...await p.evaluate(() => [...document.querySelectorAll('#setSkins b')].filter((x) => { x.style.overflowWrap = 'normal'; return x.scrollWidth > x.clientWidth; }).map((x) => x.textContent).filter((x) => x.length < 13))); await p.context().close();
    }
    ok(!cut.length, w + ' px: theme names are whole ' + cut);
  }
  await b.close(); srv.close(); console.log(bad ? bad + ' FAILED' : 'ALL OK'); process.exit(bad ? 1 : 0);
})();
