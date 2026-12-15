import {boomCamera, clamp, cueTime, ease, lerp, type CamKey, type CamPose, type Word} from '../../story/kit';
import {AMBER, MONEY, type ModelState, type SparkView, type StripView, type TextView, type TileView, type UprightView, type V3} from '../../story/model';
import {CARD_W, EMPTY, FIRST, FLOOR, MORE, ROW_Z, TILE, UNIT, beat, bump, inOrder, laid, lightAt, mixV, outline, passEnds, run, slotX, standing, tileAt, tileTime, type Run} from './row';
import type {MethodTimes} from './times';

// Scene 2, Triangle: the obvious method, and the faster machine.
//   "a reasonable answer was the machine"            the light: the machine, making one check at a time
//   "Stand eight cards in a row, each a different height"   eight cards rise out of the table, none the same height
//   "Walk along the row, check each card against its neighbour, and swap any pair that is the wrong way round"
//                                                    the light goes along the row a pair at a time; the pair lights; a pair the wrong way round changes places
//   "The tallest ends up last"                       it has, and its top edge stays lit
//   "Walk the row again, and again"                  again, one place shorter each time
//   "Every check leaves a tile on the table"         it has all along: one tile under each pair, one line further forward for each walk
//   "Eight cards, twenty-eight tiles, in a triangle" the last tile is the twenty-eighth; a line is drawn round the shape
//   "if it is slow, wait. Machines were getting faster every year"   the cards go back to where they began; the light quickens
//   "a faster machine lays the same tiles sooner"    the same 28 checks in two seconds, on to the same 28 places
//   "But it does not lay fewer"                      the count stands at 28 again
//   "Make the row twice as long, and the triangle is about four times the size"   eight more cards; 120 checks; the first triangle sits in its corner
// Every tile here is a check the method really made on these cards (row.ts). This file is the choreography
// (plain numbers). ModelScene.tsx only draws what it says.

export type TriangleTimes = Record<'start' | 'machine' | 'stand' | 'each' | 'put' | 'obvious' | 'walk' | 'check' | 'swap' | 'tallest' | 'last' | 'again' | 'again2' | 'every' | 'leaves' | 'eight'
  | 'twentyEight' | 'triangle' | 'easy' | 'trust' | 'slow' | 'wait' | 'machines' | 'year' | 'lays' | 'sooner' | 'but' | 'fewer' | 'make' | 'twice' | 'four' | 'size' | 'end', number>;
export function triangleTimes(words: Word[]): TriangleTimes {
  const first = cueTime(words, 'For a long time');
  const c = (phrase: string, which = 0) => cueTime(words, phrase, first, which);
  return {
    start: first - 0.07, machine: c('answer was the machine', 3), stand: c('Stand eight cards'), each: c('each a different height'), put: c('To put them in order'), obvious: c('do the obvious thing'),
    walk: c('Walk along the row'), check: c('check each card'), swap: c('and swap any pair', 1), tallest: c('The tallest ends up last', 1), last: c('ends up last', 2),
    again: c('Walk the row again'), again2: c('again and again', 2), every: c('Every check leaves'), leaves: c('leaves a tile'), eight: c('Eight cards twenty-eight tiles'), twentyEight: c('twenty-eight tiles'),
    triangle: c('in a triangle', 2), easy: c('It is easy to write'), trust: c('easy to trust', 2), slow: c('And if it is slow'), wait: c('wait'), machines: c('Machines were getting faster'),
    year: c('every year', 1), lays: c('lays the same tiles'), sooner: c('sooner'), but: c('But it does not lay fewer'), fewer: c('lay fewer', 1), make: c('Make the row twice'), twice: c('twice as long'),
    four: c('about four times', 1), size: c('the size', 1), end: cueTime(words, 'Moscow', first) - 0.07,
  };
}

