/* The move from users/{uid} (app versions before v59, frozen) to progress/{uid}: what the first sync of an updated phone does.
     node tests/move.test.js [site folder]
   With the real Firebase code and tests/firestore.rules on the local emulator:
     FB=<bundle from emu_bundle.py> firebase emulators:exec --only firestore --project demo-wt "node tests/move.test.js" */
const { runTests, wait, words, state, eq, count, KEY, NOW, SEC, T, FB } = require('./devices.js');

const W = (p, n) => Object.keys(words(p, n)), plus = (...a) => [].concat(...a).sort(), later = T + 1000;
const FULL = () => state(words('a', 9)), CUT = () => state(Object.assign(words('a', 5), words('b', 1))); /* an old phone saved over 4 words */
const clean = (st) => ({ uid: 'U1', mt: st, st: st }), dirty = (st, mt) => ({ uid: 'U1', mt: mt || NOW, st: st });
const doc = (s, t) => ({ s: JSON.stringify(s), t: t || T, v: 1 });
const fresh = (s, n, t) => ({ s: JSON.stringify(s), t: t || NOW, v: 2, n: n || 1, from: T });
const own = (...ids) => ({ nl: ids.map((i) => ({ id: i, w: 'woord' + i, tr: 'слово' + i })) });
/* runs a scenario and checks at the end that the old copy is exactly what it was */
const frozen = (old, f) => async (x) => {
  if (old) await x.cloud.set('U1', old);
  const r = await f(Object.assign(x, { inCloud: async () => Object.keys(await x.cw()).sort(), on: async (P) => Object.keys((((await P.st()).prog || {}).nl || {}).st || {}).sort() }));
  eq(await x.cloud.old('U1'), old, 'old copy'); return r;
};
/* the account after a full reset on an updated phone, and later one new word */
const RESET = SEC - 600, afterReset = () => fresh(state({ n1: { s: 'done', m: SEC - 300 } }, { rs: RESET }), 4);

