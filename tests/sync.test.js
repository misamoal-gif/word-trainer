/* Sync between devices: opens the real app in Chromium as several phones that share one cloud document.

   Default: the cloud is simulated in this script (no network, no Firebase account):
     node tests/sync.test.js [site folder]
   With the real Firebase code (fb-entry.js) and the local Firestore emulator on port 8089:
     FB=<bundle made from fb-entry.js> firebase emulators:exec --only firestore --project demo-wt "node tests/sync.test.js"
     The bundle must connect to the emulator and take the user from window.name; it never talks to the live project.
   Needs the playwright package. */
const { runTests, wait, words, state, eq, count, KEY, NOW, SEC, T, DAY, FB, OLD_PAGE } = require('./devices.js');
const synced = { uid: 'U1', mt: T, st: T };

const W = (id, w) => ({ id, w, tr: 'слово ' + w });
/* A and B start with the same data. Each changes it (written straight into the phone's memory, as the app itself would save it);
   A saves first, B was open or offline the whole time. */
async function two({ cloud, dev }, start, onA, onB) {
  const st = state(words('x', 5), { star: {}, mine: {}, groups: {}, edit: {} }); start(st); await cloud.set('U1', { s: JSON.stringify(st), t: T, v: 1, n: 3 });
  const A = await dev(st, Object.assign({ n: 3 }, synced)), B = await dev(st, Object.assign({ n: 3 }, synced)); await A.open(); await B.open();
  const change = async (P, f) => { P.offline = true; const s = await P.st(); f(s);
    await P.p.evaluate(([k, s]) => { localStorage.setItem(k, s); const y = JSON.parse(localStorage.getItem('wt-sync')); y.mt = Math.max(Date.now(), y.st + 1); localStorage.setItem('wt-sync', JSON.stringify(y)); }, [KEY, JSON.stringify(s)]); await P.open(); };
  await change(A, onA); A.offline = false; await A.open(); await change(B, onB); B.offline = false; await B.visible(true); await wait(FB ? 2500 : 300);
  const b = await B.st(), c = JSON.parse((await cloud.get('U1')).s); await A.open(); const a = await A.st();
  return { A, B, all: (f, want, what) => { eq(f(c), want, 'cloud: ' + what); eq(f(b), want, 'B: ' + what); eq(f(a), want, 'A: ' + what); } };
}

