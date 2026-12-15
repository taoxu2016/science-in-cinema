// Has a film changed? Draw it before and after a change to shared code, and compare.
//   node bench/same.mjs draw <dir> <film>      e.g. node bench/same.mjs draw out/ref data
//   node bench/same.mjs compare <dirA> <dirB>
//
// "draw" writes two things into <dir>:
//   states.json   a fingerprint of the model and the camera at EVERY frame of the film (no browser needed:
//                 a scene is a pure function of narration time, so this takes a second or two)
//   *.png         stills of every scene (first frame, last frame and six between) and every thumbnail,
//                 drawn by the real renderer, one tab, lossless
// "compare" says which frames differ, and for a still how many pixels and by how much.
// Fingerprints and stills belong to one machine (fonts, Chrome): draw both sides on the same one.
// (esbuild is installed with @remotion/bundler.)
import {bundle} from '@remotion/bundler';
import {openBrowser, renderStill, selectComposition} from '@remotion/renderer';
import {build} from 'esbuild';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';

const FPS = 30, STILLS = 8;
const sha = (x) => createHash('sha1').update(x).digest('hex');

/** `entry` is TypeScript that exports `film`: {media, times, scenes, thumbs?}. `comp` names the composition of a scene. */
export async function draw({root, dir, entry, comp, thumbComp}) {
  fs.mkdirSync(dir, {recursive: true});
  const js = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'same-')), 'film.mjs');
  await build({stdin: {contents: entry, resolveDir: root, loader: 'ts'}, bundle: true, format: 'esm', platform: 'node', outfile: js, logLevel: 'error'});
  const {film} = await import(pathToFileURL(js).href);
  const vo = JSON.parse(fs.readFileSync(path.join(root, 'public', film.media, 'words.json'), 'utf8'));
  const T = film.times(vo.words, vo.duration);

  // 1. every frame, as the scene files compute it (the same arithmetic as Story.tsx: from + frame / fps)
  const states = {}, plan = [];
  for (const scene of film.scenes) {
    const a = Math.round(scene.from(T) * FPS), b = Math.round(scene.to(T) * FPS), from = a / FPS;
    states[scene.id] = Array.from({length: b - a}, (_, f) => sha(JSON.stringify(scene.at(from + f / FPS, T))));
    const last = b - a - 1;
    plan.push({id: scene.id, frames: [...new Set(Array.from({length: STILLS}, (_, i) => Math.round((i * last) / (STILLS - 1))))]});
  }
  const total = Object.values(states).reduce((n, s) => n + s.length, 0);
  fs.writeFileSync(path.join(dir, 'states.json'), JSON.stringify({frames: total, scenes: states}));
  console.log(`states: ${total} frames in ${film.scenes.length} scenes`);

  // 2. stills, by the real renderer: one browser, one tab, one picture at a time
  const chrome = process.env.SIC_CHROME ?? (fs.existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined);
  const chromiumOptions = {gl: process.env.SIC_GL ?? 'swangle'};
  const where = chrome ? {browserExecutable: chrome, chromeMode: 'chrome-for-testing'} : {};
  const serveUrl = await bundle({entryPoint: path.join(root, 'src/index.ts'), publicDir: path.join(root, 'public')});
  const puppeteerInstance = await openBrowser('chrome', {...where, chromiumOptions});
  const shot = async (id, inputProps, frame, name) => {
    const composition = await selectComposition({serveUrl, id, inputProps, puppeteerInstance, chromiumOptions, logLevel: 'error', ...where});
    await renderStill({serveUrl, composition, inputProps, frame, output: path.join(dir, name), imageFormat: 'png', puppeteerInstance, chromiumOptions, logLevel: 'error', ...where});
  };
  for (const {id, frames} of plan) {
    const t0 = Date.now();
    for (const f of frames) await shot(comp(id), {}, f, `${id}_${String(f).padStart(4, '0')}.png`);
    console.log(`${id}: frames ${frames.join(', ')} (${Math.round((Date.now() - t0) / frames.length)} ms each)`);
  }
  for (const pick of film.thumbs ?? []) {
    await shot(thumbComp, {pick, type: true}, 0, `thumb_${pick}.png`);
    await shot(thumbComp, {pick, type: false}, 0, `thumb_${pick}_plain.png`);
    console.log(`thumbnail ${pick}`);
  }
  await puppeteerInstance.close({silent: true});
}

