import {boomCamera, clamp, cueTime, ease, lerp, type CamKey, type CamPose, type Word} from '../../story/kit';
import {AMBER, DRAWER, pullFor, type BeamView, type BenchView, type CardView, type DrawerView, type Frame, type ModelState, type SparkView, type TextView, type V3, type WireView} from '../../story/model';
import {BENCH, CARD_D, EMPTY, KINDS, PAD_X, PLINTH_H, bump, cardLen, hop, mixV, padAt, plinth, slot, spot, tabAt} from './workshop';
import type {FasterTimes} from './times';

// Scene 2, Bench: Wilkes's idea, staged as the script describes it.
//   "one of the first working computers"            a chassis of valve units appears beside his photograph
//   "its control is a tangle of wiring, worked out afresh for every instruction"
//                                                   wires from the card to the units; each card that arrives lights its own
//   "something tidier ... a workshop with one bench" the wires go; the chassis rises into a bench
//   "Each instruction is a drawer"                  the three cards stand up and become three drawers
//   "in the drawer is a short list of small steps"  the drawers open: tabs standing in a row
//   "An instruction arrives, its drawer opens, and the bench works down the list"   exactly that, step by step
//   "just add a drawer"                             a new card arrives and becomes a fourth drawer, then two more
//   "IBM builds most of a new family of computers this way"   six small workshops: five with drawers, the largest still wired
//   "for the computer he built"                     the valves stand up again on the bench
// This file is the choreography (plain numbers). ModelScene.tsx only draws what it says.

export type BenchTimes = Record<'start' | 'cambridge' | 'wilkes' | 'computers' | 'control' | 'tangle' | 'afresh' | 'tidier' | 'picture' | 'bench' | 'each' | 'inside' | 'list'
  | 'arrives' | 'opens' | 'works' | 'orderly' | 'cheap' | 'add' | 'ibm' | 'family' | 'way' | 'award' | 'built' | 'end', number>;
export function benchTimes(words: Word[]): BenchTimes {
  const first = cueTime(words, 'Start in Cambridge');
  const c = (phrase: string, which = 0) => cueTime(words, phrase, first, which);
  return {
    start: first - 0.07, cambridge: first, wilkes: c('Maurice Wilkes has built'), computers: c('one of the first working computers'), control: c('and its control is', 1),
    tangle: c('a tangle of wiring', 1), afresh: c('worked out afresh'), tidier: c('He proposes something tidier'), picture: c('Picture the machine'), bench: c('with one bench', 2),
    each: c('Each instruction is a drawer'), inside: c('and in the drawer is'), list: c('a short list', 2), arrives: c('An instruction arrives'), opens: c('its drawer opens'),
    works: c('the bench works down', 2), orderly: c('It is orderly'), cheap: c('And it makes a new instruction cheap'), add: c('just add a drawer'),
    ibm: c('In 1964'), family: c('a new family', 2), way: c('this way'), award: c('In 1967'), built: c('for the computer he built'),
    end: c('And the wall of drawers grows') - 0.07,
  };
}

// ---- the stage
const WILKES_AT: V3 = [-6.3, 0, -0.4], WILKES_H = 4.4, WILKES_ASPECT = 0.6782;
const SPOT_Z = spot(0)[2], FLOOR = 0.015;
const IN: V3 = [-7.4, FLOOR, SPOT_Z], EDGE_L: V3 = [-2.45, FLOOR, SPOT_Z], EDGE_R: V3 = [2.45, FLOOR, SPOT_Z], OUT: V3 = [7.8, FLOOR, SPOT_Z];
const REST = (i: number): V3 => [2.15 + i * 0.26, FLOOR + i * 0.014, 1.5 + i * 0.36];   // where the first three cards wait once the machine has done them
const FRONT_W = DRAWER.w - 0.05, FRONT_H = DRAWER.h - 0.05;
const HOME = [slot(-1, 0), slot(0, 0), slot(1, 0), slot(-1, 1), slot(0, 1), slot(1, 1)];   // the drawer of each instruction

