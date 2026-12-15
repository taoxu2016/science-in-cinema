import {boomCamera, clamp, cueTime, ease, lerp, type CamKey, type CamPose, type Word} from '../../story/kit';
import {CYAN, MONEY, RED, type ModelState, type SparkView, type StripView, type TextView, type TilesView, type UprightView, type V3} from '../../story/model';
import {FIRST, FLOOR, PITCH, ROW_Z, TILE, TILE_Z, bump, inOrder, mixV, randomPicks, slotX, split, splitLaid, tileAt, type SplitRound, type SplitRun} from './row';
import {sixpenceCamera, sixpenceState} from './sixpence';
import {splitParts} from './split';
import type {MethodTimes} from './times';

// Scene 5, BadDay: the split's bad day, and the way round it. It starts on the last picture of Sixpence.
//   "Quicksort can have a bad day"                     his photograph, the coin and the strip go; the row stands in order
//   "Hand it a row already in order"                   its top edges light from end to end: it is in order
//   "let it always pick the first card"                the first card is picked
//   "and each round sets only one card aside"          round after round: nothing is shorter than the picked card, so it alone steps back,
//                                                      and the next round checks all the rest again: 7 checks, 6, 5, 4, 3, 2, 1
//   "The strip swells back into the triangle"          the 28 tiles turn red and a red line is drawn round them: the triangle, mirrored
//   "Pick the card at random, and that day almost never comes"   the red goes; the cards are picked at random and the strip is thin again
// Red appears nowhere else in the film. Both runs are the real split on the film's cards (row.ts): the first always picks the first
// card; the second draws its picks from a seeded generator (seed 10: 16 checks, in rounds of 7, 5, 3 and 1). Over 400 seeds the
// mean was 16.7 checks, and one draw in 400 made 28.

export type BadDayTimes = Record<'start' | 'bad' | 'hand' | 'order' | 'pick' | 'each' | 'aside' | 'strip' | 'swells' | 'triangle' | 'pick2' | 'random' | 'never' | 'end', number>;
export function badDayTimes(words: Word[]): BadDayTimes {
  const first = cueTime(words, 'Quicksort can have');
  const c = (phrase: string, which = 0) => cueTime(words, phrase, first, which);
  return {
    start: first - 0.07, bad: c('a bad day', 1), hand: c('Hand it a row'), order: c('already in order', 2), pick: c('always pick the first', 1), each: c('and each round', 1), aside: c('one card aside', 2),
    strip: c('The strip swells', 1), swells: c('The strip swells', 2), triangle: c('into the triangle', 2), pick2: c('Pick the card at random'), random: c('at random', 1), never: c('almost never comes', 1),
    end: c('So how do you know') - 0.07,
  };
}

const SORTED = inOrder(FIRST);
/** A run of the split as fast as it can be followed: `first` is when its first card is picked, `open` how long the first round's checks take. */
function quick(rounds: SplitRound[], first: number, open: number, from: number, per: number): SplitRun {
  const pick: number[] = [], at: number[][] = [], move: [number, number][] = [];
  let t = from;
  rounds.forEach((r, k) => {
    if (k === 0) { pick.push(first); at.push(r.checks.map((_, i) => first + 0.45 + (i * open) / (r.checks.length - 1))); move.push([first + 0.55 + open, first + 0.75 + open]); return; }
    pick.push(t); t += 0.1;
    at.push(r.checks.map((_, i) => t + i * per)); t += r.checks.length * per + 0.03;
    move.push([t, t + 0.12]); t += 0.14;
  });
  return {heights: FIRST, rounds, pick, at, move};
}
function runs(T: BadDayTimes): {bad: SplitRun; good: SplitRun} {
  return {
    bad: quick(split(FIRST, SORTED), T.pick + 0.05, 0.85, T.each + 0.2, 0.075),
    good: quick(split(FIRST, SORTED, randomPicks(10)), T.pick2 + 0.45, 0.5, T.random + 0.45, 0.07),
  };
}
/** The line round the bad day's tiles: the triangle the other way round, one step shorter from the left for every round. */
function mirrored(f: number, opacity: number): StripView[] {
  if (f < 0.01 || opacity < 0.01) return [];
  const zB = TILE_Z - PITCH / 2, pts: [number, number][] = [[slotX(0), zB], [slotX(7), zB], [slotX(7), zB + 7 * PITCH]];
  for (let k = 6; k >= 0; k--) pts.push([slotX(k), zB + (k + 1) * PITCH], [slotX(k), zB + k * PITCH]);
  const len = pts.slice(1).map((p, i) => Math.abs(p[0] - pts[i][0]) + Math.abs(p[1] - pts[i][1])), total = len.reduce((a, b) => a + b, 0);
  const out: StripView[] = [];
  let done = 0;
  pts.slice(1).forEach((b, i) => {
    const part = clamp((f * total - done) / len[i]);
    done += len[i];
    if (part > 0.001) out.push({key: `bad${i}`, a: pts[i], b, f: part, y: 0.022, w: 0.03, color: RED, to: RED, mix: 0, gain: 1.9, opacity});
  });
  return out;
}

