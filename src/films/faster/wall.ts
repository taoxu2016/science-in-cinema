import {boomCamera, clamp, cueTime, ease, lerp, type CamKey, type CamPose, type Word} from '../../story/kit';
import {CYAN, DRAWER, pullFor, type BeamView, type CardView, type DrawerView, type ModelState, type PaneView, type SparkView, type TextView, type V3} from '../../story/model';
import {benchCamera, benchState} from './bench';
import {CARD_D, CELLS, PLINTH_H, WALL_Z, bump, cardLen, cell, hop, mixV, padAt, plinthFor, spot, tabAt, type Cell} from './workshop';
import type {FasterTimes} from './times';

// Scene 3, Wall: the wall of drawers grows, and what grows with it.
//   "the wall of drawers grows"                       drawers rise in ranks round the first six
//   "Memory is scarce and programs are written by hand"   a small tray marked memory; a program is laid in card by card, and does not fit
//   "an instruction that does a great deal in one line"   the five cards become one long card, which fits
//   "is exactly what people want"                     the long card goes to the bench; a long list is worked down in a flurry
//   "more than two hundred instructions"              the wall grows to its full size (228 drawers; no number is shown)
//   "Some take a few steps. Some take dozens."        one drawer opens on three tabs; another slides out, and out, and out
//   "The long lists begin to hide mistakes of their own"   the light running down the long list stops at one tab, which turns red
//   "working on ways to reduce them"                  more long lists, more red tabs; two of them are put right
// This file is the choreography (plain numbers). ModelScene.tsx only draws what it says.

export type WallTimes = Record<'start' | 'grows' | 'memory' | 'programs' | 'so' | 'great' | 'line' | 'exactly' | 'by' | 'machine' | 'digital' | 'few' | 'dozens' | 'long' | 'mistakes'
  | 'in1979' | 'berkeley' | 'patterson' | 'spends' | 'working' | 'reduce' | 'end', number>;
export function wallTimes(words: Word[]): WallTimes {
  const first = cueTime(words, 'And the wall of drawers grows');
  const c = (phrase: string, which = 0) => cueTime(words, phrase, first, which);
  return {
    start: first - 0.07, grows: c('the wall of drawers grows', 4), memory: c('Memory is scarce'), programs: c('and programs are written', 1), so: c('so an instruction that does'),
    great: c('a great deal', 1), line: c('in one line', 2), exactly: c('is exactly what people want', 1), by: c('By 1977'), machine: c('a new machine from Digital', 2), digital: c('from Digital', 1),
    few: c('Some take a few steps'), dozens: c('Some take dozens'), long: c('The long lists begin'), mistakes: c('hide mistakes', 1),
    in1979: c('In 1979'), berkeley: c('from Berkeley', 1), patterson: c('David Patterson'), spends: c('spends a few months'), working: c('working on ways'), reduce: c('to reduce them', 1),
    end: c('A few years earlier') - 0.07,
  };
}

// ---- the stage
const TRAY: V3 = [-3.6, 0.012, 2.75], TRAY_W = 2.75, TRAY_D = 0.74;          // "memory": room for three short cards
const LINE_X = (k: number) => -4.48 + 0.88 * k;                               // where each card of the program lies
const PROGRAM = [1, 2, 3, 1, 2];                                              // the program, card by card (which instruction each is)
const GREAT = cell(-3, 1), SHORT = cell(1, 4), LONG = cell(3, 4), MORE = [cell(7, 8), cell(-2, 8), cell(5, 7)];
const GREAT_PADS = [0, 2, 4, 1, 3, 0, 2, 4, 1, 3, 2, 0];                      // the long card's twelve steps
const LONG_BAD = 22, MORE_BAD = [17, 9, 24];                                  // which step of each long list has gone wrong
const PATTERSON_AT: V3 = [7.9, 0, 3.4], PATTERSON_H = 2.5, PATTERSON_ASPECT = 1.2637;
export const WALL_TOP = PLINTH_H + 12 * DRAWER.pitchY;

