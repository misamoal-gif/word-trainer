/* The free daily limit (200) closes the word cards, the pairs game, the conversations and the level test; with unlimited access nothing is closed.
   Run: node tests/limit.test.js [site folder]   (SHOTS=<folder> saves screenshots) */
const { chromium } = require('playwright');
const fs = require('fs'), http = require('http'), path = require('path');
const SITE = path.resolve(process.argv[2] || path.join(__dirname, '..')), SHOTS = process.env.SHOTS;
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.mp3': 'audio/mpeg' };
let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log((c ? '  ok   ' : '  FAIL ') + m); };
process.on('unhandledRejection', (e) => { console.log(e.message); process.exit(1); });
(async () => {
  const srv = http.createServer((q, r) => fs.readFile(path.join(SITE, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')), (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPE[path.extname(q.url.split('?')[0])] || 'text/html' }); r.end(e ? '' : b); })).listen(0);
  const url = 'http://127.0.0.1:' + srv.address().port + '/', b = await chromium.launch(), KEY = 'woordtrainer-v2';
  const day = new Date().toLocaleDateString('sv');
  const open = async (c, tk, prem, fresh) => {
    const x = await b.newContext({ viewport: { width: 375, height: 740 }, serviceWorkers: 'block', reducedMotion: 'reduce', deviceScaleFactor: 2 }), p = await x.newPage(); p.setDefaultTimeout(8000);
    p.err = []; p.on('pageerror', (e) => p.err.push(e.message));
    await x.route((u) => u.hostname !== '127.0.0.1', (r) => r.abort());
    const st = { native: 'uk', target: 'en', skin: 'sunset', play: 'see_cards', flags: { tour: 1, gpick: 1, stats: 0 }, placed: { en: 'skipped' }, prog: { en: { t: 9, st: {} } }, days: { [day]: { c, ok: c, l: 0, ms: 0, tk } } };
    if (fresh) { st.placed = {}; st.prog = {}; }
    if (prem) st.prem = { until: Date.now() + prem };
    await p.addInitScript(([k, s]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, s); }, [KEY, JSON.stringify(st)]);
    p.count = () => p.evaluate(([k, d]) => { const e = JSON.parse(localStorage.getItem(k)).days[d]; return e.c + e.tk; }, [KEY, day]);
    p.on1 = (id) => p.isVisible('#' + id);
    await p.goto(url); await p.click('#btnStart'); await p.waitForSelector('#menu:not([hidden]), #ltest:not([hidden])');
    /* the conversations may be folded in one row, and may first ask for the difficulty */
    p.talk = async () => {
      const T = '#talkList .tile:not(.fold)'; await p.waitForSelector('#talkList .tile');
      if (!await p.locator(T).count() || !await p.locator(T).first().isVisible()) await p.click('#talkList .fold');
      await p.locator(T).first().click(); if (await p.on1('modePick')) await p.click('#modePick .mpopt'); await p.waitForTimeout(150);
    };
    p.level = async () => { await p.click('#lvlList .tile'); await p.click('#modePick .on'); await p.waitForTimeout(400); };
    p.reply = async () => { await p.fill('#tAns', 'hello'); await p.press('#tAns', 'Enter'); await p.waitForSelector('#tFb:not([hidden])'); };
    p.end = async (m) => { ok(!p.err.length, m + ': no errors ' + p.err); await x.close(); };
    return p;
  };
  const shot = async (p, n) => { if (SHOTS) { await p.waitForTimeout(300); await p.screenshot({ path: path.join(SHOTS, n + '.png') }); } };

  let p = await open(200, 0);
  await p.talk(); ok(await p.on1('limit') && !await p.on1('talk'), '200 of 200: a conversation opens the limit screen'); await shot(p, 'limit');
  await p.click('#limMenu'); await p.level(); ok(await p.on1('limit'), 'word cards: closed too');
  await p.click('#limMenu'); await p.talk(); await p.click('#limTrial'); ok(await p.on1('talk') && await p.on1('turn'), 'after the trial is switched on, the chosen conversation opens');
  await p.end('limit');

  p = await open(190, 10); await p.talk(); ok(await p.on1('limit'), 'replies count together with cards'); await p.end('sum');

  p = await open(198, 0); await p.talk(); ok(await p.on1('talk'), '198: the conversation opens');
  await p.reply(); await p.click('#tNext'); ok(await p.on1('talk'), '199: it goes on');
  await p.reply(); ok(await p.on1('tFb') && await p.count() === 200, 'the 200th reply still gets its answer');
  await p.click('#tNext'); ok(await p.on1('limit'), 'the next reply is closed');
  await p.click('#limTrial'); ok(await p.on1('talk') && await p.locator('#chat .bub').count() === 5, 'with the trial it goes on from the same place');
  await p.end('in the middle');

  p = await open(197, 0); await p.talk(); for (let i = 0; i < 3; i++) { await p.reply(); await p.click('#tNext'); }
  ok(await p.on1('talkEnd'), 'the last reply is the 200th: the conversation ends normally');
  await p.click('#talkAgain'); ok(await p.on1('limit'), '"Again" is closed'); await p.end('end');

  p = await open(199, 0); await p.talk(); await p.reply(); await p.click('#talkSeg button[data-mode="adv"]'); ok(await p.on1('limit'), 'changing the difficulty does not get around the limit'); await p.end('difficulty');

  p = await open(500, 0, 864e5); await p.talk(); ok(await p.on1('talk'), 'unlimited: conversations are open'); await p.reply(); await p.click('#tNext'); ok(await p.on1('turn'), 'unlimited: and go on');
  await p.click('#backTalk'); await p.level(); ok(await p.on1('study'), 'unlimited: word cards are open'); await p.end('unlimited');
  p = await open(200, 0, -1000); await p.talk(); ok(await p.on1('limit'), 'unlimited access has ended: closed again'); await p.end('expired');

  p = await open(200, 0); await p.click('#btnTest'); ok(await p.on1('limit') && !await p.on1('ltest'), 'level test: closed'); await p.click('#limTrial'); ok(await p.on1('ltest'), 'with the trial the test opens'); await p.end('test');
  p = await open(200, 0, 864e5); await p.click('#btnTest'); ok(await p.on1('ltest'), 'unlimited: the level test is open'); await p.end('test, unlimited');
  p = await open(200, 0, 0, true); await p.waitForTimeout(300); ok(await p.on1('menu') && !(await p.evaluate((k) => JSON.parse(localStorage.getItem(k)).placed.en, KEY)), 'a new language after the limit: the menu, and the test is kept for another day'); await p.end('new language');
  p = await open(10, 0, 0, true); ok(await p.on1('ltest'), 'a new language before the limit: the test opens by itself'); await p.end('new language, before');

  /* the free 7 days work once */
  const later = async (p) => { /* the free week is over */
    await p.evaluate((k) => { const s = JSON.parse(localStorage.getItem(k)); if (s.prem) s.prem.until = 1; localStorage.setItem(k, JSON.stringify(s)); }, KEY);
  };
  const again = async (p) => { await p.goto(url); await p.click('#btnStart'); await p.waitForSelector('#menu:not([hidden])'); };
  p = await open(200, 0); await p.talk(); ok(await p.on1('limTrial'), 'the free week is offered the first time'); await p.click('#limTrial'); await later(p); await again(p);
  await p.talk(); ok(await p.on1('limit') && !await p.on1('limPrem') && await p.on1('limShare'), 'after the week it is not offered again'); await shot(p, 'limit-used');
  await p.evaluate(() => document.getElementById('limTrial').click()); ok(await p.on1('limit'), 'and the button does nothing');
  await p.click('#btnSet'); await p.click('#setOver'); await p.click('#wipeBtn'); await Promise.all([p.waitForNavigation(), p.click('#wipeYes')]);
  await p.evaluate(([k, d]) => { const s = JSON.parse(localStorage.getItem(k)) || {}; s.days = { [d]: { c: 200, ok: 0, l: 0, ms: 0, tk: 0 } }; Object.assign(s, { native: 'uk', target: 'en', skin: 'sunset', placed: { en: 'skipped' }, flags: { tour: 1, gpick: 1, stats: 0 } }); localStorage.setItem(k, JSON.stringify(s)); }, [KEY, day]);
  await again(p); await p.talk(); ok(await p.on1('limit') && !await p.on1('limPrem'), 'Start from scratch does not give it back'); await p.end('trial');
  p = await open(200, 0); await p.evaluate((k) => { const s = JSON.parse(localStorage.getItem(k)); s.prem = { until: 1, trial: 1 }; localStorage.setItem(k, JSON.stringify(s)); }, KEY);
  await again(p); await p.talk(); ok(!await p.on1('limPrem'), 'a week used before this update counts'); await p.end('old trial');

  /* 8 answers bring the pairs game; it must not open after the 200th card */
  p = await open(192, 0); await p.level();
  for (let i = 0; i < 40 && await p.count() < 200; i++) {
    await p.locator('#opts .opt[data-right]').click(); await p.waitForSelector('#after:not([hidden])');
    if (await p.count() < 200) { await p.click('#btnNext'); await p.waitForTimeout(80); }
  }
  ok(await p.count() === 200, 'cards answered up to 200'); await p.click('#btnNext'); await p.waitForTimeout(150);
  ok(await p.on1('limit') && !await p.on1('match'), 'the pairs game does not open after the limit'); await p.end('pairs');
  await b.close(); srv.close(); console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
})();
