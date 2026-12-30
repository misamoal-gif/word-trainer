/* Access rules for the progress copies: tests/firestore.rules, checked with plain requests, as any program could send them.
   On the local emulators (auth 9099, firestore 8089):
     firebase emulators:exec --only auth,firestore --project demo-wt "node tests/rules.test.js"
   On a separate Firebase project made for testing (never the live one), in two steps, like the real release:
     PROJECT=<id> API_KEY=<web api key> node tests/rules.test.js seed     while the project has the rules used before v59
     PROJECT=<id> API_KEY=<web api key> node tests/rules.test.js check    after tests/firestore.rules has been published there
   seed keeps the test accounts in the file rules-test-accounts.json in the current folder. */
const fs = require('fs');
const P = process.env.PROJECT || 'demo-wt', LIVE = !!process.env.PROJECT, STEP = process.argv[2] || '', FILE = 'rules-test-accounts.json';
if (/f1cde/.test(P)) throw new Error('This is the live project of the app. Use a separate test project.');
const HOST = LIVE ? 'https://firestore.googleapis.com' : 'http://127.0.0.1:8089', AUTH = (LIVE ? 'https://' : 'http://127.0.0.1:9099/') + 'identitytoolkit.googleapis.com/v1/';
const ROOT = `projects/${P}/databases/(default)/documents`, T = Date.now() - 3600e3;
const post = async (url, body, token) => { const r = await fetch(url, { method: 'POST', headers: Object.assign({ 'content-type': 'application/json' }, token && { Authorization: 'Bearer ' + token }), body: JSON.stringify(body) }); return { code: r.status, body: await r.json() }; };
const at = (path) => `${ROOT}/${path}`, db = (what, body, who) => post(`${HOST}/v1/${ROOT}:${what}`, body, who && who.token);
const enc = (d) => { const f = {}; Object.keys(d).forEach((k) => { f[k] = typeof d[k] === 'string' ? { stringValue: d[k] } : { integerValue: String(d[k]) }; }); return f; };
/* the requests that the Firebase code in the app makes */
const get = (who, path) => db('batchGet', { documents: [at(path)] }, who);
const put = (path, d) => ({ update: { name: at(path), fields: enc(d) } }), del = (path) => ({ delete: at(path) });
const commit = (who, ...writes) => db('commit', { writes }, who);
const byId = (op, value) => ({ fieldFilter: { field: { fieldPath: '__name__' }, op, value } }), ref = (u) => ({ referenceValue: at('users/' + u) });
const find = (who, where, limit, extra) => db('runQuery', { structuredQuery: Object.assign({ from: [{ collectionId: 'users' }] }, where && { where }, limit && { limit }, extra) }, who);
const ids = (r) => (Array.isArray(r.body) ? r.body : []).filter((x) => x.document).map((x) => x.document.name.split('/').pop());

