/* Checks app/www in desktop Chromium with Capacitor's real Android bridge and a simulated phone behind it (voices, microphone,
   notifications, sharing, Back button). No network except the local files. Usage: npm run www && npm test
   A real phone is checked by scripts/check-device.mjs. */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { extname, join, resolve } from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');
const app = resolve(import.meta.dirname, '..'), www = join(app, 'www');
const bridge = await readFile(join(app, 'node_modules/@capacitor/android/capacitor/src/main/assets/native-bridge.js'), 'utf8');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.mp3': 'audio/mpeg', '.png': 'image/png' };
const srv = createServer(async (q, a) => {
  const u = decodeURIComponent(q.url.split('?')[0]);
  try { const b = await readFile(join(www, u === '/' ? 'index.html' : u)); a.writeHead(200, { 'content-type': TYPES[extname(u) || '.html'] || 'text/plain' }); a.end(b); } catch { a.writeHead(404); a.end(); }
});
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const url = `http://localhost:${srv.address().port}/`;

/* what the phone does; window.phone.calls keeps every call the app makes */
function fakePhone() {
  const phone = window.phone = { calls: [], heard: ['hond'], mic: 'granted', notify: 'granted', speak: null, google: { idToken: 'token' }, listeners: {} };
  const methods = {
    TextToSpeech: { getSupportedVoices: () => ({ voices: [{ voiceURI: 'nl-nl-x-dma-network', name: 'Dutch', lang: 'nl-NL', localService: false }, { voiceURI: 'nl-nl-x-tfb-local', name: 'Dutch', lang: 'nl-NL', localService: true }] }), speak: () => { if (phone.speak) throw phone.speak; return {}; }, stop: () => ({}) },
    SpeechRecognition: { available: () => ({ available: true }), checkPermissions: () => ({ speechRecognition: 'prompt' }), requestPermissions: () => ({ speechRecognition: phone.mic }), start: () => { if (!phone.heard) throw { message: 'No match' }; return { matches: phone.heard }; }, stop: () => ({}) },
    LocalNotifications: { checkPermissions: () => ({ display: phone.allowed ? 'granted' : 'prompt' }), requestPermissions: () => ({ display: phone.notify }), cancel: () => ({}), createChannel: () => ({}), schedule: (o) => ({ notifications: o.notifications }) },
    Share: { share: () => ({}) }, App: { minimizeApp: () => ({}), addListener: 0, removeListener: 0 },
    GoogleSignIn: { signIn: () => { if (!phone.google) throw { message: 'canceled', code: 'CANCELED' }; return phone.google; } }
  };
  const reply = (m, o) => setTimeout(() => window.Capacitor.fromNative({ callbackId: m.callbackId, pluginId: m.pluginId, methodName: m.methodName, save: false, ...o }), 0);
  window.androidBridge = { postMessage: (s) => {
    const m = JSON.parse(s); if (!m.pluginId) return;
    phone.calls.push([m.pluginId + '.' + m.methodName, m.options]);
    if (m.methodName === 'addListener') { phone.listeners[m.options.eventName] = m; return; }
    try { reply(m, { success: true, data: methods[m.pluginId][m.methodName](m.options) }); } catch (e) { reply(m, { success: false, error: { message: e.message, code: e.code } }); }
  } };
  phone.back = () => reply(phone.listeners.backButton, { success: true, save: true, data: { canGoBack: false } });
  window.Capacitor = { DEBUG: false, isLoggingEnabled: false, Plugins: {} };
  phone.headers = Object.entries(methods).map(([name, ms]) => ({ name, methods: Object.keys(ms).map((n) => ({ name: n, rtype: n === 'addListener' ? 'callback' : 'promise' })) }));
}

