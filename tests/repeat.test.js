/* A word known the first time is asked once more the next day, words learned earlier stay learned.
   "Repeat this word": the button is there only when a new word was known the first time, brings it back after a few cards,
   a second tap takes that back; it is translated into every language.
   Run: node tests/repeat.test.js [site folder] */
const { chromium } = require('playwright');
const fs = require('fs'), http = require('http'), path = require('path');
const SITE = path.resolve(process.argv[2] || path.join(__dirname, '..')), SHOTS = process.env.SHOTS;
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.mp3': 'audio/mpeg' };
let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log((c ? '  ok   ' : '  FAIL ') + m); };
process.on('unhandledRejection', (e) => { console.log(e.message); process.exit(1); });
(async () => {
  const srv = http.createServer((q, r) => fs.readFile(path.join(SITE, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')), (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPE[path.extname(q.url.split('?')[0])] || 'text/html' }); r.end(e ? '' : b); })).listen(0);
  const url = 'http://127.0.0.1:' + srv.address().port + '/', b = await chromium.launch();
  const open = async (native, target, play) => {
    const c = await b.newContext({ viewport: { width: 375, height: 740 }, serviceWorkers: 'block', reducedMotion: 'reduce', deviceScaleFactor: 2 }), p = await c.newPage(); p.setDefaultTimeout(8000);
    p.err = []; p.on('pageerror', (e) => p.err.push(e.message));
    await p.addInitScript((s) => { if (!localStorage.getItem('woordtrainer-v2')) localStorage.setItem('woordtrainer-v2', s); },
      JSON.stringify({ native, target, skin: 'sunset', lvl: 'all', tp: 'all', play, dir: 'tn', goal: 50, flags: { tour: 1, gpick: 1, stats: 0 }, placed: { [target]: 'skipped' }, prog: { [target]: { t: 0, st: {} } }, days: {} }));
    await p.goto(url); await p.evaluate(() => document.querySelector('.start').click()); await p.waitForSelector('#lvlList .tile');
    await p.evaluate(() => { document.querySelectorAll('#lvlList .tile')[1].click(); document.querySelector('#mpList .on').click(); }); await p.waitForSelector('#opts .opt'); await p.waitForTimeout(500); return p;
  };
  const answer = async (p, right) => { await p.evaluate((r) => document.querySelector(r ? '#opts .opt[data-right]' : '#opts .opt:not([data-right])').click(), right); await p.waitForSelector('#after:not([hidden])'); };
  const next = async (p) => { await p.evaluate(() => { document.getElementById('btnNext').click(); }); await p.waitForSelector('#opts .opt:not([disabled])'); };
  const saved = (p, t) => p.evaluate((t) => { const s = JSON.parse(localStorage.getItem('woordtrainer-v2')), d = Object.values(s.days)[0]; return { t: s.prog[t].t, st: s.prog[t].st, l: d.l, c: d.c }; }, t);
  const word = (p) => p.textContent('#word');
  {
    const p = await open('ru', 'en', 'sentences'), one = async () => Object.entries((await saved(p, 'en')).st);
    await answer(p, true); ok(await p.isVisible('#btnAgain'), 'new word, right the first time: the button is there: ' + await p.textContent('#btnAgain'));
    const before = await p.textContent('#fbNext'); let [id, e] = (await one())[0]; const e0 = e; ok(e.s === 'learn' && e.lv === 5 && e.at > Date.now(), '   without a tap it is asked once more the next day: ' + before);
    if (SHOTS) { await p.locator('#fb').evaluate((x) => x.scrollIntoView({ block: 'center' })); await p.screenshot({ path: SHOTS + '/before.png' }); }
    await p.click('#btnAgain'); let s = await saved(p, 'en'); e = s.st[id];
    ok(e.s === 'learn' && e.lv === 0 && e.due - s.t >= 5 && e.due - s.t <= 7 && s.l === 0 && s.c === 1, '   tap: comes back in ' + (e.due - s.t) + ' cards, not counted as learned: ' + await p.textContent('#fbNext'));
    if (SHOTS) await p.screenshot({ path: SHOTS + '/after.png' });
    const m1 = e.m; await p.click('#btnAgain'); s = await saved(p, 'en'); ok(s.st[id].lv === 5 && s.st[id].at === e0.at && s.l === 0 && s.st[id].m > m1 && await p.textContent('#fbNext') === before, '   second tap: tomorrow again');
    await p.click('#btnAgain'); s = await saved(p, 'en'); const wait = s.st[id].due - s.t; let n = 0;
    for (;;) { await next(p); n++; if (await p.locator('#tags .again').count() || n > 9) break; await answer(p, true); }
    ok(n === wait + 1 || n === wait, '   the word is shown again as card ' + n + ': ' + await p.textContent('#tags'));
    await answer(p, true); s = await saved(p, 'en'); ok(s.st[id].lv === 1 && !(await p.isVisible('#btnAgain')), '   right again: 20%, no button on a word in repetition');
    await next(p); await answer(p, false); ok(!(await p.isVisible('#btnAgain')), 'wrong answer: no button, the word comes back anyway');
    ok(!p.err.length, 'no errors ' + p.err.join('; ')); await p.context().close();
  }
  for (const [start, later, due] of [['21:30', '07:00', true], ['23:55', '00:10', false], ['23:55', '04:01', true]]) for (const right of due ? [true, false] : [true]) {
    const p = await open('ru', 'en', 'see_cards'), W = await word(p), d = new Date(), at = (day, hm) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + day, ...hm.split(':').map(Number));
    await p.clock.setFixedTime(at(1, start)); await answer(p, true); const id = Object.keys((await saved(p, 'en')).st)[0], msg = await p.textContent('#fbNext');
    await next(p); const same = await word(p); await answer(p, true);
    await p.clock.setFixedTime(at(2, later)); await next(p); const back = (await word(p)) === W, tag = await p.textContent('#tags'), name = 'first right at ' + start + ', next day at ' + later;
    ok(same !== W && back === due && (!due || /90%/.test(tag)), name + (due ? ': asked again: ' : ': not yet: ') + tag + ' | ' + msg);
    if (due) {
      if (SHOTS && right) await p.screenshot({ path: SHOTS + '/nextday.png' });
      await answer(p, right); const st = (await saved(p, 'en')).st[id]; ok(right ? st.s === 'done' : st.s === 'learn' && st.lv === 0, '   ' + (right ? 'right again: learned: ' : 'wrong: starts from 0% like a missed word: ') + await p.textContent('#fbNext'));
      const days = await p.evaluate(() => Object.values(JSON.parse(localStorage.getItem('woordtrainer-v2')).days).map((x) => x.l || 0)); ok(days.reduce((a, b) => a + b, 0) === (right ? 1 : 0), '   counted as learned ' + (right ? 'once, on the second day' : 'not at all'));
    }
    ok(!p.err.length, '   no errors ' + p.err.join('; ')); await p.context().close();
  }
  {
    const p = await open('ru', 'en', 'see_cards'), W = await word(p); await answer(p, true); const id = Object.keys((await saved(p, 'en')).st)[0];
    const c = await b.newContext({ serviceWorkers: 'block', viewport: { width: 375, height: 740 } }), q = await c.newPage(); q.setDefaultTimeout(8000);
    const state = await p.evaluate((id) => { const s = JSON.parse(localStorage.getItem('woordtrainer-v2')); s.prog.en.st[id] = { s: 'done', m: 5 }; return JSON.stringify(s); }, id);
    await q.addInitScript((s) => { if (!localStorage.getItem('woordtrainer-v2')) localStorage.setItem('woordtrainer-v2', s); }, state);
    await q.goto(url); await q.evaluate(() => document.querySelector('.start').click()); await q.waitForSelector('#lvlList .tile'); await q.evaluate(() => { document.querySelectorAll('#lvlList .tile')[1].click(); document.querySelector('#mpList .on').click(); }); await q.waitForSelector('#opts .opt');
    ok(await word(q) !== W && (await saved(q, 'en')).st[id].s === 'done' && (await q.textContent('#stDone')) === '1', 'a word learned before the update stays learned'); await c.close(); await p.context().close();
  }
  for (const n of fs.readdirSync(path.join(SITE, 'i18n')).map((f) => f.slice(0, 2))) {
    const p = await open(n, n === 'en' ? 'nl' : 'en', 'see_cards'), t = JSON.parse(fs.readFileSync(path.join(SITE, 'i18n', n + '.json'))); await answer(p, true); await p.waitForTimeout(100);
    const k = await p.textContent('#fbNext'), a = await p.textContent('#btnAgain'), box = await p.locator('#btnAgain').boundingBox(); await p.click('#btnAgain'); await p.waitForTimeout(100);
    const c = await p.textContent('#btnAgain'), m = await p.textContent('#fbNext');
    ok(a === t['🔁 Repeat this word'] && c === t['✖️ Cancel'] && k === t['Knew it first time (90%). We will check it again tomorrow.'] && t['A word you know the first time gets 90% and comes back the next day. Right again: 100%.'] && !/Comes back/.test(m) && box.height < 60 && box.x >= 0 && box.x + box.width <= 375, n + ': ' + a + ' | ' + c + ' | ' + m);
    if (SHOTS && n === 'ar') await p.screenshot({ path: SHOTS + '/ar.png' }); await p.context().close();
  }
  await b.close(); srv.close(); console.log(bad ? bad + ' FAILED' : 'ALL OK'); process.exit(bad ? 1 : 0);
})();
