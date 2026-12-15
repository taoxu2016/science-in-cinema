import {clamp, ease, lerp} from '../../story/kit';
import {DRAWER, benchTopY, padTop, padZ, workZ, type BenchView, type ModelState, type V3} from '../../story/model';

// Episode 2, "How do you make a computer faster?". The workshop that every scene of the film rebuilds:
// where the bench stands, where the drawers go, and the small machine's instructions.
// An instruction is a card. Its drawer holds its list of steps. Each step is done by one pad of the bench.

export const BENCH = {at: [0, 0, 1.2] as V3, w: 3.3, d: 1.15, h: 0.7};
export const PAD_X = [-1.3, -0.65, 0, 0.65, 1.3];
/** The top of pad i. `rise` is how far the chassis has become a bench; `valve` how tall its valves stand. */
export const padAt = (i: number, rise: number, valve = 0): V3 => [BENCH.at[0] + PAD_X[i], benchTopY(BENCH.h, rise) + padTop(valve), BENCH.at[2] + padZ(BENCH.d)];
/** Where a card lies while the machine works on it. */
export const spot = (rise: number): V3 => [BENCH.at[0], benchTopY(BENCH.h, rise) + 0.014, BENCH.at[2] + workZ(BENCH.d)];

export const WALL_Z = -0.5;                              // the plane of the drawer fronts
/** The front of the drawer in this column and row of the wall. Column 0 is behind the middle of the bench. */
export const PLINTH_H = 0.74;                            // the drawers stand on a block as high as the bench
export const slot = (col: number, row: number): V3 => [col * DRAWER.pitchX, PLINTH_H + DRAWER.pitchY / 2 + row * DRAWER.pitchY, WALL_Z];
/** The block under drawers that span these columns. */
export const plinth = (colFrom: number, colTo: number, show: number): BenchView => ({
  key: 'plinth', at: [((colFrom + colTo) / 2) * DRAWER.pitchX, 0, WALL_Z - 0.02 - DRAWER.deep / 2], w: (colTo - colFrom + 1) * DRAWER.pitchX + 0.14, d: DRAWER.deep + 0.12, h: PLINTH_H,
  rise: 1, show, pads: [], glow: -0.75, plain: true,
});
/** Step j of a drawer pulled out this far: the top of its tab. */
export const tabAt = (front: V3, pull: number, j: number): V3 => [front[0], front[1] - DRAWER.h / 2 + 0.07 + DRAWER.tab, front[2] + pull - DRAWER.lead - j * DRAWER.gap];

// The first instructions: the dots that mark each one, and which pads its steps use, in order.
// (Invented for the picture. They claim nothing about any real machine.)
export const KINDS = [
  {pips: 1, steps: [0, 2, 4]}, {pips: 2, steps: [1, 3, 0, 2]}, {pips: 3, steps: [4, 1, 3, 0, 2]},
  {pips: 4, steps: [2, 0, 3]}, {pips: 5, steps: [3, 1, 4, 2]}, {pips: 6, steps: [0, 4, 1, 3]},
];
export const CARD_D = 0.5;
export const cardLen = (steps: number) => 0.56 + 0.08 * steps;   // a card is as long as its work

export const EMPTY: ModelState = {rooms: [], records: [], strips: [], walkers: [], marks: [], stands: [], tables: [], beams: [], texts: [], rim: 1};

/** 0 → 1 → 0: up to full at `at`, then away. */
export const bump = (at: number, up: number, down: number, t: number) => ease(at - up, at, t) * (1 - ease(at, at + down, t));
/** From a to b along an arc `height` high, u = 0..1. */
export const hop = (a: V3, b: V3, u: number, height: number): V3 => [lerp(a[0], b[0], u), lerp(a[1], b[1], u) + Math.sin(Math.PI * clamp(u)) * height, lerp(a[2], b[2], u)];
export const mixV = (a: V3, b: V3, u: number): V3 => [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)];
