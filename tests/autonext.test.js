/* Settings, "Next word automatically": off by default, the answer screen then waits for "Next" as before. On: after a right
   answer the next card opens by itself, but not while the word is still being read aloud; a mistake waits for "Next";
   a touch keeps the answer on the screen. The setting is saved and translated into every language.
   Run: node tests/autonext.test.js [site folder]   (SHOTS=<folder> saves screenshots) */
const { chromium } = require('playwright');
const fs = require('fs'), http = require('http'), path = require('path');
const SITE = path.resolve(process.argv[2] || path.join(__dirname, '..')), SHOTS = process.env.SHOTS, KEY = 'woordtrainer-v2';
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.mp3': 'audio/mpeg' };
const NAME = '⏭️ Next word automatically', TIP = 'After a correct answer the next word opens by itself. Tap the screen to stay on the answer.';
let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log((c ? '  ok   ' : '  FAIL ') + m); };
process.on('unhandledRejection', (e) => { console.log(e.message); process.exit(1); });
(async () => {
  const srv = http.createServer((q, r) => fs.readFile(path.join(SITE, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')), (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPE[path.extname(q.url.split('?')[0])] || 'text/html' }); r.end(e ? '' : b); })).listen(0);
  const url = 'http://127.0.0.1:' + srv.address().port + '/', b = await chromium.launch();
  /* voice = how long the recording of a word plays, in ms: the test has its own player, so that the time is known */
  const open = async (native, more, voice) => {
    const c = await b.newContext({ viewport: { width: 375, height: 740 }, serviceWorkers: 'block', reducedMotion: 'reduce', deviceScaleFactor: SHOTS ? 2 : 1 }), p = await c.newPage(); p.setDefaultTimeout(8000);
    p.err = []; p.on('pageerror', (e) => p.err.push(e.message)); await c.route((u) => u.hostname !== '127.0.0.1', (r) => r.abort());
    await p.addInitScript(([k, s, ms]) => {
      if (!localStorage.getItem(k)) localStorage.setItem(k, s);
      window.Audio = function () { var a = this, t = 0; a.paused = true; a.ended = false; a.play = function () { clearTimeout(t); a.paused = false; a.ended = false; t = setTimeout(function () { a.paused = a.ended = true; }, ms); return Promise.resolve(); }; a.pause = function () { clearTimeout(t); a.paused = true; }; };
    }, [KEY, JSON.stringify(Object.assign({ native, target: 'en', skin: 'sunset', lvl: 'all', tp: 'all', play: 'see_cards', dir: 'tn', goal: 50, flags: { tour: 1, gpick: 1, stats: 0 }, placed: { en: 'skipped' }, prog: { en: { t: 0, st: {} } }, days: {} }, more)), voice || 200]);
    await p.goto(url); await p.evaluate(() => document.querySelector('.start').click()); await p.waitForSelector('#lvlList .tile'); return p;
  };
  const study = async (p) => { await p.evaluate(() => { document.querySelectorAll('#lvlList .tile')[1].click(); document.querySelector('#mpList .on').click(); }); await p.waitForSelector('#opts .opt'); await p.waitForTimeout(500); };
  const answer = async (p, right) => { await p.evaluate((r) => document.querySelector(r ? '#opts .opt[data-right]' : '#opts .opt:not([data-right])').click(), right); await p.waitForSelector('#after:not([hidden])'); };
  const onAnswer = (p) => p.evaluate(() => !document.getElementById('after').hidden && document.getElementById('ask').hidden);
  const gone = (p, ms) => p.waitForSelector('#opts .opt:not([disabled])', { timeout: ms }).then(() => true, () => false);
  const saved = (p) => p.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY);
  {
    const p = await open('ru'); await study(p); const w = await p.textContent('#word');
    await answer(p, true); await p.waitForTimeout(3500); ok(await onAnswer(p) && await p.textContent('#word') === w, 'off by default: the answer stays until "Next"');
    await p.click('#btnNext'); ok(await gone(p, 2000), '   "Next" opens the next card'); ok(!p.err.length, '   no errors ' + p.err.join('; ')); await p.context().close();
  }
  {
    const p = await open('ru'); await p.click('#btnSet'); await p.click('#setStyle');
    ok(await p.getAttribute('#setNext', 'aria-pressed') === 'false' && !(await saved(p)).next, 'Settings: the switch is there and off');
    if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'nastrojka-vykl.png') });
    await p.click('#setNext'); ok(await p.getAttribute('#setNext', 'aria-pressed') === 'true' && (await saved(p)).next === true && await p.textContent('#setNextV') === await p.textContent('#setAnimV'), '   a tap switches it on and saves it: ' + await p.innerText('#setNext'));
    if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'nastrojka-vkl.png') });
    await p.click('#setNext'); ok((await saved(p)).next === false, '   a second tap switches it off'); await p.click('#setNext');
    await p.click('#backSet'); await p.waitForSelector('#lvlList .tile'); await study(p);
    let t = Date.now(); await answer(p, true); await p.waitForTimeout(900); ok(await onAnswer(p), 'on, right answer: the answer is shown first');
    if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'otvet.png') });
    ok(await gone(p, 3000), '   then the next card opens by itself, ' + (Date.now() - t) + ' ms after the answer screen');
    ok(await p.isVisible('#ask') && !(await p.isVisible('#after')) && (await saved(p)).prog.en.t === 1, '   it is a new question, the answer was counted once');
    await answer(p, false); await p.waitForTimeout(3500); ok(await onAnswer(p), 'on, mistake: the right answer stays until "Next"');
    await p.click('#btnNext'); ok(await gone(p, 2000), '   "Next" works as before');
    await answer(p, true); await p.waitForTimeout(600); await p.locator('#fb').dispatchEvent('pointerdown'); await p.waitForTimeout(3000);
    ok(await onAnswer(p), 'on, right answer and a touch on the screen: the answer stays');
    await p.click('#btnNext'); ok(await gone(p, 2000), '   and "Next" opens the next card');
    await answer(p, true); await p.waitForTimeout(400); await p.click('#btnNext'); ok(await gone(p, 1000), 'on, "Next" tapped before the time is up: the next card at once');
    const n = (await saved(p)).prog.en.t; await p.waitForTimeout(3000); ok((await saved(p)).prog.en.t === n && await p.isVisible('#ask'), '   and no card is skipped after that');
    await answer(p, true); await p.waitForTimeout(500); await p.click('#btnSet'); await p.waitForTimeout(3000); ok(!(await p.isVisible('#study')), 'on, the person leaves the cards: nothing opens behind their back');
    ok(!p.err.length, 'no errors ' + p.err.join('; ')); await p.context().close();
  }
  {
    const p = await open('ru', { next: true, dir: 'nt' }, 4000); await study(p); /* the word is said aloud when it is picked, not when it is shown */
    const t = Date.now(); await answer(p, true); await p.waitForTimeout(3000); ok(await onAnswer(p), 'on, the word is still being read aloud: the card waits for the voice');
    ok(await gone(p, 4000), '   and opens when the voice has finished, ' + (Date.now() - t) + ' ms'); ok(!p.err.length, '   no errors ' + p.err.join('; ')); await p.context().close();
  }
  const page = fs.readFileSync(path.join(SITE, 'index.html'), 'utf8'); ok(page.includes(NAME) && page.includes(TIP), 'the page has both texts');
  for (const f of fs.readdirSync(path.join(SITE, 'i18n')).filter((x) => /\.json$/.test(x))) {
    const t = JSON.parse(fs.readFileSync(path.join(SITE, 'i18n', f), 'utf8'));
    ok(t[NAME] && t[TIP] && t[NAME] !== NAME && t[TIP] !== TIP && t[NAME].indexOf('⏭️') === 0, f + ': ' + t[NAME]);
  }
  for (const l of ['ru', 'de', 'ar', 'hu']) { /* the longest texts: nothing sticks out on a narrow phone */
    const p = await open(l); await p.setViewportSize({ width: 320, height: 640 }); await p.click('#btnSet'); await p.click('#setStyle'); await p.waitForTimeout(300);
    const r = await p.evaluate(() => { const x = document.getElementById('setNext'), q = x.getBoundingClientRect(), tip = x.nextElementSibling.getBoundingClientRect(); return [document.documentElement.scrollWidth <= innerWidth, q.left >= 0 && q.right <= innerWidth, tip.right <= innerWidth, x.querySelector('span').textContent]; });
    ok(r[0] && r[1] && r[2], l + ', 320 px wide: fits, "' + r[3] + '"'); if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'nastrojka-' + l + '.png'), fullPage: true });
    await p.context().close();
  }
  await b.close(); srv.close(); console.log(bad ? bad + ' FAILED' : 'ALL OK'); process.exit(bad ? 1 : 0);
})();