const pixels = (file) => execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-'], {maxBuffer: 2 ** 31 - 1});

export function compare(dirA, dirB) {
  let bad = 0;
  const A = JSON.parse(fs.readFileSync(path.join(dirA, 'states.json'), 'utf8')), B = JSON.parse(fs.readFileSync(path.join(dirB, 'states.json'), 'utf8'));
  if (A.frames !== B.frames) { bad++; console.log(`DIFFERENT LENGTH: ${A.frames} frames against ${B.frames}`); }
  for (const id of new Set([...Object.keys(A.scenes), ...Object.keys(B.scenes)])) {
    const a = A.scenes[id], b = B.scenes[id];
    if (!a || !b) { bad++; console.log(`${id}: only on one side`); continue; }
    const diff = a.map((h, f) => (h === b[f] ? -1 : f)).filter((f) => f >= 0);
    if (a.length !== b.length || diff.length) { bad++; console.log(`${id}: ${a.length} against ${b.length} frames, ${diff.length} differ (first: ${diff.slice(0, 8).join(', ')})`); }
  }
  console.log(`model and camera: ${A.frames} frames compared, ${bad ? 'DIFFERENCES ABOVE' : 'every one identical'}`);

  const names = (d) => fs.readdirSync(d).filter((f) => f.endsWith('.png')).sort();
  const a = names(dirA), b = new Set(names(dirB));
  let same = 0;
  for (const f of a) {
    if (!b.delete(f)) { bad++; console.log(`${f}: missing on the second side`); continue; }
    const x = fs.readFileSync(path.join(dirA, f)), y = fs.readFileSync(path.join(dirB, f));
    if (x.equals(y)) { same++; continue; }
    const p = pixels(path.join(dirA, f)), q = pixels(path.join(dirB, f));
    let n = 0, worst = 0;
    if (p.length === q.length) for (let i = 0; i < p.length; i += 3) { const d = Math.max(Math.abs(p[i] - q[i]), Math.abs(p[i + 1] - q[i + 1]), Math.abs(p[i + 2] - q[i + 2])); if (d) { n++; if (d > worst) worst = d; } }
    if (p.length === q.length && n === 0) { same++; continue; }   // same picture, packed differently
    bad++;
    console.log(p.length === q.length ? `${f}: ${n} pixels differ (${((100 * n) / (p.length / 3)).toFixed(3)}%), largest step ${worst} of 255` : `${f}: different size`);
  }
  for (const f of b) { bad++; console.log(`${f}: missing on the first side`); }
  console.log(`stills: ${same} of ${a.length} identical pixel for pixel`);
  return bad;
}

if (import.meta.filename === process.argv[1]) {
  const [cmd, x, y] = process.argv.slice(2), root = path.resolve(import.meta.dirname, '..');
  if (cmd === 'draw' && x && y) {
    await draw({root, dir: path.resolve(x), comp: (scene) => `${y}-${scene}`, thumbComp: `${y}-Thumb`,
      entry: `import {FILMS} from './src/films/index.ts';\nconst f = FILMS.find((x) => x.id === ${JSON.stringify(y)});\nif (!f) throw new Error('no film called ${y}');\nexport const film = {media: f.media, times: f.times, scenes: f.scenes, thumbs: Object.keys(f.thumbs?.heads ?? {})};`});
  } else if (cmd === 'compare' && x && y) {
    process.exit(compare(path.resolve(x), path.resolve(y)) ? 1 : 0);
  } else {
    console.log('node bench/same.mjs draw <dir> <film>\nnode bench/same.mjs compare <dirA> <dirB>');
    process.exit(2);
  }
}
