/* Promo codes: the field in Settings, the real Firebase code and tests/firestore.rules together.
   On the local emulators (auth 9099, firestore 8089):
     FB=<bundle from emu_bundle.py auth> firebase emulators:exec --only auth,firestore --project demo-wt "node tests/promo.test.js"
   (SHOTS=<folder> saves screenshots) */
const { chromium } = require('playwright');
const fs = require('fs'), http = require('http'), path = require('path');
const SITE = path.join(__dirname, '..'), SHOTS = process.env.SHOTS, FB = fs.readFileSync(process.env.FB, 'utf8'), DAY = 864e5, RUN = Date.now();
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.mp3': 'audio/mpeg' };
const DB = 'projects/demo-wt/databases/(default)/documents', HOST = 'http://127.0.0.1:8089/v1/';
let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log((c ? '  ok   ' : '  FAIL ') + m); };
process.on('unhandledRejection', (e) => { console.log(e.message); process.exit(1); });

/* ---------- plain requests, as any program could send them ---------- */
const enc = (d) => { const f = {}; Object.keys(d).forEach((k) => { const v = d[k]; f[k] = v instanceof Date ? { timestampValue: v.toISOString() } : typeof v === 'string' ? { stringValue: v } : { integerValue: String(v) }; }); return f; };
const send = (url, body, token) => fetch(url, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', Authorization: 'Bearer ' + token }, body: body && JSON.stringify(body) });
const at = (p) => DB + '/' + p;
const commit = async (token, ...writes) => (await send(HOST + DB + ':commit', { writes }, token)).status;
const put = (p, d) => ({ update: { name: at(p), fields: enc(d) } });
const mark = (uid, code) => ({ update: { name: at(`promoUse/${uid}/c/${code}`), fields: {} }, updateTransforms: [{ fieldPath: 't', setToServerValue: 'REQUEST_TIME' }] });
const used = (code, n) => ({ update: { name: at('promo/' + code), fields: enc({ used: n }) }, updateMask: { fieldPaths: ['used'] } });
const doc = async (p) => { const r = await send(HOST + at(p), null, 'owner'); return r.status === 200 ? (await r.json()).fields : null; };
const make = (code, d) => commit('owner', put('promo/' + code, d));
async function account(n) {
  const r = await (await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=x', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: `${n}${RUN}@example.com`, password: 'secret1', returnSecureToken: true }) })).json();
  return { uid: r.localId, token: r.idToken, email: r.email };
}

(async () => {
  const [a, b, c] = [await account('a'), await account('b'), await account('c')];
  console.log('Rules');
  await make('TWO', { days: 7, max: 2 }); await make('ONE', { days: 7 }); await make('TEXT', { days: '7', max: '1' }); await make('PAST', { days: 7, max: 9, end: new Date(Date.now() - 6e4) });
  const get = async (p, who) => (await send(HOST + at(p), null, who ? who.token : '')).status;
  ok(await get('promo/TWO', a) === 200 && await get('promo/NOPE', a) === 404, 'one code can be looked up by its name');
  ok((await fetch(HOST + at('promo/TWO'))).status === 403, 'not without an account');
  ok((await send(HOST + at('promo'), null, a.token)).status === 403, 'the list of codes is closed');
  ok(await commit(a.token, put('promo/MINE', { days: 999 })) === 403 && await commit(a.token, put('promo/TWO', { days: 999, max: 2 })) === 403 && await commit(a.token, { delete: at('promo/TWO') }) === 403, 'nobody can make, change or delete a code');
  ok(await commit(a.token, used('TWO', 1)) === 403 && await commit(a.token, mark(a.uid, 'TWO')) === 403, 'the count and the mark only together');
  ok(await commit(a.token, used('TWO', 2), mark(a.uid, 'TWO')) === 403 && await commit(a.token, used('TWO', 1), mark(b.uid, 'TWO')) === 403, 'only one step up, only for yourself');
  ok(await commit(a.token, used('TWO', 1), mark(a.uid, 'TWO')) === 200, 'first use');
  ok(await commit(a.token, used('TWO', 2), mark(a.uid, 'TWO')) === 403, 'second use by the same account: refused');
  ok(await commit(a.token, put('progress/' + a.uid, { s: '{}', t: 1, v: 2, n: 1, from: 0 })) === 200 && await commit(a.token, { delete: at(`promoUse/${a.uid}/c/TWO`) }) === 403, 'the mark cannot be removed while the account has progress');
  ok(await get(`promoUse/${a.uid}/c/TWO`, a) === 200 && await get(`promoUse/${a.uid}/c/TWO`, b) === 403, 'only the account itself sees its mark');
  ok(await commit(b.token, used('TWO', 2), mark(b.uid, 'TWO')) === 200 && await commit(c.token, used('TWO', 3), mark(c.uid, 'TWO')) === 403, 'not more accounts than max');
  ok(await commit(a.token, used('ONE', 1), mark(a.uid, 'ONE')) === 200 && await commit(b.token, used('ONE', 2), mark(b.uid, 'ONE')) === 403, 'without max: one account');
  ok(await commit(a.token, used('TEXT', 1), mark(a.uid, 'TEXT')) === 200 && await commit(b.token, used('TEXT', 2), mark(b.uid, 'TEXT')) === 403, 'numbers typed as text work the same');
  ok(await commit(a.token, used('PAST', 1), mark(a.uid, 'PAST')) === 403, 'after the end: refused');

  console.log('App');
  const srv = http.createServer((q, r) => fs.readFile(path.join(SITE, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')), (e, x) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPE[path.extname(q.url.split('?')[0])] || 'text/html' }); r.end(e ? '' : x); })).listen(0);
  const url = 'http://127.0.0.1:' + srv.address().port + '/', br = await chromium.launch(), KEY = 'woordtrainer-v2', day = new Date().toLocaleDateString('sv');
  const open = async (native, extra, opt) => {
    const x = await br.newContext(Object.assign({ viewport: { width: 375, height: 740 }, serviceWorkers: 'block', reducedMotion: 'reduce', deviceScaleFactor: 2 }, opt && opt.ctx)), p = await x.newPage(); p.setDefaultTimeout(9000);
    p.err = []; p.on('pageerror', (e) => p.err.push(e.message));
    await x.route((u) => u.hostname !== '127.0.0.1', (r) => r.abort()); await x.route(/\/fb\.js/, (r) => r.fulfill({ contentType: 'text/javascript', body: FB }));
    if (opt && opt.native) await p.addInitScript(() => { window.WTNATIVE = {}; });
    const st = Object.assign({ native, target: native === 'en' ? 'nl' : 'en', skin: 'ocean', play: 'see_cards', flags: { tour: 1, gpick: 1, stats: 0 }, placed: { nl: 'skipped', en: 'skipped' }, prog: {}, days: { [day]: { c: 200, ok: 200, l: 0, ms: 0, tk: 0 } } }, extra);
    await p.addInitScript(([k, s]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, s); }, [KEY, JSON.stringify(st)]);
    p.S = () => p.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY);
    p.days = async () => (((await p.S()).prem || {}).until - Date.now()) / DAY;
    p.settings = async () => { if (await p.isVisible('#btnStart')) await p.click('#btnStart'); await p.waitForTimeout(300); if (!await p.isVisible('#settings')) await p.click('#btnSet'); if (await p.isVisible('#setPromo') && !await p.isVisible('#promoBox')) await p.click('#setPromo'); };
    p.enter = async (code) => { await p.fill('#promoIn', code); await p.click('#promoGo'); await p.waitForFunction(() => !document.getElementById('promoGo').disabled); return p.innerText('#promoMsg'); };
    p.login = async (who, up) => {
      if (!await p.isVisible('#acctBox')) await p.click('#acctBtn');
      await p.fill('#acctEmail', who); await p.fill('#acctPass', 'secret1'); await p.click(up ? '#acctUp' : '#acctIn');
      await p.waitForFunction((k) => (JSON.parse(localStorage.getItem('wt-sync')) || {}).uid || !document.getElementById('ownAsk').hidden, KEY);
      if (await p.isVisible('#ownAsk')) { await p.click('#ownYes'); }
      await p.waitForFunction(() => (JSON.parse(localStorage.getItem('wt-sync')) || {}).uid); await p.waitForTimeout(900);
    };
    await p.goto(url); await p.settings(); return p;
  };
  const shot = async (p, n) => { if (SHOTS) { await p.locator('#setPromo').evaluate((e) => e.scrollIntoView({ block: 'center' })); await p.waitForTimeout(2600); await p.screenshot({ path: path.join(SHOTS, n + '.png') }); } };
  const limited = async (p) => { await p.click('#backSet'); if (!await p.isVisible('#menu')) await p.click('#limMenu'); await p.click('#lvlList .tile'); await p.click('#modePick .mpopt'); await p.waitForTimeout(500); return p.isVisible('#limit'); };
  await make('WEEK', { days: 7, max: 2 }); await make('FULL', { days: 7, max: 1, used: 1 }); await make('OFF', { days: 7, max: 5, end: new Date(Date.now() - 6e4) });

  let p = await open('ru');
  ok(await limited(p), '200 cards today: the limit screen'); await p.settings(); await shot(p, 'promo-empty');
  ok(/Сначала войди/.test(await p.enter('week')) && await p.isVisible('#acctBox'), 'without an account: asks to sign in and opens the sign-in');
  const me = `ui${RUN}@example.com`; await p.login(me, true); await p.settings();
  ok(/Такого кода нет/.test(await p.enter('nope')) && /Такого кода нет/.test(await p.enter('a/b')), 'unknown code');
  ok(/максимальное/.test(await p.enter('full')), 'used up'); ok(/истёк/.test(await p.enter('off')), 'expired');
  ok(!(await p.S()).prem || !(await p.S()).prem.until, 'none of these gives anything');
  let t = await p.enter(' we ek '), d = await p.days(); ok(/Код работает! Безлимит до \d/.test(t) && d > 6.99 && d < 7.01, 'WEEK typed in small letters: ' + t + ' (' + d.toFixed(2) + ' days)');
  ok(/Безлимит до/.test(await p.innerText('#promoV')), 'Settings shows until when'); await shot(p, 'promo-ok');
  ok((await doc('promo/WEEK')).used.integerValue === '1', 'the use is counted');
  t = await p.enter('WEEK'); ok(/уже использовал/.test(t) && Math.abs(await p.days() - d) < 0.01, 'again: ' + t);
  ok(!await limited(p) && await p.isVisible('#study'), 'cards open after 200'); await p.waitForTimeout(4600);
  ok(!p.err.length, 'no errors ' + p.err);

  const q = await open('ru'); await q.login(me); await q.waitForTimeout(600); ok(Math.abs(await q.days() - 7) < 0.02, 'a second phone with the same account gets it too'); await q.context().close();

  await p.click('#btnSet'); await p.click('#wipeBtn'); await p.click('#wipeYes'); await p.waitForTimeout(3000);
  await p.evaluate((k) => { const s = JSON.parse(localStorage.getItem(k)); Object.assign(s, { native: 'ru', target: 'en', skin: 'ocean', flags: { tour: 1, gpick: 1, stats: 0 }, placed: { en: 'skipped' } }); localStorage.setItem(k, JSON.stringify(s)); }, KEY);
  await p.goto(url); await p.settings(); await p.waitForTimeout(1500);
  ok(!(await p.days() > 0), 'Start from scratch clears it'); await p.enter('week'); d = await p.days(); ok(d > 6.9 && d < 7, 'the code brings back the rest of the same 7 days, not new ones: ' + d.toFixed(4));
  ok((await doc('promo/WEEK')).used.integerValue === '1', 'and is not counted twice');
  const uid = await p.evaluate(() => JSON.parse(localStorage.getItem('wt-sync')).uid);
  await p.click('#delBtn'); await p.click('#delYes'); await p.waitForTimeout(3000); ok(!await doc(`promoUse/${uid}/c/WEEK`) && !await doc('progress/' + uid), 'deleting the account removes the mark'); await p.context().close();

  p = await open('en', { prem: { until: Date.now() + 90 * DAY, ref: 1 } }); await p.login(`ref${RUN}@example.com`, true); await p.settings();
  t = await p.enter('week'); d = await p.days(); ok(d > 96.9 && d < 97.1 && (await p.S()).prem.ref === 1, 'added to the 3 months for invites: ' + t); await p.context().close();
  p = await open('en'); await p.login(`last${RUN}@example.com`, true); await p.settings(); ok(/used up/.test(await p.enter('week')), 'the third account: used up (max 2)');
  await p.context().setOffline(true); ok(/internet/.test(await p.enter('one')), 'no internet: says so'); await p.context().close();

  /* two phones of different accounts at the same moment, one use left */
  await make('RACE', { days: 7, max: 1 }); const two = await Promise.all(['r1', 'r2'].map(async (n) => { const x = await open('en'); await x.login(n + RUN + '@example.com', true); await x.settings(); return x; }));
  const said = await Promise.all(two.map((x) => x.enter('race'))); ok(said.filter((x) => /works/.test(x)).length === 1 && said.filter((x) => /used up/.test(x)).length === 1, 'at the same moment, one use left: ' + said.join(' | ')); for (const x of two) await x.context().close();

  p = await open('en', {}, { native: true, ctx: { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)' } }); ok(!await p.isVisible('#setPromo'), 'not in the iPhone app'); await p.context().close();
  p = await open('en', {}, { native: true, ctx: { userAgent: 'Mozilla/5.0 (Linux; Android 15)' } }); ok(await p.isVisible('#setPromo'), 'in the Android app'); await p.context().close();

  for (const l of ['uk', 'de', 'nl', 'es', 'fr', 'it', 'pt', 'pl', 'tr', 'hu', 'zh', 'ar']) {
    p = await open(l); await p.enter('x'); const s = await p.evaluate(() => [document.getElementById('setPromo').innerText, document.getElementById('promoIn').placeholder, document.getElementById('promoGo').innerText, document.getElementById('promoMsg').innerText]);
    const wide = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), dict = JSON.parse(fs.readFileSync(path.join(SITE, 'i18n', l + '.json')));
    ok(!wide && !p.err.length && s[1] === dict['Enter the code'] && s[2] === dict.Apply && s[3] === dict['Sign in first: a code works once for each account.'] && s[0].includes(dict['Unlimited cards for some time']), l + ': ' + s.join(' | ').replace(/\n+/g, ' | ')); if (l === 'ar') await shot(p, 'promo-ar'); await p.context().close();
  }
  await br.close(); srv.close(); console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
})();