const browser = await chromium.launch();
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: ${JSON.stringify(a)}, expected ${JSON.stringify(b)}`); };
const READY = { native: 'uk', target: 'nl', skin: 'sunset', play: 'see_cards', flags: { tour: 1, gpick: 1, stats: 0 }, placed: { nl: 'skipped' }, prog: { nl: { t: 0, st: {} } }, days: {} };
const EN = { ...READY, target: 'en', placed: { en: 'skipped' }, prog: { en: { t: 0, st: {} } } };
/* the site with the languages to download, as it is after publishing; net.on = false: no internet; net.cut: the third part stops halfway */
const SITE = 'https://misamoal-gif.github.io/word-trainer/packs/', packs = join(app, '../packs');
async function site(p) {
  p.net = { on: true, got: [] };
  await p.route(SITE + '**', async (r) => {
    const f = r.request().url().slice(SITE.length); if (!p.net.on) { await r.abort('internetdisconnected'); return; }
    if (p.net.hold) await wait(p.net.hold);
    p.net.got.push(f); let body = await readFile(join(packs, f)); if (p.net.index && f === 'index.json') body = JSON.stringify(p.net.index);
    if (p.net.cut && /-3\.bin$/.test(f)) body = body.subarray(0, body.length >> 1);
    await r.fulfill({ body, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/octet-stream' } }).catch(() => {});
  });
}
async function open(state) {
  const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true }), p = await ctx.newPage();
  p.errors = []; p.outside = [];
  p.on('pageerror', (e) => p.errors.push(e.message));
  p.on('request', (r) => { if (!r.url().startsWith(url) && !/^(data|blob):/.test(r.url())) p.outside.push(r.url()); });
  await p.addInitScript(`if (window === top) { (${fakePhone})();\n${bridge}\nwindow.Capacitor.PluginHeaders = window.phone.headers; }`);
  await site(p);
  if (state) await p.addInitScript((s) => { if (window === top && !localStorage.getItem('test')) { localStorage.setItem('test', 1); localStorage.setItem('woordtrainer-v2', s); } }, JSON.stringify(state));
  await p.goto(url); await wait(700);
  p.tap1 = async (s) => { await p.evaluate((q) => document.querySelector(q).click(), s); await wait(350); };
  p.calls = (n) => p.evaluate((k) => window.phone.calls.filter((c) => c[0] === k).map((c) => c[1]), n);
  p.back1 = async () => { await p.evaluate(() => window.phone.back()); await wait(300); };
  p.screen = () => p.evaluate(() => document.querySelector('main > section:not([hidden])').id);
  p.text = (s) => p.evaluate((q) => document.querySelector(q).textContent, s);
  p.study = async () => { await p.tap1('#btnStart'); await p.tap1('#lvlList .tile:nth-child(2)'); await p.tap1('#modePick:not([hidden]) .mpopt.on'); };
  return p;
}

const tests = {
  'runs as the Android app and asks nothing outside the phone': async () => {
    const p = await open(EN); await p.study(); eq(await p.screen(), 'study', 'screen');
    eq(await p.evaluate(() => window.Capacitor.getPlatform()), 'android', 'platform');
    eq(p.outside, [], 'outside requests');
    eq(await p.evaluate(() => navigator.serviceWorker ? navigator.serviceWorker.getRegistrations().then((r) => r.length) : 0), 0, 'service workers'); return p;
  },
  'every language, translation, and sentence file is inside': async () => {
    const p = await open(READY);
    eq(await p.evaluate(async () => { const bad = [], get = (f) => fetch(f).then((r) => { if (!r.ok) bad.push(f); return r.json(); });
      const d = {}; for (const c of ['en', 'us', 'nl', 'tr', 'es', 'uk', 'fr', 'de', 'pt', 'it', 'pl', 'zh', 'ar', 'hu', 'ru']) { d[c] = await get('data/' + c + '.json'); await get('ex/' + c + '.json'); }
      for (const c of ['ru', 'uk', 'nl', 'de', 'es', 'fr', 'pt', 'it', 'pl', 'tr', 'ar', 'zh', 'hu']) await get('i18n/' + c + '.json');
      await get('dialogs.json'); return bad; }), [], 'missing files'); return p;
  },
  'a word plays from its recording': async () => {
    const p = await open(EN); const got = []; p.on('response', (r) => { if (/audio\//.test(r.url())) got.push(r.status()); });
    await p.study(); await p.evaluate(() => { const b = [...document.querySelectorAll('#study .listen button, #study .chip')].find((x) => x.offsetParent && !/🎤/.test(x.textContent)); b.click(); }); await wait(500);
    if (!got.length || got.some((s) => s >= 400)) throw new Error('recording: ' + JSON.stringify(got)); return p;
  },
  'voices: the phone\'s voices, without internet first; chosen voice is used': async () => {
    const p = await open(READY); await p.tap1('#btnStart'); await p.tap1('#btnSet'); await p.tap1('#setSound');
    eq(await p.evaluate(() => [...document.querySelectorAll('#voiceSel option')].slice(1).map((o) => o.value)), ['Google TFB', 'Google DMA (internet)'], 'voices');
    await p.tap1('#voiceTest'); let c = await p.calls('TextToSpeech.speak'); eq([c.length, c[0].voice, c[0].lang], [1, 1, 'nl-NL'], 'best voice');
    await p.selectOption('#voiceSel', 'Google DMA (internet)'); await wait(300); c = await p.calls('TextToSpeech.speak'); eq(c.at(-1).voice, 0, 'chosen voice'); return p;
  },
  'microphone: right word, silence, no permission': async () => {
    const p = await open(READY), hear = () => p.evaluate(() => new Promise((ok) => { const r = new window.SpeechRecognition(); r.lang = 'nl-NL'; r.onresult = (e) => ok(e.results[0][0].transcript); r.onerror = (e) => ok(e.error); r.onend = () => {}; r.start(); }));
    eq(await hear(), 'hond', 'heard'); await p.evaluate(() => { window.phone.heard = null; }); eq(await hear(), 'no-speech', 'silence');
    await p.evaluate(() => { window.phone.mic = 'denied'; }); eq(await hear(), 'not-allowed', 'permission'); return p;
  },
  'daily reminder: on, off, refused': async () => {
    const p = await open(READY); await p.tap1('#btnStart'); await p.tap1('#btnSet'); await p.tap1('#setRem');
    await p.evaluate(() => { window.phone.notify = 'denied'; }); await p.tap1('#remGo'); eq((await p.calls('LocalNotifications.schedule')).length, 0, 'scheduled without permission');
    eq(await p.evaluate(() => document.querySelector('#remMsg').hidden), false, 'explanation hidden');
    await p.evaluate(() => { window.phone.notify = 'granted'; document.querySelector('#remTime').value = '20:15'; }); await p.tap1('#remGo');
    const n = (await p.calls('LocalNotifications.schedule'))[0].notifications, at = n.map((x) => new Date(x.schedule.at));
    eq([n[0].title, n[0].body, n[0].isExactNotification, n.every((x) => x.id > 0 && x.id <= 30), n.length >= 29], ['Час для слів 🔥', 'Вистачить 5 хвилин, щоб не перервати серію.', false, true, true], 'notifications');
    eq(at.every((d, i) => d.getHours() === 20 && d.getMinutes() === 15 && (!i || d.getDate() !== at[i - 1].getDate())), true, 'one a day at the chosen time');
    eq(await p.text('#setRemV'), 'Щодня о 20:15', 'label'); await p.tap1('#remOff'); eq(await p.text('#setRemV'), 'Вимк.', 'label off'); return p;
  },
  'daily reminder says how many words wait on each day, again each time the app is left': async () => {
    const now = Date.now(), DAY = 864e5, st = { a: { s: 'learn', lv: 0, due: 5 }, b: { s: 'learn', lv: 3, at: now - 1000 }, c: { s: 'learn', lv: 4, at: now + 2.5 * DAY }, d: { s: 'done' } };
    const p = await open({ ...READY, prog: { nl: { t: 9, st } } }); await p.tap1('#btnStart');
    const leave = async () => { await p.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); delete document.hidden; }); await wait(300); };
    await leave(); eq((await p.calls('LocalNotifications.schedule')).length, 0, 'scheduled although off');
    await p.evaluate(() => localStorage.setItem('wt-app-reminder', '23:59')); await p.evaluate(() => { window.phone.notify = 'granted'; }); await leave();
    eq((await p.calls('LocalNotifications.schedule')).length, 0, 'asked for permission on leaving');
    await p.evaluate(() => { window.phone.allowed = true; }); await leave();
    const n = (await p.calls('LocalNotifications.schedule')).at(-1).notifications, body = (d) => n.filter((x) => new Date(x.schedule.at) - now > d * DAY)[0].body;
    eq([body(0), body(4)], ['Слів на повторення: 2', 'Слів на повторення: 3'], 'numbers'); return p;
  },
  'Back button goes one screen back and leaves from the menu': async () => {
    const p = await open(READY); await p.study(); await p.back1(); eq(await p.screen(), 'menu', 'from study');
    await p.tap1('#btnSet'); await p.tap1('#setPrivacy'); eq(await p.evaluate(() => document.querySelector('#appPage').dataset.page), 'privacy.html', 'privacy page');
    await p.back1(); eq([await p.evaluate(() => !!document.querySelector('#appPage')), await p.screen()], [false, 'settings'], 'from privacy');
    await p.back1(); eq(await p.screen(), 'menu', 'from settings'); eq((await p.calls('App.minimizeApp')).length, 0, 'left too early');
    await p.tap1('#lvlList .tile:nth-child(2)'); await p.back1(); eq(await p.evaluate(() => document.querySelector('#modePick').hidden), true, 'mode question');
    await p.back1(); eq((await p.calls('App.minimizeApp')).length, 1, 'leave'); return p;
  },
  'terms, privacy policy and account deletion open over the app; Back returns to the same screen': async () => {
    const p = await open(READY), page = () => p.evaluate(() => { const f = document.querySelector('#appPage'); return f && f.lastChild.shadowRoot.querySelector('h1') && f.dataset.page; });
    await p.tap1('#btnSet'); await p.tap1('#setTerms'); eq(await page(), 'terms.html', 'terms in settings');
    await p.back1(); eq([await page(), await p.screen()], [null, 'settings'], 'back to settings'); await p.back1();
    await p.evaluate(() => { document.querySelectorAll('main > section').forEach((s) => { s.hidden = s.id !== 'league'; }); document.querySelector('#lgJoin').hidden = false; });
    await p.tap1('#league .lgterms'); eq(await page(), 'terms.html', 'terms in the league');
    const press = (h) => p.evaluate((q) => document.querySelector('#appPage').lastChild.shadowRoot.querySelector(`a[href="${q}"]`).click(), h);
    await press('#uk'); eq(await p.evaluate(() => document.querySelector('#appPage').lastChild.scrollTop > 500), true, 'jump to a language');
    if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/terms.png' });
    await press('privacy.html'); await wait(300); eq(await page(), 'privacy.html', 'from terms to privacy');
    await press('delete-account.html'); await wait(300); eq(await page(), 'delete-account.html', 'from privacy to account deletion');
    await p.back1(); eq([await page(), await p.screen()], [null, 'league'], 'back to the league');
    for (const f of ['terms', 'privacy']) { /* every link inside these pages leads to a page that is in the app */
      const bad = await p.evaluate(async (n) => { const d = new DOMParser().parseFromString(await (await fetch(n + '.html')).text(), 'text/html'), out = [];
        for (const a of d.querySelectorAll('a[href$=".html"]')) if (!(await fetch(a.getAttribute('href'))).ok) out.push(a.getAttribute('href')); return out; }, f);
      eq(bad, [], 'links in ' + f);
    }
    return p;
  },
  'progress is still there after a restart': async () => {
    const p = await open(READY); await p.study(); await p.tap1('#opts [data-right]'); await wait(700); await p.reload(); await wait(600);
    eq(await p.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('woordtrainer-v2')).prog.nl.st).length), 1, 'words'); return p;
  },
  'Google sign-in opens the phone\'s window; closing it is not an error': async () => {
    const p = await open(READY); await p.route(/googleapis\.com/, (r) => r.abort()); await p.tap1('#btnStart'); await p.tap1('#btnSet'); await p.tap1('#acctBtn'); await wait(500);
    await p.evaluate(() => { window.phone.google = null; }); await p.tap1('#acctGoogle'); await wait(300);
    const c = await p.calls('GoogleSignIn.signIn'); eq(c.length, 1, 'calls'); if (!/^380782741273-.*googleusercontent\.com$/.test(c[0].serverClientId)) throw new Error('client id');
    eq(await p.evaluate(() => window.WTFB.user()), null, 'user'); return p;
  },
  'a language is downloaded when it is picked, then works without internet, also after a restart': async () => {
    const p = await open(); const shot = async (n) => { if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${n}.png` }); };
    await p.tap1('#btnStart'); if (await p.screen() === 'skinPick') await p.tap1('#skinPick button.primary');
    if (await p.screen() === 'goalPick') await p.tap1('#goalList .mpopt');
    eq(await p.screen(), 'natPick', 'first question'); eq(await p.evaluate(() => document.querySelectorAll('#natList .lang').length), 14, 'native languages');
    await p.evaluate(() => [...document.querySelectorAll('#natList .lang')].find((b) => /Русский/.test(b.textContent)).click()); await wait(500);
    eq(await p.screen(), 'pick', 'languages'); await shot('pick');
    const labels = await p.evaluate(() => [...document.querySelectorAll('#langList .lang')].map((b) => b.querySelector('.pack').textContent));
    eq([labels.length, labels.filter((t) => t === '✓ На телефоне').length, labels.filter((t) => /^⬇ \d+ MB$/.test(t)).length], [14, 3, 11], 'labels ' + labels);
    eq(p.net.got, [], 'nothing downloaded yet');
    const pick = (n) => p.evaluate((q) => [...document.querySelectorAll('#langList .lang')].find((b) => b.textContent.includes(q)).click(), n);
    p.net.on = false; await pick('Nederlands'); await wait(500); eq(await p.evaluate(() => [document.querySelector('#packErr').hidden, document.querySelector('#packErr').textContent]), [false, 'Не удалось скачать. Проверь интернет и попробуй ещё раз.'], 'no internet'); await shot('pack-error');
    await p.back1(); eq([await p.screen(), await p.evaluate(() => document.querySelector('#packBox').hidden), await p.evaluate(() => JSON.parse(localStorage.getItem('woordtrainer-v2')).target)], ['pick', true, ''], 'Back cancels');
    p.net.on = true; p.net.cut = true; await pick('Nederlands'); await p.waitForSelector('#packErr:not([hidden])'); eq(await p.screen(), 'pick', 'broken connection');
    p.net.cut = false; p.net.got = []; p.net.hold = 600; await p.tap1('#packAgain'); await wait(500); await shot('pack-progress'); p.net.hold = 0; await p.waitForSelector('#packBox', { state: 'hidden' }); await wait(700);
    eq([p.net.got.some((f) => /-[12]\.bin/.test(f)), p.net.got.filter((f) => /\.bin/.test(f)).length], [false, 3], 'goes on from what is already here');
    eq(await p.screen(), 'ltest', 'level test after the download');
    p.net.on = false; await p.reload(); await wait(700); eq(await p.evaluate(() => window.WTPACK.state('nl')), 'ok', 'after a restart');
    const bad = await p.evaluate(async () => { /* every recording and picture of the language opens */
      const out = [], key = (t) => { let h = 0x811c9dc5; for (const b of new TextEncoder().encode(t)) { h ^= b; h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, '0'); };
      const words = await (await fetch('data/nl.json')).json(); let n = 0;
      for (const w of words.slice(0, 400)) { const u = window.WTPACK.audio('nl', key(w[0])); if (!u.startsWith('blob:')) continue; const b = await (await fetch(u)).blob(); if (b.type !== 'audio/mpeg' || b.size < 1000) out.push(w[0]); n++; }
      if (n < 350) out.push('only ' + n + ' recordings');
      for (const f of new Set(Object.values(await (await fetch('pics/nl.json')).json()))) { const i = new Image(); i.src = window.WTPACK.pic(f); await i.decode().catch(() => out.push(f)); }
      const a = new Audio(window.WTPACK.audio('nl', key(words[0][0]))); await a.play().catch((e) => out.push('play ' + e.message));
      return out; });
    eq(bad, [], 'recordings and pictures'); return p;
  },
  'progress from an older app: the menu offers the download, study works without it': async () => {
    const p = await open(READY); await p.tap1('#btnStart'); eq(await p.evaluate(() => [document.querySelector('#packAsk').hidden, document.querySelector('#packAsk b').textContent]), [false, 'Завантажити озвучення та картинки'], 'offer');
    if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/menu-offer.png' });
    await p.tap1('#packAsk'); await p.waitForSelector('#packBox', { state: 'hidden' }); await wait(300); eq(await p.evaluate(() => document.querySelector('#packAsk').hidden), true, 'offer gone');
    /* the site gets a better version */
    const list = JSON.parse(await readFile(join(packs, 'index.json'), 'utf8')); list.nl = { ...list.nl, v: '00000000' }; p.net.index = list;
    await p.reload(); await wait(600); await p.tap1('#btnStart'); await wait(400); eq(await p.evaluate(() => [document.querySelector('#packAsk').hidden, document.querySelector('#packAsk b').textContent]), [false, 'Завантажити нове озвучення та картинки'], 'new version');
    return p;
  },
  'invite link leads to the site': async () => {
    const p = await open(READY); const h = await p.evaluate(() => document.documentElement.innerHTML.includes("'https://misamoal-gif.github.io/word-trainer/?ref='")); eq(h, true, 'address');
    await p.evaluate(() => navigator.share({ title: 't', text: 'x', url: 'https://e.x/' })); eq((await p.calls('Share.share')).length, 1, 'share'); return p;
  }
};
let bad = 0;
await Promise.all(Object.entries(tests).map(async ([name, f]) => {
  try { const p = await f(); if (p.errors.length) throw new Error('page error: ' + p.errors[0]); console.log('ok  ', name); await p.context().close(); } catch (e) { bad++; console.log('FAIL', name, '\n       ', e.message.slice(0, 300)); }
}));
console.log(`${Object.keys(tests).length - bad} passed, ${bad} failed`);
await browser.close(); srv.close(); process.exit(bad ? 1 : 0);
