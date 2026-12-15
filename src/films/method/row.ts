import {ease, lerp} from '../../story/kit';
import type {ModelState, StripView, V3} from '../../story/model';

// Episode 3, "The Better Method". What every scene of the film is made of: one row of cards on the dark table.
// A card stands upright, as tall as the thing it stands for. The light is the machine: it makes one check at a
// time. Every check leaves a tile on the table, so the work a method does becomes a shape.
//
// Nothing here is drawn by hand. The methods are run for real on the film's own cards (obvious() below), and
// one tile is laid for each check they actually make.

/** One step of height, in world units. */
export const UNIT = 0.1;
/** The film's eight cards, in the order they first stand in. The numbers are heights, invented for the picture:
 *  they claim nothing. They were chosen so that
 *  - the steps between them are irregular (6 8 11 16 18 21 23 27: steps of 2 3 5 2 3 2 4), because evenly stepped
 *    cards would make the film's last question trivial;
 *  - they can be laid end to end in two lines of the same length in exactly one way (6 + 11 + 21 + 27 = 8 + 16 + 18 + 23 = 65);
 *  - from this order the obvious method makes 28 checks (it always does, for eight cards) and 14 swaps, and the
 *    first walk along the row shows both a pair that is the right way round and a pair that is not;
 *  - from this order the split (first card picked each time) makes 16 checks, in rounds of 7, 5, 3 and 1.
 *    The average over all orders is 16.9. */
export const FIRST = [18, 21, 6, 23, 16, 8, 27, 11];
/** Eight more, for when the row is made twice as long. All sixteen heights differ. */
export const MORE = [24, 9, 19, 5, 29, 13, 25, 14];

export const PITCH = 0.6, CARD_W = 0.42, ROW_Z = 0, TILE = 0.5, TILE_Z = 0.85, FLOOR = 0.012;
/** Where a place in the row is. The first eight are centred on the table; more cards carry the row on to the right. */
export const slotX = (slot: number) => (slot - 3.5) * PITCH;
/** Where the tile of a check lies: under the pair that was checked, one line further forward for every walk along the row. */
export const tileAt = (pass: number, pair: number): [number, number] => [slotX(pair + 0.5), TILE_Z + pass * PITCH];

export const EMPTY: ModelState = {rooms: [], records: [], strips: [], walkers: [], marks: [], stands: [], tables: [], beams: [], texts: [], rim: 1};

/** 0 → 1 → 0: up to full at `at`, then away. */
export const bump = (at: number, up: number, down: number, t: number) => ease(at - up, at, t) * (1 - ease(at, at + down, t));
export const mixV = (a: V3, b: V3, u: number): V3 => [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)];

// ---- the obvious method, run for real
/** One check: which walk along the row, which pair of places, which two cards stood there, and whether they were the wrong way round. */
export type Check = {pass: number; pair: number; left: number; right: number; swap: boolean};
/** Walk along the row, check each card against its neighbour, and swap any pair that is the wrong way round.
 *  The tallest ends up last. Walk the row again, one place shorter each time. `start[card]` is the place each card
 *  begins in; the answer is every check made, in order. For n cards that is always n(n-1)/2 checks. */
export function obvious(heights: number[], start: number[]): Check[] {
  const at: number[] = [];                                   // at[place] = card
  start.forEach((place, card) => { at[place] = card; });
  const out: Check[] = [], n = heights.length;
  for (let pass = 0; pass < n - 1; pass++) for (let pair = 0; pair < n - 1 - pass; pair++) {
    const a = at[pair], b = at[pair + 1], swap = heights[a] > heights[b];
    out.push({pass, pair, left: a, right: b, swap});
    if (swap) { at[pair] = b; at[pair + 1] = a; }
  }
  return out;
}
/** Each card's place once every card is in order of height. */
export const inOrder = (heights: number[]) => heights.map((h) => heights.filter((x) => x < h).length);

// ---- a run of checks, in time
/** A method at work: its checks, when each is made, and where each card stood before the first. */
export type Run = {heights: number[]; start: number[]; checks: Check[]; at: number[]};
export const run = (heights: number[], start: number[], at: (checks: Check[]) => number[]): Run => {
  const checks = obvious(heights, start);
  return {heights, start, checks, at: at(checks)};
};
/** The time from one check to the next (the last check is given the same time as the one before it). */
const gap = (r: Run, i: number) => (i + 1 < r.at.length ? r.at[i + 1] - r.at[i] : r.at[i] - r.at[i - 1]);
/** Within one check: the light is on the pair at 0, the tile is laid at `tile`, and a swap takes from `tile` until `tile + swap`. */
export const beat = (r: Run, i: number) => { const g = gap(r, i); return {tile: Math.min(0.26, 0.3 * g), swap: Math.min(0.4, 0.55 * g), gap: g}; };
/** When check i lays its tile. */
export const tileTime = (r: Run, i: number) => r.at[i] + beat(r, i).tile;
/** How many checks have laid their tile by time t. */
export const laid = (r: Run, t: number) => { let n = 0; while (n < r.at.length && tileTime(r, n) <= t) n++; return n; };