// A card's journey to the machine and away again: along the table, a hop up, and off the other side.
function ride(t: number, arrive: number, leave: number, rise: number, quick: boolean, rest?: V3): {at: V3; show: number} {
  const up = quick ? 0.3 : 0.45, slide = quick ? 0.75 : 0.85, s = spot(rise);
  if (t < arrive - up) return {at: mixV(IN, EDGE_L, ease(arrive - up - slide, arrive - up, t)), show: ease(arrive - up - slide, arrive - up - slide + 0.2, t)};
  if (t < arrive) return {at: hop(EDGE_L, s, ease(arrive - up, arrive, t), 0.32), show: 1};
  if (t < leave) return {at: s, show: 1};
  if (t < leave + up) return {at: hop(s, EDGE_R, ease(leave, leave + up, t), 0.32), show: 1};
  const u = ease(leave + up, leave + up + slide, t);
  return {at: mixV(EDGE_R, rest ?? OUT, u), show: rest ? 1 : 1 - ease(leave + up + slide - 0.25, leave + up + slide, t)};
}

// The machine as Wilkes found it: for every instruction, its own wires from the card to the units it uses.
function wired(T: BenchTimes) {
  const arrive = [T.afresh - 0.19, T.afresh + 0.71, T.afresh + 1.69], gap = [0.16, 0.14, 0.12];
  return KINDS.slice(0, 3).map((kind, i) => {
    const steps = kind.steps.map((_, j) => arrive[i] + 0.08 + j * gap[i]);
    return {kind, i, arrive: arrive[i], steps, leave: steps[steps.length - 1] + gap[i] + 0.06, fly: T.each - 0.17 + i * 0.18};
  });
}
const rnd = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const TANGLE = KINDS.slice(0, 3).flatMap((kind, i) => kind.steps.map((pad, j) => {
  const n = i * 7 + j, s = spot(0), from: V3 = [s[0] + (j - (kind.steps.length - 1) / 2) * 0.11, s[1] + 0.02, s[2] - 0.16], to = padAt(pad, 0, 1);
  const a: V3 = [from[0] + (rnd(n) - 0.5) * 3.4, 0.9 + rnd(n + 50) * 1.3, from[2] - 0.2 - rnd(n + 9) * 1.3];
  const b: V3 = [to[0] + (rnd(n + 20) - 0.5) * 2.6, 1.0 + rnd(n + 70) * 1.2, to[2] - 0.9 + rnd(n + 31) * 1.5];
  return {key: `wire${i}-${j}`, i, j, n: i * 4 + j, pts: [from, a, b, to] as [V3, V3, V3, V3]};
}));

// A job in the workshop: a card arrives, its drawer opens, the bench works down the list.
type Job = {kind: number; arrive: number; open: number; steps: number[]; gap: number; end: number};
function jobs(T: BenchTimes): Job[] {
  const job = (kind: number, arrive: number, open: number, first: number, gap: number): Job => {
    const steps = KINDS[kind].steps.map((_, j) => first + j * gap);
    return {kind, arrive, open, steps, gap, end: steps[steps.length - 1] + gap};
  };
  return [job(1, T.arrives + 1.17, T.opens + 0.1, T.works - 0.2, 0.35), job(2, T.orderly + 0.48, T.orderly + 0.73, T.orderly + 1.43, 0.28)];
}
/** Which step of a list is lit: -1 before, then 0, 1, 2 ..., and the number of steps once all are done. */
const stepAt = (steps: number[], end: number, t: number) => [...steps, end].reduce((n, s) => n + ease(s - 0.06, s + 0.02, t), -1);

// The family of 1964: six machines of different sizes. Five are built with drawers; the largest is still wired.
const FAMILY = [[4.5, 2.7], [6.2, 2.7], [8.1, 2.7], [4.8, -1.1], [7.0, -1.1], [9.5, -1.1]].map(([x, z], i) => ({i, frame: {at: [x, 0, z] as V3, s: 0.42 + 0.06 * i} as Frame, wiredStill: i === 5}));
const MINI = {at: [0, 0, 0.95] as V3, w: 2.4, d: 1.15, h: 0.7, pads: [-0.8, 0, 0.8]};
const MINI_WIRES = Array.from({length: 6}, (_, k) => {
  const from: V3 = [(k - 2.5) * 0.12, 0.74, 1.15], to: V3 = [MINI.pads[k % 3], 0.8, 0.64];
  return {key: `mini-wire${k}`, pts: [from, [from[0] + (rnd(k + 3) - 0.5) * 2.6, 1.0 + rnd(k + 40) * 1.0, 0.9 - rnd(k + 8) * 1.2], [to[0] + (rnd(k + 60) - 0.5) * 2.2, 1.1 + rnd(k + 12) * 0.9, -0.3 + rnd(k + 77) * 1.2], to] as [V3, V3, V3, V3]};
});

