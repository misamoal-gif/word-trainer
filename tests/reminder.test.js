/* Reminder on the site: a notification where the browser allows it (installed site, Chrome), otherwise the calendar file.
   The browser's own "wake up" is imitated, because a real one comes at a time that the browser picks.
   Run: node tests/reminder.test.js [site folder] */
const { chromium } = require('playwright');
const fs = require('fs'), http = require('http'), path = require('path');
const SITE = path.resolve(process.argv[2] || path.join(__dirname, '..')), SHOTS = process.env.SHOTS;
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.webmanifest': 'application/json' };
let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log((c ? '  ok   ' : '  FAIL ') + m); };
process.on('unhandledRejection', (e) => { console.log(e.message); process.exit(1); });
(async () => {
  const srv = http.createServer((q, r) => fs.readFile(path.join(SITE, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')), (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPE[path.extname(q.url.split('?')[0])] || 'text/html' }); r.end(e ? '' : b); })).listen(0);
  const url = 'http://localhost:' + srv.address().port + '/', b = await chromium.launch({ channel: 'chromium' });
  const day = 864e5, st = { a: { s: 'learn', lv: 0, due: 5 }, b: { s: 'learn', lv: 3, at: Date.now() - 1000 }, c: { s: 'learn', lv: 4, at: Date.now() + 9 * day }, d: { s: 'done' } };
  const open = async (native, installed, days, ua) => {
    const c = await b.newContext({ viewport: { width: 375, height: 740 }, reducedMotion: 'reduce', deviceScaleFactor: 2, userAgent: ua }), p = await c.newPage(); p.setDefaultTimeout(8000);
    if (installed) await c.grantPermissions(['notifications'], { origin: url });
    p.err = []; p.on('pageerror', (e) => p.err.push(e.message));
    /* a test browser cannot install a site: say that it is installed, and note what the page registers */
    await p.addInitScript(([s, installed]) => {
      if (!localStorage.getItem('test')) { localStorage.setItem('test', 1); localStorage.setItem('woordtrainer-v2', s); }
      const q = navigator.permissions.query.bind(navigator.permissions);
      navigator.permissions.query = (d) => (d.name === 'periodic-background-sync' ? Promise.resolve({ state: installed ? 'granted' : 'denied' }) : q(d));
      window.reg = []; PeriodicSyncManager.prototype.register = async (t, o) => { window.reg.push([t, o.minInterval]); }; PeriodicSyncManager.prototype.unregister = async (t) => { window.reg.push(['-' + t]); };
    }, [JSON.stringify({ native, target: 'en', skin: 'sunset', lvl: 'all', tp: 'all', play: 'see_cards', dir: 'tn', goal: 50, flags: { tour: 1, gpick: 1, stats: 0 }, placed: { en: 'skipped' }, prog: { en: { t: 9, st } }, days: days || {} }), installed]);
    await p.goto(url); await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForTimeout(600);
    await p.evaluate(() => document.querySelector('.start').click()); await p.waitForSelector('#lvlList .tile'); await p.click('#btnSet'); await p.click('#setDay'); await p.click('#setRem'); return p;
  };
  const today = (() => { const d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); })();
  const wake = async (p, hour, visible) => {
    const w = p.context().serviceWorkers()[0];
    return w.evaluate(async ([hour, visible]) => {
      const D = Date, all = self.clients.matchAll; self.Date = class extends D { getHours() { return hour; } }; self.clients.matchAll = async () => (visible ? [{ visibilityState: 'visible' }] : []);
      const e = new ExtendableEvent('periodicsync'); e.tag = 'words'; const jobs = []; e.waitUntil = (x) => jobs.push(x);
      self.dispatchEvent(e); await Promise.all(jobs); self.Date = D; self.clients.matchAll = all;
      return (await self.registration.getNotifications()).map((n) => [n.title, n.body]);
    }, [hour, visible]);
  };
  const leave = async (p) => { await p.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); delete document.hidden; }); await p.waitForTimeout(300); };
  {
    const p = await open('ru', true); ok(await p.isVisible('#remOn') && await p.isVisible('#remGo'), 'installed site: notifications and calendar are both offered: ' + await p.textContent('#remOn'));
    if (SHOTS) await p.screenshot({ path: SHOTS + '/site-off.png' });
    ok((await wake(p, 19)).length === 0, 'switched off: nothing is shown');
    await p.click('#remOn'); await p.waitForSelector('#remOff:visible');
    ok(JSON.stringify(await p.evaluate(() => window.reg)) === '[["words",43200000]]' && await p.textContent('#setRemV') === 'Вкл', 'switched on');
    if (SHOTS) await p.screenshot({ path: SHOTS + '/site-on.png' });
    ok((await wake(p, 3)).length === 0, 'nothing at night'); ok((await wake(p, 19, true)).length === 0, 'nothing while the app is on the screen');
    const n = await wake(p, 19); ok(n.length === 1 && n[0][0] === 'Пора учить слова 🔥' && n[0][1] === 'Слов на повторение: 2', 'evening: ' + JSON.stringify(n));
    await p.context().serviceWorkers()[0].evaluate(async () => { for (const x of await self.registration.getNotifications()) x.close(); });
    ok((await wake(p, 20)).length === 0, 'only once a day');
    await p.reload(); await p.waitForTimeout(500); ok(await p.evaluate(() => document.querySelector('#remOn').hidden && !document.querySelector('#remOff').hidden), 'still on after a restart');
    await p.evaluate(() => document.querySelector('#remOff').click()); await p.waitForTimeout(300);
    ok(await p.evaluate(async () => window.reg.at(-1)[0] === '-words' && !(await caches.has('wt-reminder'))), 'switched off again'); ok(!p.err.length, 'no errors ' + p.err.join('; ')); await p.context().close();
  }
  {
    const p = await open('uk', true, { [today]: { c: 50, ok: 50, l: 0, ms: 0, tk: 0, g: 1 } }); await p.click('#remOn'); await p.waitForSelector('#remOff:visible'); await leave(p);
    ok((await wake(p, 19)).length === 0, 'daily goal already reached: no reminder today'); await p.context().close();
  }
  {
    const p = await open('ru', false, {}, 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36');
    ok(!(await p.isVisible('#remOn')) && await p.isVisible('#remGo') && await p.isVisible('#remMsg'), 'not installed, Android: calendar and a hint: ' + await p.textContent('#remMsg'));
    const [d] = await Promise.all([p.waitForEvent('download'), p.click('#remGo')]); ok(/RRULE:FREQ=DAILY/.test(fs.readFileSync(await d.path(), 'utf8')), 'calendar file as before'); await p.context().close();
  }
  for (const f of fs.readdirSync(path.join(SITE, 'i18n'))) {
    const d = JSON.parse(fs.readFileSync(path.join(SITE, 'i18n', f), 'utf8')), src = fs.readFileSync(path.join(SITE, 'index.html'), 'utf8');
    const miss = ['Words to review: {0}', 'Turn on notifications', 'Turn off notifications', 'Time for your words 🔥', '5 minutes are enough to keep your streak.', 'Once a day the browser shows how many words are waiting. The browser picks the time; for an exact time use the calendar.', 'Notifications are blocked. Allow them for this site in the browser settings.', 'To get notifications, add this site to the home screen in the browser menu and open it from there.', 'Something went wrong. Try again.', 'Off', 'On'].filter((k) => !d[k] || !src.includes(k.replace(' {0}', '')));
    if (miss.length) ok(false, f + ' has no: ' + miss.join(' | '));
  }
  console.log(bad ? bad + ' FAILED' : 'all passed'); await b.close(); srv.close(); process.exit(bad ? 1 : 0);
})();