/** The long card's job: when it reaches the bench, when its drawer opens, and each of its steps. */
function great(T: WallTimes) {
  const arrive = T.exactly + 0.3, open = arrive + 0.05, first = open + 0.65, gap = 0.1;
  const steps = GREAT_PADS.map((_, j) => first + j * gap);
  return {arrive, open, steps, gap, end: steps[steps.length - 1] + gap};
}

export function wallCamera(t: number, S: FasterTimes): CamPose {
  const T = S.wall, from = benchCamera(T.start, S).key;
  const cabinet: Omit<CamKey, 't'> = {target: [0, 1.7, 0.4], az: -14, el: 27, dist: 15};
  const memory: Omit<CamKey, 't'> = {target: [-2.1, 0.6, 1.55], az: -6, el: 40, dist: 12.6};
  const full: Omit<CamKey, 't'> = {target: [0, 3.0, 0.2], az: -10, el: 17, dist: 30.5};
  const lists: Omit<CamKey, 't'> = {target: [1.9, 2.8, 1.6], az: -17, el: 29, dist: 14.5};
  const mistake: Omit<CamKey, 't'> = {target: [2.7, 3.0, 1.7], az: -34, el: 30, dist: 8.4};
  const patterson: Omit<CamKey, 't'> = {target: [3.3, 2.6, 1.6], az: -20, el: 21, dist: 18.5};
  return boomCamera([
    {t: T.start, ...from}, {t: T.start + 0.2, ...from},
    {t: T.grows + 0.5, ...cabinet}, {t: T.memory - 0.1, ...cabinet},
    {t: T.memory + 1.1, ...memory}, {t: T.by + 0.6, ...memory},
    {t: T.machine + 1.5, ...full}, {t: T.few - 0.4, ...full},
    {t: T.few + 0.9, ...lists}, {t: T.long - 0.1, ...lists},
    {t: T.mistakes - 0.1, ...mistake}, {t: T.in1979 - 0.1, ...mistake},
    {t: T.in1979 + 1.9, ...patterson}, {t: T.end, ...patterson},
  ], t);
}

/** What the next scene changes about this one: `calm` shuts every drawer and puts Patterson and the labels away. */
export type WallRest = {calm?: number};

