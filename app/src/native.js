/* Word Trainer inside the Android and iPhone app. Runs before the page's own code and gives it, through the phone, what a
   browser would give: voices, speech recognition, sharing, Google sign-in. Also the Back button and the daily reminder.
   The page itself (index.html in the repository root) is the same as on the site; scripts/build-www.mjs makes the few edits. */
import { Capacitor, registerPlugin } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Share } from '@capacitor/share';
import { LocalNotifications } from '@capacitor/local-notifications';
import { TextToSpeech } from '@capacitor-community/text-to-speech';
import { SpeechRecognition } from '@capacitor-community/speech-recognition';
import './packs.js';

const STATE = 'woordtrainer-v2', REMINDER = 'wt-app-reminder';
const ANDROID = Capacitor.getPlatform() === 'android';
const $ = (id) => document.getElementById(id);
const shown = (id) => { const e = $(id); return !!e && !e.hidden; };
const put = (name, value) => { try { Object.defineProperty(window, name, { value, configurable: true, writable: true }); } catch (e) { window[name] = value; } };

/* ---------- Google sign-in ---------- */
/* Android: MainActivity's GoogleSignIn plugin. iPhone: waits for the Apple account and its own client id (see README). */
const GoogleSignIn = registerPlugin('GoogleSignIn');
window.WTNATIVE = {
  google: () => GoogleSignIn.signIn({ serverClientId: '380782741273-atea779vraodkfg37g8kqiroo429jv7p.apps.googleusercontent.com' }).then((r) => r.idToken, (e) => {
    const c = e && e.code;
    throw { code: c === 'CANCELED' ? 'auth/popup-closed-by-user' : c === 'NETWORK' ? 'auth/network-request-failed' : 'auth/internal-error', message: e && e.message };
  })
};

/* ---------- voices (Android's web view has none; on the iPhone the web view's own voices work) ---------- */
if (ANDROID) {
  let voices = [], turn = 0;
  const events = new EventTarget();
  /* the phone gives every voice of a language the same name; the app remembers the chosen voice by its name, so make it unique.
     Not the word "online": the page's voiceScore() takes it for a sign of a better voice, and these need internet */
  const label = (v) => {
    const m = /-x-([a-z0-9]+)-/i.exec(v.voiceURI);
    return (m ? 'Google ' + m[1].toUpperCase() : /-language$/.test(v.voiceURI) ? 'Google ' + v.lang : v.voiceURI) + (v.localService ? '' : ' (internet)');
  };
  const synth = {
    speaking: false, pending: false, paused: false,
    getVoices: () => voices,
    resume: () => {}, pause: () => {},
    addEventListener: (t, f) => events.addEventListener(t, f),
    removeEventListener: (t, f) => events.removeEventListener(t, f),
    cancel: () => { turn++; if (synth.speaking) { synth.speaking = false; TextToSpeech.stop().catch(() => {}); } },
    speak: (u) => {
      const me = ++turn;
      synth.speaking = true;
      if (u.onstart) u.onstart({});
      TextToSpeech.speak({ text: u.text, lang: u.lang, rate: u.rate, pitch: u.pitch, volume: u.volume, voice: u.voice ? u.voice.index : -1 }).then(() => {
        if (me !== turn) return;
        synth.speaking = false; if (u.onend) u.onend({});
      }, (e) => {
        if (me !== turn) return;
        synth.speaking = false;
        /* no such language on the phone: the page has already said so and how to add it */
        if (u.onerror) u.onerror({ error: /not supported/i.test((e && e.message) || '') ? 'canceled' : 'synthesis-failed' });
      });
    }
  };
  put('speechSynthesis', synth);
  put('SpeechSynthesisUtterance', function (text) { this.text = text || ''; this.lang = ''; this.rate = 1; this.pitch = 1; this.volume = 1; this.voice = null; });
  /* the phone's speech engine needs a moment to start; voices added later in the phone's settings appear after a return to the app */
  const load = (left) => TextToSpeech.getSupportedVoices().then((r) => {
    if (!r.voices.length) throw 0;
    voices = r.voices.map((v, index) => ({ name: label(v), lang: v.lang, localService: v.localService, voiceURI: v.voiceURI, default: false, index }))
      .sort((a, b) => b.localService - a.localService || /-language$/.test(b.voiceURI) - /-language$/.test(a.voiceURI)); /* first those that work without internet, and of them the phone's own choice */
    events.dispatchEvent(new Event('voiceschanged'));
  }).catch(() => { if (left) setTimeout(() => load(left - 1), 500); });
  load(20);
  App.addListener('resume', () => load(2));
}

