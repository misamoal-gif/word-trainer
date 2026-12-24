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
    LocalNotifications: { checkPermissions: () => ({ display: 'prompt' }), requestPermissions: () => ({ display: phone.notify }), cancel: () => ({}), createChannel: () => ({}), schedule: (o) => ({ notifications: o.notifications }) },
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
async function open(state) {
  const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true }), p = await ctx.newPage();
  p.errors = []; p.outside = [];
  p.on('pageerror', (e) => p.errors.push(e.message));
  p.on('request', (r) => { if (!r.url().startsWith(url) && !/^(data|blob):/.test(r.url())) p.outside.push(r.url()); });
  await p.addInitScript(`if (window === top) { (${fakePhone})();\n${bridge}\nwindow.Capacitor.PluginHeaders = window.phone.headers; }`);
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
    const p = await open(READY); await p.study(); eq(await p.screen(), 'study', 'screen');
    eq(await p.evaluate(() => window.Capacitor.getPlatform()), 'android', 'platform');
    eq(p.outside, [], 'outside requests');
    eq(await p.evaluate(() => navigator.serviceWorker ? navigator.serviceWorker.getRegistrations().then((r) => r.length) : 0), 0, 'service workers'); return p;
  },
  'every language, translation, sentence file and a recording of each language is inside': async () => {
    const p = await open(READY);
    eq(await p.evaluate(async () => { const bad = [], get = (f) => fetch(f).then((r) => { if (!r.ok) bad.push(f); return r.json(); });
      const d = {}; for (const c of ['en', 'nl', 'tr', 'es', 'uk', 'fr', 'de', 'pt', 'it', 'pl', 'zh', 'ar', 'hu']) { d[c] = await get('data/' + c + '.json'); await get('ex/' + c + '.json'); }
      for (const c of ['ru', 'uk', 'nl', 'de', 'es', 'fr', 'pt', 'it', 'pl', 'tr', 'ar', 'zh', 'hu']) await get('i18n/' + c + '.json');
      await get('dialogs.json'); return bad; }), [], 'missing files'); return p;
  },
  'a word plays from its recording': async () => {
    const p = await open(READY); const got = []; p.on('response', (r) => { if (/audio\//.test(r.url())) got.push(r.status()); });
    await p.study(); await p.evaluate(() => { const b = [...document.querySelectorAll('#study .listen button, #study .chip')].find((x) => x.offsetParent && !/🎤/.test(x.textContent)); b.click(); }); await wait(500);
    if (!got.length || got.some((s) => s >= 400)) throw new Error('recording: ' + JSON.stringify(got)); return p;
  },
  'voices: the phone\'s voices, without internet first; chosen voice is used': async () => {
    const p = await open(READY); await p.tap1('#btnStart'); await p.tap1('#btnSet');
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
    const n = (await p.calls('LocalNotifications.schedule'))[0].notifications[0]; eq([n.schedule.on, n.title, n.isExactNotification], [{ hour: 20, minute: 15 }, 'Час для слів 🔥', false], 'notification');
    eq(await p.text('#setRemV'), 'Щодня о 20:15', 'label'); await p.tap1('#remOff'); eq(await p.text('#setRemV'), 'Вимк.', 'label off'); return p;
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