let ok = 0, bad = 0;
const test = async (name, f) => { try { await f(); ok++; console.log('ok  ', name); } catch (e) { bad++; console.log('FAIL', name, '\n       ', e.message.slice(0, 300)); } };
const yes = async (r) => { r = await r; if (r.code !== 200) throw new Error('refused: ' + JSON.stringify(r.body)); return r; };
const no = async (r) => { r = await r; if (r.code !== 403) throw new Error('expected a refusal (403), got ' + r.code + ': ' + JSON.stringify(r.body)); };
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: ${JSON.stringify(a)}, expected ${JSON.stringify(b)}`); };

async function account(name) {
  const r = await post(`${AUTH}accounts:signUp?key=${process.env.API_KEY || 'x'}`, { email: `${name}${Date.now()}@example.com`, password: 'secret1', returnSecureToken: true });
  if (r.code !== 200) throw new Error('sign-up: ' + JSON.stringify(r.body)); return { uid: r.body.localId, token: r.body.idToken, email: r.body.email };
}
const old = (n) => ({ s: JSON.stringify({ prog: { nl: { t: 9, st: { ['w' + n]: { s: 'done' } } } } }), t: T + n, v: 1 }), now = (n, from, x) => Object.assign({ s: '{}', t: Date.now(), v: 2, n, from }, x);
async function accounts() {
  if (LIVE && STEP === 'check') {
    const a = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    for (const k of Object.keys(a)) { const r = await post(`${AUTH}accounts:signInWithPassword?key=${process.env.API_KEY}`, { email: a[k].email, password: 'secret1', returnSecureToken: true }); a[k].token = r.body.idToken; } return a;
  }
  const a = {}; for (const n of ['anna', 'bob', 'carl', 'dora', 'new1']) a[n] = await account(n);
  for (const [i, n] of ['anna', 'bob', 'carl', 'dora'].entries()) { a[n].t = T + i; await yes(LIVE ? commit(a[n], put('users/' + a[n].uid, old(i))) : commit({ token: 'owner' }, put('users/' + a[n].uid, old(i)))); }
  if (LIVE) { fs.writeFileSync(FILE, JSON.stringify(a)); console.log('Accounts and old copies are ready. Now publish tests/firestore.rules in this project and run "check".'); process.exit(0); }
  return a;
}

(async () => {
  const { anna, bob, carl, dora, new1 } = await accounts(), A = 'users/' + anna.uid, B = 'users/' + bob.uid, PA = 'progress/' + anna.uid;

  console.log('\nPoint 1: the query is limited to the own document id, not only by limit(1)');
  await test('own document id and limit 1: exactly the own copy', async () => eq(ids(await yes(find(anna, byId('EQUAL', ref(anna.uid)), 1))), [anna.uid], 'documents'));
  await test('limit 1 without the document id: refused', () => no(find(anna, null, 1)));
  await test('limit 1 with an ordinary field instead of the document id: refused', () => no(find(anna, { fieldFilter: { field: { fieldPath: 't' }, op: 'EQUAL', value: { integerValue: String(anna.t) } } }, 1)));
  await test('own document id without a limit: refused', () => no(find(anna, byId('EQUAL', ref(anna.uid)))));
  await test('own document id with limit 2: refused', () => no(find(anna, byId('EQUAL', ref(anna.uid)), 2)));

  console.log('\nPoint 2: only the own old copy can be read');
  await test('document id of somebody else: refused', () => no(find(anna, byId('EQUAL', ref(bob.uid)), 1)));
  await test('list of ids, own and somebody else\'s: refused', () => no(find(anna, byId('IN', { arrayValue: { values: [ref(anna.uid), ref(bob.uid)] } }), 1)));
  await test('range that starts at the own id: refused', () => no(find(anna, byId('GREATER_THAN_OR_EQUAL', ref(anna.uid)), 1)));
  await test('range that ends at the own id: refused', () => no(find(anna, byId('LESS_THAN_OR_EQUAL', ref(anna.uid)), 1)));
  await test('own id in the query, but not signed in: refused', () => no(find(null, byId('EQUAL', ref(anna.uid)), 1)));
  await test('all collections named users at once: refused', () => no(find(anna, null, 1, { from: [{ collectionId: 'users', allDescendants: true }] })));
  await test('counting documents: refused', () => no(db('runAggregationQuery', { structuredAggregationQuery: { structuredQuery: { from: [{ collectionId: 'users' }], limit: 1 }, aggregations: [{ alias: 'c', count: {} }] } }, anna)));
  await test('no old copy: an empty answer, not an error', async () => eq(ids(await yes(find(new1, byId('EQUAL', ref(new1.uid)), 1))), [], 'documents'));

  console.log('\nPoint 3: requests of the versions before v59 (the versions themselves: old-versions.test.js)');
  await test('read by address (v35-v58): refused, own and somebody else\'s', async () => { await no(get(anna, A)); await no(get(anna, B)); await no(get(null, A)); });
  await test('save (v35-v55): refused', async () => { await no(commit(anna, put(A, old(9)))); await no(commit(new1, put('users/' + new1.uid, old(9)))); });
  await test('save with a counter (v56-v58): refused', () => no(commit(anna, put(A, Object.assign(old(9), { n: 1 })))));
  await test('delete (account deletion in v45-v58): refused', () => no(commit(anna, del(A))));

  console.log('\nThe new place, progress/{uid}');
  await test('first save that says there is no old copy: refused', () => no(commit(anna, put(PA, now(1, 0)))));
  await test('first save that names another time: refused', () => no(commit(anna, put(PA, now(1, anna.t - 1)))));
  await test('first save that starts at another number: refused', () => no(commit(anna, put(PA, now(2, anna.t)))));
  await test('first save after reading the old copy', () => yes(commit(anna, put(PA, now(1, anna.t)))));
  await test('first save of a new account', () => yes(commit(new1, put('progress/' + new1.uid, now(1, 0)))));
  await test('next save', () => yes(commit(anna, put(PA, now(2, anna.t)))));
  await test('outdated, repeated and skipped numbers: refused', async () => { for (const n of [1, 2, 4]) await no(commit(anna, put(PA, now(n, anna.t)))); });
  await test('another format, no number, extra fields: refused', async () => { await no(commit(anna, put(PA, now(3, anna.t, { v: 1 })))); await no(commit(anna, put(PA, old(1)))); await no(commit(anna, put(PA, now(3, anna.t, { x: 1 })))); await no(commit(anna, put(PA, now(3, 5)))); });
  await test('somebody else: no reading, saving, deleting', async () => { await no(get(bob, PA)); await no(get(null, PA)); await no(commit(bob, put(PA, now(3, anna.t)))); await no(commit(bob, del(PA))); });

  console.log('\nPoint 4: the old copy survives everything except deleting the account in v59');
  await test('deleting only the old copy: refused, also with a new copy present', () => no(commit(anna, del(A))));
  await test('deleting the old copy after the new one: refused', async () => { await yes(commit(carl, put('progress/' + carl.uid, now(1, carl.t)))); await yes(commit(carl, del('progress/' + carl.uid))); await no(commit(carl, del('users/' + carl.uid))); });
  await test('somebody else deletes both: refused', () => no(commit(bob, del(PA), del(A))));
  await test('the old copy is what it was', async () => { const r = (await yes(find(anna, byId('EQUAL', ref(anna.uid)), 1))).body[0].document.fields; eq([r.s.stringValue, +r.t.integerValue, Object.keys(r).sort()], [old(0).s, anna.t, ['s', 't', 'v']], 'old copy'); });
  await test('deleting the account: both copies go in one step', async () => { await yes(commit(dora, put('progress/' + dora.uid, now(1, dora.t)))); await yes(commit(dora, del('progress/' + dora.uid), del('users/' + dora.uid))); eq(ids(await find(dora, byId('EQUAL', ref(dora.uid)), 1)), [], 'old copy'); });

  console.log('\nVisit counter, visits/{day}');
  const dayOf = (shift) => new Date(Date.now() + shift * 864e5).toISOString().slice(0, 10), today = dayOf(0), V = 'visits/' + today;
  const add = (path, o) => ({ transform: { document: at(path), fieldTransforms: Object.keys(o).map((f) => ({ fieldPath: f, increment: { integerValue: String(o[f]) } })) } });
  await test('first opening of the day, then the site and a second opening', async () => { await yes(commit(null, add(V, { app_opens: 1, app_people: 1 }))); await yes(commit(null, add(V, { site_opens: 1, site_people: 1 }))); await yes(commit(null, add(V, { app_opens: 1 }))); });
  await test('a phone with the clock a day off', async () => { await yes(commit(null, add('visits/' + dayOf(-1), { app_opens: 1 }))); await yes(commit(null, add('visits/' + dayOf(1), { app_opens: 1 }))); });
  await test('another day or name: refused', async () => { for (const d of [dayOf(-3), dayOf(3), 'total', '2026-99-99']) await no(commit(null, add('visits/' + d, { app_opens: 1 }))); });
  await test('more than 1, less than 0, only people, both kinds, another field: refused', async () => { for (const o of [{ app_opens: 2 }, { app_opens: -1 }, { app_people: 1 }, { app_opens: 1, app_people: 2 }, { app_opens: 1, app_people: -1 }, { app_opens: 1, site_opens: 1 }, { app_opens: 1, x: 1 }]) await no(commit(null, add(V, o))); });
  await test('setting, deleting, reading: refused, also for a signed-in player', async () => { for (const w of [null, bob]) { await no(commit(w, put(V, { app_opens: 0 }))); await no(commit(w, del(V))); await no(get(w, V)); } });
  if (!LIVE) await test('the numbers are right', async () => { const f = (await yes(get({ token: 'owner' }, V))).body[0].found.fields; eq(Object.keys(f).sort().map((k) => k + '=' + f[k].integerValue), ['app_opens=2', 'app_people=1', 'site_opens=1', 'site_people=1'], 'numbers'); });

  console.log(`\n${ok} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
})().catch((e) => { console.log(e.message); process.exit(1); });