// ---- the three runs of the obvious method in this scene
const SIXTEEN = [...FIRST, ...MORE];
const evenly = (from: number, to: number, n: number) => Array.from({length: n}, (_, i) => lerp(from, to, i / (n - 1)));
function runs(T: TriangleTimes): {slow: Run; fast: Run; long: Run} {
  const start = FIRST.map((_, i) => i);
  // the first walk is taken a check at a time, so each can be seen; then "again, and again"
  const slowAt = [
    T.walk + 0.25, T.check - 0.05, T.check + 0.95, T.swap + 0.05, T.swap + 0.85, T.swap + 1.6, T.swap + 2.2,
    ...evenly(T.again + 0.05, T.again + 1.25, 6), ...evenly(T.again2 - 0.1, T.again2 + 0.7, 5),
    ...evenly(T.every + 0.1, T.every + 0.88, 4), ...evenly(T.leaves + 0.6, T.leaves + 1.12, 3),
    T.eight + 0.05, T.eight + 0.35, T.twentyEight - 0.26,
  ];
  const slow = run(FIRST, start, () => slowAt);
  const fast = run(FIRST, start, (checks) => evenly(T.lays - 0.75, T.sooner - 0.05, checks.length));
  // the row twice as long: the first eight stand in order by now, and eight more stand after them
  const long = run(SIXTEEN, [...inOrder(FIRST), ...MORE.map((_, i) => 8 + i)], (checks) => evenly(T.make + 1.75, T.size + 0.2, checks.length));
  return {slow, fast, long};
}
/** When the card that belongs in this place stands there for good: the end of the walk that carried it there. */
const settled = (r: Run, place: number) => { const ends = passEnds(r), n = r.heights.length; return ends[Math.min(n - 1 - place, n - 2)]; };

// the boom drifts 0.22 degrees a second from the scene's start: a view is named by the angle it should be seen at
const view = (T: TriangleTimes, t: number, v: Omit<CamKey, 't'>): CamKey => ({t, ...v, az: v.az - 0.22 * (t - T.start)});
export function triangleCamera(t: number, S: MethodTimes): CamPose {
  const T = S.triangle;
  // seen from a little to the right of the row, so the tiles spread across the picture towards the viewer's left
  const table: Omit<CamKey, 't'> = {target: [0, 0.9, 0.6], az: 6, el: 20, dist: 14.5};
  const row: Omit<CamKey, 't'> = {target: [0, 1.15, 0.5], az: 8, el: 22, dist: 12.5};
  const walk: Omit<CamKey, 't'> = {target: [0, 0.95, 0.9], az: 10, el: 28, dist: 12.2};
  const again: Omit<CamKey, 't'> = {target: [0.1, 0.7, 1.5], az: 18, el: 33, dist: 13.4};
  const tiles: Omit<CamKey, 't'> = {target: [0.3, 0.5, 2.2], az: 26, el: 36, dist: 14.5};
  const wait: Omit<CamKey, 't'> = {target: [0.3, 0.5, 2.2], az: 29, el: 36, dist: 14.2};
  const long: Omit<CamKey, 't'> = {target: [2.6, 0.2, 4.6], az: 24, el: 40, dist: 27};
  return boomCamera([
    view(T, T.start, table), view(T, T.stand - 0.2, table),
    view(T, T.each + 0.2, row), view(T, T.obvious, row),
    view(T, T.walk + 0.3, walk), view(T, T.last + 0.1, walk),
    view(T, T.again + 1.6, again), view(T, T.every - 0.1, again),
    view(T, T.leaves + 0.9, tiles), view(T, T.easy + 0.4, tiles),
    view(T, T.slow + 1.0, wait), view(T, T.make - 0.1, wait),
    view(T, T.four + 0.1, long), view(T, T.end, long),
  ], t);
}

const TILE_ON = 0.62, GHOST = 0.13;

