/* The pop-up over a tapped word shows a noun with its article, so that the gender is learned too: "Kuchen (der Kuchen) = cake".
   For every language with articles and every word of its list: a noun gets its article, the text in brackets is always a real
   entry of the word list, never the tapped word again, never two articles, never empty.
   The page keeps tapWord to itself, so this test serves the page with one extra line that hands it out.
   Run: node tests/popgender.test.js [site folder] */
const { chromium } = require('playwright');
const fs = require('fs'), http = require('http'), path = require('path');
const SITE = path.resolve(process.argv[2] || path.join(__dirname, '..')), KEY = 'woordtrainer-v2';
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp' };
const ARTS = { nl: ['de', 'het'], de: ['der', 'die', 'das'], fr: ['le', 'la'], es: ['el', 'la'], pt: ['o', 'a'], it: ['il', 'lo', 'la'] };
const HOOK = 'function tapWord(sp, text, trText) {';
let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log((c ? '  ok   ' : '  FAIL ') + m); };
process.on('unhandledRejection', (e) => { console.log(e.message); process.exit(1); });
const noNote = (t) => String(t).replace(/\s*\([^)]*\)/g, '').trim() || String(t);
(async () => {
  const html = fs.readFileSync(path.join(SITE, 'index.html'), 'utf8'); ok(html.split(HOOK).length === 2, 'the page has tapWord');
  const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html');
    if (u === '/index.html') { r.writeHead(200, { 'content-type': 'text/html' }); r.end(html.replace(HOOK, 'window.__tap = tapWord; ' + HOOK)); return; }
    fs.readFile(path.join(SITE, u), (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPE[path.extname(u)] || 'text/html' }); r.end(e ? '' : b); }); }).listen(0);
  const url = 'http://127.0.0.1:' + srv.address().port + '/', b = await chromium.launch();
  for (const lang of Object.keys(ARTS)) {
    const rows = JSON.parse(fs.readFileSync(path.join(SITE, 'data', lang + '.json'), 'utf8')), arts = ARTS[lang];
    const heads = new Set(), nouns = {}, plain = new Set(), other = new Set();
    rows.forEach((r) => { heads.add(r[0]); heads.add(noNote(r[0])); const p = noNote(r[0]).split(' ');
      if (p.length === 2 && arts.indexOf(p[0]) >= 0 && !(lang === 'de' && p[1][0] === p[1][0].toLowerCase())) (nouns[p[1]] = nouns[p[1]] || []).push(noNote(r[0]));
      else if (p.length === 1) plain.add(p[0]); else if (p.length === 2) other.add(p[1].toLowerCase()); }); /* "os média" (plural) stands before "a média" */
    const lowPlain = new Set([...plain].map((x) => x.toLowerCase()).concat([...other])), tokens = Object.keys(nouns).concat([...plain].filter((x) => !nouns[x]));
    const c = await b.newContext({ viewport: { width: 375, height: 740 }, serviceWorkers: 'block', reducedMotion: 'reduce' }), p = await c.newPage(); p.setDefaultTimeout(9000);
    const err = []; p.on('pageerror', (e) => err.push(e.message)); await c.route((u) => u.hostname !== '127.0.0.1', (r) => r.abort());
    await p.addInitScript(([k, s]) => { localStorage.setItem(k, s);
      try { Object.defineProperty(window, 'speechSynthesis', { value: undefined }); } catch (e) {}
      window.Audio = function () { this.paused = true; this.play = function () { return Promise.resolve(); }; this.pause = function () {}; };
    }, [KEY, JSON.stringify({ native: 'uk', target: lang, skin: 'sunset', lvl: 'all', tp: 'all', play: 'see_cards', dir: 'tn', sfx: false, goal: 50, flags: { tour: 1, gpick: 1, stats: 0 }, placed: { [lang]: 'skipped' }, prog: { [lang]: { t: 0, st: {} } }, days: {} })]);
    await p.goto(url); await p.evaluate(() => document.querySelector('.start').click()); await p.waitForSelector('#lvlList .tile');
    await p.evaluate(() => { document.querySelectorAll('#lvlList .tile')[1].click(); document.querySelector('#mpList .on').click(); }); await p.waitForSelector('#opts .opt');
    const texts = await p.evaluate((list) => list.map((t) => { const sp = document.createElement('span'); document.body.appendChild(sp); window.__tap(sp, t); sp.click(); const pop = document.querySelector('.wpop'), x = pop ? pop.textContent : ''; sp.remove(); return x; }), tokens);
    let shown = 0, clash = 0; const wrong = [];
    tokens.forEach((t, i) => {
      const x = texts[i]; if (x.indexOf(t) !== 0) { wrong.push(t + ' → ' + x); return; }
      const rest = x.slice(t.length), end = rest.indexOf(') = '), inb = rest.indexOf(' (') === 0 ? (end < 0 ? null : rest.slice(2, end)) : undefined;
      if (inb !== undefined && (!inb || !heads.has(inb) || inb.toLowerCase() === t.toLowerCase() || new RegExp('^(' + arts.join('|') + ') (' + arts.join('|') + ') ', 'i').test(inb))) { wrong.push(x); return; }
      if (!nouns[t]) return;
      if (inb !== undefined && nouns[t].indexOf(inb) >= 0) shown++;
      else if (lowPlain.has(t.toLowerCase())) clash++; /* "der Morgen" and "morgen": the pop-up may mean the other word */
      else wrong.push(x);
    });
    ok(!wrong.length && !err.length && shown > 100, lang + ': ' + tokens.length + ' words tapped, ' + shown + ' of ' + Object.keys(nouns).length + ' nouns with their article, ' + clash + ' share their spelling with another word' + (wrong.length ? '; wrong ' + wrong.length + ': ' + wrong.slice(0, 8).join(' | ') : '') + (err.length ? '; errors ' + err.slice(0, 2).join('; ') : ''));
    const one = Object.keys(nouns)[0]; console.log('         ' + texts[tokens.indexOf(one)]);
    await c.close();
  }
  await b.close(); srv.close(); console.log(bad ? bad + ' FAILED' : 'ALL OK'); process.exit(bad ? 1 : 0);
})();
