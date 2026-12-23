/* Point 3: every version of the app before v59, taken from the git history with its own files, against tests/firestore.rules.
     firebase emulators:exec --only auth,firestore --project demo-wt "node tests/old-versions.test.js"
   Runs only on the local emulators (auth 9099, firestore 8089): the versions have the live project's address inside, so every
   request to it is caught in the browser and sent to the emulator, and everything else that leaves this computer is blocked.
   Needs the playwright package and a clone with full history. */
const { chromium } = require('playwright'), { execFileSync } = require('child_process'), http = require('http'), path = require('path');
const REPO = path.join(__dirname, '..'), git = (...a) => execFileSync('git', a, { cwd: REPO, maxBuffer: 1e8, stdio: ['ignore', 'pipe', 'ignore'] });
const EMU = { 'firestore.googleapis.com': 'http://127.0.0.1:8089', 'identitytoolkit.googleapis.com': 'http://127.0.0.1:9099/identitytoolkit.googleapis.com', 'securetoken.googleapis.com': 'http://127.0.0.1:9099/securetoken.googleapis.com' };
const DB = 'http://127.0.0.1:8089/v1/projects/demo-wt/databases/(default)/documents/', OWN = { Authorization: 'Bearer owner', 'content-type': 'application/json' };
const KEY = 'woordtrainer-v2', T = Date.now() - 3600e3, wait = (ms) => new Promise((r) => setTimeout(r, ms));
const words = (n) => { const o = {}; for (let i = 0; i < n; i++) o['a' + i] = { s: 'done' }; return o; };
const state = (n) => ({ native: 'ru', target: 'nl', skin: 'sunset', play: 'see_cards', flags: { tour: 1, gpick: 1, stats: 0 }, placed: { nl: 'skipped' }, prog: { nl: { t: 5, st: words(n) } }, days: {} });
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: ${JSON.stringify(a).slice(0, 200)}, expected ${JSON.stringify(b).slice(0, 200)}`); };
const seed = async (p, f) => { const r = await fetch(DB + p, { method: 'PATCH', headers: OWN, body: JSON.stringify({ fields: f }) }); if (!r.ok) throw new Error(await r.text()); };
const read = async (p) => { const r = await fetch(DB + p, { headers: OWN }); return r.status === 404 ? null : (await r.json()).fields; };
const old = { s: { stringValue: JSON.stringify(state(5)) }, t: { integerValue: String(T) }, v: { integerValue: '1' } };
const now = { s: { stringValue: JSON.stringify(state(6)) }, t: { integerValue: String(T + 9) }, v: { integerValue: '2' }, n: { integerValue: '4' }, from: { integerValue: String(T) } };

async function check(browser, c) {
  const srv = http.createServer((q, a) => {
    let u = decodeURIComponent(q.url.split('?')[0]).slice(1) || 'index.html'; let b; try { b = git('show', `${c}:${u}`); } catch (e) { a.writeHead(404); return a.end(); }
    a.writeHead(200, { 'content-type': { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json' }[path.extname(u)] || 'text/plain' }); a.end(b);
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const url = `http://127.0.0.1:${srv.address().port}/`;
  const email = `v${c}${Date.now()}@example.com`, r = await fetch(EMU['identitytoolkit.googleapis.com'] + '/v1/accounts:signUp?key=x', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'secret1' }) }), uid = (await r.json()).localId;
  await seed('users/' + uid, old); await seed('progress/' + uid, now);
  const ctx = await browser.newContext({ serviceWorkers: 'block' }), p = await ctx.newPage(), seen = { read: [], write: [] }, CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  try {
    await ctx.route(/.*/, async (route) => {
      const q = route.request(), h = new URL(q.url()); if (h.hostname === '127.0.0.1') return route.continue(); if (!EMU[h.hostname]) return route.abort();
      if (q.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
      const swap = (s) => s.split('word-trainer-f1cde').join('demo-wt'), body = swap(q.postData() || ''), hd = q.headers(), send = { 'content-type': hd['content-type'] || 'application/json' }; if (hd.authorization) send.authorization = hd.authorization;
      const x = await fetch(EMU[h.hostname] + swap(h.pathname + h.search), { method: q.method(), headers: send, body: body || undefined }), text = await x.text();
      if (h.hostname === 'firestore.googleapis.com' && /documents\/(users|progress)\//.test(body)) seen[/:batchGet/.test(h.pathname) ? 'read' : 'write'].push(x.status);
      return route.fulfill({ status: x.status, headers: Object.assign({ 'content-type': 'application/json' }, CORS), body: text.split('demo-wt').join('word-trainer-f1cde') });
    });
    const phone = () => p.evaluate((k) => Object.keys(JSON.parse(localStorage.getItem(k)).prog.nl.st).length, KEY), put = (o) => p.evaluate((o) => { for (const k in o) localStorage.setItem(k, JSON.stringify(o[k])); }, o);
    await p.goto(url + 'README.md'); await put({ [KEY]: state(9) }); await p.goto(url); await wait(500);
    /* sign in with the version's own code, then make it a phone that has long been signed in and holds the full progress */
    await p.evaluate(() => document.getElementById('acctBtn').click()); for (let i = 0; i < 50 && !await p.evaluate(() => !!window.WTFB); i++) await wait(100);
    await p.evaluate((m) => window.WTFB.signIn(m, 'secret1').then(() => 0), email); await wait(500); await p.goto(url + 'README.md'); await put({ [KEY]: state(9), 'wt-sync': { uid, own: uid, mt: T - 5000, st: T - 5000 } });
    await p.goto(url); await wait(1800); eq(await phone(), 9, 'words on the phone after opening'); if (!seen.read.length) throw new Error('the version did not try to read');
    await p.goto(url + 'README.md'); await put({ 'wt-sync': { uid, own: uid, mt: Date.now(), st: T } }); await p.goto(url); await wait(1800); eq(await phone(), 9, 'words on the phone with unsent answers');
    /* everything this version can send about progress */
    const said = await p.evaluate(async ([uid, d]) => {
      const f = window.WTFB, o = {}, t = async (k, x) => { try { await x(); o[k] = 'done'; } catch (e) { o[k] = e.code; } };
      await t('load', () => f.load(uid)); await t('put', () => f.put(uid, d)); if (f.sync) { await t('sync', () => f.sync(uid, () => Object.assign({ n: 1 }, d))); }
      if (f.wipe) await f.wipe(uid, null, []); return o;
    }, [uid, { s: '{}', t: Date.now(), v: 1 }]);
    Object.keys(said).forEach((k) => eq(said[k], 'permission-denied', k)); if (!seen.write.length) throw new Error('the version did not try to save');
    eq([...new Set(seen.read.concat(seen.write))], [403], 'answers to all requests about progress'); eq(await read('users/' + uid), old, 'old copy'); eq(await read('progress/' + uid), now, 'new copy'); eq(await phone(), 9, 'words on the phone at the end');
    return `${seen.read.length} reads and ${seen.write.length} saves refused`;
  } finally { await ctx.close(); srv.close(); }
}
(async () => {
  const has = (c, f) => { try { return git('show', `${c}:${f}`).toString(); } catch (e) { return ''; } }, all = git('log', '--reverse', '--format=%h', 'HEAD').toString().trim().split('\n');
  const before = all.filter((c) => !/WTFB\.save\(/.test(has(c, 'index.html'))), plain = before.filter((c) => !has(c, 'fb.js')), list = before.filter((c) => has(c, 'fb.js')); let bad = 0, i = 0;
  const leak = plain.filter((c) => /firestore|WTFB/.test(has(c, 'index.html'))); if (leak.length) { bad++; console.log('FAIL versions without fb.js that mention Firebase', leak); } else console.log(`ok   ${plain.length} versions before accounts existed: no Firebase code at all`);
  const browser = await chromium.launch(), run = async () => { while (i < list.length) { const c = list[i++], v = (/woordtrainer-(v\d+)/.exec(has(c, 'sw.js')) || [])[1]; try { console.log('ok  ', c, v, await check(browser, c)); } catch (e) { bad++; console.log('FAIL', c, v, '\n       ', e.message.slice(0, 300)); } } };
  await Promise.all([run(), run(), run(), run()]); await browser.close(); console.log(`${before.length} versions, ${bad} failed`); process.exit(bad ? 1 : 0);
})();
