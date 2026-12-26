/* What is inside the app and what it downloads.
   Inside: the recordings and pictures of the languages in INSIDE, and for every language its words, translations, sentences and
   menus. Every other language has a pack with its recordings and its pictures that are not inside yet: packs/<lang>-<version>-<n>.bin
   on the site, listed in packs/index.json as {lang: {v: version, parts: [size, ...]}}. The version comes from the contents.
   A part = 4 bytes (length of the list, little-endian), the list as JSON {"a/<recording>": size, "p/<picture>": size}, the files.
   Usage, after recordings or pictures have changed: node scripts/packs.mjs */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

export const INSIDE = ['en', 'uk']; /* Russian too, but it is only a native language: it has no recordings */
export const INSIDE_AUDIO = ['en', 'en-us', 'uk'];
const site = resolve(import.meta.dirname, '../..'), PART = 4e6;

const picsOf = (l) => new Set(Object.values(JSON.parse(readFileSync(join(site, 'pics', l + '.json'), 'utf8'))));
export const insidePics = () => new Set(INSIDE.flatMap((l) => [...picsOf(l)]));

/* {lang: {v, parts: [Buffer]}} */
export function makePacks() {
  const inside = insidePics(), out = {};
  for (const l of readdirSync(join(site, 'data')).map((f) => f.replace('.json', '')).filter((c) => !INSIDE.includes(c)).sort()) {
    const files = [
      ...readdirSync(join(site, 'audio', l)).sort().map((f) => ['a/' + f.replace('.mp3', ''), join(site, 'audio', l, f)]),
      ...[...picsOf(l)].filter((f) => !inside.has(f)).sort().map((f) => ['p/' + f, join(site, 'pic', f + '.webp')])
    ];
    const parts = []; let list = {}, body = [], size = 0;
    const close = () => {
      const head = Buffer.from(JSON.stringify(list)), n = Buffer.alloc(4); n.writeUInt32LE(head.length);
      parts.push(Buffer.concat([n, head, ...body])); list = {}; body = []; size = 0;
    };
    for (const [key, path] of files) {
      const b = readFileSync(path); list[key] = b.length; body.push(b); size += b.length;
      if (size >= PART) close();
    }
    if (size) close();
    const h = createHash('sha256'); for (const p of parts) h.update(p);
    out[l] = { v: h.digest('hex').slice(0, 8), parts };
  }
  return out;
}
export const listOf = (packs) => Object.fromEntries(Object.entries(packs).map(([l, p]) => [l, { v: p.v, parts: p.parts.map((b) => b.length) }]));

if (process.argv[1] === import.meta.filename) {
  const dir = join(site, 'packs'), packs = makePacks(), keep = new Set(['index.json']);
  mkdirSync(dir, { recursive: true });
  for (const [l, p] of Object.entries(packs)) p.parts.forEach((b, i) => {
    const f = `${l}-${p.v}-${i + 1}.bin`; keep.add(f); if (!existsSync(join(dir, f))) writeFileSync(join(dir, f), b);
  });
  for (const f of readdirSync(dir)) if (!keep.has(f)) rmSync(join(dir, f));
  writeFileSync(join(dir, 'index.json'), JSON.stringify(listOf(packs)) + '\n');
  for (const [l, p] of Object.entries(packs)) console.log(l, p.v, p.parts.length + ' parts', (p.parts.reduce((n, b) => n + b.length, 0) / 1e6).toFixed(1) + ' MB');
}
