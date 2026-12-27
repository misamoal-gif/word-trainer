/* Words in sentences: a tap shows the translation above the word on every screen with sentences, also for other forms of a word.
   Sound: one voice at a time, an answer is said once and to the end, a device without a voice plays the recording.
   Run: node tests/tapwords.test.js [site folder] */
const { chromium } = require('playwright');
const fs = require('fs'), http = require('http'), path = require('path');
const SITE = path.resolve(process.argv[2] || path.join(__dirname, '..')), SHOTS = process.env.SHOTS;
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.mp3': 'audio/mpeg' };
let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log((c ? '  ok   ' : '  FAIL ') + m); };
process.on('unhandledRejection', (e) => { console.log(e.message); process.exit(1); });
(async () => {
  const srv = http.createServer((q, r) => fs.readFile(path.join(SITE, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')), (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPE[path.extname(q.url.split('?')[0])] || 'text/html' }); r.end(e ? '' : b); })).listen(0);
  const url = 'http://127.0.0.1:' + srv.address().port + '/', b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  /* the log holds every start and stop of a voice; the phone's voice needs 1.5 s for a text and fails when `mute` is set */
  const open = async (native, target, play, mute) => {
    const c = await b.newContext({ viewport: { width: 375, height: 740 }, serviceWorkers: 'block', reducedMotion: 'reduce', deviceScaleFactor: 2 }), p = await c.newPage(); p.setDefaultTimeout(8000);
    p.err = []; p.on('pageerror', (e) => p.err.push(e.message));
    await p.addInitScript(([s, mute]) => {
      if (!localStorage.getItem('woordtrainer-v2')) localStorage.setItem('woordtrainer-v2', s);
      const log = window.log = []; let cur = null, t = 0;
      const syn = { speaking: false, pending: false, paused: false, getVoices: () => [], addEventListener() {}, resume() {},
        cancel() { if (cur) { log.push('cut ' + cur.text); clearTimeout(t); cur = null; syn.speaking = false; } },
        speak(u) { if (mute) { setTimeout(() => u.onerror && u.onerror({ error: 'synthesis-failed' }), 20); return; }
          log.push((cur ? 'OVERLAP ' : 'say ') + u.text); cur = u; syn.speaking = true; if (u.onstart) u.onstart(); t = setTimeout(() => { log.push('end ' + u.text); cur = null; syn.speaking = false; }, 1500); } };
      Object.defineProperty(window, 'speechSynthesis', { value: syn });
      const play = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { window.rate = () => this.playbackRate; log.push((cur ? 'OVERLAP ' : 'rec ') + this.src.split('/').slice(-2).join('/')); return play.call(this); };
      const pause = HTMLMediaElement.prototype.pause; HTMLMediaElement.prototype.pause = function () { if (!this.paused && !this.ended) log.push('stop'); return pause.call(this); };
    }, [JSON.stringify({ native, target, skin: 'sunset', lvl: 'all', tp: 'all', play, dir: 'tn', goal: 50, flags: { tour: 1, gpick: 1, stats: 0 }, placed: { [target]: 'skipped' }, prog: { [target]: { t: 0, st: {} } }, days: {} }), mute]);
    await p.goto(url); await p.evaluate(() => document.querySelector('.start').click()); await p.waitForSelector('#lvlList .tile');
    await p.evaluate(() => { document.querySelectorAll('#lvlList .tile')[1].click(); document.querySelector('#mpList .on').click(); }); await p.waitForSelector('#opts .opt'); return p;
  };
  const log = (p) => p.evaluate(() => window.log.splice(0));
  const pop = async (p, sel) => {
    const el = p.locator(sel).first(); await el.scrollIntoViewIfNeeded(); await el.click(); await p.waitForSelector('.wpop');
    const a = await el.boundingBox(), r = await p.locator('.wpop').boundingBox();
    return { text: (await p.textContent('.wpop')).trim(), above: r.y + r.height <= a.y + 1 && r.y + r.height > a.y - 20, inside: r.x >= 0 && r.x + r.width <= 375, n: await p.locator('.wpop').count() };
  };
  for (const [n, t] of [['ru', 'en'], ['uk', 'en'], ['ru', 'nl'], ['de', 'es'], ['en', 'ru'], ['uk', 'ar'], ['ru', 'zh'], ['pl', 'fr']]) {
    const p = await open(n, t, 'sentences'); await p.waitForSelector('#word.cloze .tw'); await p.waitForTimeout(300);
    const r = await pop(p, '#word .tw'); ok(r.above && r.inside && r.n === 1, n + ' learns ' + t + ', sentence card: ' + r.text);
    if (SHOTS) await p.screenshot({ path: SHOTS + '/cloze-' + n + '-' + t + '.png' });
    let known = 0, all = 0;
    for (let i = 0; i < 12; i++) {
      for (const s of await p.evaluate(() => [...document.querySelectorAll('#word .tw')].map((x) => { x.click(); return document.querySelector('.wpop').textContent; }))) { all++; if (/ = \S/.test(s)) known++; }
      await p.evaluate(() => document.querySelector('#opts .opt[data-right]').click()); await p.waitForSelector('#after:not([hidden])');
      if (await p.locator('.wpop').count()) ok(false, 'the translation closes with the answer');
      await p.evaluate(() => document.getElementById('btnNext').click());
      if (!(await p.locator('#word.cloze').count())) { await p.evaluate(() => { const d = document.getElementById('mDone'); if (d.offsetParent) d.click(); }); if (!(await p.locator('#word.cloze').count())) break; }
    }
    ok(known / all > 0.75, '   words with a translation: ' + known + ' of ' + all); ok(!p.err.length, '   no errors ' + p.err.join('; ')); await p.context().close();
  }
  /* English sentences are recorded, Dutch ones are read by the phone's voice */
  for (const t of ['en', 'nl']) {
    const p = await open('ru', t, 'sentences'), rec = t === 'en', starts = rec ? /^rec en-GB-ex\// : /^say /, stops = rec ? /^stop/ : /^cut/;
    await p.waitForSelector('#word.cloze .tw'); await p.waitForTimeout(300); await log(p);
    await p.evaluate(() => document.querySelector('#opts .opt[data-right]').click()); await p.waitForSelector('#after:not([hidden])'); await p.waitForTimeout(1800);
    let l = await log(p); ok(starts.test(l[0]) && (rec ? l.length === 1 : l.length === 2 && /^end /.test(l[1])), t + ', right answer in a sentence: it is read once and to the end: ' + l.join(' | '));
    const r = await pop(p, '#exT .tw'); ok(r.above && r.inside, 'example: ' + r.text); if (SHOTS) await p.screenshot({ path: SHOTS + '/example-' + t + '.png' });
    await p.mouse.click(5, 5); ok(!(await p.locator('.wpop').count()), 'a tap elsewhere closes it');
    await p.waitForTimeout(6000); await log(p); await p.click('#exSay'); await p.waitForTimeout(200); await p.evaluate(() => document.querySelector('#listenAfter [data-speak]').click()); await p.waitForTimeout(300);
    l = await log(p); ok(l.length === 3 && starts.test(l[0]) && stops.test(l[1]) && l[2].startsWith('rec ' + (t === 'en' ? 'en-GB' : t) + '/'), 'example, then the word: the first voice stops, then the second starts: ' + l.join(' | '));
    await p.click('#exSay'); await p.click('#exSay'); await p.evaluate(() => document.querySelector('#listenAfter [data-speak]').click()); await p.waitForTimeout(400);
    l = await log(p); ok(!/OVERLAP/.test(l.join()) && l[l.length - 1].startsWith('rec ' + (t === 'en' ? 'en-GB' : t) + '/'), 'quick taps: only the last one is heard: ' + l.join(' | '));
    await p.waitForTimeout(3000); await p.click('#exSay'); await p.waitForTimeout(200); await log(p); await p.click('#btnNext'); await p.waitForTimeout(200); l = await log(p); ok(l.length === 1 && stops.test(l[0]), 'the next card starts in silence: ' + l.join(' | ')); await p.context().close();
  }
  {
    const p = await open('ru', 'en', 'see_cards', true); await p.evaluate(() => document.getElementById('btnLang').click()); await p.waitForSelector('#talkList .fold', { state: 'attached' }); await p.waitForTimeout(500); await log(p);
    await p.evaluate(() => { document.querySelector('#talkList .fold').click(); document.querySelector('#talkList .grid .tile').click(); document.querySelector('#mpList .on').click(); }); await p.waitForSelector('#chat .bub'); await p.waitForTimeout(500);
    let l = await log(p); ok(l.length === 1 && /^rec en-GB-ex\//.test(l[0]), 'conversation without a voice on the device: the line is played: ' + l.join(' | '));
    await p.waitForTimeout(3000); await p.click('#chat .bctl button:nth-child(2)'); await p.waitForTimeout(200); l = await log(p);
    ok(l.length === 1 && /^rec en-GB-ex\//.test(l[0]) && await p.evaluate(() => rate()) === 0.75, '   slowly: ' + l.join(' | '));
    await p.click('#backTalk'); await p.waitForTimeout(200); l = await log(p); ok(l.length === 1 && l[0] === 'stop', '   back to the menu: silence'); ok(!p.err.length, '   no errors ' + p.err.join('; ')); await p.context().close();
  }
  for (const right of [true, false]) {
    const p = await open('ru', 'en', 'hear_cards'); await p.waitForTimeout(600); await log(p);
    await p.evaluate((r) => document.querySelector(r ? '#opts .opt[data-right]' : '#opts .opt:not([data-right])').click(), right); await p.waitForSelector('#after:not([hidden])'); await p.waitForTimeout(900);
    const l = await log(p); ok(l.length === 1 && /^rec/.test(l[0]), 'listening card, ' + (right ? 'right' : 'wrong') + ' answer: the word is said once: ' + l.join(' | ')); await p.context().close();
  }
  {
    /* no voice on the device: English sentences sound anyway, in the other languages the word is played */
    for (const t of ['en', 'nl']) {
      const p = await open('uk', t, 'sentences', true), one = t === 'en' ? /^rec en-GB-ex\// : /^rec nl\//;
      await p.waitForSelector('#word.cloze .tw'); await p.waitForTimeout(300); await log(p);
      await p.evaluate(() => document.querySelector('#opts .opt[data-right]').click()); await p.waitForSelector('#after:not([hidden])'); await p.waitForTimeout(500);
      let l = await log(p); ok(l.length === 1 && one.test(l[0]), t + ', no voice on the device, right answer: ' + l.join(' | '));
      await p.waitForTimeout(6000); await log(p); await p.click('#exSay'); await p.waitForTimeout(300); l = await log(p); ok(l.length === 1 && one.test(l[0]), '   also for the example: ' + l.join(' | '));
      const note = await p.evaluate(() => { const n = document.getElementById('spkNote'); return n.hidden ? '' : n.textContent; });
      ok(t === 'en' ? !note : /⚙️/.test(note), '   message: ' + (note || 'none')); await p.context().close();
    }
  }
  await b.close(); srv.close(); console.log(bad ? bad + ' FAILED' : 'ALL OK'); process.exit(bad ? 1 : 0);
})();
