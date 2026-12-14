// Usage: node bench/run.mjs <set>   (sets: tiers | scaling | full)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {getBundle, ROOT, timed} from './lib.mjs';

const GLIDE = [40, 63], HERO = [196, 219];           // 24 frames each: mid-glide and mid-"idea" morph
const base = {post: 'none', hud: false, heroClip: false, audio: false, stress: 0, dofScale: 0.5};
const P = (o) => ({...base, ...o});
const GL = process.env.SIC_GL ?? 'swangle';

const SETS = {
  tiers: [
    {name: 'T0 flat DOM/SVG baseline', id: 'Baseline2D', frameRange: GLIDE},
    {name: 'T1 3D world, no post (glide)', props: P({}), frameRange: GLIDE},
    {name: 'T1 3D world, no post (hero)', props: P({}), frameRange: HERO},
    {name: 'T2 + HUD + baked glow (glide)', props: P({post: 'cheap', hud: true}), frameRange: GLIDE},
    {name: 'T2 + HUD + baked glow (hero)', props: P({post: 'cheap', hud: true}), frameRange: HERO},
    {name: 'T3 + HUD + bloom (glide)', props: P({post: 'bloom', hud: true}), frameRange: GLIDE},
    {name: 'T3 + HUD + bloom (hero)', props: P({post: 'bloom', hud: true}), frameRange: HERO},
    {name: 'T4 + HUD + bloom + DOF (glide)', props: P({post: 'full', hud: true}), frameRange: GLIDE},
    {name: 'T4 + HUD + bloom + DOF (hero)', props: P({post: 'full', hud: true}), frameRange: HERO},
    {name: 'T5 T4 + in-world video clip (hero)', props: P({post: 'full', hud: true, heroClip: true}), frameRange: HERO},
    {name: 'T6 T5 + 20k extra line segments (hero)', props: P({post: 'full', hud: true, heroClip: true, stress: 20000}), frameRange: HERO},
  ],
  scaling: [
    {name: 'T4 hero, concurrency 2', props: P({post: 'full', hud: true}), frameRange: HERO, concurrency: 2},
    {name: 'T4 hero, full-res DOF', props: P({post: 'full', hud: true, dofScale: 1}), frameRange: HERO},
    {name: 'T4 hero, 960x540 preview', props: P({post: 'full', hud: true}), frameRange: HERO, scale: 0.5},
    {name: 'T4 hero, 3840x2160', props: P({post: 'full', hud: true}), frameRange: [196, 203], scale: 2},
    {name: 'T2 hero, 3840x2160', props: P({post: 'cheap', hud: true}), frameRange: [196, 203], scale: 2},
    {name: 'T4 hero, gl=swiftshader', props: P({post: 'full', hud: true}), frameRange: HERO, gl: 'swiftshader'},
  ],
  extra: [
    {name: 'T4 hero, 960x540 draft (dpr follows scale)', props: P({post: 'full', hud: true}), frameRange: HERO, scale: 0.5},
    {name: 'T3 hero, 960x540 draft (bloom only)', props: P({post: 'bloom', hud: true}), frameRange: HERO, scale: 0.5},
    {name: 'T4 hero, quarter-res DOF', props: P({post: 'full', hud: true, dofScale: 0.25}), frameRange: HERO},
    {name: 'T4 hero, 1080p re-check after dpr change', props: P({post: 'full', hud: true}), frameRange: HERO},
  ],
  baked: [
    {name: 'T3 hero, bloom (re-run)', props: P({post: 'bloom', hud: true}), frameRange: HERO},
    {name: 'T3 hero, bloom + baked Blender room', props: P({post: 'bloom', hud: true, bakedSet: true}), frameRange: HERO},
    {name: 'T4 hero, bloom + DOF (re-run)', props: P({post: 'full', hud: true}), frameRange: HERO},
    {name: 'T4 hero, bloom + DOF + baked Blender room', props: P({post: 'full', hud: true, bakedSet: true}), frameRange: HERO},
  ],
  full: [
    {name: 'pilot-10s-full', props: P({post: 'full', hud: true, heroClip: true, audio: true}), concurrency: 1},
  ],
};

const set = process.argv[2] ?? 'tiers';
const {serveUrl, bundleMs} = await getBundle();
const env = {cpu: os.cpus()[0].model, cores: os.cpus().length, memGB: Math.round(os.totalmem() / 2 ** 30), gpu: 'none (software GL)', node: process.version, bundleMs};
const file = path.join(ROOT, 'out', `results-${set}.json`);
const results = [];
for (const s of SETS[set]) {
  try {
    const r = await timed({serveUrl, gl: GL, ...s, name: s.name.replace(/[^a-z0-9]+/gi, '_')});
    r.label = s.name;
    r.realtimeX = +(r.msPerFrame / (1000 / 30)).toFixed(1);
    results.push(r);
    console.log(`${s.name.padEnd(44)} setup ${String(r.setupS).padStart(5)}s  ${String(r.msPerFrame).padStart(6)} ms/frame  (${r.realtimeX}x realtime)  total ${r.totalS}s`);
  } catch (e) {
    results.push({label: s.name, error: String(e.message ?? e).slice(0, 300)});
    console.log(`${s.name.padEnd(44)} FAILED: ${String(e.message ?? e).slice(0, 200)}`);
  }
  fs.writeFileSync(file, JSON.stringify({env, results}, null, 1));
}
