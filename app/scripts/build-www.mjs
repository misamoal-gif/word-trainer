/* Puts the web app from the repository root into app/www, with everything inside: words, translations, sentences, recordings
   and (when they exist) pictures. Usage: node scripts/build-www.mjs
   WT_FB_CONFIG=<file.json>: use another Firebase project, for tests only.
   WT_SELFTEST=1: add src/selftest.js, for the check on a virtual phone only.
   Every edit of index.html must match exactly once; if the page changes so that one does not, the build stops. */
import { cpSync, existsSync, linkSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { build } from 'esbuild';

const app = resolve(import.meta.dirname, '..'), site = resolve(app, '..'), www = join(app, 'www');
rmSync(www, { recursive: true, force: true }); mkdirSync(www);

let html = readFileSync(join(site, 'index.html'), 'utf8');
const edit = (from, to) => { const n = html.split(from).length - 1; if (n !== 1) throw new Error(`index.html: found ${n} times instead of once: ${from}`); html = html.replace(from, () => to); };
edit('<link rel="manifest" href="manifest.webmanifest">\n', '');
edit('<link rel="apple-touch-icon" href="icons/icon-192.png">\n', '');
edit('<style>\n', '<script src="native.js"></script>\n<style>\n');
/* room for the phone's status bar and gesture bar, which lie over the page */
edit('</head>', `<style>
  body { padding-top: calc(20px + env(safe-area-inset-top, 0px)); padding-bottom: calc(40px + env(safe-area-inset-bottom, 0px)); -webkit-user-select: none; user-select: none; -webkit-tap-highlight-color: transparent; }
  input, textarea { -webkit-user-select: text; user-select: text; }
  .wl-in { padding-top: calc(28px + env(safe-area-inset-top, 0px)); padding-bottom: calc(28px + env(safe-area-inset-bottom, 0px)); }
  #appPage { position: fixed; inset: 0; z-index: 50; background: #FFF6EA; padding: calc(56px + env(safe-area-inset-top, 0px)) 0 env(safe-area-inset-bottom, 0px); box-sizing: border-box; }
  #appPage iframe { width: 100%; height: 100%; border: 0; }
  #appPage button { position: absolute; right: 12px; top: calc(6px + env(safe-area-inset-top, 0px)); width: 44px; height: 44px; border: 0; border-radius: 12px; background: #1B1033; color: #FFD23F; font-size: 1.125rem; }
</style>
</head>`);
edit("location.href.split('#')[0].split('?')[0] + '?ref='", "'https://misamoal-gif.github.io/word-trainer/?ref='"); /* a friend gets the site's address, not the app's inner one */
edit('<small>Add to calendar</small>', '<small id="setRemV">Off</small>');
edit('<button type="button" class="primary" id="remGo">Add to my calendar</button>', '<button type="button" class="primary" id="remGo">Turn on</button>\n        <button type="button" class="ghost" id="remOff" hidden>Turn off</button>\n        <p class="vtip" id="remMsg" hidden></p>');
edit(/<script>\nif \('serviceWorker' in navigator\) \{[\s\S]*?<\/script>\n/.exec(html)?.[0] ?? 'service worker script', ''); /* the files are already on the phone */
writeFileSync(join(www, 'index.html'), html);

for (const f of ['privacy.html', 'dialogs.json', 'an.js']) cpSync(join(site, f), join(www, f));
if (existsSync(join(site, 'terms.html'))) cpSync(join(site, 'terms.html'), join(www, 'terms.html'));
for (const d of ['data', 'natives', 'ex', 'i18n', 'icons', 'pic', 'pics']) if (existsSync(join(site, d))) cpSync(join(site, d), join(www, d), { recursive: true });
for (const l of readdirSync(join(site, 'audio'))) { /* 43,000 files: links instead of copies */
  mkdirSync(join(www, 'audio', l), { recursive: true });
  for (const f of readdirSync(join(site, 'audio', l))) linkSync(join(site, 'audio', l, f), join(www, 'audio', l, f));
}

const keys = ['Turn on', 'Turn off', 'Every day at {0}', 'Notifications are off for this app. Allow them in the phone settings.', 'Time for your words 🔥', '5 minutes are enough to keep your streak.'];
const extra = JSON.parse(readFileSync(join(app, 'src/i18n.json'), 'utf8'));
for (const f of readdirSync(join(www, 'i18n'))) {
  const p = join(www, 'i18n', f), dict = JSON.parse(readFileSync(p, 'utf8')), t = extra[f.replace('.json', '')];
  if (!t || t.length !== keys.length) throw new Error('src/i18n.json: no translations for ' + f);
  keys.forEach((k, i) => { dict[k] = t[i]; }); writeFileSync(p, JSON.stringify(dict));
}

const testProject = process.env.WT_FB_CONFIG && readFileSync(process.env.WT_FB_CONFIG, 'utf8');
await build({
  entryPoints: { native: join(app, 'src/native.js'), fb: join(app, 'src/fb-entry.js') }, outdir: www, bundle: true, minify: true, format: 'iife', target: ['chrome90', 'safari16'], logLevel: 'warning',
  plugins: testProject ? [{ name: 'test-project', setup(b) {
    b.onLoad({ filter: /fb-entry\.js$/ }, (a) => ({ contents: readFileSync(a.path, 'utf8').replace(/initializeApp\(\{[^}]*\}/, () => 'initializeApp(' + testProject), loader: 'js' }));
  } }] : []
});
if (process.env.WT_SELFTEST) {
  const samples = readdirSync(join(www, 'audio')).map((l) => `audio/${l}/${readdirSync(join(www, 'audio', l))[0]}`);
  await build({ entryPoints: { selftest: join(app, 'src/selftest.js') }, outdir: www, bundle: true, format: 'iife', logLevel: 'warning',
    define: { SAMPLES: JSON.stringify(samples), LANGS: JSON.stringify(readdirSync(join(www, 'data')).map((f) => f.replace('.json', ''))) } });
  writeFileSync(join(www, 'index.html'), html.replace('<script src="native.js"></script>', '<script src="native.js"></script><script src="selftest.js"></script>'));
}
console.log('www ready' + (process.env.WT_SELFTEST ? ' (WITH SELFTEST)' : '') + (testProject ? ' (TEST Firebase project)' : ''));
