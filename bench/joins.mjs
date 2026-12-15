// Every scene must start on exactly the picture the scene before it ends on.
// node bench/joins.mjs <film>      compares the two scenes' model and camera at each boundary
import {build} from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';

const id = process.argv[2];
if (!id) { console.error('usage: node bench/joins.mjs <film>'); process.exit(2); }
const out = path.resolve('out/.joins.mjs');
await build({entryPoints: ['./src/films/index.ts'], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error', loader: {'.ts': 'ts'}});
const {FILMS} = await import(pathToFileURL(out).href + '?' + Date.now());
const film = FILMS.find((f) => f.id === id);
if (!film) { console.error(`There is no film called ${id}. The films are: ${FILMS.map((f) => f.id).join(', ')}`); process.exit(2); }
const data = JSON.parse(fs.readFileSync(`public/${film.media}/words.json`, 'utf8'));
const words = data.words ?? data, T = film.times(words, data.duration ?? words[words.length - 1].end);

// what is drawn: leave out anything that cannot be seen, the names things go by, and settings that are at rest
const seen = (x) => !(x && typeof x === 'object' && (('show' in x && x.show < 0.011) || ('opacity' in x && x.opacity < 0.011) || ('f' in x && x.f < 0.011)));
const round = (v) => {
  if (typeof v === 'number') return Math.round(v * 1000) / 1000;
  if (Array.isArray(v)) return v.filter(seen).map(round);
  if (!v || typeof v !== 'object') return v;
  const shut = 'pull' in v && v.pull < 0.011;                                  // a shut drawer: its list cannot be seen
  const o = {};
  for (const [k, x] of Object.entries(v)) {
    if (k === 'key' || (shut && ['steps', 'active', 'bad'].includes(k))) continue;
    const r = round(x);
    if (r === 0 || r === false || r === undefined || (Array.isArray(r) && r.length === 0 && k !== 'pads')) continue;
    o[k] = r;
  }
  return o;
};
const picture = ({state, pose}) => {
  const lists = {};
  for (const [k, v] of Object.entries(state)) if (Array.isArray(v)) lists[k] = v.filter(seen).map((x) => JSON.stringify(round(x))).sort(); else lists[k] = [JSON.stringify(round(v))];
  lists.camera = [JSON.stringify(round({position: pose.position, lookAt: pose.lookAt, fov: pose.fov}))];
  return lists;
};
let bad = 0;
for (let i = 0; i + 1 < film.scenes.length; i++) {
  const a = film.scenes[i], b = film.scenes[i + 1], t = b.from(T);
  if (Math.abs(a.to(T) - t) > 1e-9) { console.log(`${a.id} ends at ${a.to(T)} but ${b.id} starts at ${t}`); bad++; continue; }
  const A = picture(a.at(t, T)), B = picture(b.at(t, T)), diff = [];
  for (const k of new Set([...Object.keys(A), ...Object.keys(B)])) {
    const x = A[k] ?? [], y = B[k] ?? [], only = (p, q) => p.filter((s) => !q.includes(s));
    const mine = only(x, y), theirs = only(y, x);
    if (mine.length || theirs.length) diff.push(`  ${k}: ${mine.length} only in ${a.id}, ${theirs.length} only in ${b.id}` + (mine[0] ? `\n    ${a.id}: ${mine[0].slice(0, 260)}` : '') + (theirs[0] ? `\n    ${b.id}: ${theirs[0].slice(0, 260)}` : ''));
  }
  console.log(`${a.id} -> ${b.id} at ${t.toFixed(2)} s: ${diff.length ? 'DIFFERENT' : 'the same picture'}`);
  if (diff.length) { console.log(diff.join('\n')); bad++; }
}
fs.rmSync(out, {force: true});
process.exit(bad ? 1 : 0);
