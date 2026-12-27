/* Every English example sentence and conversation line must have a recording of a sensible length, and there must be no others.
   Run: node tests/sentences.test.js */
const fs = require('fs'), path = require('path'), assert = require('assert');
const ROOT = path.join(__dirname, '..'), read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const html = read('index.html');
const audioKey = new Function(html.match(/function audioKey[\s\S]*?\n  }\n/)[0] + 'return audioKey;')();
const RECDIR = new Function('return ' + html.match(/var RECDIR = (\{.*?\});/)[1])();
const langs = Object.keys(new Function('return ' + html.match(/var REC_EX = (\{.*?\});/)[1])());

/* length of an MP3 with a constant bit rate (MPEG-2 layer 3), from its first frame header */
function seconds(b) {
  assert(b[0] === 0xff && (b[1] & 0xf8) === 0xf0, 'not an MPEG-2 MP3');
  return b.length * 8 / ([0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160][b[2] >> 4] * 1000);
}

for (const lang of langs) {
  const text = (v) => (typeof v === 'string' ? v : v[0]), dlg = JSON.parse(read('dialogs.json')).t[lang];
  const all = new Set([...Object.values(JSON.parse(read('ex/' + lang + '.json'))).map(text), ...Object.keys(dlg).filter((k) => !k.endsWith('.t')).map((k) => text(dlg[k]))]);
  const dir = path.join(ROOT, 'audio', RECDIR[lang + '-ex'] || lang + '-ex'), left = new Set(fs.readdirSync(dir)), bad = [];
  let bytes = 0;
  for (const t of all) {
    const f = audioKey(t) + '.mp3';
    if (!left.delete(f)) { bad.push(t + ': no recording'); continue; }
    const b = fs.readFileSync(path.join(dir, f)), s = seconds(b); bytes += b.length;
    if (s < 0.5 || s < t.length * 0.03 || s > 1.6 + t.length * 0.1) bad.push(t + ': ' + s.toFixed(2) + ' s');
  }
  assert.deepStrictEqual(bad, [], bad.length + ' bad recordings');
  assert.deepStrictEqual([...left], [], left.size + ' recordings without a sentence');
  console.log('ok: ' + lang + ', ' + all.size + ' sentences, ' + (bytes / 1e6).toFixed(1) + ' MB');
}