export type Standing = {place: number; swing: number; lit: number};
/** Where every card stands at time t: its place in the row (a fraction while two cards change places), how far it has
 *  swung out of the row to pass its neighbour (+ towards the viewer), and how brightly the check lights it. */
export function standing(r: Run, t: number): Standing[] {
  const out: Standing[] = r.start.map((place) => ({place, swing: 0, lit: 0}));
  for (let i = 0; i < r.checks.length && r.at[i] <= t + 0.08; i++) {
    const c = r.checks[i], b = beat(r, i), a = r.at[i], over = a + b.tile + (c.swap ? b.swap : 0);
    const lit = ease(a - 0.07, a + 0.05, t) * (1 - ease(over - 0.02, over + Math.min(0.2, 0.3 * b.gap), t));
    out[c.left].lit = Math.max(out[c.left].lit, lit); out[c.right].lit = Math.max(out[c.right].lit, lit);
    if (!c.swap || t <= a + b.tile) continue;
    const u = ease(a + b.tile, a + b.tile + b.swap, t), swing = Math.sin(Math.PI * u);
    out[c.left].place = c.pair + u; out[c.left].swing = swing;             // the taller card comes round the front
    out[c.right].place = c.pair + 1 - u; out[c.right].swing = -swing;
  }
  return out;
}
/** Where the light is at time t: over the pair it is checking, and on its way to the next one just before that check. */
export function lightAt(r: Run, t: number): V3 {
  const over = (i: number): V3 => {
    const c = r.checks[i];
    return [slotX(c.pair + 0.5), UNIT * Math.max(r.heights[c.left], r.heights[c.right]) + 0.42, ROW_Z];
  };
  let i = 0;
  while (i + 1 < r.at.length && r.at[i + 1] <= t) i++;
  if (i + 1 >= r.at.length) return over(i);
  const g = r.at[i + 1] - r.at[i], back = r.checks[i + 1].pass !== r.checks[i].pass, move = Math.min(back ? 0.5 : 0.2, (back ? 0.75 : 0.45) * g);
  const u = ease(r.at[i + 1] - move, r.at[i + 1], t), a = over(i), b = over(i + 1);
  return [lerp(a[0], b[0], u), lerp(a[1], b[1], u) + (back ? Math.sin(Math.PI * u) * 0.35 : 0), ROW_Z];
}
/** When each walk along the row is over: from then on, the card it carried to the end stands where it belongs. */
export function passEnds(r: Run): number[] {
  const ends: number[] = [];
  r.checks.forEach((c, i) => { const b = beat(r, i); ends[c.pass] = r.at[i] + b.tile + (c.swap ? b.swap : 0); });
  return ends;
}

// ---- the outline of the shape the tiles make: a staircase, one step shorter for every walk along the row
/** Thin lit lines round the tiles of n cards, drawn as far as f. `places` is how many cards the triangle is for. */
export function outline(key: string, places: number, f: number, color: string, gain: number, opacity: number, w = 0.03): StripView[] {
  if (f < 0.01 || opacity < 0.01) return [];
  const zB = TILE_Z - PITCH / 2, pts: [number, number][] = [[slotX(0), zB], [slotX(places - 1), zB]];
  for (let k = 0; k < places - 1; k++) pts.push([slotX(places - 1 - k), zB + (k + 1) * PITCH], [slotX(places - 2 - k), zB + (k + 1) * PITCH]);
  pts.push([slotX(0), zB]);
  const len = pts.slice(1).map((p, i) => Math.abs(p[0] - pts[i][0]) + Math.abs(p[1] - pts[i][1])), total = len.reduce((a, b) => a + b, 0);
  const out: StripView[] = [];
  let done = 0;
  pts.slice(1).forEach((b, i) => {
    const part = Math.min(1, Math.max(0, (f * total - done) / len[i]));
    done += len[i];
    if (part > 0.001) out.push({key: `${key}${i}`, a: pts[i], b, f: part, y: 0.02, w, color, to: color, mix: 0, gain, opacity});
  });
  return out;
}

