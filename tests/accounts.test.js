/* Several accounts on one phone: nobody's progress may reach another account.
     node tests/accounts.test.js [site folder]
   With the real Firebase sign-in and database code on the local emulators (auth 9099, firestore 8089):
     AUTH=1 FB=<bundle from emu_bundle.py auth> firebase emulators:exec --only auth,firestore --project demo-wt "node tests/accounts.test.js" */
const fs = require('fs'), path = require('path');
const { runTests, wait, words, state, eq, count, KEY, SEC, T, DAY, FB, OLD_PAGE } = require('./devices.js');
const ACC = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/';
let serial = 0;

/* makes the accounts, puts their progress into the cloud and gives helpers for signing in and out through the app's own screens */
async function setup({ cloud, dev }, progress, opt, first) {
  const run = Date.now() + '-' + (++serial), mail = (n) => n + run + '@example.com', uid = {};
  for (const n of ['anna', 'bob']) {
    if (!FB) { uid[n] = mail(n); continue; }
    const r = await fetch(ACC + 'accounts:signUp?key=x', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: mail(n), password: 'secret1', returnSecureToken: true }) });
    uid[n] = (await r.json()).localId;
  }
  for (const n of Object.keys(progress)) await cloud.set(uid[n], { s: JSON.stringify(progress[n]), t: T, v: 1, n: 3 });
  const P = await dev(first || state({}), null, Object.assign({ accounts: 1 }, opt)); await P.open();
  const h = { P, uid, cloud,
    type: (n) => P.p.evaluate(([e, f]) => { document.getElementById('acctEmail').value = e; document.getElementById('acctPass').value = 'secret1'; document.getElementById(f).click(); }, [mail(n), 'acctIn']),
    signIn: async (n) => { await P.click('#acctBtn'); await wait(500); await h.type(n); await wait(FB ? 5000 : 3200); },
    signOut: async (ms) => { await P.click('#acctOut'); await wait(ms || (FB ? 3000 : 1800)); },
    /* the question "Add this progress to the account?" */
    asked: () => P.p.evaluate(() => !document.getElementById('ownAsk').hidden),
    reply: async (yes, ms) => { if (!await h.asked()) throw new Error('no question on the screen'); await P.click(yes ? '#ownYes' : '#ownNo'); await wait(ms === undefined ? (FB ? 5000 : 3200) : ms); },
    free: () => P.p.evaluate(() => (JSON.parse(localStorage.getItem('wt-free')) || []).map((x) => Object.keys(x.prog.nl.st).sort())),
    phone: async () => { const s = await P.st(); return Object.keys((((s || {}).prog || {}).nl || {}).st || {}).sort(); },
    cloudWords: async (n) => { const d = await cloud.get(uid[n]); return d ? Object.keys(((JSON.parse(d.s).prog || {}).nl || {}).st || {}).sort() : null; },
    /* the learned words of a person, however they were answered */
    learn: async (n) => { await P.answer(n); return h.phone(); } };
  return h;
}
const cutPhone = async (x) => {
  const h = await setup(x, { bob: B3() }); await h.cloud.set(h.uid.anna, { s: JSON.stringify(state(words('a', 5))), t: T, v: 1 });
  await h.P.p.evaluate(([k, s, y]) => { localStorage.setItem(k, s); localStorage.setItem('wt-sync', y); }, [KEY, JSON.stringify(state(words('a', 9))), JSON.stringify({ uid: h.uid.anna, mt: T - 5000, st: T - 5000 })]);
  await h.P.open(); return h;
};
const A9 = () => state(words('a', 9, { m: SEC - 900 }), { days: { [DAY]: { c: 9, ok: 9, l: 9, ms: 9, tk: 0 } }, star: { nl: { a1: 1 } }, mine: { nl: [{ id: 'ma', w: 'annas', tr: 'Анна' }] }, groups: { nl: [{ id: 'ga', n: 'Anna', w: ['a1'] }] }, nick: 'Anna', prem: { until: Date.now() + 9e8 }, maxCombo: 33, ach: { a: 1 } });
const B3 = () => state(words('b', 3, { m: SEC - 900 }), { nick: 'Bob' });
const keys = (p, n) => Object.keys(words(p, n)).sort();
const notAnna = (o, what) => { const t = JSON.stringify(o); if (/"a\d"|nna|"ma"|"ga"/.test(t)) throw new Error(what + ' has data of Anna: ' + t.slice(0, 200)); };