/* ---------- speech recognition: the part of the browser's interface that listenVoice() uses ---------- */
const errorCode = (m) => (/permission|denied/i.test(m) ? 'not-allowed' : /restricted|not available|unavailable/i.test(m) ? 'service-not-allowed'
  : /network|server/i.test(m) ? 'network' : /audio|microphone/i.test(m) ? 'audio-capture' : /no match|no speech/i.test(m) ? 'no-speech'
    : /understand/i.test(m) ? 'language-not-supported' : 'unknown');
class Recognition {
  constructor() { this.lang = 'en-US'; this.maxAlternatives = 5; this.over = false; }
  start() {
    this.listen().then((alts) => {
      if (this.over) return; this.over = true;
      if (alts.length) this.onresult({ results: [alts.map((transcript) => ({ transcript }))] });
      else this.onerror({ error: 'no-speech' });
      this.onend();
    }, (e) => {
      if (this.over) return; this.over = true;
      this.onerror({ error: errorCode(String((e && e.message) || e)) }); this.onend();
    });
  }
  async listen() {
    if (!(await SpeechRecognition.available()).available) throw new Error('not available');
    let p = await SpeechRecognition.checkPermissions();
    if (p.speechRecognition !== 'granted') p = await SpeechRecognition.requestPermissions();
    if (p.speechRecognition !== 'granted') throw new Error('permission');
    if (this.over) return [];
    const opt = { language: this.lang, maxResults: this.maxAlternatives, popup: false };
    if (ANDROID) return (await SpeechRecognition.start({ ...opt, partialResults: false })).matches || [];
    /* the iPhone never stops by itself: take what it has heard after a short silence */
    let heard = [], timer, finish;
    const end = new Promise((ok) => { finish = ok; });
    const wait = (ms) => { clearTimeout(timer); timer = setTimeout(finish, ms); };
    const h = await SpeechRecognition.addListener('partialResults', (r) => { if (r.matches && r.matches.length) { heard = r.matches; wait(1200); } });
    try { await SpeechRecognition.start({ ...opt, partialResults: true }); wait(6000); await end; } finally { h.remove(); SpeechRecognition.stop().catch(() => {}); }
    return heard;
  }
  abort() { if (this.over) return; this.over = true; SpeechRecognition.stop().catch(() => {}); }
}
put('SpeechRecognition', Recognition);

/* ---------- sharing ---------- */
Object.defineProperty(navigator, 'share', { value: (d) => Share.share({ title: d.title, text: d.text, url: d.url }), configurable: true });

/* ---------- daily reminder: a notification from the app instead of a calendar file ---------- */
/* One notification for each of the next days, because each says how many words wait on that day (WTREM.plan in index.html).
   They are set again whenever the app is left, so the numbers are right; after 30 days without the app they stop. */
const DAYS = 30;
function reminderShow(msg) {
  const t = localStorage.getItem(REMINDER);
  $('setRemV').textContent = t ? 'Every day at ' + t : 'Off';
  if (t) $('remTime').value = t;
  $('remOff').hidden = !t;
  $('remMsg').textContent = msg || ''; $('remMsg').hidden = !msg;
}
const reminderCancel = (from = 1) => LocalNotifications.cancel({ notifications: Array.from({ length: DAYS + 1 - from }, (_, i) => ({ id: from + i })) }).catch(() => {});
async function reminderSet(time) {
  const [hour, minute] = time.split(':').map(Number), plan = window.WTREM.plan(hour, minute);
  /* a few minutes late is fine; asking for the exact minute would open Android's "Alarms & reminders" settings page */
  if (plan.length) await LocalNotifications.schedule({ notifications: plan.map((r, i) => ({ id: i + 1, title: r.title, body: r.body, channelId: 'reminder', isExactNotification: false, schedule: { at: r.at, allowWhileIdle: true } })) });
  if (plan.length < DAYS) await reminderCancel(plan.length + 1); /* the same number replaces the old one; the rest goes */
}
async function reminderOn() {
  const time = $('remTime').value || '19:00';
  let p = await LocalNotifications.checkPermissions();
  if (p.display !== 'granted') p = await LocalNotifications.requestPermissions();
  if (p.display !== 'granted') { reminderShow('Notifications are off for this app. Allow them in the phone settings.'); return; }
  if (ANDROID) await LocalNotifications.createChannel({ id: 'reminder', name: $('setRem').firstElementChild.textContent, importance: 4 });
  await reminderSet(time);
  localStorage.setItem(REMINDER, time); reminderShow();
}
async function reminderOff() { await reminderCancel(); localStorage.removeItem(REMINDER); reminderShow(); }