const tests = {
  /* ---------- ordinary cases: no question ---------- */
  'Move: phone and cloud are the same': frozen(doc(FULL()), async ({ cloud, dev, inCloud, on }) => {
    const A = await dev(FULL(), clean(T)); await A.open(); eq([await A.asked(), await inCloud(), await on(A)], [null, W('a', 9), W('a', 9)], 'question, cloud, phone');
    const d = await cloud.now('U1'); eq([d.v, d.n, d.from], [2, 1, T], 'new document'); await A.open(); eq([(await cloud.now('U1')).n, await A.aside()], [1, []], 'saves after reopening, set aside');
  }),
  'Move: unsent answers on top of the last sync': frozen(doc(FULL()), async ({ dev, inCloud, on }) => {
    const all = plus(W('a', 9), W('z', 20)), A = await dev(state(Object.assign(words('a', 9), words('z', 20))), dirty(T)); await A.open(); eq([await A.asked(), await inCloud(), await on(A)], [null, all, all], 'question, cloud, phone');
  }),
  'Move: unsent answers, another phone has saved meanwhile': frozen(doc(state(Object.assign(words('a', 9), words('b', 3)))), async ({ dev, inCloud, on }) => {
    const all = plus(W('a', 9), W('b', 3), W('z', 2)), A = await dev(state(Object.assign(words('a', 9), words('z', 2))), dirty(T - 5000)); await A.open(); eq([await A.asked(), await inCloud(), await on(A)], [null, all, all], 'question, cloud, phone');
  }),
  'Move: this phone is behind, it only takes the newer copy': frozen(doc(FULL()), async ({ dev, inCloud, on }) => {
    const A = await dev(state(words('a', 5)), clean(T - 5000)); await A.open(); eq([await A.asked(), await inCloud(), await on(A), await A.aside()], [null, W('a', 9), W('a', 9), []], 'question, cloud, phone, aside');
  }),
  'Move: account without any old copy': frozen(null, async ({ cloud, dev, on }) => {
    const A = await dev(state({}), { pend: 1 }); await A.open(); await A.answer(2); await A.pushed(); eq([(await cloud.now('U1')).from, (await on(A)).length], [0, 2], 'from, words'); await A.open(); eq((await on(A)).length, 2, 'after reopening');
  }),
  'Move: two phones make the first save at the same moment': frozen(doc(FULL()), async ({ cloud, dev, inCloud, on }) => {
    const A = await dev(state(Object.assign(words('a', 9), words('x', 2))), dirty(T)), B = await dev(state(Object.assign(words('a', 9), words('y', 2))), dirty(T)); await Promise.all([A.open(), B.open()]); await wait(1500);
    const all = plus(W('a', 9), W('x', 2), W('y', 2)); eq([await inCloud(), (await cloud.now('U1')).n], [all, 2], 'cloud, saves'); await A.open(); await B.open(); eq([await on(A), await on(B)], [all, all], 'phones');
  }),

  /* ---------- risk 1: a reset on an updated phone, another phone was still on an old version ---------- */
  'RISK 1: old words do not return after a reset; the phone keeps them aside': frozen(doc(FULL()), async ({ cloud, dev, inCloud, on }) => {
    const A = await dev(FULL(), clean(T)); await A.open(); await A.click('#wipeYes'); await wait(FB ? 3000 : 2000); eq(await inCloud().catch(() => []), [], 'cloud after the reset');
    const B = await dev(FULL(), clean(T)); await B.open(); eq([await B.asked(), await on(B), JSON.parse((await cloud.now('U1')).s).prog], [null, [], {}], 'question, phone B, cloud'); eq(Object.keys((await B.aside())[0].s.prog.nl.st).length, 9, 'set aside on B');
  }),
  'RISK 1: answers given in v54 after the reset are offered, only they': frozen(doc(FULL()), async ({ cloud, dev, inCloud, on }) => {
    await cloud.set('U1', afterReset()); const s = state(Object.assign(words('a', 9), words('z', 2), { a1: { s: 'learn', lv: 0, due: 60 } })), B = await dev(s, dirty(T)); await B.open();
    const q = await B.asked(); eq([q.why, /: 3$/.test(q.list)], [false, true], 'question: "without an account" is hidden, 3 words'); eq(await inCloud(), ['n1'], 'cloud before the answer'); await B.reply(true);
    const all = ['a1', 'n1', 'z0', 'z1']; eq([await inCloud(), await on(B)], [all, all], 'cloud, phone'); await B.open(); eq([await B.asked(), await inCloud(), (await cloud.now('U1')).n], [null, all, 5], 'after reopening');
  }),
  'RISK 1: the same answers refused: not in the account, not deleted': frozen(doc(FULL()), async ({ cloud, dev, inCloud, on }) => {
    await cloud.set('U1', afterReset()); const s = state(Object.assign(words('a', 9), words('z', 2))), B = await dev(s, dirty(T)); await B.open(); await B.reply(false);
    eq([await inCloud(), await on(B)], [['n1'], ['n1']], 'cloud, phone'); const k = (await B.aside())[0]; eq([Object.keys(k.s.prog.nl.st).length, Object.keys(k.x.prog.nl.st)], [11, ['z0', 'z1']], 'kept on the phone'); await B.open(); eq(await B.asked(), null, 'asked again');
  }),
  'RISK 1: the old phone was offline, its answers are older than the reset': frozen(doc(FULL()), async ({ cloud, dev, inCloud, on }) => {
    await cloud.set('U1', afterReset()); const B = await dev(state(Object.assign(words('a', 9), words('z', 2))), dirty(T, (RESET - 60) * 1000)); await B.open(); eq([await B.asked(), await inCloud(), await on(B)], [null, ['n1'], ['n1']], 'question, cloud, phone'); eq(Object.keys((await B.aside())[0].s.prog.nl.st).length, 11, 'set aside');
  }),
  'RISK 1: reset of one language leaves the others alone': frozen(doc(Object.assign(FULL(), { prog: { nl: { t: 9, st: words('a', 9) }, de: { t: 3, st: words('d', 3) } } })), async ({ cloud, dev, inCloud, on }) => {
    const c = state({}); c.prog.nl.r = RESET; c.prog.de = { t: 3, st: words('d', 3) }; await cloud.set('U1', fresh(c, 2));
    const s = FULL(); s.prog.de = { t: 5, st: Object.assign(words('d', 3), words('e', 2)) }; const B = await dev(s, dirty(T, (RESET - 60) * 1000)); await B.open();
    eq([await B.asked(), await inCloud(), await on(B)], [null, [], []], 'question, Dutch in the cloud and on the phone'); eq(Object.keys(JSON.parse((await cloud.now('U1')).s).prog.de.st), plus(W('d', 3), W('e', 2)), 'German');
  }),
  'RISK 1: answers of the updated app before its first sync are never asked about': frozen(doc(FULL()), async ({ cloud, dev, inCloud, on }) => {
    await cloud.set('U1', afterReset()); const s = state(Object.assign(words('a', 9), words('m', 2, { m: SEC - 100 }))), B = await dev(s, dirty(T)); await B.open(); const all = ['m0', 'm1', 'n1']; eq([await B.asked(), await inCloud(), await on(B)], [null, all, all], 'question, cloud, phone');
  }),

  /* ---------- risk 2: the old copy in the cloud was already cut by an old version ---------- */
  'RISK 2: lost words are found on the phone, "yes" brings them back once': frozen(doc(CUT()), async ({ cloud, dev, inCloud, on }) => {
    const A = await dev(FULL(), clean(T - 5000)); await A.open(); const q = await A.asked(); eq([q.why, /: 4$/.test(q.list), await cloud.now('U1'), await on(A)], [false, true, null, W('a', 9)], 'question (4 words), new document and phone before the answer'); await A.reply(true);
    const all = plus(W('a', 9), ['b0']); eq([await inCloud(), await on(A)], [all, all], 'cloud, phone'); for (let i = 0; i < 3; i++) await A.open(); eq([await A.asked(), await inCloud(), (await cloud.now('U1')).n], [null, all, 1], 'after 3 reopenings');
    const B = await dev(CUT(), clean(T)); await B.open(); eq([await B.asked(), await on(B)], [null, all], 'second phone');
  }),
  'RISK 2: "no" adds nothing and deletes nothing': frozen(doc(CUT()), async ({ dev, inCloud, on }) => {
    const A = await dev(FULL(), clean(T - 5000)); await A.open(); await A.reply(false); const c = plus(W('a', 5), ['b0']); eq([await inCloud(), await on(A)], [c, c], 'cloud, phone'); eq(Object.keys((await A.aside())[0].s.prog.nl.st), W('a', 9), 'kept on the phone');
    await A.open(); eq([await A.asked(), (await A.aside()).length], [null, 1], 'after reopening');
  }),
  'RISK 2: no answer: both copies stay as they are and the question returns': frozen(doc(CUT()), async ({ cloud, dev, on }) => {
    const A = await dev(FULL(), clean(T - 5000)); for (let i = 0; i < 2; i++) { await A.open(); await A.visible(false); await A.visible(true); await wait(FB ? 1200 : 300); eq([!!await A.asked(), await cloud.now('U1'), await on(A)], [true, null, W('a', 9)], 'round ' + i); }
  }),
  'RISK 2: a reset made in v54 on purpose is not undone without asking': frozen(doc(state(words('b', 1))), async ({ cloud, dev, inCloud, on }) => {
    const A = await dev(state(Object.assign(words('a', 9), words('z', 1))), dirty(T - 5000)); await A.open(); eq([!!await A.asked(), await cloud.now('U1')], [true, null], 'asked, cloud'); await A.reply(false); eq([await inCloud(), await on(A)], [['b0'], ['b0']], 'cloud, phone');
  }),
  'RISK 2: refused, but answers given in the updated app are still saved': frozen(doc(state(words('b', 1))), async ({ dev, inCloud, on }) => {
    const A = await dev(state(Object.assign(words('a', 9), words('m', 1, { m: SEC }))), dirty(T - 5000)); await A.open(); if (!/: 9$/.test((await A.asked()).list)) throw new Error('list'); await A.reply(false); eq([await inCloud(), await on(A)], [['b0', 'm0'], ['b0', 'm0']], 'cloud, phone');
  }),
  'RISK 2: an own word deleted on another phone is not damage': frozen(doc(state(words('a', 9), { mine: own('k1') })), async ({ cloud, dev, on }) => {
    const s = state(Object.assign(words('a', 9), { 'my:k2': { s: 'done' } }), { mine: own('k1', 'k2') }), A = await dev(s, clean(T - 5000)); await A.open(); eq([await A.asked(), await on(A), JSON.parse((await cloud.now('U1')).s).mine.nl.length], [null, W('a', 9), 1], 'question, phone, own words'); eq((await A.aside()).length, 1, 'set aside');
  }),

  /* ---------- point 4: what a person deletes in the app never touches the old copy ---------- */
  'BACKUP: a full reset, a language reset and a deleted word leave the old copy': frozen(doc(state(words('a', 9), { mine: own('k1') })), async ({ cloud, dev, on }) => {
    const A = await dev(state(words('a', 9), { mine: own('k1') }), clean(T)); await A.open(); const n = async () => (await cloud.now('U1')).n;
    const s = await A.st(), y = await A.p.evaluate(() => JSON.parse(localStorage.getItem('wt-sync'))); s.mine.nl = []; y.mt = Date.now() + 1; await A.p.goto(A.p.url() + 'README.md'); await A.p.evaluate(([k, s, y]) => { localStorage.setItem(k, s); localStorage.setItem('wt-sync', y); }, [KEY, JSON.stringify(s), JSON.stringify(y)]);
    await A.open(); eq([JSON.parse((await cloud.now('U1')).s).mine.nl, await n()], [[], 2], 'own word deleted in the account'); eq(JSON.parse((await cloud.old('U1')).s).mine.nl.length, 1, 'own word in the old copy');
    await A.click('#btnReset'); await A.click('#btnResetYes'); await A.pushed(); eq([await on(A), await n()], [[], 3], 'language reset'); await A.click('#wipeYes'); await wait(FB ? 3000 : 2000); eq([JSON.parse((await cloud.now('U1')).s).prog, await n()], [{}, 4], 'full reset'); await A.open(); eq(await on(A), [], 'phone');
  }),
  'BACKUP: the account could not be deleted after its data: the progress goes back to the cloud': async ({ cloud, dev, cw }) => {
    if (FB) return 'skipped'; await cloud.set('U1', doc(FULL())); const A = await dev(FULL(), clean(T)); await A.open(); await A.p.evaluate(() => { window.WTFB.delUser = async () => { throw { code: 'x' }; }; }); await A.click('#delYes'); await wait(1500);
    eq([Object.keys(await cw()).sort(), Object.keys(await A.prog()).sort()], [W('a', 9), W('a', 9)], 'cloud, phone');
  },
  'BACKUP: no internet while deleting the account: nothing is deleted': frozen(doc(FULL()), async ({ cloud, dev, on }) => {
    const A = await dev(FULL(), clean(T)); await A.open(); A.offline = true; await A.click('#delYes'); await wait(FB ? 4000 : 800); eq([count(JSON.parse((await cloud.now('U1')).s).prog.nl.st), await on(A)], [9, W('a', 9)], 'cloud, phone');
  }),

  /* ---------- the phone itself ---------- */
  'RETRY: phone memory is full: nothing on the phone is replaced, later it works': frozen(doc(CUT()), async ({ dev, inCloud, on }) => {
    const A = await dev(FULL(), clean(T - 5000)); await A.open(); await A.p.evaluate(() => { const f = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (/wt-old/.test(k)) throw new Error('full'); return f.call(this, k, v); }; }); await A.reply(false); eq(await on(A), W('a', 9), 'phone');
    await A.open(); await A.reply(false); const c = plus(W('a', 5), ['b0']); eq([await inCloud(), await on(A), (await A.aside()).length], [c, c, 1], 'cloud, phone, aside');
  })
};