export function wallState(t: number, S: FasterTimes, rest: WallRest = {}): ModelState {
  const T = S.wall, G = great(T), keep = 1 - (rest.calm ?? 0);
  const base = benchState(t, S, {valves: ease(T.start + 0.15, T.start + 1.3, t), man: ease(T.start + 0.2, T.start + 1.6, t)});

  // ---- the wall grows: first to a cabinet, then to more than two hundred
  const grown = (c: Cell) => (c.phase === 0 ? 1 : c.phase === 1 ? ease(T.grows - 0.95 + c.far * 0.16, T.grows - 0.45 + c.far * 0.16, t) : ease(T.machine - 0.4 + c.far * 0.2, T.machine + 0.15 + c.far * 0.2, t));
  const half = 1 + 3 * ease(T.grows - 1.0, T.grows - 0.2, t) + 5 * ease(T.machine - 0.5, T.machine + 1.4, t);

  // ---- which drawers are open, how far, and what is lit in them
  const moreAt = MORE.map((_, i) => T.in1979 + 0.3 + i * 0.55);
  const fixAt = [T.reduce - 0.15, Infinity, T.reduce + 0.45];                  // two of the three are put right
  const fixed = fixAt.map((a) => ease(a, a + 0.35, t));
  const open = new Map<string, {pull: number; active: number; bad?: number; badShow?: number}>();
  open.set(GREAT.key, {pull: ease(G.open, G.open + 0.55, t) * (1 - ease(G.end + 0.15, G.end + 0.75, t)), active: t > G.open ? [...G.steps, G.end].reduce((n, s) => n + ease(s - 0.04, s + 0.02, t), -1) : -1});
  const sw = (t - T.few - 0.75) / 0.75;                                       // the light runs down the short list once
  open.set(SHORT.key, {pull: ease(T.few - 0.1, T.few + 0.6, t) * (1 - ease(T.long - 0.1, T.long + 0.6, t)), active: sw > 0 && sw < 1 ? lerp(-0.6, 2.6, sw) : -1});
  open.set(LONG.key, {pull: ease(T.dozens - 0.15, T.dozens + 1.2, t), active: t > T.dozens + 0.9 ? lerp(0, LONG_BAD, clamp((t - T.dozens - 0.9) / (T.mistakes - 0.05 - T.dozens - 0.9))) : -1, bad: LONG_BAD, badShow: ease(T.mistakes - 0.1, T.mistakes + 0.3, t)});
  MORE.forEach((c, i) => {
    const a = moreAt[i], reach = a + 0.9 + MORE_BAD[i] * 0.07;                 // when the light reaches the step that is wrong
    const on = t > a + 0.9 ? lerp(0, MORE_BAD[i], clamp((t - a - 0.9) / (reach - a - 0.9))) + (c.steps - MORE_BAD[i]) * clamp((t - fixAt[i] - 0.3) / 1.3) : -1;   // once put right, the light runs on to the end
    open.set(c.key, {pull: ease(a, a + 1.0, t), active: on, bad: MORE_BAD[i], badShow: ease(reach - 0.1, reach + 0.25, t) * (1 - fixed[i])});
  });

  const drawers: DrawerView[] = CELLS.map((c) => {
    const show = grown(c), o = open.get(c.key), first = c.core >= 0 ? base.drawers!.find((d) => d.key === c.key) : undefined;
    return {
      key: c.key, at: c.at, pull: (o ? pullFor(c.steps) * o.pull : 0) * keep, steps: c.steps, active: o ? o.active : -1, show, pips: first?.pips,
      heat: c.key === GREAT.key ? 0.45 * bump(G.open + 0.2, 0.4, G.end - G.open + 0.6, t) : 0, bad: o?.bad, badShow: (o?.badShow ?? 0) * keep,
    };
  }).filter((d) => d.show > 0.01);

  // ---- "memory is scarce": the tray, the program laid in by hand, and the one long card it becomes
  const trayShow = ease(T.memory - 0.1, T.memory + 0.5, t) * (1 - ease(T.by - 0.2, T.by + 0.5, t));
  const panes: PaneView[] = [{key: 'memory', kind: 'frame', at: TRAY, w: TRAY_W, d: TRAY_D, show: trayShow, tint: '#ffd9a0', gain: 1.25}];
  const fuse = ease(T.so + 0.75, T.great + 0.45, t), born = ease(T.great + 0.1, T.great + 0.45, t), cards: CardView[] = [];
  PROGRAM.forEach((pips, k) => {
    const land = T.programs + 0.12 + k * 0.4, home: V3 = [LINE_X(k), 0.02 + k * 0.003, TRAY[2]];
    const nudge = k > 2 ? -0.1 * bump(T.so + 0.2 + (k - 3) * 0.12, 0.12, 0.25, t) : 0;                           // the last two do not fit, and try
    const at = hop([home[0] - 0.7, 2.0, home[2] + 1.3], [home[0] + nudge, home[1], home[2]], ease(land - 0.45, land, t), 0.25);
    cards.push({key: `line${k}`, at: mixV(at, [TRAY[0], home[1], TRAY[2]], fuse), len: cardLen(3), d: CARD_D, pips, done: 0, glow: 0.25 * bump(land, 0.1, 0.4, t), show: ease(land - 0.45, land - 0.25, t) * (1 - born)});
  });
  const s = spot(1), leave = G.end + 0.15, up = ease(T.line + 0.2, G.arrive, t), off = ease(leave, leave + 0.45, t), away = ease(leave + 0.45, leave + 1.3, t);
  const longAt: V3 = t < leave ? hop([TRAY[0], 0.03, TRAY[2]], s, up, 0.7) : off < 1 ? hop(s, [2.45, 0.015, s[2]], off, 0.32) : mixV([2.45, 0.015, s[2]], [7.8, 0.015, s[2]], away);
  cards.push({key: 'great', at: longAt, len: lerp(cardLen(3), cardLen(GREAT.steps), ease(T.great + 0.1, T.great + 0.6, t)), d: CARD_D, pips: 0,
    done: G.steps.reduce((n, x) => n + ease(x + 0.04, x + 0.1, t), 0) / G.steps.length, glow: 0.4 * Math.max(bump(T.great + 0.55, 0.3, 0.7, t), bump(G.end + 0.1, 0.2, 0.8, t)), show: born * (1 - ease(leave + 1.0, leave + 1.3, t))});

  // ---- the long card's job at the bench
  const front = GREAT.at, pull = pullFor(GREAT.steps), sparks: SparkView[] = [], beams: BeamView[] = [];
  sparks.push({key: 'call', at: hop([s[0], s[1] + 0.08, s[2]], [front[0], front[1], front[2] + 0.1], ease(G.open - 0.3, G.open + 0.04, t), 0.6), show: bump(G.open - 0.18, 0.12, 0.26, t)});
  G.steps.forEach((x, j) => beams.push({key: `great${j}`, from: tabAt(front, pull, j), to: padAt(GREAT_PADS[j], 1), f: ease(x, x + 0.06, t), opacity: 0.9 * (1 - ease(x + G.gap - 0.02, x + G.gap + 0.05, t)), lift: 0.3, gain: 1.5, tint: '#ffd9a0'}));
  const benches = base.benches!.map((b) => {
    if (b.key === 'plinth') return plinthFor(half);
    if (b.key !== 'bench') return b;
    return {...b, pads: b.pads.map((pad, p) => ({...pad, fire: Math.max(pad.fire, ...GREAT_PADS.map((q, j) => (q === p ? bump(G.steps[j] + 0.06, 0.04, 0.16, t) : 0)))}))};
  });

  // ---- Patterson, and the few words the narration gives the screen
  const man = ease(T.berkeley - 0.6, T.berkeley + 0.5, t) * keep, beside: V3 = [PATTERSON_AT[0] - (PATTERSON_H * PATTERSON_ASPECT) / 2 - 1.75, PATTERSON_H * 0.5, PATTERSON_AT[2]];
  const texts: TextView[] = [
    ...base.texts,
    {key: 'memory', at: [TRAY[0] - TRAY_W / 2, 0.02, TRAY[2] + TRAY_D / 2], dx: 70, dy: 34, opacity: trayShow * ease(T.memory + 0.55, T.memory + 1.05, t), style: 'tag', text: 'memory'},
    {key: 'digital', at: [0, WALL_TOP + 0.15, WALL_Z], dy: -34, opacity: ease(T.digital - 0.2, T.digital + 0.4, t) * (1 - ease(T.long - 0.2, T.long + 0.5, t)), style: 'tag', text: 'Digital · 1977'},
    {key: 'patterson', at: beside, opacity: ease(T.patterson - 0.15, T.patterson + 0.35, t) * keep, style: 'name', text: 'David A. Patterson'},
    {key: 'patterson-at', at: beside, dy: 46, opacity: ease(T.spends + 0.7, T.spends + 1.2, t) * keep, style: 'tag', text: 'at Digital · 1979', tint: CYAN},
  ];

  return {
    ...base, benches, drawers, cards, sparks, beams, panes, texts, wires: [],
    stands: [...base.stands, {key: 'patterson', image: 'portraits/patterson', at: [PATTERSON_AT[0], (man - 1) * 0.5, PATTERSON_AT[2]], height: PATTERSON_H, aspect: PATTERSON_ASPECT, show: man, tint: CYAN, backing: true}],
  };
}
