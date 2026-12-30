/* An English word with several meanings must not lend all of them to a word of another language that has only one:
   Dutch "de patiënt" is a sick person, not "patient" in the sense of calm. Such words have a gloss of their own, "patient (person)".
   Run: node tests/senses.test.js */
const fs = require('fs'), path = require('path'), assert = require('assert');
const json = (f) => JSON.parse(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'));
const NATIVES = 'de es fr it nl pl pt hu tr ar zh'.split(' '), nat = {}, data = {};
for (const n of NATIVES) nat[n] = json('natives/' + n + '.json');
for (const l of NATIVES.concat('uk', 'ru', 'en', 'us')) data[l] = json('data/' + l + '.json');
const shown = (l, w, n) => { const r = data[l].find((x) => x[0] === w); assert(r, l + ': no word ' + w); return nat[n][(l === 'en' ? r[0] : r[2]).trim().toLowerCase().replace(/\s+/g, ' ')]; };

/* [language, word, native language, the only translation] */
for (const [l, w, n, t] of [
  ['nl', 'de patiënt', 'de', 'Patient'], ['es', 'paciente', 'de', 'geduldig'], ['nl', 'de glimlach', 'pl', 'uśmiech'], ['nl', 'de brief', 'de', 'Brief'],
  ['de', 'die Sekunde', 'es', 'segundo'], ['it', 'secondo', 'pl', 'drugi'], ['nl', 'het boek', 'de', 'Buch'], ['de', 'der Zug', 'fr', 'train'],
  ['de', 'der Frühling', 'nl', 'lente'], ['pl', 'zderzenie', 'de', 'Zusammenstoß'], ['zh', '权利', 'de', 'Recht'], ['ar', 'ضَوْء', 'es', 'luz'],
]) assert.strictEqual(shown(l, w, n), t, l + ' ' + w + ' for ' + n);

/* the English course teaches both meanings */
for (const [w, n, ...all] of [['second', 'de', 'Sekunde', 'zweiter'], ['right', 'de', 'richtig'], ['book', 'nl', 'boek', 'boeken'], ['spring', 'fr', 'printemps', 'ressort']])
  for (const l of ['en', 'us']) for (const t of all) assert(shown(l, w, n).split(/;\s*/).includes(t), l + ' ' + w + ' for ' + n + ': ' + t + ' is missing in ' + shown(l, w, n));
for (const w of ['second', 'interest', 'right']) assert(/;/.test(data.en.find((r) => r[0] === w)[3]), w + ': one meaning in Russian');

/* a gloss with a hint has a translation in every language, with no empty meanings */
for (const l of Object.keys(data)) if (l !== 'en' && l !== 'us') for (const r of data[l]) if (/\)$/.test(r[2])) for (const n of NATIVES) {
  const t = shown(l, r[0], n); assert(t && t.split(';').every((x) => x.trim()), n + ': "' + r[2] + '" is ' + t);
}

/* Portuguese is the Portuguese of Portugal, not of Brazil */
const BRAZIL = /(^|[\s;,(])(ônibus|celular|trem|trens|geladeira|banheiro|café da manhã|xícara|suco|sorvete|aeromoça|esporte|usuário|abacaxi|pedágio|caminhão|carteira de motorista|açougue|gênero|acadêmic[oa]|econômic[oa]|bebê|planejar|gerenciar)(?=$|[\s;,)])/;
for (const g in nat.pt) assert(!BRAZIL.test(nat.pt[g]), 'pt: "' + g + '" is Brazilian: ' + nat.pt[g]);

/* the example shows the meaning that the card teaches */
for (const [l, w, wrong] of [['fr', 'la souris', 'ordinateur'], ['es', 'la izquierda', 'gira'], ['es', 'la derecha', 'farmacia'], ['hu', 'sakk', 'matt'], ['pl', 'sędzia', 'kartk'], ['ru', 'тогда', 'завтра']])
  assert(!json('ex/' + l + '.json')[w].includes(wrong), l + ' ' + w + ': the example has another meaning');
console.log('ok: each word shows only its own meanings');