// ---- the split (Hoare's method), run for real
/** One check of the split: in which round, which card was picked, which card was checked against it, where that card stood, and whether it was the shorter. */
export type SplitCheck = {round: number; pivot: number; card: number; place: number; shorter: boolean; gap: number};   // gap: the tile's column, between this card and its neighbour on the picked card's side
/** One round: where every card stood before it and after it, its checks, the cards picked, and the cards that stand where they belong once it is over. */
export type SplitRound = {before: number[]; after: number[]; checks: SplitCheck[]; pivots: number[]; placed: number[]};
/** Pick one card (the first of its group). Move every shorter card to its left and every taller card to its right, keeping
 *  their order. That card is now where it belongs. Do the same to the group on each side, and to the groups inside those.
 *  `start[card]` is the place each card begins in. A group of one needs no check: it stands where it belongs.
 *  `choose` says which card of a group is picked (0, the first, unless told otherwise). */
export function split(heights: number[], start: number[], choose: (group: number[], round: number) => number = () => 0): SplitRound[] {
  const place = start.slice(), rounds: SplitRound[] = [];
  let groups: number[][] = [start.map((_, c) => c).sort((a, b) => start[a] - start[b])];      // the cards of each group, in the order they stand
  while (groups.length) {
    const before = place.slice(), checks: SplitCheck[] = [], pivots: number[] = [], placed: number[] = [], next: number[][] = [], round = rounds.length;
    for (const g of groups) {
      const pivot = g[choose(g, round)], base = Math.min(...g.map((c) => place[c])), shorter: number[] = [], taller: number[] = [];
      for (const card of g.filter((c) => c !== pivot)) {
        const s = heights[card] < heights[pivot];
        checks.push({round, pivot, card, place: before[card], shorter: s, gap: before[card] + (before[card] < before[pivot] ? 0.5 : -0.5)});
        (s ? shorter : taller).push(card);
      }
      shorter.forEach((c, i) => { place[c] = base + i; });
      place[pivot] = base + shorter.length;
      taller.forEach((c, i) => { place[c] = base + shorter.length + 1 + i; });
      pivots.push(pivot); placed.push(pivot);
      for (const side of [shorter, taller]) { if (side.length === 1) placed.push(side[0]); else if (side.length > 1) next.push(side); }
    }
    rounds.push({before, after: place.slice(), checks, pivots, placed});
    groups = next;
  }
  return rounds;
}
/** The split at work: for each round, when its card is picked, when each check is made, and when the cards move. */
export type SplitRun = {heights: number[]; rounds: SplitRound[]; pick: number[]; at: number[][]; move: [number, number][]};
const splitGap = (r: SplitRun, k: number, i: number) => { const a = r.at[k]; return a.length > 1 ? (i + 1 < a.length ? a[i + 1] - a[i] : a[i] - a[i - 1]) : 0.3; };
/** When check i of round k lays its tile. */
export const splitTileTime = (r: SplitRun, k: number, i: number) => r.at[k][i] + Math.min(0.2, 0.45 * splitGap(r, k, i));
/** Where the tile of a check of the split lies: in the triangle's own columns, between the checked card and its neighbour on
 *  the picked card's side (so a group's tiles lie between its cards), and one line further forward for every round. */
export const splitTileAt = (c: SplitCheck): [number, number] => [slotX(c.gap), TILE_Z + c.round * PITCH];
/** How many checks of the split have laid their tile by time t. */
export const splitLaid = (r: SplitRun, t: number) => r.rounds.reduce((n, round, k) => n + round.checks.filter((_, i) => splitTileTime(r, k, i) <= t).length, 0);

export type SplitStanding = {place: number; swing: number; lit: number; picked: number; placed: number};
/** Where every card stands at time t in a run of the split, and how it is lit: `picked` while it is the card the others are
 *  checked against, `placed` once it stands where it belongs. */
