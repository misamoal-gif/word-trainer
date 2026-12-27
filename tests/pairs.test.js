/* Everyone can learn every language: for each pair of different languages every word must have a translation.
   Also checks that each language to learn has its words, sentences, pictures and conversations.
   Run: node tests/pairs.test.js */
const fs = require('fs'), path = require('path'), assert = require('assert');
const ROOT = path.join(__dirname, '..'), json = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

/* the same lists and the same key as the page uses */
const code = html.match(/var COUNTS = [\s\S]*?\n  function glossKey.*\n/)[0];
const { COUNTS, LANGS, NATIVES, FLAG, glossKey } = new Function(code + 'return { COUNTS: COUNTS, LANGS: LANGS, NATIVES: NATIVES, FLAG: FLAG, glossKey: glossKey };')();
const LEVELS = ['A0', 'A1', 'A2', 'B1', 'B2', 'C1'], dialogs = json('dialogs.json');

const learn = LANGS.map((l) => l.code).sort(), speak = NATIVES.map((n) => n.code).sort();
/* English can be learned in two kinds: en = British, us = American */
assert.deepStrictEqual(learn, speak.concat('us').sort(), 'the languages to learn and the native languages are the same');
assert.strictEqual(new Set(learn).size, 15);

const bad = [], data = {};
for (const l of learn) {
  const rows = data[l] = json('data/' + l + '.json'), ex = json('ex/' + l + '.json'), pics = json('pics/' + l + '.json'), ids = new Set(rows.map((r) => r[0]));
  if (rows.length !== COUNTS[l]) bad.push(l + ': ' + rows.length + ' words, the menu says ' + COUNTS[l]);
  if (ids.size !== rows.length) bad.push(l + ': a word is there twice');
  if (!FLAG[l]) bad.push(l + ': no flag');
  if (!dialogs.t[l]) bad.push(l + ': no conversations');
  for (const lv of LEVELS) if (rows.filter((r) => r[1] === lv).length < 50) bad.push(l + ': too few words of level ' + lv);
  for (const w of Object.keys(pics)) if (!ids.has(w) || !fs.existsSync(path.join(ROOT, 'pic', pics[w] + '.webp'))) bad.push(l + ' ' + w + ': no such picture');
  if (rows.filter((r) => ex[r[0]]).length < rows.length * 0.9) bad.push(l + ': too few sentences');
}

let pairs = 0, words = 0;
for (const n of NATIVES) {
  const file = n.col ? null : json('natives/' + n.code + '.json');
  for (const l of learn) {
    if (l === n.code || (l === 'us' && n.code === 'en')) continue;
    pairs++;
    for (const r of data[l]) {
      words++;
      const t = String((n.col ? r[n.col] : file[glossKey(l, r)]) || (n.code === 'en' ? r[2] : '')).trim();
      if (!t) bad.push(n.code + ' > ' + l + ': no translation of ' + r[0]);
    }
  }
}
assert.strictEqual(pairs, 14 * 13 + 13);
const by = {}; bad.forEach((b) => { const k = b.split(':')[0]; by[k] = (by[k] || 0) + 1; });
assert.deepStrictEqual(bad.slice(0, 20), [], bad.length + ' problems ' + JSON.stringify(by));
console.log('ok: ' + pairs + ' pairs of languages, ' + words + ' translations');