export function triangleState(t: number, S: MethodTimes): ModelState {
  const T = S.triangle, R = runs(T);
  const back = ease(T.machines + 0.15, T.machines + 1.55, t);          // the cards go back to where they began
  const goLong = R.long.at[0] - 0.1;

  // ---- the cards
  const which = t < R.fast.at[0] - 0.1 ? R.slow : t < goLong ? R.fast : R.long;
  const here = standing(which, t), finalFirst = inOrder(FIRST), finalAll = inOrder(SIXTEEN);
  const uprights: UprightView[] = SIXTEEN.map((h, card) => {
    const isMore = card >= 8;
    const show = isMore ? ease(T.make + 0.1 + (card - 8) * 0.13, T.make + 0.6 + (card - 8) * 0.13, t) : ease(T.stand + 0.05 + card * 0.16, T.stand + 0.5 + card * 0.16, t);
    let place = card, swing = 0, lit = 0, edge = 0;
    if (which === R.long) {
      ({place, swing, lit} = here[card]);
      const at = settled(R.long, finalAll[card]);
      edge = ease(at, at + 0.3, t);
    } else if (!isMore) {
      ({place, swing, lit} = here[card]);
      const at = settled(which, finalFirst[card]);
      edge = ease(at, at + 0.3, t);
      if (which === R.slow) {
        // between the two runs the cards go back to where they began, each one round the front or the back of the row
        const far = finalFirst[card] - card;
        place = lerp(place, card, back); swing = Math.sin(Math.PI * back) * Math.sign(far) * Math.min(1.5, Math.abs(far) * 0.6);
        edge *= 1 - back;
      } else edge *= 1 - ease(T.make + 0.2, T.make + 1.0, t);             // the row is about to grow: nothing is settled any more
    }
    // "each a different height": the top edges light one after another. "The tallest ends up last": it glows.
    const sweep = isMore ? 0 : bump(T.each + 0.15 + card * 0.09, 0.12, 0.5, t), tallest = card === 6 ? bump(T.tallest + 0.55, 0.35, 1.0, t) : 0;
    // "Eight cards": the row lights. "easy to trust": its tops, in order, light from end to end.
    const eight = isMore ? 0 : Math.max(0.3 * bump(T.eight + 0.25, 0.25, 0.6, t), 0.3 * bump(T.trust + 0.1 + finalFirst[card] * 0.07, 0.12, 0.45, t));
    return {
      key: `card${card}`, at: [slotX(place), 0, ROW_Z + swing * 0.34] as V3, w: CARD_W, h: UNIT * h, show,
      glow: clamp(Math.max(lit, tallest, eight) + 0.25 * sweep), edge: clamp(Math.max(edge, sweep, tallest)),
    };
  });

  // ---- the tiles: one for each check, where it was made
  const fade = ease(T.machines + 0.1, T.machines + 1.1, t), longer = ease(T.make + 0.2, T.make + 1.2, t), doneLong = ease(T.size + 0.45, T.size + 1.0, t);
  const cells = new Map<string, TileView>();
  const lay = (r: Run, i: number, base: number) => {
    const at = tileTime(r, i), b = beat(r, i);
    if (t < at - 0.03) return;
    const c = r.checks[i], [x, z] = tileAt(c.pass, c.pair), key = `${c.pass},${c.pair}`;
    const flash = 1 - ease(at + 0.04, at + Math.max(0.35, 2.5 * b.gap), t), show = ease(at - 0.03, at + 0.08, t), lit = base * (TILE_ON + (1 - TILE_ON) * flash);
    const was = cells.get(key);
    cells.set(key, {x, z, show: Math.max(was?.show ?? 0, show), lit: Math.max(was?.lit ?? 0, lit)});
  };
  // the slow run's tiles dim to faint marks when the cards go back; the fast run lights the same places again
  const dim = (by: number) => 1 - (1 - GHOST / TILE_ON) * by;
  R.slow.checks.forEach((_, i) => lay(R.slow, i, dim(fade)));
  R.fast.checks.forEach((_, i) => lay(R.fast, i, dim(longer)));
  R.long.checks.forEach((_, i) => lay(R.long, i, 1));
  // once the long row is done, the first triangle stands out in its corner
  if (doneLong > 0) R.slow.checks.forEach((c) => { const k = `${c.pass},${c.pair}`, cell = cells.get(k)!; cells.set(k, {...cell, lit: cell.lit + 0.38 * doneLong}); });
  const ripple = (z: number) => 0.5 * bump(T.leaves + 0.25 + (z - 0.85) * 0.12, 0.18, 0.5, t);      // "leaves a tile": a light passes over the tiles so far
  const tiles = [{key: 'checks', size: TILE, tint: AMBER, y: FLOOR, tiles: [...cells.values()].map((c) => ({...c, lit: c.lit + ripple(c.z)}))}];

  // ---- the light: the machine
  const lightOn = ease(T.machine - 0.9, T.machine + 0.1, t);
  const home: V3 = [0, 1.5, 0.9], firstPair = lightAt(R.slow, R.slow.at[0]), toRow = ease(T.put + 0.2, T.walk + 0.1, t);
  const rest = (r: Run): V3 => { const p = lightAt(r, r.at[r.at.length - 1] + 9); return [p[0], p[1] + 0.25, p[2]]; };
  let light: V3;
  if (t < R.slow.at[0]) light = [lerp(home[0], firstPair[0], toRow), lerp(home[1], firstPair[1], toRow) + Math.sin(Math.PI * toRow) * 0.9, lerp(home[2], firstPair[2], toRow)];
  else if (t < T.machines) light = mixV(lightAt(R.slow, t), rest(R.slow), ease(T.twentyEight + 0.3, T.twentyEight + 1.1, t));
  else if (t < R.fast.at[0]) light = mixV(rest(R.slow), lightAt(R.fast, R.fast.at[0]), ease(T.year + 0.2, R.fast.at[0], t));
  else if (t < goLong) light = mixV(lightAt(R.fast, t), rest(R.fast), ease(T.sooner + 0.2, T.sooner + 0.9, t));
  else if (t < R.long.at[0]) light = mixV(rest(R.fast), lightAt(R.long, R.long.at[0]), ease(goLong, R.long.at[0], t));
  else light = mixV(lightAt(R.long, t), rest(R.long), ease(T.size + 0.3, T.size + 1.0, t));
  // one check, one beat of the light. A faster machine beats faster: its light quickens, and grows.
  const quick = ease(T.machines, T.year + 0.6, t), since = Math.max(0, t - T.machines);
  const tick = 0.5 + 0.5 * Math.sin(2 * Math.PI * (0.9 * (t - T.machine) + 5 * quick * since));
  const checking = Math.max(...here.map((c) => c.lit));
  const beatOn = lightOn * (0.78 + 0.22 * Math.max(tick, checking));
  const sparks: SparkView[] = [
    {key: 'machine', at: light, show: beatOn, tint: '#fff3e0', r: lerp(0.075, 0.105, quick), pool: lerp(1.3, 1.9, quick), orb: true},
    {key: 'machine-pool', at: [light[0], FLOOR + 0.04, light[2] + 0.32], show: 0.5 * beatOn, tint: '#ffe9cc', r: 0.004, pool: lerp(1.5, 2.1, quick)},   // the light it throws on the table
  ];
  // a tile falls from the light to its place (only while the checks are slow enough to see it)
  R.slow.checks.forEach((c, i) => {
    const b = beat(R.slow, i), at = tileTime(R.slow, i), [x, z] = tileAt(c.pass, c.pair), from = lightAt(R.slow, R.slow.at[i]), d = Math.min(0.2, 0.8 * b.tile), u = ease(at - d, at, t);
    if (t > at - d && t < at + 0.02) sparks.push({key: `drop${i}`, at: [lerp(from[0], x, u), lerp(from[1], FLOOR + 0.05, u * u), lerp(from[2], z, u)], show: Math.sin(Math.PI * clamp(u * 0.9 + 0.1)), tint: AMBER, r: 0.04, pool: 0.5});
  });

  // ---- the line round the shape, and the count
  const relit = ease(T.sooner - 0.2, T.sooner + 0.4, t);
  const strips: StripView[] = [
    ...outline('first', 8, ease(T.triangle - 0.25, T.triangle + 0.75, t), '#ffe9cc', 1.35, 0.95 * (1 - 0.5 * fade * (1 - relit)) * (1 - 0.4 * longer * (1 - doneLong))),
    ...outline('long', 16, ease(T.size + 0.35, T.size + 1.05, t), AMBER, 1.2, 0.9),
  ];
  const second = T.year + 0.3, third = T.make + 1.5;                   // when the count starts again from nothing
  const count = t < second ? laid(R.slow, t) : t < third ? laid(R.fast, t) : laid(R.long, t);
  const seen = ease(T.leaves - 0.1, T.leaves + 0.4, t) * (1 - bump(second, 0.9, 0.5, t)) * (1 - bump(third, 0.6, 0.3, t));
  const at: V3 = t < third ? [slotX(6.1), 0, tileAt(5.1, 0)[1]] : [slotX(12.6), 0, tileAt(11.2, 0)[1]];
  const texts: TextView[] = [{key: 'count', at, opacity: seen, style: 'tally', text: String(count), sub: 'checks', tint: MONEY}];

  return {...EMPTY, uprights, tiles, sparks, strips, texts};
}