export function splitStanding(r: SplitRun, t: number): SplitStanding[] {
  const out: SplitStanding[] = r.rounds[0].before.map((place) => ({place, swing: 0, lit: 0, picked: 0, placed: 0}));
  r.rounds.forEach((round, k) => {
    const [m0, m1] = r.move[k], u = ease(m0, m1, t);
    if (t > m0) round.after.forEach((to, card) => {
      const from = round.before[card], far = to - from;
      out[card].place = lerp(from, to, u);
      out[card].swing = Math.sin(Math.PI * u) * -Math.sign(far) * Math.min(1.5, Math.abs(far) * 0.5);        // going left: round the front; going right: round the back
    });
    const picked = ease(r.pick[k], r.pick[k] + 0.25, t) * (1 - ease(m1 - 0.05, m1 + 0.3, t));
    round.pivots.forEach((card) => { out[card].picked = Math.max(out[card].picked, picked); out[card].lit = Math.max(out[card].lit, 0.45 * picked); });
    round.checks.forEach((c, i) => {
      const a = r.at[k][i], g = splitGap(r, k, i), lit = ease(a - 0.06, a + 0.04, t) * (1 - ease(a + 0.6 * g, a + 0.6 * g + 0.15, t));
      out[c.card].lit = Math.max(out[c.card].lit, lit); out[c.pivot].lit = Math.max(out[c.pivot].lit, 0.45 * picked + 0.4 * lit);
    });
    round.placed.forEach((card) => { out[card].placed = Math.max(out[card].placed, ease(m1 - 0.05, m1 + 0.3, t)); });
  });
  return out;
}
/** Where the light is in a run of the split: over the picked card, then over each card as it is checked. */
export function splitLight(r: SplitRun, t: number): V3 {
  const stops: {t: number; at: V3}[] = [];
  r.rounds.forEach((round, k) => {
    const over = (card: number, place: number): V3 => [slotX(place), UNIT * r.heights[card] + 0.42, ROW_Z];
    stops.push({t: r.pick[k], at: over(round.pivots[0], round.before[round.pivots[0]])});
    round.checks.forEach((c, i) => stops.push({t: r.at[k][i], at: over(c.card, c.place)}));
  });
  let i = 0;
  while (i + 1 < stops.length && stops[i + 1].t <= t) i++;
  if (i + 1 >= stops.length) return stops[i].at;
  const g = stops[i + 1].t - stops[i].t, u = ease(stops[i + 1].t - Math.min(0.3, 0.6 * g), stops[i + 1].t, t), a = stops[i].at, b = stops[i + 1].at;
  return [lerp(a[0], b[0], u), lerp(a[1], b[1], u) + Math.sin(Math.PI * u) * Math.min(0.3, 0.12 * Math.abs(b[0] - a[0])), ROW_Z];
}
export const evenly = (from: number, to: number, n: number) => Array.from({length: n}, (_, i) => (n > 1 ? lerp(from, to, i / (n - 1)) : from));
/** "Pick the card at random": which card of each group is picked, drawn from a seeded generator so the film is the same every time. */
export function randomPicks(seed: number): (group: number[]) => number {
  let a = seed >>> 0;
  const next = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return (group) => Math.floor(next() * group.length);
}

// ---- the row, grown: 8, 16, 32 and 64 cards. Each row holds all the cards of the one before, so the list really grows.
const mulberry = (seed: number) => { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
/** `more` further heights between 4 and 30, none already in use, in quarter steps: invented, and irregular. */
function moreHeights(have: number[], more: number, seed: number): number[] {
  const r = mulberry(seed), free: number[] = [];
  for (let v = 4; v <= 30; v += 0.25) if (!have.includes(v)) free.push(v);
  const out: number[] = [];
  while (out.length < more) out.push(free.splice(Math.floor(r() * free.length), 1)[0]);
  return out;
}
/** The order a row first stands in: a shuffle drawn from a seeded generator. */
function shuffled(n: number, seed: number): number[] {
  const r = mulberry(seed), place = Array.from({length: n}, (_, i) => i);
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [place[i], place[j]] = [place[j], place[i]]; }
  return place;
}
export type Grown = {n: number; heights: number[]; start: number[]; rounds: SplitRound[]; strip: number; triangle: number};
/** The rows of 8, 16, 32 and 64. `seeds` are [more heights, first order] for each row after the first; see GROWN below for the ones the film uses. */
export function grow(seeds: [number, number][]): Grown[] {
  const rows: Grown[] = [], make = (heights: number[], start: number[]): Grown => {
    const rounds = split(heights, start);
    return {n: heights.length, heights, start, rounds, strip: rounds.reduce((a, r) => a + r.checks.length, 0), triangle: (heights.length * (heights.length - 1)) / 2};
  };
  rows.push(make(FIRST, FIRST.map((_, i) => i)));
  let heights = [...FIRST, ...MORE];
  seeds.forEach(([h, o], k) => {
    if (k > 0) heights = [...heights, ...moreHeights(heights, heights.length, h)];
    rows.push(make(heights, shuffled(heights.length, o)));
  });
  return rows;
}
/** The film's rows. Seeds chosen so each row's split is as near as can be to the average for its size (16.9, 50.9, 139.9, 360.7):
 *  8 cards 28 against 16 (1.75 times), 16 cards 120 against 51, 32 cards 496 against 140, 64 cards 2,016 against 360 (5.6 times). */
export const GROWN = grow([[7, 8], [8, 29], [9, 67]]);