/* point 5: the first sync breaks off at every step, by losing the connection or by closing the app, then runs again */
const STEPS = { old: 'reading the old copy', now: 'reading the new place', save: 'saving, not received', saved: 'saving, received but the answer is lost', back: 'reading back' };
const CASES = {
  'unsent answers': { cloud: FULL, phone: () => state(Object.assign(words('a', 9), words('z', 2))), sy: () => dirty(T), all: () => plus(W('a', 9), W('z', 2)) },
  'cut cloud, "yes"': { cloud: CUT, phone: FULL, sy: () => clean(T - 5000), yes: true, all: () => plus(W('a', 9), ['b0']) }
};
for (const [cn, c] of Object.entries(CASES)) for (const how of ['no internet', 'app closed']) for (const step of Object.keys(STEPS)) {
  tests[`RETRY: ${cn}; ${how} while ${STEPS[step]}`] = frozen(doc(c.cloud()), async ({ cloud, dev, inCloud, on }) => {
    const A = await dev(c.phone(), c.sy()); let armed = !c.yes, hit = 0, saved = false; const before = Object.keys(c.phone().prog.nl.st).sort();
    A.fail = (w) => {
      if (!armed) return false; const s = w === 'now' && saved ? 'back' : w; if (w === (FB ? 'saved' : 'save') && step === 'back') saved = true;
      if (s !== step) return false; hit++; if (how === 'app closed') { armed = false; A.p.goto('about:blank').catch(() => 0); } return true;
    };
    if (FB && step === 'back') A.fail = ((f) => (w) => (w === 'saved' ? (f(w), false) : f(w)))(A.fail);
    await A.open().catch(() => 0); if (c.yes) { armed = true; await A.reply(true).catch(() => 0); } await wait(400); armed = false; if (!hit) throw new Error('the step was not reached');
    if (how === 'app closed') { await A.p.goto(A.url + 'README.md'); } eq(await on(A), before, 'phone after the break'); const there = await cloud.now('U1'); if (there) eq(Object.keys(JSON.parse(there.s).prog.nl.st).sort(), c.all(), 'cloud after the break: all or nothing');
    A.fail = null; await A.open(); if (await A.asked()) await A.reply(true); eq([await inCloud(), await on(A)], [c.all(), c.all()], 'cloud, phone after the retry'); await A.open(); eq([await A.asked(), await inCloud(), await on(A)], [null, c.all(), c.all()], 'once more');
  });
}
runTests(tests);