export function benchCamera(t: number, S: FasterTimes): CamPose {
  const T = S.bench;
  const wide: Omit<CamKey, 't'> = {target: [-2.7, 1.45, 0.5], az: -11, el: 20, dist: 17.5};
  const machine: Omit<CamKey, 't'> = {target: [0.55, 0.8, 0.9], az: -22, el: 32, dist: 9.2};
  const workshop: Omit<CamKey, 't'> = {target: [0.5, 0.75, 0.5], az: -20, el: 36, dist: 9.8};
  const lists: Omit<CamKey, 't'> = {target: [0.1, 0.8, 0.35], az: -14, el: 44, dist: 7.7};
  const work: Omit<CamKey, 't'> = {target: [0.05, 0.8, 0.45], az: -16, el: 41, dist: 7.6};
  const adding: Omit<CamKey, 't'> = {target: [-0.4, 1.0, 0.2], az: -18, el: 37, dist: 9.2};
  const family: Omit<CamKey, 't'> = {target: [3.9, 0.7, 0.7], az: -8, el: 35, dist: 18.5};
  const award: Omit<CamKey, 't'> = {target: [-2.9, 1.5, 0.4], az: -15, el: 23, dist: 16.5};
  return boomCamera([
    {t: T.start, ...wide}, {t: T.wilkes + 1.7, ...wide},
    {t: T.tangle + 0.3, ...machine}, {t: T.tidier + 1.4, ...machine},
    {t: T.bench + 0.2, ...workshop}, {t: T.each + 0.6, ...workshop},
    {t: T.inside + 0.9, ...lists}, {t: T.arrives - 0.3, ...lists},
    {t: T.arrives + 1.1, ...work}, {t: T.add - 0.5, ...work},
    {t: T.add + 0.5, ...adding}, {t: T.ibm + 0.3, ...adding},
    {t: T.ibm + 2.3, ...family}, {t: T.award - 0.2, ...family},
    {t: T.award + 1.8, ...award}, {t: T.end, ...award},
  ], t);
}

/** What the next scene changes about this one: `valves` lowers the valves again, `man` puts Wilkes and his lines away. */
export type BenchRest = {valves?: number; man?: number};
export const WILKES_KEYS = ['wilkes', 'place', 'prize'];

