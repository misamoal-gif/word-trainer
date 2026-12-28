/* Reads the SELFTEST lines of two starts. Usage: node check-result.mjs <file> <android|ios> */
import { readFileSync } from 'node:fs';
import { INSIDE_AUDIO } from './packs.mjs';
const runs = readFileSync(process.argv[2], 'utf8').split('\n').filter((l) => l.startsWith('SELFTEST ')).map((l) => JSON.parse(l.slice(9, l.lastIndexOf('}') + 1)));
const bad = [];
if (runs.length < 2) bad.push('finished ' + runs.length + ' of 2 starts');
runs.forEach((r, i) => { if (r.failed.length || r.errors.length) bad.push(`start ${i + 1}: ${r.failed.map((f) => f + ' ' + r[f])} ${r.errors}`); if (r.platform !== process.argv[3]) bad.push('platform ' + r.platform); });
if (runs.length > 1 && !(runs[1].runs === 2 && runs[1].study > runs[0].study)) bad.push('progress was not kept');
if (runs.length > 1 && !(/^done/.test(runs[0].download) && runs[1].download === 'already here' && runs[1].recordings === INSIDE_AUDIO.length + 1 /* and Dutch */)) bad.push('the downloaded language: ' + runs.map((r) => r.download + ', ' + r.recordings + ' recordings'));
if (process.argv[3] === 'android' && runs.length > 1 && runs[1].online) bad.push('the second start was not without internet');
/* a GitHub notice, so that the result can be read on the run's page */
runs.forEach((r) => console.log('::notice title=' + process.argv[3] + '::' + JSON.stringify(r)));
if (bad.length) { console.log('::error title=' + process.argv[3] + '::' + bad.join('; ')); process.exit(1); }
