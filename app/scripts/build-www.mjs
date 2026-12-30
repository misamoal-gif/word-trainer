/* Puts the web app from the repository root into app/www, with the words, translations and sentences of every language, and
   the recordings and pictures of the languages in packs.mjs; the app downloads the others. Usage: node scripts/build-www.mjs
   WT_PACKS_URL=<address/>: download the languages from there, for tests only.
   WT_FB_CONFIG=<file.json>: use another Firebase project, for tests only.
   WT_SELFTEST=1: add src/selftest.js, for the check on a virtual phone only.
   Every edit of index.html must match exactly once; if the page changes so that one does not, the build stops. */
import { cpSync, existsSync, linkSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { build } from 'esbuild';
import { INSIDE_AUDIO, insidePics, listOf, makePacks } from './packs.mjs';

const app = resolve(import.meta.dirname, '..'), site = resolve(app, '..'), www = join(app, 'www');
rmSync(www, { recursive: true, force: true }); mkdirSync(www);

const packList = readFileSync(join(site, 'packs/index.json'), 'utf8').trim();
if (packList !== JSON.stringify(listOf(makePacks()))) throw new Error('packs/ does not match the recordings and pictures: run node scripts/packs.mjs');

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
  #appPage > div { height: 100%; overflow-y: auto; text-align: start; }
  #appPage > button { position: absolute; right: 12px; top: calc(6px + env(safe-area-inset-top, 0px)); width: 44px; height: 44px; border: 0; border-radius: 12px; background: #1B1033; color: #FFD23F; font-size: 1.125rem; }
  .lang .pack { font-weight: 700; color: #1B1033; }
  .lang .pack.here { color: var(--good); }
  #packAsk { width: 100%; margin: 0 0 14px; }
  #packAsk[hidden] { display: none; }
  #packBox .bar { height: 14px; border-radius: 7px; background: #EBD9C3; overflow: hidden; }
</style>
</head>`);
edit("location.href.split('#')[0].split('?')[0] + '?ref='", "'https://misamoal-gif.github.io/word-trainer/?ref='"); /* a friend gets the site's address, not the app's inner one */
edit('<small id="setRemV">Add to calendar</small>', '<small id="setRemV">Off</small>');
edit('<button type="button" class="primary" id="remGo">Add to my calendar</button>', '<button type="button" class="primary" id="remGo">Turn on</button>');
/* languages that are downloaded (src/packs.js) */
edit('  function loadNative(code, done) {\n', '  function loadNative(code, done) {\n    if (WTPACK.wait(function () { loadNative(code, done); })) return;\n');
edit("        S.target = l.code; S.lvl = ALL; S.tp = ALL; cache = { key: '', list: [] }; save(); loadNative(S.native, showMenu);\n",
  "        WTPACK.pick(l.code, l.name, function () { S.target = l.code; S.lvl = ALL; S.tp = ALL; cache = { key: '', list: [] }; save(); loadNative(S.native, showMenu); });\n");
edit("cnt.textContent = COUNTS[l.code] + ' words';\n      meta.appendChild(cnt);\n", "cnt.textContent = COUNTS[l.code] + ' words';\n      meta.appendChild(cnt); WTPACK.label(l.code, meta);\n");
edit("    refBanner();\n    applyFreeze();\n", "    refBanner();\n    applyFreeze();\n    WTPACK.menu(S.target, byCode(S.target).name);\n");
edit("a.src = 'audio/' + (RECDIR[dir] || dir) + '/' + audioKey(t) + '.mp3';", 'a.src = WTPACK.audio(RECDIR[dir] || dir, audioKey(t));');
edit("var src = 'pic/' + f + '.webp', old", 'var src = WTPACK.pic(f), old');
edit(/<script>\nif \('serviceWorker' in navigator\) \{[\s\S]*?<\/script>\n/.exec(html)?.[0] ?? 'service worker script', ''); /* the files are already on the phone */
if (process.env.WT_SELFTEST || process.env.WT_FB_CONFIG) edit(/VISITS = 'https:[^']*'/.exec(html)?.[0] ?? 'visit counter address', "VISITS = ''"); /* tests are not visitors */
writeFileSync(join(www, 'index.html'), html);

for (const f of ['privacy.html', 'terms.html', 'delete-account.html', 'dialogs.json', 'an.js']) cpSync(join(site, f), join(www, f));
for (const d of ['data', 'natives', 'ex', 'i18n', 'icons', 'pics']) if (existsSync(join(site, d))) cpSync(join(site, d), join(www, d), { recursive: true });
mkdirSync(join(www, 'pic')); for (const f of insidePics()) cpSync(join(site, 'pic', f + '.webp'), join(www, 'pic', f + '.webp'));
for (const l of INSIDE_AUDIO) { /* thousands of files: links instead of copies */
  mkdirSync(join(www, 'audio', l), { recursive: true });
  for (const f of readdirSync(join(site, 'audio', l))) linkSync(join(site, 'audio', l, f), join(www, 'audio', l, f));
}

const keys = ['Turn on', 'Every day at {0}', 'Notifications are off for this app. Allow them in the phone settings.',
  'Downloading recordings and pictures. After that they work without internet.', 'Could not download. Check your internet connection and try again.', 'There is not enough free space on the phone.',
  'Try again', 'Continue without recordings', 'On your phone', 'Download recordings and pictures', 'Download the new recordings and pictures'];
const extra = JSON.parse(readFileSync(join(app, 'src/i18n.json'), 'utf8'));
for (const f of readdirSync(join(www, 'i18n'))) {
  const p = join(www, 'i18n', f), dict = JSON.parse(readFileSync(p, 'utf8')), t = extra[f.replace('.json', '')];
  if (!t || t.length !== keys.length) throw new Error('src/i18n.json: no translations for ' + f);
  keys.forEach((k, i) => { dict[k] = t[i]; }); writeFileSync(p, JSON.stringify(dict));
}

const testProject = process.env.WT_FB_CONFIG && readFileSync(process.env.WT_FB_CONFIG, 'utf8');
const packsUrl = process.env.WT_PACKS_URL || 'https://misamoal-gif.github.io/word-trainer/packs/';
await build({
  define: { PACKS_URL: JSON.stringify(packsUrl) },
  entryPoints: { native: join(app, 'src/native.js'), fb: join(app, 'src/fb-entry.js') }, outdir: www, bundle: true, minify: true, format: 'iife', target: ['chrome90', 'safari16'], logLevel: 'warning',
  plugins: [{ name: 'packs', setup(b) {
    b.onResolve({ filter: /^virtual:packs$/ }, () => ({ path: 'packs', namespace: 'packs' }));
    b.onLoad({ filter: /.*/, namespace: 'packs' }, () => ({ contents: `export default { list: ${packList} }`, loader: 'js' }));
  } }, ...(testProject ? [{ name: 'test-project', setup(b) {
    b.onLoad({ filter: /fb-entry\.js$/ }, (a) => ({ contents: readFileSync(a.path, 'utf8').replace(/initializeApp\(\{[^}]*\}/, () => 'initializeApp(' + testProject), loader: 'js' }));
  } }] : [])]
});
if (process.env.WT_SELFTEST) {
  /* the site also keeps the folders of earlier English voices, for old versions; the app has no use for them */
  const samples = readdirSync(join(site, 'audio')).filter((l) => INSIDE_AUDIO.includes(l) || JSON.parse(packList)[l]).map((l) => [l, readdirSync(join(site, 'audio', l))[0].replace('.mp3', '')]);
  await build({ entryPoints: { selftest: join(app, 'src/selftest.js') }, outdir: www, bundle: true, format: 'iife', logLevel: 'warning',
    define: { PACKS_URL: JSON.stringify(packsUrl), SAMPLES: JSON.stringify(samples), LANGS: JSON.stringify(readdirSync(join(www, 'data')).map((f) => f.replace('.json', ''))) } });
  writeFileSync(join(www, 'index.html'), html.replace('<script src="native.js"></script>', '<script src="native.js"></script><script src="selftest.js"></script>'));
}
console.log('www ready' + (process.env.WT_SELFTEST ? ' (WITH SELFTEST)' : '') + (testProject ? ' (TEST Firebase project)' : '') + (process.env.WT_PACKS_URL ? ' (LANGUAGES FROM ' + packsUrl + ')' : ''));
