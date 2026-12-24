/* League: terms of use before joining, reporting and hiding a player. Opens the real app in Chromium with a simulated
   cloud (no network, no Firebase account): node tests/league.test.js [site folder]
   SHOTS=<folder>: also save pictures of the screens. Needs the playwright package. */
const { runTests, wait, words, state, eq } = require('./devices.js');
const synced = { uid: 'U1', mt: Date.now(), st: Date.now() };
const today = new Date().toLocaleDateString('sv');
const learner = (extra) => state(words('x', 5), Object.assign({ days: { [today]: { c: 48, ok: 40, l: 5, ms: 1000 } } }, extra));
const joined = { nick: 'Ira', flags: { tour: 1, gpick: 1, stats: 0, terms: 1 } };

/* opens the league with three other players in every list */
async function league(dev, st, opt) {
  const A = await dev(st, synced);
  await A.p.addInitScript((fail) => {
    window.sent = []; window.put = [];
    let real; Object.defineProperty(window, 'WTFB', { configurable: true, get: () => real, set: (v) => {
      const list = [{ id: 'P1', n: 'Bad <b>word</b>', c: 90 }, { id: 'P2', n: 'Olena', c: 61 }, { id: 'P3', n: 'You', c: 12 }];
      real = Object.assign(v, { leaguePut: async (k, u, d) => { window.put.push(d); }, leagueGet: async () => list.map((x) => ({ ...x })), top: async () => list.map((x) => ({ ...x })),
        rankOf: async () => 4, refs: async () => [], frList: async () => ['P1', 'P2', 'P3'], frAdd: async () => {},
        feedback: async (d) => { if (fail) throw new Error('offline'); window.sent.push(d); } });
    } });
  }, !!(opt && opt.fail));
  await A.open(); await A.click('#btnStart'); await wait(900); await A.click('#btnLeague'); await wait(500);
  A.see = (sel) => A.p.evaluate((s) => { const e = document.querySelector(s); return !!e && e.offsetParent !== null; }, sel);
  A.names = () => A.p.evaluate(() => [...document.querySelectorAll('#lgRows .lgn')].map((e) => e.textContent));
  A.more = async (n) => { await A.p.evaluate((n) => [...document.querySelectorAll('#lgRows .lgrow')].find((r) => r.querySelector('.lgn').textContent === n).querySelector('.lgmore').click(), n); await wait(150); };
  A.press = async (t) => { await A.p.evaluate((t) => [...document.querySelectorAll('#lgRows .lgact button')].find((b) => b.textContent === t).click(), t); await wait(300); };
  A.shot = (name) => (process.env.SHOTS ? A.p.screenshot({ path: process.env.SHOTS + '/' + name + '.png' }) : null);
  A.got = (k) => A.p.evaluate((k) => window[k], k);
  return A;
}

runTests({
  'New player: nothing is shown or sent before "I agree, join"': async ({ dev }) => {
    const A = await league(dev, learner());
    eq([await A.see('#lgJoin'), await A.see('#lgNick'), await A.see('#lgTabs'), await A.names(), await A.got('put')], [true, true, false, [], []], 'before joining');
    await A.shot('1-join');
    await A.click('#lgJoinGo'); await wait(200); eq([await A.see('#lgJoin'), await A.got('put')], [true, []], 'without a name');
    await A.p.fill('#lgNick', '  Ira   K '); await A.click('#lgJoinGo'); await wait(500);
    eq([await A.see('#lgJoin'), (await A.st()).nick, (await A.st()).flags.terms, (await A.got('put'))[0]], [false, 'Ira K', 1, { n: 'Ira K', c: 48 }], 'after joining');
    eq((await A.names()).length, 4, 'players');
  },
  'Player from an older version is asked once and keeps the name': async ({ dev }) => {
    const A = await league(dev, learner({ nick: 'Ira' }));
    eq([await A.see('#lgJoin'), await A.see('#lgNick'), await A.got('put')], [true, false, []], 'before');
    await A.click('#lgJoinGo'); await wait(500); eq([(await A.st()).nick, (await A.got('put')).length], ['Ira', 2], 'after');
    await A.click('#backLg'); await wait(200); await A.click('#btnLeague'); await wait(300); eq(await A.see('#lgJoin'), false, 'asked again');
  },
  'Report: needs a reason, is saved with name and player, hides the player': async ({ dev }) => {
    const A = await league(dev, learner(joined)); await A.shot('2-league');
    await A.more('Bad <b>word</b>'); await A.shot('3-report');
    await A.press('Пожаловаться на имя'); eq([(await A.got('sent')).length, (await A.names())[0]], [0, 'Bad <b>word</b>'], 'without a reason');
    await A.press('Оскорбительное имя'); await A.press('Пожаловаться на имя');
    const d = (await A.got('sent'))[0]; eq([d.m, Object.keys(d).sort()], ['[name] offensive | Bad <b>word</b> | P1', ['e', 'm', 'nat', 't', 'tgt', 'u', 'ui']], 'report');
    eq(await A.names(), ['Скрытый игрок', 'Olena', 'Ira', 'You'], 'list'); await A.shot('4-hidden');
    await A.p.evaluate(() => document.querySelector('#lgTabs [data-t=week]').click()); await wait(400); eq((await A.names())[0], 'Скрытый игрок', 'top 10');
    await A.open(); await A.click('#btnStart'); await wait(900); await A.click('#btnLeague'); await wait(500); eq((await A.names())[0], 'Скрытый игрок', 'after a restart');
  },
  'Report without internet: says so and hides nothing': async ({ dev }) => {
    const A = await league(dev, learner(joined), { fail: true }); await A.more('Olena'); await A.press('Личные данные'); await A.press('Пожаловаться на имя');
    eq([(await A.names())[1], await A.p.evaluate(() => /Проверь/.test(document.querySelector('.lgact').textContent))], ['Olena', true], 'screen');
    await A.press('Пожаловаться на имя'); eq((await A.names())[1], 'Olena', 'second try');
  },
  'Only hide, then show again; one menu at a time; none for yourself': async ({ dev }) => {
    const A = await league(dev, learner(joined)); eq(await A.p.evaluate(() => document.querySelectorAll('.lgrow.me .lgmore').length), 0, 'own row');
    await A.more('Olena'); await A.more('You'); eq(await A.p.evaluate(() => document.querySelectorAll('.lgact').length), 1, 'menus'); await A.more('You'); eq(await A.see('.lgact'), false, 'closed');
    await A.more('Olena'); await A.press('Только скрыть игрока'); eq([(await A.names())[1], await A.got('sent')], ['Скрытый игрок', []], 'hidden');
    await A.more('Скрытый игрок'); await A.press('Показать снова'); eq((await A.names())[1], 'Olena', 'shown');
  }
});
