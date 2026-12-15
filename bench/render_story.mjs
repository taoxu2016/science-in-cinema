// Render scenes of the story film, check every frame, join them, and lay the narration under them.
//   node bench/render_story.mjs <out.mp4> <scene> [<scene> ...] [--scale=0.5]
//   e.g. node bench/render_story.mjs out/rooms-and-tables.mp4 Rooms Tables
// The scenes must follow each other in the film. Each scene is one file (two halves, see below), so
// changing a scene means re-rendering only that scene: add --keep to reuse the other pictures.
//
// Each browser renders with ONE tab. Two tabs in one browser share the software GL context here and
// now and then hand back a frame made of repeated tiles (seen as flashes). To use both CPU cores a
// scene is split in two halves, each rendered by its own process, and joined without re-encoding.
// Pictures are rendered silent; sound is cut from public/story/narration.mp3 at the first scene's
// start time and mixed with the ambient bed, once, at the end.
import {execFileSync, spawn} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {renderMedia, selectComposition} from '@remotion/renderer';
import {getBundle, ROOT} from './lib.mjs';

const args = process.argv.slice(2);
const flag = (name) => args.find((a) => a.startsWith(`--${name}`));
const scale = Number((flag('scale') ?? '--scale=1').split('=')[1]);
const chrome = process.env.SIC_CHROME ?? (fs.existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined);
const opts = {...(chrome ? {browserExecutable: chrome, chromeMode: 'chrome-for-testing'} : {}), chromiumOptions: {gl: process.env.SIC_GL ?? 'swangle'}};
const {serveUrl} = await getBundle();

if (args[0] === '--part') {                       // a child process: one stretch of frames, one tab
  const [, id, a, b, file] = args;
  const composition = await selectComposition({serveUrl, id, inputProps: {}, ...opts});
  const tmp = file.replace('.mp4', '.part.mp4');
  await renderMedia({serveUrl, composition, inputProps: {}, codec: 'h264', crf: 16, jpegQuality: 95, muted: true, scale, concurrency: 1,
    frameRange: [Number(a), Number(b)], outputLocation: tmp, logLevel: 'error', ...opts});
  fs.renameSync(tmp, file);
  process.exit(0);
}

const [out, ...ids] = args.filter((a) => !a.startsWith('--'));
const keep = Boolean(flag('keep'));
const scenes = [];
for (const id of ids) scenes.push(await selectComposition({serveUrl, id, inputProps: {}, ...opts}));
scenes.slice(1).forEach((s, i) => { if (Math.abs(s.props.from - scenes[i].props.to) > 1e-6) throw new Error(`${s.id} does not start where ${scenes[i].id} stops`); });

const files = [];
for (const scene of scenes) {
  const N = scene.durationInFrames, base = path.join(ROOT, 'out', `${scene.id}_${scale}`), mid = Math.floor(N / 2), t0 = Date.now();
  const parts = [[0, mid - 1, `${base}_a.mp4`], [mid, N - 1, `${base}_b.mp4`]];
  files.push(...parts.map((p) => p[2]));
  if (keep && parts.every((p) => fs.existsSync(p[2]))) { console.log(`${scene.id}: kept (${N} frames)`); continue; }
  await Promise.all(parts.map(([a, b, file]) => new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [import.meta.filename, '--part', scene.id, String(a), String(b), file, `--scale=${scale}`], {stdio: 'inherit'});
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`${scene.id} frames ${a}-${b} failed`))));
  })));
  const secs = (Date.now() - t0) / 1000;
  console.log(`${scene.id}: ${N} frames in ${Math.round(secs)} s (${Math.round((secs * 1000) / N)} ms/frame of waiting)`);
}
const total = scenes.reduce((n, s) => n + s.durationInFrames, 0), fps = scenes[0].fps;
const silent = path.join(ROOT, 'out', `story_${scale}_picture.mp4`), list = silent.replace('.mp4', '.txt');
fs.writeFileSync(list, files.map((f) => `file '${f}'`).join('\n'));
execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', silent]);

// Every frame is looked at: a damaged frame differs sharply from the frames on both sides of it
// while those two agree with each other.
const W = 320, H = 180, raw = execFileSync('ffmpeg', ['-v', 'error', '-i', silent, '-vf', `scale=${W}:${H}`, '-pix_fmt', 'gray', '-f', 'rawvideo', '-'], {maxBuffer: 2 ** 31 - 1});
const frames = raw.length / (W * H), damaged = [];
if (frames !== total) throw new Error(`expected ${total} frames, the file has ${frames}`);
for (let f = 1; f < frames - 1; f++) {
  let hits = 0;
  const p = (f - 1) * W * H, c = f * W * H, n = (f + 1) * W * H;
  for (let i = 0; i < W * H; i++) if (Math.abs(raw[c + i] - raw[p + i]) > 35 && Math.abs(raw[c + i] - raw[n + i]) > 35 && Math.abs(raw[n + i] - raw[p + i]) < 12) hits++;
  if (hits > W * H * 0.05) damaged.push(f);   // a real one is 9-35% of the picture; a fast camera move stays under 3%
}
console.log(damaged.length ? `DAMAGED FRAMES: ${damaged.join(', ')}` : `checked ${frames} frames: none damaged`);

const dur = total / fps, from = scenes[0].props.from ?? 0;
const narration = path.join(ROOT, 'public/story/narration.mp3'), ambient = path.join(ROOT, 'public/audio/ambient.wav');
if (fs.existsSync(narration)) {
  const bed = fs.existsSync(ambient);
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', silent, '-ss', String(from), '-t', String(dur), '-i', narration, ...(bed ? ['-stream_loop', '-1', '-i', ambient] : []),
    '-filter_complex', `${bed ? '[2:a]volume=0.3[b];[1:a][b]amix=inputs=2:duration=first:normalize=0' : '[1:a]anull'},afade=t=in:d=0.2,afade=t=out:st=${dur - 0.5}:d=0.5[a]`,
    '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-t', String(dur), out]);
  console.log('sound: narration' + (bed ? ' + ambient' : ''), '->', out);
} else { fs.copyFileSync(silent, out); console.log('no narration found: silent picture ->', out); }
if (damaged.length) process.exit(1);
