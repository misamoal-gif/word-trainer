/* Every word of the 13 languages other than English must have a recording of a sensible length.
   Run: node tests/audio-languages.test.js */
const fs = require('fs'), path = require('path'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

/* the same functions the page uses */
const code = html.match(/var SAYFIX = .*\n\s*var NOEAR = .*\n\s*function sayText[\s\S]*?\n  }\n/)[0] + html.match(/function audioKey[\s\S]*?\n  }\n/)[0];
const S = { target: '' };
const { sayText, audioKey, NOEAR } = new Function('S', 'exFor', code + 'return { sayText: sayText, audioKey: audioKey, NOEAR: NOEAR };')(S, () => null);

/* the folder with the recordings of a language */
const RECDIR = new Function('return ' + html.match(/var RECDIR = (\{.*?\});/)[1])();

/* length of an MP3: all its frames are counted, because the bit rate may vary. A variable one must say its length in a "Xing" header,
   or players guess it wrongly */
function seconds(file) {
  const b = fs.readFileSync(file), used = new Set();
  let i = 0, n = 0, one = 0, xing = false;
  if (b.toString('latin1', 0, 3) === 'ID3') i = 10 + ((b[6] << 21) | (b[7] << 14) | (b[8] << 7) | b[9]);
  assert(b[i] === 0xff && (b[i + 1] & 0xe0) === 0xe0, 'not an MP3: ' + file);
  while (i + 4 <= b.length && b[i] === 0xff && (b[i + 1] & 0xe0) === 0xe0) {
    const v = (b[i + 1] >> 3) & 3, v1 = v === 3;
    const rates = v1 ? [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320] : [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];
    const rate = rates[b[i + 2] >> 4] * 1000, hz = [44100, 48000, 32000][(b[i + 2] >> 2) & 3] / (v1 ? 1 : v === 2 ? 2 : 4);
    const size = Math.floor((v1 ? 144 : 72) * rate / hz) + ((b[i + 2] >> 1) & 1);
    assert(size > 0, 'broken MP3: ' + file);
    if (!n && !xing && /Xing|Info/.test(b.toString('latin1', i, i + 60))) xing = true;
    else { n++; used.add(rate); one = (v1 ? 1152 : 576) / hz; }
    i += size;
  }
  assert(used.size < 2 || xing, 'no length in a file of variable bit rate: ' + file);
  return n * one;
}

const bad = [];
let n = 0;
for (const lang of ['nl', 'de', 'fr', 'es', 'it', 'pt', 'pl', 'uk', 'hu', 'tr', 'zh', 'ar', 'ru']) {
  S.target = lang;
  for (const r of JSON.parse(fs.readFileSync(path.join(ROOT, 'data', lang + '.json'), 'utf8'))) {
    if (NOEAR[lang] && NOEAR[lang][r[0]]) continue;
    const t = sayText({ w: r[0] }, r[0]), f = path.join(ROOT, 'audio', RECDIR[lang] || lang, audioKey(t) + '.mp3');
    n++;
    if (!fs.existsSync(f)) { bad.push(lang + ' ' + r[0] + ': no recording'); continue; }
    /* a Chinese character is a whole syllable, about 0.35 s long */
    const s = seconds(f), max = lang === 'zh' ? Math.max(1.7, 0.9 + 0.35 * t.length) : 1.8 + 0.09 * Math.max(0, t.length - 5);
    if (s < 0.35 || s > max) bad.push(lang + ' ' + r[0] + ': ' + s.toFixed(2) + ' s');
  }
}
assert.deepStrictEqual(bad, [], bad.length + ' bad recordings');
console.log('ok: ' + n + ' recordings in 13 languages');