/* ---------- scenarios ---------- */
const tests = {
  'The free 7 days used on one phone are used on the other, also when a newer unlimited period replaces them': async ({ cloud, dev }) => {
    const st = state(words('x', 5)), used = JSON.parse(JSON.stringify(st)); used.prem = { until: 1, trial: 1 };
    await cloud.set('U1', { s: JSON.stringify(used), t: T, v: 1 });
    const mine = JSON.parse(JSON.stringify(st)); mine.prem = { until: Date.now() + 9e8, ref: 1 };
    const A = await dev(mine, { uid: 'U1', mt: T + 1000, st: T - 9e6 }); await A.open();
    const s = await A.st(); eq([s.flags.trial, s.prem.ref], [1, 1], 'trial used, invite period kept');
  },
  'AUDIT: A learns 4 words, B stays open with old data and answers 1 card': async ({ cloud, dev, cw }) => {
    const st = state(words('x', 5)); await cloud.set('U1', { s: JSON.stringify(st), t: T, v: 1 });
    const B = await dev(st, synced), A = await dev(st, synced); await B.open(); await A.open();
    await A.answer(4); await A.pushed(); const learned = Object.keys(await A.prog()); eq(learned.length, 9, 'A words');
    await B.answer(1, true); await B.pushed();
    const wrong = Object.entries(await B.prog()).filter((e) => e[1].s === 'learn').map((e) => e[0]);
    eq(wrong.length, 1, "B's answer on B"); const all = [...new Set(learned.concat(wrong))].sort();
    eq(Object.keys(await cw()).sort(), all, 'cloud: all 4 words of A and the answer of B');
    eq((await cw())[wrong[0]].s, 'learn', "B's answer in the cloud");
    eq(Object.keys(await B.prog()).sort(), all, 'B'); await A.open(); eq(Object.keys(await A.prog()).sort(), all, 'A after reopening'); eq((await A.prog())[wrong[0]].s, 'learn', "B's answer on A");
  },
  'AUDIT, another word: A learns 4 words, B with old data learns a word A has not seen': async ({ cloud, dev, cw }) => {
    const st = state(words('x', 5)); await cloud.set('U1', { s: JSON.stringify(st), t: T, v: 1 });
    const B = await dev(st, synced), A = await dev(st, synced); B.tile = 4; await B.open(); await A.open();
    await A.answer(4); await A.pushed(); await B.answer(1); await B.pushed();
    eq([count(await cw()), count(await B.prog())], [10, 10], 'words in cloud and on B: 5 old + 4 of A + 1 of B'); await A.open(); eq(count(await A.prog()), 10, 'A after reopening');
  },
  'An answer tapped just before leaving the app is saved and reaches the other phone': async ({ cloud, dev, cw }) => {
    const st = state(words('x', 5)); await cloud.set('U1', { s: JSON.stringify(st), t: T, v: 1 }); const A = await dev(st, synced), B = await dev(st, synced); await A.open(); await B.open();
    await A.answer(1); await A.click('#btnNext'); await wait(150); await A.click('#opts button:not([data-right])'); await A.visible(false);
    const wrong = (o) => Object.values(o).filter((e) => e.s === 'learn').length; eq([wrong(await A.prog()), wrong(await cw())], [1, 1], 'wrong answer on the phone and in the cloud');
    await A.open(); await B.open(); eq([wrong(await A.prog()), wrong(await B.prog()), Object.values((await A.st()).days)[0].c], [1, 1, 2], 'after reopening: A, B, cards today');
  },
  /* ---------- marked words, own words, groups, corrected translations and settings, changed on two phones ----------
     two(change): A changes something and it is saved; B still has the old data, answers a card and saves. Gives the states of the cloud, B and A. */
  'Taking a mark off (also with the dictionary button) stays, when the other phone saves later': async (t) => {
    const r = await two(t, (s) => { s.star.nl = { x1: 1, x2: 1 }; }, (s) => { delete s.star.nl.x1; }, (s) => { s.star.nl.x3 = 1; });
    r.all((s) => Object.keys(s.star.nl).sort(), ['x2', 'x3'], 'marked words');
  },
  'A deleted own word and its progress stay deleted; one added on the other phone is kept': async (t) => {
    const r = await two(t, (s) => { s.mine.nl = [W('m1', 'huisje'), W('m2', 'boompje')]; s.prog.nl.st['my:m1'] = { s: 'done', m: SEC - 99 }; }, (s) => { s.mine.nl = [W('m2', 'boompje')]; delete s.prog.nl.st['my:m1']; }, (s) => { s.mine.nl.push(W('m3', 'fietsje')); });
    r.all((s) => [s.mine.nl.map((w) => w.id).sort(), !!s.prog.nl.st['my:m1']], [['m2', 'm3'], false], 'own words');
  },
  'The same word added from the dictionary on both phones is there once, with its progress and mark': async (t) => {
    const r = await two(t, () => {}, (s) => { s.mine.nl = [W('ka', 'huisje')]; s.star.nl = { 'my:ka': 1 }; }, (s) => { s.mine.nl = [W('kb', 'huisje')]; s.star.nl = { 'my:kb': 1 }; s.prog.nl.st['my:kb'] = { s: 'learn', lv: 2, due: 90, m: SEC }; s.groups.nl = [{ id: 'g1', n: 'G', w: ['my:kb'] }]; });
    r.all((s) => [s.mine.nl.map((w) => w.id), Object.keys(s.star.nl), (s.prog.nl.st['my:ka'] || {}).lv, !!s.prog.nl.st['my:kb'], s.groups.nl[0].w], [['ka'], ['my:ka'], 2, false, ['my:ka']], 'word');
  },
  'Groups: a deleted group, a word taken out and a new name stay': async (t) => {
    const r = await two(t, (s) => { s.groups.nl = [{ id: 'g1', n: 'One', w: ['x1', 'x2'] }, { id: 'g2', n: 'Two', w: [] }]; }, (s) => { s.groups.nl = [{ id: 'g1', n: 'New', w: ['x2'] }]; }, (s) => { s.groups.nl[0].w.push('x3'); });
    r.all((s) => s.groups.nl.map((g) => [g.id, g.n, g.w.slice().sort()]), [['g1', 'New', ['x2', 'x3']]], 'groups');
  },
  'Corrected translations of both phones are kept, a restored original stays': async (t) => {
    const r = await two(t, (s) => { s.edit['nl>ru'] = { x1: 'old', x2: 'two' }; s.mine.nl = [W('m1', 'huisje')]; }, (s) => { s.edit['nl>ru'] = { x2: 'two', x3: 'A' }; s.mine.nl[0].tr = 'домишко'; }, (s) => { s.edit['nl>ru'].x4 = 'B'; });
    r.all((s) => [Object.entries(s.edit['nl>ru']).sort(), s.mine.nl[0].tr], [[['x2', 'two'], ['x3', 'A'], ['x4', 'B']], 'домишко'], 'translations');
  },
  'Settings: what was changed on one phone is not put back by the other': async (t) => {
    const r = await two(t, (s) => Object.assign(s, { sfx: true, anim: true, auto: false, goal: 50 }), (s) => { s.anim = false; s.goal = 100; s.skin = 'calm'; s.flags.stats = 1; }, (s) => { s.sfx = false; });
    r.all((s) => [s.anim, s.goal, s.skin, s.flags.stats, s.sfx], [false, 100, 'calm', 1, false], 'settings');
    eq(await r.B.p.evaluate(() => [document.documentElement.getAttribute('data-anim'), document.documentElement.getAttribute('data-skin'), document.getElementById('setAnimV').textContent === document.getElementById('setSfxV').textContent]), ['off', 'calm', true], 'B shows them at once');
  },
  'A copy saved by an older version does not switch animations': async ({ cloud, dev }) => {
    const st = state(words('x', 5), { sfx: true, anim: false }); await cloud.set('U1', { s: JSON.stringify(st), t: T, v: 1, n: 3 }); const A = await dev(st, Object.assign({ n: 3 }, synced)); await A.open();
    const o = JSON.parse(JSON.stringify(st)); delete o.anim; o.prog.nl.st.z = { s: 'done', m: SEC }; await cloud.set('U1', { s: JSON.stringify(o), t: NOW, v: 1, n: 4 }); await A.visible(true);
    const s = await A.st(); eq([!!s.prog.nl.st.z, s.anim], [true, false], 'answer received, animations');
  },
  'An answer tapped just before pressing Update is saved': async ({ cloud, dev, cw }) => {
    const st = state(words('x', 5)); await cloud.set('U1', { s: JSON.stringify(st), t: T, v: 1 }); const A = await dev(st, synced); await A.open(); await A.answer(1); await A.click('#btnNext'); await wait(150);
    await A.click('#opts button:not([data-right])'); await A.click('#newVerGo'); await wait(FB ? 3000 : 2200); eq([await A.prog(), await cw()].map((o) => Object.values(o).filter((e) => e.s === 'learn').length), [1, 1], 'phone, cloud');
  },
  'Different words on two offline phones are all kept': async ({ cloud, dev, cw }) => {
    await cloud.set('U1', { s: JSON.stringify(state(words('b', 20))), t: T, v: 1, n: 5 });
    const A = await dev(state(words('a', 30)), { uid: 'U1', mt: T + 1000, st: T - 9e6, n: 3 }); await A.open();
    eq([count(await A.prog()), count(await cw())], [50, 50], 'words on phone and in cloud');
  },
  'Later mistake beats older higher progress; later progress beats older mistake': async ({ cloud, dev, cw }) => {
    await cloud.set('U1', { s: JSON.stringify(state({ p: { s: 'learn', lv: 4, at: T, m: SEC - 5000 }, q: { s: 'learn', lv: 0, due: 55, m: SEC - 100 } })), t: T, v: 1, n: 7 });
    const A = await dev(state({ p: { s: 'learn', lv: 0, due: 56, m: SEC - 60 }, q: { s: 'done', m: SEC - 9000 } }), { uid: 'U1', mt: T + 1000, st: T - 9e6, n: 3 }); await A.open();
    const w = await cw(); eq([w.p.lv, w.q.lv], [0, 0], 'levels'); eq((await A.prog()).p.lv, 0, 'phone');
  },
  'Phone offline for a long time: its old answers do not undo newer ones, its new words are added': async ({ cloud, dev, cw }) => {
    await cloud.set('U1', { s: JSON.stringify(state(Object.assign(words('x', 40, { m: SEC - 500 }), { k: { s: 'learn', lv: 1, due: 60, m: SEC - 400 } }))), t: T, v: 1, n: 30 });
    const A = await dev(state(Object.assign(words('y', 6, { m: SEC - 9e5 }), { k: { s: 'done', m: SEC - 9e5 } })), { uid: 'U1', mt: T - 8e8, st: T - 9e8, n: 2 }); await A.open();
    const w = await cw(); eq([count(w), w.k.s], [47, 'learn'], 'cloud'); eq(count(await A.prog()), 47, 'phone');
  },
  'Offline while answering, then back online': async ({ cloud, dev, cw }) => {
    const st = state(words('x', 5)); await cloud.set('U1', { s: JSON.stringify(st), t: T, v: 1 });
    const A = await dev(st, synced), B = await dev(st, synced); await A.open(); await B.open();
    A.offline = true; await A.answer(2); await A.pushed(); await B.answer(1, true); await B.pushed();
    A.offline = false; await A.visible(true); await wait(FB ? 2500 : 0); /* Firebase makes a pause after a failed try */ const bad = Object.entries(await B.prog()).filter((e) => e[1].s === 'learn')[0][0], w = await cw();
    eq(Object.keys(w).sort(), [...new Set(Object.keys(await A.prog()).concat(bad))].sort(), 'cloud'); if (count(w) < 7) throw new Error('answers lost: ' + count(w));
  },
  'Phone clock 10 minutes behind: nothing is lost': async ({ cloud, dev, cw }) => {
    await cloud.set('U1', { s: JSON.stringify(state(words('x', 25))), t: T - 600e3, v: 1, n: 5 });
    const A = await dev(state(words('x', 5)), { uid: 'U1', mt: T + 1000, st: T, n: 3 }); await A.open(); eq([count(await cw()), count(await A.prog())], [25, 25], 'words');
    const S = await dev(null, { pend: 1 }, { clock: -600e3 }); await S.open(); await S.answer(1); await S.pushed(); const n = count(await S.prog()); await S.open();
    eq([n, count(await S.prog()), count(await cw())], [26, 26, 26], 'words after an answer on the slow phone');
  },
  'Slow clock: a later mistake on the same word still counts': async ({ cloud, dev, cw }) => {
    const st = state({}); st.lvl = 'MY'; st.mine = { nl: [1, 2, 3, 4, 5].map((i) => ({ id: 'w' + i, w: 'woord' + i, tr: 'слово' + i })) };
    for (let i = 1; i < 6; i++) st.prog.nl.st['my:w' + i] = { s: 'learn', lv: 3, at: T - 9e6, m: SEC };
    await cloud.set('U1', { s: JSON.stringify(st), t: T, v: 1, n: 4 }); const A = await dev(null, { pend: 1 }, { clock: -600e3 }); await A.open();
    await A.answer(1, true); await A.pushed(); const x = Object.values(await cw()).filter((e) => e.m > SEC); eq(x.length, 1, 'answers later than the previous one'); eq(x[0].lv, 0, 'level');
  },
  'Repeated syncs add nothing: no duplicates, no extra cards': async ({ cloud, dev }) => {
    const mk = (p, n) => state(words(p, n, { m: SEC - 50 }), { days: { [DAY]: { c: n, ok: n, l: n, ms: 9, tk: 0 } }, mine: { nl: [{ id: 'm1', w: 'huisje', tr: 'домик' }] }, groups: { nl: [{ id: 'g1', n: 'G', w: ['a1', 'b1'] }] }, frz: p === 'a' ? { n: 1, d: { '2026-12-01': 1 }, e: '2026-11-30' } : { n: 2, d: {}, e: '2026-11-30' } });
    await cloud.set('U1', { s: JSON.stringify(mk('b', 20)), t: T, v: 1, n: 2 });
    const A = await dev(mk('a', 30), { uid: 'U1', mt: T + 1000, st: T - 9e6, n: 1 }); await A.open(); const one = JSON.stringify((await A.st()));
    for (let i = 0; i < 3; i++) await A.open(); await A.visible(true); await A.visible(true); const s = await A.st(); eq(JSON.stringify(s), one, 'state after more syncs');
    eq([count(s.prog.nl.st), s.days[DAY].c, s.mine.nl.length, s.groups.nl.length, s.groups.nl[0].w.length, s.frz.n], [50, 30, 1, 1, 2, 1], 'words, cards, own words, groups, words in group, freezes left');
  },
  'Cards left before a word returns stay the same after joining': async ({ cloud, dev, cw }) => {
    const c = state(words('x', 3)); c.prog.nl.t = 400; await cloud.set('U1', { s: JSON.stringify(c), t: T, v: 1, n: 5 });
    const a = state({ k: { s: 'learn', lv: 0, due: 16 } }); a.prog.nl.t = 10; const A = await dev(a, { uid: 'U1', mt: T + 1000, st: T - 9e6, n: 3 }); await A.open();
    const s = (await A.st()).prog.nl; eq([s.t, s.st.k.due], [400, 406], 'counter and due'); await A.open(); eq((await cw()).k.due, 406, 'due after another sync');
  },
  'Existing account: old document and old phone data are taken as they are': async ({ cloud, dev, cw }) => {
    const old = state(Object.assign(words('x', 8), { k: { s: 'learn', lv: 2, due: 70 } })); await cloud.set('U1', { s: JSON.stringify(old), t: T, v: 1 });
    const A = await dev(old, synced); await A.open(); eq(await cw(), old.prog.nl.st, 'cloud words'); eq(await A.prog(), old.prog.nl.st, 'phone words');
    const d = await cloud.get('U1'); eq([d.v, d.n, d.from], [2, 1, T], 'new document'); eq(await cloud.old('U1'), { s: JSON.stringify(old), t: T, v: 1 }, 'old copy');
    const N = await dev(null, { pend: 1 }); await N.open(); eq(await N.prog(), old.prog.nl.st, 'new phone');
  },
  'Coming back to the app picks up the other phone and keeps the card on screen': async ({ cloud, dev }) => {
    const st = state(words('x', 5)); await cloud.set('U1', { s: JSON.stringify(st), t: T, v: 1 }); const A = await dev(st, synced), B = await dev(st, synced); await A.open(); await B.open();
    await B.answer(1); await B.pushed(); await B.click('#btnNext'); await wait(300); const card = await B.p.evaluate(() => document.getElementById('study').innerText); await B.visible(false);
    await A.answer(3); await A.visible(false); await B.p.evaluate(() => { window.stay = 1; }); await B.visible(true);
    const all = new Set(Object.keys(await A.prog()).concat(Object.keys(await B.prog()))); eq(count(await B.prog()), all.size, 'B words'); eq(await B.p.evaluate(() => window.stay), 1, 'page not reloaded');
    const q = (t) => t.split('\n').filter((x) => !/\d/.test(x)).join(); eq(q(await B.p.evaluate(() => document.getElementById('study').innerText)), q(card), 'card'); await B.p.evaluate(() => document.querySelector('#opts [data-right]').click());
  },
  'Start from scratch stays a reset, also for a phone with old data': async ({ cloud, dev, cw }) => {
    const st = state(words('x', 9)); await cloud.set('U1', { s: JSON.stringify(st), t: T, v: 1 }); const A = await dev(st, synced), B = await dev(st, synced); await A.open(); await B.open();
    await A.click('#wipeYes'); await wait(2000); eq(JSON.parse((await cloud.get('U1')).s).prog, {}, 'cloud after reset'); await wait(1100);
    await B.answer(1); await B.pushed(); await wait(1500); eq(count(await cw()), 1, 'cloud: only the answer after the reset'); eq(count(await B.prog()), 1, 'B'); await A.open(); eq(count(await A.prog()), 1, 'A');
  },
  'Reset of one language reaches the other phone and old words do not return': async ({ cloud, dev, cw }) => {
    const st = state(words('x', 9)); st.prog.de = { t: 3, st: words('d', 3) }; await cloud.set('U1', { s: JSON.stringify(st), t: T, v: 1 }); const A = await dev(st, synced), B = await dev(st, synced); await A.open(); await B.open();
    await A.click('#btnReset'); await A.click('#btnResetYes'); await A.pushed(); eq(count(await cw()), 0, 'cloud'); await wait(1100); await B.answer(1); await B.pushed();
    eq([count(await cw()), Object.keys(JSON.parse((await cloud.get('U1')).s).prog.de.st).length], [1, 3], 'Dutch, German');
  },
  'Reset before signing in does not erase the account': async ({ cloud, dev, cw }) => {
    await cloud.set('U1', { s: JSON.stringify(state(words('x', 12))), t: T, v: 1, n: 3 }); const st = state(words('n', 2, { m: SEC })); st.prog.nl.r = SEC - 5; st.rs = SEC - 9;
    const A = await dev(st, { pend: 1, mt: T }); await A.open(); await A.click('#ownYes'); await wait(FB ? 2500 : 1200); eq([count(await A.prog()), count(await cw())], [14, 14], 'words');
  },
  'Removing a star or an own word is saved when nobody else changed the account': async ({ cloud, dev }) => {
    const st = state(words('x', 5), { star: { nl: { x1: 1 } }, mine: { nl: [{ id: 'm1', w: 'huisje', tr: 'домик' }] } }); await cloud.set('U1', { s: JSON.stringify(st), t: T, v: 1, n: 3 });
    const now = JSON.parse(JSON.stringify(st)); now.star.nl = {}; now.mine.nl = []; const A = await dev(now, { uid: 'U1', mt: T + 1000, st: T, n: 3 }); await A.open();
    const s = await A.st(), c = JSON.parse((await cloud.get('U1')).s); eq([s.star.nl, s.mine.nl, c.star.nl, c.mine.nl], [{}, [], {}, []], 'removed');
  },
  'Both phones save at the same moment': async ({ cloud, dev, cw }) => {
    const st = state(words('x', 5)); await cloud.set('U1', { s: JSON.stringify(st), t: T, v: 1 }); const A = await dev(st, synced), B = await dev(st, synced); await A.open(); await B.open();
    B.tile = 4; await A.answer(1); await B.answer(2); await wait(500);
    if (!FB && !OLD_PAGE) cloud.beforeCommit = async () => { await B.visible(false); }; /* B saves between A's read and A's write */
    await Promise.all([A.visible(false), FB ? B.visible(false) : 0]); await wait(1500); if (OLD_PAGE) await B.visible(false);
    const all = new Set(Object.keys(await A.prog()).concat(Object.keys(await B.prog()))); eq(Object.keys(await cw()).sort(), [...all].sort(), 'cloud');
    eq(all.size, 8, 'words');
  },
  'Answer given while a sync is running is kept': async ({ cloud, dev, cw }) => {
    if (FB) return 'skipped'; const st = state(words('x', 5)); await cloud.set('U1', { s: JSON.stringify(st), t: T, v: 1 }); const A = await dev(st, synced); await A.open(); await A.answer(1);
    const o = JSON.parse(JSON.stringify(st)); o.prog.nl.st.z = { s: 'done', m: SEC }; await cloud.set('U1', { s: JSON.stringify(o), t: NOW + 1000, v: 1, n: 9 });
    await A.click('#btnNext'); await wait(200); cloud.beforeCommit = async () => { await A.click('#opts [data-right]'); await wait(300); }; if (OLD_PAGE) await A.click('#opts [data-right]');
    await A.visible(false); await wait(800); const n = Object.keys(await A.prog()); await A.pushed(); eq(n.includes('z'), true, 'word of the other phone'); if (n.length < 7) throw new Error('answers on phone ' + n.length); eq(count(await cw()), n.length, 'cloud');
  }
};

runTests(tests);
