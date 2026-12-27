/* Every English word must have a recording of a sensible length (broken recordings once ran for 2-5 seconds).
   Run: node tests/audio.test.js */
const fs = require('fs'), path = require('path'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

/* the same functions the page uses */
const S = { target: 'en' };
const RECDIR = new Function('return ' + html.match(/var RECDIR = (\{.*?\});/)[1])();
const exFor = () => null;
const code = html.match(/var SAYFIX = .*\n\s*var NOEAR = .*\n\s*function sayText[\s\S]*?\n  }\n/)[0] + html.match(/function audioKey[\s\S]*?\n  }\n/)[0];
const { sayText, audioKey } = new Function('S', 'exFor', code + 'return { sayText: sayText, audioKey: audioKey };')(S, exFor);

/* length of an MP3 with a constant bit rate, from its first frame header */
function seconds(file) {
  const b = fs.readFileSync(file);
  let i = 0;
  if (b.toString('latin1', 0, 3) === 'ID3') i = 10 + ((b[6] << 21) | (b[7] << 14) | (b[8] << 7) | b[9]);
  assert(b[i] === 0xff && (b[i + 1] & 0xe0) === 0xe0, 'not an MP3: ' + file);
  const v1 = (b[i + 1] & 0x18) === 0x18;
  const rates = v1 ? [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320] : [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];
  return (b.length - i) * 8 / (rates[b[i + 2] >> 4] * 1000);
}

const rows = (l) => JSON.parse(fs.readFileSync(path.join(ROOT, 'data/' + l + '.json'), 'utf8'));
/* British words, American words, and the American word that a British card can also play */
const list = [...rows('en').flatMap((r) => [['en', r[0]], ['us', r[5]]]), ...rows('us').map((r) => ['us', r[0]])];
const bad = [];
let n = 0;
for (const [lang, w] of list) {
  if (!w) continue;
  S.target = lang;
  const t = sayText({ w }, w), f = path.join(ROOT, 'audio', RECDIR[lang], audioKey(t) + '.mp3');
  n++;
  if (!fs.existsSync(f)) { bad.push(lang + ' ' + w + ': no recording'); continue; }
  const s = seconds(f), max = 1.4 + 0.09 * Math.max(0, t.length - 5);
  if (s < 0.4 || s > max) bad.push(lang + ' ' + w + ': ' + s.toFixed(2) + ' s');
}
assert.deepStrictEqual(bad, [], bad.length + ' bad recordings');
console.log('ok: ' + n + ' English recordings');