const view = (T: BadDayTimes, t: number, v: Omit<CamKey, 't'>): CamKey => ({t, ...v, az: v.az - 0.22 * (t - T.start)});
export function badDayCamera(t: number, S: MethodTimes): CamPose {
  const T = S.badday, from = sixpenceCamera(S.sixpence.end, S).key;
  const row: Omit<CamKey, 't'> = {target: [0.3, 1.25, 0.9], az: 16, el: 31, dist: 14.6};
  const tri: Omit<CamKey, 't'> = {target: [0.2, 0.55, 2.1], az: 23, el: 39, dist: 17};
  return boomCamera([
    {t: T.start, ...from},
    view(T, T.start + 2.3, row), view(T, T.each + 0.6, row),
    view(T, T.strip + 0.4, tri), view(T, T.pick2 - 0.1, tri),
    view(T, T.random + 1.2, row), view(T, T.end, row),
  ], t);
}

export function badDayState(t: number, S: MethodTimes): ModelState {
  const T = S.badday, base = sixpenceState(S.sixpence.end, S), R = runs(T);
  const away = ease(T.start + 0.1, T.start + 1.0, t), clear = ease(T.start + 0.3, T.start + 1.3, t);
  const badOn = t >= R.bad.pick[0] - 0.3, goodOn = t >= R.good.pick[0] - 0.1;
  const turn = ease(T.strip + 0.1, T.swells + 0.5, t), gone = ease(T.pick2 - 0.35, T.pick2 + 0.3, t);       // the tiles turn red; then the red goes
  const bad = splitParts(R.bad, Math.max(t, R.bad.pick[0] - 0.3)), good = splitParts(R.good, Math.max(t, R.good.pick[0] - 0.1));

  // ---- the cards: in order throughout. On the bad day each picked card, once set aside, steps back out of the row.
  const uprights: UprightView[] = base.uprights!.map((u, card) => {
    if (card >= 8) return u;
    if (goodOn) return good.uprights[card];
    if (badOn) { const b = bad.uprights[card], placed = b.tint ? 0 : (b.edge ?? 0); return {...b, at: [b.at[0], 0, ROW_Z - 0.3 * placed * (1 - gone)] as V3, edge: (b.edge ?? 0) * (1 - gone)}; }
    const inOrderNow = bump(T.order - 0.35 + SORTED[card] * 0.08, 0.1, 0.5, t);
    return {...u, glow: 0.3 * inOrderNow, edge: clamp(Math.max((u.edge ?? 0) * (1 - ease(T.hand - 0.4, T.hand + 0.2, t)), inOrderNow))};
  });

  // ---- the tiles: the old strip goes; the bad day's are laid cyan and turn red; then the random run lays a strip again
  const tiles: TilesView[] = [
    ...base.tiles!.filter((g) => g.key !== 'split'),
    {key: 'split', size: TILE, tint: CYAN, y: FLOOR + 0.002, tiles: [
      ...(clear < 1 ? base.tiles!.find((g) => g.key === 'split')!.tiles.map((c) => ({...c, show: c.show * (1 - clear)})) : []),
      ...(badOn && gone < 1 ? bad.tiles.map((c) => ({...c, lit: c.lit * (1 - turn), show: c.show * (1 - gone)})) : []),
      ...(goodOn ? good.tiles : []),
    ]},
    ...(badOn && turn > 0.01 && gone < 1 ? [{key: 'bad', size: TILE, tint: RED, y: FLOOR + 0.004, tiles: bad.tiles.map((c) => ({...c, lit: (0.62 + 0.3 * bump(T.triangle + 0.2, 0.3, 0.8, t)) * turn, show: c.show * turn * (1 - gone)}))}] : []),
  ];

  // ---- the light
  const was = base.sparks![0], wait: V3 = [slotX(3.5), 3.2, ROW_Z], endBad = R.bad.move[6][1] + 0.1, endGood = R.good.move[R.good.move.length - 1][1] + 0.1;
  let light: V3 = was.at;
  if (badOn) light = mixV(was.at, bad.light, ease(R.bad.pick[0] - 0.3, R.bad.pick[0], t));
  if (t > endBad) light = mixV(bad.light, wait, ease(endBad, endBad + 0.7, t));
  if (goodOn) light = mixV(wait, good.light, ease(R.good.pick[0] - 0.1, R.good.pick[0] + 0.15, t));
  if (t > endGood) light = mixV(good.light, wait, ease(endGood, endGood + 0.8, t));
  const sparks: SparkView[] = [{...was, at: light}, {...base.sparks![1], at: [light[0], FLOOR + 0.04, light[2] + 0.32]}, ...(badOn && !goodOn ? bad.drops : []), ...(goodOn ? good.drops : [])];

  // ---- lines and words
  const strips: StripView[] = [...base.strips.map((s) => ({...s, opacity: s.opacity * (1 - clear)})).filter((s) => s.opacity > 0.01), ...mirrored(ease(T.swells + 0.2, T.triangle + 0.6, t), 0.95 * (1 - gone))];
  const second = T.pick2 + 0.15, count = t < second ? (badOn ? splitLaid(R.bad, t) : 0) : goodOn ? splitLaid(R.good, t) : 0;
  const texts: TextView[] = [
    ...base.texts.map((x) => ({...x, opacity: x.opacity * (1 - (x.key === 'tally' ? clear : away))})).filter((x) => x.opacity > 0.01),
    {key: 'tally2', at: [slotX(0.9), 0, tileAt(5.4, 0)[1]], opacity: ease(R.bad.pick[0] + 0.3, R.bad.pick[0] + 0.8, t) * (1 - bump(second, 0.5, 0.3, t)), style: 'tally', text: String(count), sub: 'checks', tint: MONEY},
  ];
  return {
    ...base, uprights, tiles, sparks, strips, texts,
    stands: base.stands.map((s) => ({...s, show: s.show * (1 - away)})), tokens: (base.tokens ?? []).map((k) => ({...k, show: k.show * (1 - away)})),
  };
}
