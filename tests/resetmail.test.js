/* "Forgot password?": the server answers "done" also for an address that has no account, so the app must not promise
   that an email was sent. It says: if there is an account, a message is coming; look in Spam; with Google no password is needed.
   Checked: the text after a "done" answer, in every language, on a narrow phone; an error still shows its own text.
   The cloud is a stand-in here: nothing is sent anywhere.
   Run: node tests/resetmail.test.js [site folder]   (SHOTS=<folder> saves screenshots) */
const { chromium } = require('playwright');
const fs = require('fs'), http = require('http'), path = require('path');
const SITE = path.resolve(process.argv[2] || path.join(__dirname, '..')), SHOTS = process.env.SHOTS, KEY = 'woordtrainer-v2';
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp' };
const NEW = 'If this email has an account, a message to reset the password is on its way. Check your Spam folder too. If you signed in with Google, you do not need a password.';
const OLD = 'We sent you an email to reset your password.';
let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log((c ? '  ok   ' : '  FAIL ') + m); };
process.on('unhandledRejection', (e) => { console.log(e.message); process.exit(1); });
(async () => {
  const page = fs.readFileSync(path.join(SITE, 'index.html'), 'utf8'); ok(page.includes(NEW) && !page.includes(OLD), 'the page has the new text and not the old promise');
  const srv = http.createServer((q, r) => fs.readFile(path.join(SITE, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')), (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPE[path.extname(q.url.split('?')[0])] || 'text/html' }); r.end(e ? '' : b); })).listen(0);
  const url = 'http://127.0.0.1:' + srv.address().port + '/', b = await chromium.launch();
  const open = async (native) => {
    const c = await b.newContext({ viewport: { width: 320, height: 640 }, serviceWorkers: 'block', reducedMotion: 'reduce', deviceScaleFactor: SHOTS ? 2 : 1 }), p = await c.newPage(); p.setDefaultTimeout(9000);
    p.err = []; p.on('pageerror', (e) => p.err.push(e.message)); await c.route((u) => u.hostname !== '127.0.0.1', (r) => r.abort());
    const target = native === 'en' ? 'nl' : 'en';
    await p.addInitScript(([k, s]) => {
      localStorage.setItem(k, s); window.__asked = [];
      window.WTFB = { redirectResult: function () {}, onUser: function () {}, reset: function (e) { window.__asked.push(e); return /^bad@/.test(e) ? Promise.reject({ code: 'auth/invalid-email' }) : Promise.resolve(); } };
    }, [KEY, JSON.stringify({ native, target, skin: 'night', play: 'see_cards', goal: 50, flags: { tour: 1, gpick: 1, stats: 0 }, placed: { [target]: 'skipped' }, prog: { [target]: { t: 0, st: {} } }, days: {} })]);
    await p.goto(url); await p.click('#btnStart'); await p.waitForSelector('#menu:not([hidden])'); await p.waitForTimeout(400); await p.click('#btnSet'); await p.click('#setAcct'); await p.click('#acctBtn'); await p.waitForSelector('#acctEmail'); return p;
  };
  for (const l of ['en', 'ru', 'uk', 'nl', 'de', 'fr', 'es', 'pt', 'it', 'pl', 'tr', 'zh', 'ar', 'hu']) {
    const t = l === 'en' ? null : JSON.parse(fs.readFileSync(path.join(SITE, 'i18n', l + '.json'), 'utf8')), want = t ? t[NEW] : NEW, p = await open(l);
    await p.fill('#acctEmail', 'nobody@example.invalid'); await p.click('#acctForgot'); await p.waitForSelector('#acctMsg:not([hidden])'); await p.waitForTimeout(300);
    const r = await p.evaluate(() => { const m = document.getElementById('acctMsg'), q = m.getBoundingClientRect(); return [m.textContent, q.left >= 0 && q.right <= innerWidth && document.documentElement.scrollWidth <= innerWidth, window.__asked.join()]; });
    ok(!!want && (l === 'en' || want !== NEW) && !(t && t[OLD]) && /Google/.test(want) && r[0] === want && r[1] && r[2] === 'nobody@example.invalid' && !p.err.length, l + ': ' + r[0].slice(0, 60) + '…' + (r[1] ? '' : ' DOES NOT FIT') + (p.err.length ? ' ' + p.err[0] : ''));
    if (SHOTS && (l === 'ru' || l === 'de' || l === 'ar')) { await p.locator('#acctMsg').scrollIntoViewIfNeeded(); await p.screenshot({ path: path.join(SHOTS, 'parol-' + l + '.png') }); }
    if (l === 'ru') { await p.fill('#acctEmail', 'bad@x'); await p.click('#acctForgot'); await p.waitForTimeout(300); ok(await p.textContent('#acctMsg') !== want, '   an error from the server still shows its own text: ' + await p.textContent('#acctMsg')); }
    await p.context().close();
  }
  await b.close(); srv.close(); console.log(bad ? bad + ' FAILED' : 'ALL OK'); process.exit(bad ? 1 : 0);
})();
