// Do a film's scenes meet? At each boundary, the scene before and the scene after are asked for the same moment, and
// what can be SEEN of their pictures is compared part by part (matched by key), with the camera.
//   node bench/meet.mjs <film>          e.g. node bench/meet.mjs spark
// It is stricter and more exact than joins.mjs for the Spark kit, whose whole table is one object: it names the part
// and the number that differ. Parts that cannot be seen (show, opacity or f near 0; an empty partition) and settings
// at rest (0, or left out) are not compared.
import {build} from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';

const id = process.argv[2];
if (!id) { console.error('usage: node bench/meet.mjs <film>'); process.exit(2); }
const out = path.resolve('out/.meet.mjs');
await build({entryPoints: ['./src/films/index.ts'], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error', loader: {'.ts': 'ts'}});
const {FILMS} = await import(pathToFileURL(out).href + '?' + Date.now());
const film = FILMS.find((f) => f.id === id);
if (!film) { console.error(`There is no film called ${id}.`); process.exit(2); }
const data = JSON.parse(fs.readFileSync(`public/${film.media}/words.json`, 'utf8')), T = film.times(data.words, data.duration);

const seen = (x) => !(x && typeof x === 'object' && (('show' in x && x.show < 0.011) || ('opacity' in x && x.opacity < 0.011) || ('f' in x && x.f < 0.011) || ('out' in x && 'i' in x && x.out < 0.011) || ('plan' in x && 'fill' in x && x.plan < 0.011 && x.fill < 0.011)));
const REST = {size: 1, gain: 1.7};                         // settings whose default is not 0
const norm = (v) => {
  if (Array.isArray(v)) { const w = v.filter(seen).map(norm); return w.length && w.every((x) => x && typeof x === 'object' && 'key' in x) ? Object.fromEntries(w.map((x) => [x.key, x])) : w; }
  if (v && typeof v === 'object') {
    if (!seen(v)) return undefined;
    const o = {}, shut = 'pull' in v && v.pull < 0.011;         // a shut drawer: what is inside cannot be seen
    for (const [k, x] of Object.entries(v)) {
      if (shut && ['sweep', 'picks', 'rest'].includes(k)) continue;
      const r = norm(x);
      if (r === undefined || (typeof r === 'number' && (Math.abs(r) < 1e-3 || r === REST[k])) || (Array.isArray(r) && !r.length) || (r && typeof r === 'object' && !Array.isArray(r) && !Object.keys(r).length)) continue;
      o[k] = r;
    }
    return o;
  }
  return v;
};
const diff = (a, b, p, list) => {
  if (typeof a === 'number' && typeof b === 'number') { if (Math.abs(a - b) > 1e-3) list.push(`${p}: ${+a.toFixed(4)} against ${+b.toFixed(4)}`); return; }
  if (a && b && typeof a === 'object' && typeof b === 'object') { for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) diff(a[k], b[k], `${p}.${k}`, list); return; }
  if (a !== b) list.push(`${p}: ${JSON.stringify(a)?.slice(0, 70)} against ${JSON.stringify(b)?.slice(0, 70)}`);
};
let bad = 0;
for (let i = 0; i + 1 < film.scenes.length; i++) {
  const A = film.scenes[i], B = film.scenes[i + 1], t = B.from(T), list = [];
  diff(norm(A.at(t, T)), norm(B.at(t, T)), '', list);
  if (list.length) bad++;
  console.log(`${A.id} -> ${B.id} at ${t.toFixed(2)} s: ${list.length ? `${list.length} DIFFERENCES` : 'the same picture'}`);
  list.slice(0, 12).forEach((x) => console.log('   ', x));
}
process.exit(bad ? 1 : 0);
