/* Only for the automatic check on a virtual phone (WT_SELFTEST=1 in build-www.mjs, .github/workflows/app.yml); never in a release.
   Uses the app like a person would and prints one line "SELFTEST {...}"; also "SCREEN <id>" whenever the screen changes. */
const STATE = 'woordtrainer-v2', wait = (ms) => new Promise((r) => setTimeout(r, ms)), el = (q) => document.querySelector(q);
const errors = []; addEventListener('error', (e) => errors.push(e.message)); addEventListener('unhandledrejection', (e) => errors.push(String((e.reason && e.reason.message) || e.reason)));
const click = async (q) => { const b = el(q); if (!b) throw new Error('no ' + q); b.click(); await wait(600); };
const here = (l) => ['inside', 'ok'].includes(window.WTPACK.state(l.slice(0, 2)));
/* really asks: navigator.onLine is always true in Android's web view, because the app has no permission to see the network's state */
const internet = () => Promise.race([fetch(PACKS_URL + 'index.json', { cache: 'no-store' }).then((r) => r.ok, () => false), wait(8000).then(() => false)]);
const checks = {
  download: async () => { /* Dutch, from the internet at the first start; later starts have it without internet */
    for (let i = 0; i < 40 && window.WTPACK.wait(() => {}); i++) await wait(100);
    if (here('nl')) return 'already here';
    if (!(await internet())) return 'no internet';
    const t = Date.now(); window.WTPACK.pick('nl', 'Dutch', () => {});
    while (!here('nl')) { await wait(200); if (!el('#packErr').hidden) throw new Error(el('#packErr').textContent); }
    return 'done in ' + Math.round((Date.now() - t) / 1000) + ' s'; },
  words: async () => { for (const c of LANGS) { const r = await fetch('data/' + c + '.json'); if (!r.ok || JSON.stringify(await r.json()).length < 1e5) throw new Error(c); } return LANGS.length; },
  recordings: async () => { let n = 0; for (const [l, key] of SAMPLES.filter((s) => here(s[0]))) { const f = window.WTPACK.audio(l, key), a = new Audio(f); a.muted = false; await a.play(); for (let i = 0; i < 40 && !(a.currentTime > 0.1); i++) await wait(50); if (!(a.currentTime > 0.1)) throw new Error('silent ' + l + ' ' + f); a.pause(); n++; } return n; },
  account: async () => { await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'fb.js'; s.onload = ok; s.onerror = no; document.head.appendChild(s); }); return new Promise((ok) => window.WTFB.onUser((u) => ok(u ? 'signed in' : 'ready'))); },
  study: async () => { await click('#btnStart'); await click('#lvlList .tile:nth-child(2)'); await click('#modePick:not([hidden]) .mpopt.on'); await click('#opts [data-right]'); await wait(700); return Object.keys(JSON.parse(localStorage.getItem(STATE)).prog.nl.st).length; },
  pictures: async () => { /* 20 pictures of every language that is here, and the one on the card that was just answered */
    let n = 0; const load = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => (i.naturalWidth > 99 ? ok() : no(new Error('small ' + src))); i.onerror = () => no(new Error('no ' + src)); i.src = src; });
    for (const c of LANGS.filter(here)) { const all = Object.values(await (await fetch('pics/' + c + '.json')).json()); for (let i = 0; i < 20; i++) { await load(window.WTPACK.pic(all[Math.floor(i * all.length / 20)])); n++; } }
    if (!here('nl')) return n;
    const card = [...document.querySelectorAll('#study img')].find((i) => /^(pic\/|blob:)/.test(i.getAttribute('src')) && i.offsetParent); if (!card || !card.naturalWidth) throw new Error('none on the card');
    return n; },
  voices: async () => { for (let i = 0; i < 20 && !speechSynthesis.getVoices().length; i++) await wait(500); return speechSynthesis.getVoices().length; },
  reminder: async () => { if (window.Capacitor.getPlatform() !== 'android') return 'skipped'; el('#remGo').click(); await wait(1500); const l = await window.Capacitor.Plugins.LocalNotifications.getPending(); if (l.notifications.length < 29 || !l.notifications.every((n) => n.title && n.body)) throw new Error('pending ' + l.notifications.length + ' ' + el('#remMsg').textContent); return el('#setRemV').textContent; },
  pages: async () => { /* the real web view: each page opens over the app and has its own text */
    for (const [link, text] of [['#setTerms', 'Terms of use'], ['#setPrivacy', 'Privacy']]) {
      await click(link); await wait(700); const f = el('#appPage'); if (!f || !f.lastChild.shadowRoot.textContent.includes(text)) throw new Error(link);
      await click('#appPage button'); if (el('#appPage')) throw new Error('not closed');
    }
    return 2; },
  room: async () => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;padding:env(safe-area-inset-top) 0 env(safe-area-inset-bottom)'; document.body.appendChild(d); const s = getComputedStyle(d); return s.paddingTop + '/' + s.paddingBottom; }
};
addEventListener('load', async () => {
  if (!localStorage.getItem(STATE)) {
    localStorage.setItem(STATE, JSON.stringify({ native: 'ru', target: 'nl', skin: 'sunset', play: 'see_cards', flags: { tour: 1, gpick: 1, stats: 0 }, placed: { nl: 'skipped' }, prog: { nl: { t: 0, st: {} } }, days: {} }));
    location.reload(); return;
  }
  const runs = +(localStorage.getItem('selftest') || 0) + 1; localStorage.setItem('selftest', runs);
  let last = ''; setInterval(() => { const s = el('main > section:not([hidden])'); if (s && s.id !== last) { last = s.id; console.log('SCREEN ' + last); } }, 200);
  const out = { runs, platform: window.Capacitor.getPlatform(), origin: location.origin, online: await internet(), engine: (/(Chrome|Version)\/[\d.]+/.exec(navigator.userAgent) || [''])[0] };
  const failed = [];
  for (const [n, f] of Object.entries(checks)) { try { out[n] = await Promise.race([f(), wait(n === 'download' ? 150000 : 40000).then(() => { throw new Error('too slow'); })]); } catch (e) { out[n] = 'FAIL ' + ((e && e.message) || e); failed.push(n); } }
  console.log('SELFTEST ' + JSON.stringify({ ...out, errors, failed }));
});