/* ---------- privacy policy and terms: open over the app, so that the app does not lose its place ---------- */
const PAGES = 'a[href="privacy.html"], a[href="terms.html"]';
/* Not an iframe, so that Capacitor's bridge is not loaded a second time. The page has its own styles, so it goes into a shadow root. */
async function pageOpen(file) {
  const page = new DOMParser().parseFromString(await (await fetch(file)).text(), 'text/html');
  pageClose();
  const box = document.createElement('div'); box.id = 'appPage'; box.dataset.page = file;
  box.innerHTML = '<button type="button" aria-label="Close">✕</button><div></div>';
  box.firstChild.addEventListener('click', pageClose);
  const root = box.lastChild.attachShadow({ mode: 'open' }), style = document.createElement('style'), body = document.createElement('div');
  style.textContent = page.querySelector('style').textContent.replace(/:root/g, ':host').replace(/^(\s*)body\b/m, '$1.body');
  body.className = 'body'; body.lang = page.documentElement.lang; body.append(...page.body.childNodes); root.append(style, body);
  root.addEventListener('click', (e) => {
    const a = e.target.closest('a'), to = a ? a.getAttribute('href') : '';
    if (to[0] === '#') { e.preventDefault(); root.getElementById(to.slice(1)).scrollIntoView(); }
    else if (/^[\w-]+\.html$/.test(to)) { e.preventDefault(); pageOpen(to); }
  });
  document.body.appendChild(box);
}
function pageClose() { const b = $('appPage'); if (b) b.remove(); return !!b; }

/* ---------- Android's Back button ---------- */
function back() {
  if (pageClose()) return;
  const boxes = { packBox: 'packNo', ownAsk: null, dictBox: 'dictNo', modePick: 'mpCancel', tourBox: 'tourSkip' };
  for (const b of Object.keys(boxes)) if (shown(b)) { if (boxes[b]) $(boxes[b]).click(); return; }
  const now = document.querySelector('main > section:not([hidden])'), id = now && now.id;
  if (id === 'menu') { App.minimizeApp(); return; }
  if (id === 'study') { $('btnLang').click(); return; }
  if (id === 'limit') { $('limMenu').click(); return; }
  if (id === 'natPick' || id === 'goalPick') {
    let s = {}; try { s = JSON.parse(localStorage.getItem(STATE)) || {}; } catch (e) {}
    if (s.native && s.target) { $('btnLang').click(); return; }
  }
  const b = now && now.querySelector('.back');
  if (b) b.click(); else App.minimizeApp();
}
if (ANDROID) App.addListener('backButton', back);

document.addEventListener('visibilitychange', () => {
  const time = localStorage.getItem(REMINDER);
  if (!document.hidden || !time) return;
  /* asked first, because schedule() would show Android's question to someone who has switched notifications off */
  LocalNotifications.checkPermissions().then((p) => p.display === 'granted' && reminderSet(time)).catch(() => {}); /* on an error the ones set before stay */
});

/* The page's own listeners sit on the buttons; these run first, on the way down, and replace them. */
document.addEventListener('click', (e) => {
  const at = (sel) => e.target.closest && e.target.closest(sel);
  const run = at('#remGo') ? reminderOn : at('#remOff') ? reminderOff : at(PAGES) ? () => pageOpen(at(PAGES).getAttribute('href')) : null;
  if (!run) return;
  e.preventDefault(); e.stopImmediatePropagation();
  Promise.resolve(run()).catch(() => reminderShow('Something went wrong. Try again.'));
}, true);

document.addEventListener('DOMContentLoaded', () => {
  if (!localStorage.getItem(STATE) && localStorage.getItem(REMINDER)) { reminderCancel(); localStorage.removeItem(REMINDER); } /* "Start from scratch" */
  reminderShow();
  if (!ANDROID) $('acctGoogle').hidden = true;
});