export function benchState(t: number, S: FasterTimes, rest: BenchRest = {}): ModelState {
  const T = S.bench, W = wired(T), J = jobs(T), keep = 1 - (rest.man ?? 0);

  // ---- the machine: a chassis of valve units, then a bench
  const rise = ease(T.picture + 0.5, T.bench + 0.3, t);
  const valve = 1 - ease(T.picture + 0.1, T.picture + 1.3, t) + ease(T.built - 0.25, T.built + 0.55, t) * (1 - (rest.valves ?? 0));
  const fire = PAD_X.map((_, p) => {
    let f = valve * (0.07 + 0.05 * Math.sin(t * 5 + p * 1.7));                                    // valves glow, never quite steadily
    W.forEach((w) => w.kind.steps.forEach((pad, j) => { if (pad === p) f = Math.max(f, bump(w.steps[j] + 0.07, 0.05, 0.24, t)); }));
    J.forEach((job) => KINDS[job.kind].steps.forEach((pad, j) => { if (pad === p) f = Math.max(f, bump(job.steps[j] + 0.17, 0.05, 0.3, t)); }));
    return f;
  });
  const bench: BenchView = {key: 'bench', at: BENCH.at, w: BENCH.w, d: BENCH.d, h: BENCH.h, rise, show: ease(T.wilkes + 1.0, T.wilkes + 1.9, t), pads: PAD_X.map((x, p) => ({x, fire: fire[p], valve})), glow: 1.3 * bump(T.bench - 0.1, 0.9, 0.9, t)};

  // ---- the tangle: every wire grows in, each card lights its own, and then they are gone
  const gone = ease(T.tidier + 0.15, T.tidier + 1.4, t);
  const wires: WireView[] = TANGLE.map((w) => ({
    key: w.key, pts: w.pts, f: ease(T.control + 0.15 + w.n * 0.085, T.control + 0.85 + w.n * 0.085, t) * (1 - gone),
    lit: Math.max(bump(W[w.i].steps[w.j] + 0.05, 0.06, 0.26, t), 0.35 * bump(W[w.i].arrive + 0.2, 0.15, W[w.i].leave - W[w.i].arrive, t)), opacity: 1 - gone,
  }));

  // ---- the drawers: the first three grow out of the first three cards; three more are added
  const added = [T.add + 0.4, T.add + 1.1, T.add + 1.6];                                          // when each new card reaches the wall
  const born = [...W.map((w) => w.fly + 1.0), ...added];
  const reveal = (i: number) => ease(T.inside + (i === 1 ? 0.2 : 0.75), T.inside + (i === 1 ? 1.0 : 1.5), t) * (1 - ease(T.arrives - 0.45, T.arrives + 0.15, t));
  const sweep = clamp((t - (T.list + 0.35)) / 0.9);                                              // "of small steps": the tabs light in turn
  const drawers: DrawerView[] = KINDS.map((kind, i) => {
    const n = kind.steps.length, job = J.find((j) => j.kind === i);
    const pull = pullFor(n) * Math.max(i < 3 ? reveal(i) : 0, job ? ease(job.open, job.open + 0.7, t) * (1 - ease(job.end + 0.15, job.end + 0.75, t)) : 0);
    const active = job && t > job.open ? stepAt(job.steps, job.end, t) : sweep > 0 && sweep < 1 ? lerp(-0.5, n - 0.5, sweep) : -1;
    return {key: `drawer${i}`, at: HOME[i], pull, steps: n, active, show: ease(born[i] - 0.1, born[i] + 0.55, t), pips: kind.pips, heat: 0.5 * bump(T.way + 0.2, 0.3, 0.9, t)};
  });

  // ---- the cards
  const toFront = (from: V3, i: number, start: number, len: number, done: number): CardView => {
    const u = ease(start, start + 1.0, t), k = ease(start + 0.25, start + 0.95, t), home = HOME[i];
    return {key: `card${i}`, at: hop(from, [home[0], home[1], home[2] + 0.05], u, 1.1), len: lerp(len, FRONT_W, k), d: lerp(CARD_D, FRONT_H, k), pips: KINDS[i].pips,
      done: done * (1 - ease(start, start + 0.4, t)), glow: 0.3 * bump(start + 0.5, 0.4, 0.6, t), show: 1 - ease(start + 1.02, start + 1.4, t), tilt: k};
  };
  const cards: CardView[] = [];
  W.forEach((w) => {
    const len = cardLen(w.kind.steps.length), done = w.steps.reduce((n, s) => n + ease(s + 0.06, s + 0.14, t), 0) / w.steps.length;
    if (t >= w.fly) { cards.push(toFront(REST(w.i), w.i, w.fly, len, 1)); return; }
    const r = ride(t, w.arrive, w.leave, 0, true, REST(w.i));
    cards.push({key: `card${w.i}`, at: r.at, len, d: CARD_D, pips: w.kind.pips, done, glow: 0.4 * bump(w.leave, 0.2, 0.7, t), show: r.show});
  });
  J.forEach((job, k) => {
    const kind = KINDS[job.kind], n = kind.steps.length, r = ride(t, job.arrive, job.end + 0.15, rise, false);
    cards.push({key: `job${k}`, at: r.at, len: cardLen(n), d: CARD_D, pips: kind.pips, done: job.steps.reduce((m, s) => m + ease(s + 0.17, s + 0.3, t), 0) / n, glow: 0.45 * bump(job.end + 0.1, 0.25, 0.9, t), show: r.show});
  });
  added.forEach((at, k) => {
    const i = 3 + k, from: V3 = [5.6 - k * 0.5, 3.0, 2.0];
    if (t > at - 1.3) cards.push({...toFront(from, i, at - 1.0, cardLen(KINDS[i].steps.length), 0), show: ease(at - 1.0, at - 0.75, t) * (1 - ease(at + 0.02, at + 0.4, t))});
  });

  // ---- points of light: from a card to its drawer, and from each step of the list to the pad that does it
  const sparks: SparkView[] = [], beams: BeamView[] = [];
  J.forEach((job, k) => {
    const front = HOME[job.kind], a = job.open - 0.3, card = spot(rise);
    sparks.push({key: `call${k}`, at: hop([card[0], card[1] + 0.08, card[2]], [front[0], front[1], front[2] + 0.1], ease(a, job.open + 0.04, t), 0.55), show: bump(a + 0.12, 0.12, 0.26, t)});
    const pull = pullFor(KINDS[job.kind].steps.length);
    job.steps.forEach((s, j) => beams.push({key: `link${k}-${j}`, from: tabAt(front, pull, j), to: padAt(KINDS[job.kind].steps[j], 1), f: ease(s, s + 0.14, t), opacity: 0.9 * (1 - ease(s + job.gap - 0.1, s + job.gap + 0.04, t)), lift: 0.16, gain: 1.5, tint: '#ffd9a0'}));
    job.steps.forEach((s, j) => sparks.push({key: `step${k}-${j}`, at: hop(tabAt(front, pull, j), padAt(KINDS[job.kind].steps[j], rise), ease(s, s + 0.17, t), 0.3), show: ease(s - 0.02, s + 0.03, t) * (1 - ease(s + 0.15, s + 0.21, t)), r: 0.045}));
  });

  // ---- the family of 1964
  const famGone = ease(T.award + 0.2, T.award + 1.2, t);
  const benches: BenchView[] = [bench, plinth(-1, 1, ease(born[0] - 0.75, born[0] - 0.05, t))], famDrawers: DrawerView[] = [], famWires: WireView[] = [];
  FAMILY.forEach(({i, frame, wiredStill}) => {
    const at = T.ibm + 1.55 + i * 0.36, show = ease(at, at + 0.5, t) * (1 - famGone);
    if (show < 0.01) return;
    benches.push({key: `fam${i}`, at: MINI.at, w: MINI.w, d: MINI.d, h: MINI.h, rise: 1, show, pads: MINI.pads.map((x) => ({x, fire: 0.12, valve: 0})), frame});
    if (wiredStill) MINI_WIRES.forEach((w, k) => famWires.push({...w, key: `fam${i}-${w.key}`, f: ease(at + 0.15 + k * 0.05, at + 0.75 + k * 0.05, t), lit: 0.3, opacity: 1 - famGone, frame}));
    else {
      benches.push({...plinth(0, 1, show), key: `fam${i}-plinth`, at: [0, 0, -0.2 - 0.02 - DRAWER.deep / 2], frame});
      [[-0.45, 0], [0.45, 0], [-0.45, 1], [0.45, 1]].forEach(([x, row], k) => famDrawers.push({key: `fam${i}-${k}`, at: [x, PLINTH_H + DRAWER.pitchY / 2 + row * DRAWER.pitchY, -0.2], pull: 0, steps: 3, active: -1, show, heat: 0.75 * bump(T.way + 0.2, 0.3, 0.9, t), frame}));
    }
  });

  // ---- Wilkes, and the few words the narration gives the screen
  const man = ease(T.cambridge + 0.2, T.cambridge + 1.3, t), base: V3 = [WILKES_AT[0], 0, WILKES_AT[2]];
  const prize = ease(T.award + 0.2, T.award + 0.8, t), d3 = HOME[3];
  const texts: TextView[] = [
    {key: 'wilkes', at: base, dy: 58, opacity: ease(T.wilkes - 0.15, T.wilkes + 0.35, t), style: 'name', text: 'Maurice V. Wilkes'},
    {key: 'place', at: base, dy: 104, opacity: ease(T.cambridge + 0.3, T.cambridge + 0.8, t) * (1 - prize), style: 'tag', text: 'Cambridge, England · 1951'},
    {key: 'prize', at: base, dy: 104, opacity: prize, style: 'tag', text: 'Turing Award · 1967', tint: AMBER},
    {key: 'add', at: [d3[0] - 0.3, d3[1] + 0.1, d3[2]], dx: -360, dy: -64, leader: true, opacity: ease(T.add - 0.05, T.add + 0.3, t) * (1 - ease(T.ibm + 0.2, T.ibm + 0.8, t)), style: 'serif', text: 'just add a drawer'},
    {key: 'ibm', at: [7.1, 1.9, -1.7], dy: -46, opacity: ease(T.ibm + 1.2, T.ibm + 1.7, t) * (1 - ease(T.award + 0.1, T.award + 0.7, t)), style: 'tag', text: 'IBM · 1964'},
  ];

  return {
    ...EMPTY,
    stands: [{key: 'wilkes', image: 'portraits/wilkes', at: [WILKES_AT[0], (man - 1) * 0.5, WILKES_AT[2]], height: WILKES_H, aspect: WILKES_ASPECT, show: man * keep, tint: AMBER, backing: true}],
    texts: texts.map((x) => (WILKES_KEYS.includes(x.key) ? {...x, opacity: x.opacity * keep} : x)), beams, benches, drawers: [...drawers, ...famDrawers], wires: [...wires, ...famWires], cards, sparks,
  };
}