const tests = {
  'Anna signs out, Bob signs in: he gets only his own progress': async (x) => {
    const h = await setup(x, { anna: A9(), bob: B3() }); await h.signIn('anna'); eq(await h.phone(), keys('a', 9), 'Anna on the phone');
    await h.signOut(); notAnna(await h.P.p.evaluate(() => JSON.stringify(localStorage)), 'phone after signing out'); eq(await h.phone(), [], 'words after signing out');
    await h.signIn('bob'); eq(await h.phone(), keys('b', 3), 'Bob on the phone'); const s = await h.P.st(); notAnna(s, 'Bob on the phone'); eq([s.nick, s.maxCombo || 0, count(s.days), (s.prem || {}).until], ['Bob', 0, 0, undefined], 'nickname, combo, days, premium');
    const d = JSON.parse((await h.cloud.get(h.uid.bob)).s); notAnna(d, 'Bob in the cloud'); eq(await h.cloudWords('bob'), keys('b', 3), 'Bob in the cloud'); eq(await h.cloudWords('anna'), keys('a', 9), 'Anna in the cloud');
  },
  'Anna comes back after Bob: all her progress is there, both keep studying': async (x) => {
    const h = await setup(x, { anna: A9(), bob: B3() }); await h.signIn('anna'); const a = await h.learn(2); eq(a.length, 11, 'Anna after 2 cards'); await h.signOut();
    await h.signIn('bob'); const b = await h.learn(1); eq(b.length, 4, 'Bob after 1 card'); await h.signOut();
    await h.signIn('anna'); eq(await h.phone(), a, 'Anna on the phone'); const s = await h.P.st(); eq([s.star.nl, s.mine.nl.length, s.nick, s.days[DAY].c], [{ a1: 1 }, 1, 'Anna', 11], 'star, own words, nickname, cards today');
    eq([await h.cloudWords('anna'), await h.cloudWords('bob')], [a, b], 'cloud');
  },
  'New account on a phone where Anna was signed in starts from zero': async (x) => {
    const h = await setup(x, { anna: A9() }); await h.signIn('anna'); await h.signOut(); await h.signIn('bob'); eq([await h.phone(), await h.cloudWords('bob')], [[], []], 'Bob'); notAnna(JSON.parse((await h.cloud.get(h.uid.bob)).s), 'Bob in the cloud');
  },
  'No internet at sign-out: unsent answers wait for Anna and never reach Bob': async (x) => {
    const h = await setup(x, { anna: A9(), bob: B3() }); await h.signIn('anna'); h.P.offline = true; const a = await h.learn(3); eq(a.length, 12, 'Anna offline'); await h.signOut(6000); eq(await h.phone(), [], 'phone after signing out');
    h.P.offline = false; await h.signIn('bob'); eq([await h.phone(), await h.cloudWords('bob')], [keys('b', 3), keys('b', 3)], 'Bob'); eq(await h.cloudWords('anna'), keys('a', 9), 'Anna in the cloud meanwhile'); await h.signOut();
    await h.signIn('anna'); eq([await h.phone(), await h.cloudWords('anna')], [a, a], 'Anna again'); eq(await h.P.p.evaluate(() => Object.keys(localStorage).filter((k) => /wt-acct/.test(k)).length), 0, 'copies left on the phone');
  },
  'Unsent answers of Anna are joined with what she did on another phone meanwhile': async (x) => {
    const h = await setup(x, { anna: A9(), bob: B3() }); await h.signIn('anna'); h.P.offline = true; const a = await h.learn(2); await h.signOut(6000); h.P.offline = false; await h.signIn('bob'); await h.signOut();
    const c = A9(); Object.assign(c.prog.nl.st, words('t', 4, { m: SEC })); await h.cloud.set(h.uid.anna, { s: JSON.stringify(c), t: Date.now(), v: 1, n: 8 });
    await h.signIn('anna'); eq(await h.cloudWords('anna'), a.concat(keys('t', 4)).sort(), 'cloud'); eq(count(await h.phone()), 15, 'phone');
  },
  'Quick switching: out and in again before anything has loaded': async (x) => {
    const h = await setup(x, { anna: A9(), bob: B3() }, { slow: 600 });
    const ready = async (sel) => { for (let i = 0; i < 80; i++) { if (await h.P.p.evaluate((s) => { const e = document.querySelector(s); return !!e && !e.hidden; }, sel).catch(() => false)) return; await wait(50); } throw new Error('not ready: ' + sel); };
    for (const n of ['anna', 'bob', 'anna', 'bob']) {
      await ready('#acctBtn'); await h.P.click('#acctBtn'); await wait(250); await h.type(n); await ready('#acctOut'); await h.P.click('#acctOut').catch(() => 0); await wait(120); await h.P.click('#acctOut').catch(() => 0);
      for (let i = 0; i < 60; i++) { await wait(100); if (await h.P.p.evaluate(() => document.getElementById('acctOut').hidden && !JSON.parse(localStorage.getItem('wt-sync') || '{}').own).catch(() => false)) break; }
      await wait(300);
    }
    await h.signIn('bob'); await wait(1500); eq([await h.phone(), await h.cloudWords('bob')], [keys('b', 3), keys('b', 3)], 'Bob'); eq(await h.cloudWords('anna'), keys('a', 9), 'Anna in the cloud');
    await h.signOut(3500); await h.signIn('anna'); await wait(1500); eq(await h.phone(), keys('a', 9), 'Anna');
  },
  'Sign-out right after an answer, while saving is slow': async (x) => {
    const h = await setup(x, { anna: A9(), bob: B3() }, { slow: 5000 }); await h.signIn('anna'); await wait(6000); const a = await h.learn(1); await h.signOut(6500); await h.signIn('bob'); await wait(5500);
    eq([await h.phone(), await h.cloudWords('bob')], [keys('b', 3), keys('b', 3)], 'Bob'); await h.signOut(6500); await h.signIn('anna'); await wait(6000); eq([await h.phone(), await h.cloudWords('anna')], [a, a], 'Anna');
  },
  'Session ended by itself: progress stays for Anna, Bob does not get it': async (x) => {
    const h = await setup(x, { anna: A9(), bob: B3() }); await h.signIn('anna'); await h.P.p.evaluate(() => window.WTFB.out()); await wait(600); await h.P.open(); eq(await h.phone(), keys('a', 9), 'phone without a session'); const a = await h.learn(1);
    await h.signIn('bob'); eq([await h.phone(), await h.cloudWords('bob')], [keys('b', 3), keys('b', 3)], 'Bob'); await h.signOut(); await h.signIn('anna'); eq([await h.phone(), await h.cloudWords('anna')], [a, a], 'Anna');
  },
  'Question, yes: progress made without an account is added once': async (x) => {
    const h = await setup(x, { anna: A9(), bob: B3() }, null, state(words('g', 2, { m: SEC }))); await h.signIn('bob'); eq(await h.cloudWords('bob'), keys('b', 3), 'cloud before the answer'); await h.reply(true);
    const b = keys('b', 3).concat(keys('g', 2)); eq([await h.phone(), await h.cloudWords('bob'), await h.free()], [b, b, []], 'Bob, left on the phone'); await h.P.open(); eq(await h.asked(), false, 'asked again');
    await h.signOut(); await h.signIn('anna'); eq(await h.asked(), false, 'Anna is asked'); eq([await h.phone(), await h.cloudWords('anna')], [keys('a', 9), keys('a', 9)], 'Anna');
  },
  'Question, no: Bob gets nothing of what Anna left in the old version; Anna gets everything back': async (x) => {
    const left = A9(); Object.assign(left.prog.nl.st, words('aa', 2)); const h = await setup(x, { anna: A9(), bob: B3() }, null, left); await h.signIn('bob'); notAnna(JSON.parse((await h.cloud.get(h.uid.bob)).s), 'Bob in the cloud before the answer'); await h.reply(false);
    const s = await h.P.st(); notAnna(s, 'Bob on the phone'); eq([await h.phone(), s.nick, count(s.days), s.maxCombo || 0, (s.prem || {}).until, count(s.ach || {})], [keys('b', 3), 'Bob', 0, 0, undefined, 0], 'Bob: words, nickname, days, combo, premium, achievements');
    const b = await h.learn(1); await h.P.pushed(); eq(await h.cloudWords('bob'), b, 'Bob in the cloud'); notAnna(JSON.parse((await h.cloud.get(h.uid.bob)).s), 'Bob in the cloud'); eq(await h.free(), [keys('a', 9).concat(keys('aa', 2)).sort()], 'kept on the phone');
    await h.signOut(); eq(await h.phone(), [], 'after signing out'); await h.signIn('anna'); await h.reply(true); const all = keys('a', 9).concat(keys('aa', 2)).sort(), a = await h.P.st(); eq([await h.phone(), await h.cloudWords('anna'), await h.free()], [all, all, []], 'Anna');
    eq([a.star.nl, a.mine.nl.length, a.nick, a.days[DAY].c, !!a.prem.until], [{ a1: 1 }, 1, 'Anna', 9, true], 'Anna: star, own words, nickname, cards, premium');
  },
  'Question, no answer: nothing is saved, it is asked again after reopening': async (x) => {
    const h = await setup(x, { bob: B3() }, null, A9()); await h.signIn('bob'); eq(await h.asked(), true, 'asked'); await wait(5000); await h.P.visible(false); await h.P.visible(true); eq(await h.cloudWords('bob'), keys('b', 3), 'cloud'); eq((await h.cloud.get(h.uid.bob)).n, 3, 'saves');
    await h.P.open(); if (FB) await wait(1500); eq(await h.asked(), true, 'asked after reopening'); await h.reply(false); eq([await h.phone(), await h.cloudWords('bob')], [keys('b', 3), keys('b', 3)], 'Bob');
  },
  'Question, signing in again: asked at every sign-in, not when the app is opened; nothing piles up': async (x) => {
    const h = await setup(x, { bob: B3() }, null, A9());
    for (let i = 0; i < 3; i++) { await h.signIn('bob'); await h.reply(false); await h.P.open(); eq([await h.asked(), await h.phone(), await h.free()], [false, keys('b', 3), [keys('a', 9)]], 'round ' + i); await h.signOut(); }
    eq(await h.cloudWords('bob'), keys('b', 3), 'Bob in the cloud');
  },
  'Question, new account: refusal starts from zero': async (x) => {
    const h = await setup(x, {}, null, A9()); await h.signIn('bob'); await h.reply(false); eq([await h.phone(), await h.cloudWords('bob')], [[], []], 'Bob'); notAnna(JSON.parse((await h.cloud.get(h.uid.bob)).s), 'Bob in the cloud');
  },
  'Question for each left progress separately': async (x) => {
    const h = await setup(x, { anna: A9(), bob: B3() }, null, state(words('g', 2, { m: SEC }))); await h.signIn('bob'); await h.reply(false); await h.signOut();
    await h.P.p.evaluate(([k, s]) => localStorage.setItem(k, s), [KEY, JSON.stringify(state(words('k', 3, { m: SEC })))]); await h.P.open();
    await h.signIn('anna'); await h.reply(true, 300); await h.reply(false); const a = keys('a', 9).concat(keys('k', 3)); eq([await h.phone(), await h.cloudWords('anna'), await h.free()], [a, a, [keys('g', 2)]], 'Anna, left on the phone');
    await h.signOut(); await h.signIn('bob'); await h.reply(true); eq([await h.cloudWords('bob'), await h.free()], [keys('b', 3).concat(keys('g', 2)), []], 'Bob');
  },
  'Question answered without internet: yes and no both work and are saved later': async (x) => {
    const h = await setup(x, { anna: A9(), bob: B3() }, null, state(words('g', 2, { m: SEC }))); await h.signIn('bob'); h.P.offline = true; await h.reply(false); eq([await h.phone(), await h.free()], [[], [keys('g', 2)]], 'no: phone, kept'); eq(await h.cloudWords('bob'), keys('b', 3), 'cloud');
    h.P.offline = false; await h.P.open(); if (FB) await wait(1500); eq(await h.phone(), keys('b', 3), 'Bob online'); await h.signOut();
    await h.signIn('anna'); h.P.offline = true; await h.reply(true); eq(await h.phone(), keys('g', 2), 'yes: phone'); eq(await h.cloudWords('anna'), keys('a', 9), 'cloud'); h.P.offline = false; await h.P.open(); if (FB) await wait(1500);
    const a = keys('a', 9).concat(keys('g', 2)); eq([await h.phone(), await h.cloudWords('anna'), await h.free()], [a, a, []], 'Anna online');
  },
  'Question also for a star, premium or statistics alone; no question on a new phone': async (x) => {
    for (const extra of [{ star: { nl: { a1: 1 } } }, { prem: { until: Date.now() + 9e8 } }, { days: { [DAY]: { c: 3, ok: 3 } } }, { nick: 'Anna' }]) {
      const h = await setup(x, { bob: B3() }, null, state({}, extra)); await h.signIn('bob'); await h.reply(false); const s = await h.P.st(); eq([count((s.star || {}).nl || {}), (s.prem || {}).until, count(s.days), s.nick], [0, undefined, 0, 'Bob'], Object.keys(extra)[0]);
    }
    const n = await setup(x, { bob: B3() }); await n.signIn('bob'); eq([await n.asked(), await n.phone()], [false, keys('b', 3)], 'new phone');
  },
  'Question, phone memory is full: a refusal deletes nothing and adds nothing': async (x) => {
    const h = await setup(x, { bob: B3() }, null, A9()); await h.signIn('bob'); await h.P.p.evaluate(() => { const f = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (/wt-free/.test(k)) throw new Error('full'); return f.call(this, k, v); }; });
    await h.reply(false); eq([await h.phone(), await h.cloudWords('bob')], [keys('a', 9), keys('b', 3)], 'phone, Bob in the cloud'); eq(await h.P.p.evaluate(() => document.getElementById('acctOut').hidden), true, 'Bob is signed out');
  },
  'Question in all 14 languages': async (x) => {
    const site = path.resolve(process.argv[2] || path.join(__dirname, '..')), en = ['Add this progress to the account?', 'There is progress on this device that was made without an account.', 'If you say no, it stays on this device and does not get into this account. We will ask again at the next sign-in.', 'Yes, add it', "No, don't add it"], seen = {};
    const h = await setup(x, { bob: B3() }, null, A9()); await h.P.p.setViewportSize({ width: 320, height: 568 }); await h.signIn('bob');
    for (const c of ['en', 'ru', 'uk', 'nl', 'de', 'es', 'fr', 'pt', 'it', 'pl', 'tr', 'ar', 'zh', 'hu']) {
      const d = c === 'en' ? null : JSON.parse(fs.readFileSync(path.join(site, 'i18n', c + '.json'), 'utf8')); await h.P.p.evaluate(([k, s]) => localStorage.setItem(k, s), [KEY, JSON.stringify(Object.assign(A9(), { native: c }))]); await h.P.open(); if (FB) await wait(1500);
      const r = await h.P.p.evaluate(() => { const q = (s) => document.querySelector('#ownAsk ' + s).textContent, b = document.querySelector('#ownAsk .mpbox'), in1 = (id) => { const e = document.getElementById(id), z = e.getBoundingClientRect(); return z.left >= 0 && z.right <= innerWidth && z.bottom <= innerHeight && e.scrollWidth <= e.clientWidth + 1 && document.elementFromPoint(z.left + z.width / 2, z.top + z.height / 2) === e; };
        return { shown: !document.getElementById('ownAsk').hidden, t: [q('#ownQ'), q('span'), q('small'), q('#ownYes'), q('#ownNo')], list: q('#ownList'), fits: b.scrollWidth <= b.clientWidth && in1('ownYes') && in1('ownNo') }; });
      if (process.env.SHOTS) await h.P.p.screenshot({ path: path.join(process.env.SHOTS, c + '.png') });
      eq(r.shown, true, c + ' shown'); eq(r.t, en.map((k) => (d ? d[k] : k)), c); eq(r.fits, true, c + ' buttons are on the screen'); if (!r.list.includes(d ? d['Words: {0}'].replace('{0}', '10') : 'Words: 10')) throw new Error(c + ' list: ' + r.list);
      r.t.forEach((t, i) => { if (!t || (d && t === en[i])) throw new Error(c + ' not translated: ' + en[i]); }); seen[r.t[0]] = 1;
    }
    eq(count(seen), 14, 'different questions');
  },
  'Phone updated from an older version while signed in': async (x) => {
    const h = await setup(x, { anna: A9(), bob: B3() }); const old = JSON.stringify({ uid: h.uid.anna, mt: T + 1000, st: T - 9e6 }), s = A9(); Object.assign(s.prog.nl.st, words('o', 2));
    await h.P.p.evaluate(([k, s, y]) => { localStorage.setItem(k, s); localStorage.setItem('wt-sync', y); }, [KEY, JSON.stringify(s), old]);
    await h.P.open(); await h.signIn('bob'); eq([await h.phone(), await h.cloudWords('bob')], [keys('b', 3), keys('b', 3)], 'Bob'); await h.signOut(); await h.signIn('anna'); eq(await h.cloudWords('anna'), keys('a', 9).concat(keys('o', 2)), 'Anna');
  },
  /* an updated phone whose first sync finds a cloud copy cut by an old app version (users/{uid}, see move.test.js) */
  'Old copy was cut: signing out before the answer keeps the phone\'s copy for Anna only': async (x) => {
    const h = await cutPhone(x); h.P.fail = (w) => !!w; await h.signIn('anna'); eq([await h.asked(), await h.phone()], [false, keys('a', 9)], 'no connection to the cloud: question, phone'); await h.signOut(6000); eq(await h.phone(), [], 'after signing out');
    h.P.fail = null; await h.signIn('bob'); eq([await h.asked(), await h.phone(), await h.cloudWords('bob')], [false, keys('b', 3), keys('b', 3)], 'Bob'); await h.signOut();
    await h.signIn('anna'); await h.reply(true); eq([await h.phone(), await h.cloudWords('anna')], [keys('a', 9), keys('a', 9)], 'Anna'); eq(Object.keys(JSON.parse((await h.cloud.old(h.uid.anna)).s).prog.nl.st), keys('a', 5), 'old copy');
  },
  'Old copy was cut, refused: offered again at the next sign-in of Anna, never to Bob': async (x) => {
    const h = await cutPhone(x); await h.signIn('anna'); await h.reply(false); eq([await h.phone(), await h.cloudWords('anna')], [keys('a', 5), keys('a', 5)], 'refused'); await h.P.open(); eq(await h.asked(), false, 'asked when the app is opened'); await h.signOut();
    await h.signIn('bob'); eq([await h.asked(), await h.phone(), await h.cloudWords('bob')], [false, keys('b', 3), keys('b', 3)], 'Bob'); await h.signOut();
    await h.signIn('anna'); await h.reply(false); await h.signOut(); await h.signIn('anna'); await h.reply(true); eq([await h.phone(), await h.cloudWords('anna')], [keys('a', 9), keys('a', 9)], 'accepted'); await h.signOut(); await h.signIn('anna'); eq([await h.asked(), await h.phone()], [false, keys('a', 9)], 'asked once more');
  },
  'Deleting an account removes its data from the phone; the next account starts clean': async (x) => {
    const h = await setup(x, { anna: A9(), bob: B3() }); await h.signIn('anna'); await h.P.click('#delYes'); await wait(3000); notAnna(await h.P.p.evaluate(() => JSON.stringify(localStorage)), 'phone'); eq(await h.cloudWords('anna'), null, 'Anna in the cloud');
    await h.signIn('bob'); eq([await h.phone(), await h.cloudWords('bob')], [keys('b', 3), keys('b', 3)], 'Bob');
  },
  'Deleting an account that has an old copy: both copies and everything on the phone are gone': async (x) => {
    const h = await cutPhone(x); await h.signIn('anna'); await h.reply(false); eq([!!await h.cloud.old(h.uid.anna), !!await h.cloud.now(h.uid.anna)], [true, true], 'before'); await h.P.click('#delYes'); await wait(FB ? 5000 : 3000);
    eq([await h.cloud.old(h.uid.anna), await h.cloud.now(h.uid.anna)], [null, null], 'cloud'); eq(await h.P.p.evaluate(() => /"a\d"/.test(JSON.stringify(localStorage))), false, 'words left on the phone');
  },
  'Account changed in another tab': async (x) => {
    const h = await setup(x, { anna: A9(), bob: B3() }); await h.signIn('anna'); const t = await h.P.p.context().newPage(); await t.addInitScript(() => { window.name = 'accounts'; }); await t.goto(h.P.p.url()); await wait(2000);
    await h.signOut(); await h.signIn('bob'); await wait(1500); await t.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); }); await wait(800);
    eq([await h.phone(), await h.cloudWords('bob'), await h.cloudWords('anna')], [keys('b', 3), keys('b', 3), keys('a', 9)], 'phone, Bob, Anna');
  },
  'Phone memory is full: Anna loses nothing and Bob gets nothing of hers': async (x) => {
    const h = await setup(x, { anna: A9(), bob: B3() }); await h.signIn('anna'); h.P.offline = true; const a = await h.learn(1);
    await h.P.p.evaluate(() => { const f = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (/wt-acct/.test(k)) throw new Error('full'); return f.call(this, k, v); }; });
    await h.signOut(6000); eq(await h.phone(), a, 'phone'); h.P.offline = false; await h.signIn('bob'); await h.signOut(); eq(await h.cloudWords('bob'), keys('b', 3), 'Bob in the cloud');
    await h.signIn('anna'); eq([await h.phone(), await h.cloudWords('anna')], [a, a], 'Anna');
  }
};
runTests(tests);
