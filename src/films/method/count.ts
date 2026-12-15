import {boomCamera, clamp, cueTime, ease, lerp, type CamKey, type CamPose, type Word} from '../../story/kit';
import {AMBER, CYAN, MONEY, type ModelState, type SparkView, type StandView, type StripView, type TextView, type TileView, type TilesView, type UprightView, type V3} from '../../story/model';
import {badDayCamera, badDayState} from './badday';
import {CARD_W, FLOOR, GROWN, PITCH, ROW_Z, TILE, TILE_Z, UNIT, bump, slotX, splitTileAt, tileAt} from './row';
import type {MethodTimes} from './times';

// Scene 6, Count: Knuth, and how the two shapes grow. It starts on the last picture of BadDay.
//   "Not by timing it. A timing tells you about one machine"      the light, alone, beating
//   "Donald Knuth turns counting into a discipline"               his photograph
//   "Count the steps, and ask how the count grows as the list grows"   the count beside the strip lights; a light passes over the tiles
//   "From 1968 ... The Art of Computer Programming"; "the Turing Award in 1974"   the words under his name
//   "Watch it grow. At eight cards, the triangle is not twice the strip"   the triangle's 28 tiles lie under the strip's 16; both counts
//   "At sixty-four, it is more than five times"                   the row doubles, and doubles, and doubles: 16, 32, 64 cards, every tile a real check
//   "At a million, twenty thousand times, and the triangle has left the table"   past 64 the shapes are areas, not tiles: the triangle grows over the table's edge
//   "At a billion cards ... about sixteen years. Quicksort, less than a minute"   the camera pulls back from the table; the two times, in the two colours
// Rows and counts are in row.ts (GROWN). Rule: no countable tiles beyond 64 cards.
// Past 64 cards a tile is still the size it was. The triangle is as deep as the row is long, so it runs out of the picture;
// the strip is as deep as the split's mean number of checks on one card (perCard), which is its tiles pushed together.

export type CountTimes = Record<'start' | 'timing' | 'machine' | 'knuth' | 'count' | 'grows' | 'from' | 'art' | 'award' | 'watch' | 'eight' | 'strip8' | 'sixtyfour' | 'five' | 'million' | 'twenty' | 'left'
  | 'billion' | 'second' | 'sixteen' | 'quicksort' | 'minute' | 'descendants' | 'end', number>;
export function countTimes(words: Word[]): CountTimes {
  const first = cueTime(words, 'So how do you know');
  const c = (phrase: string, which = 0) => cueTime(words, phrase, first, which);
  return {
    start: first - 0.07, timing: c('Not by timing it'), machine: c('about one machine', 2), knuth: c('Donald Knuth'), count: c('Count the steps'), grows: c('as the list grows', 3), from: c('From 1968'),
    art: c('The Art of Computer Programming'), award: c('He receives the Turing Award'), watch: c('Watch it grow'), eight: c('At eight cards', 1), strip8: c('twice the strip', 2), sixtyfour: c('At sixty-four', 1),
    five: c('more than five times', 3), million: c('At a million', 2), twenty: c('twenty thousand times'), left: c('has left the table', 1), billion: c('At a billion cards', 2), second: c('checks a second', 2),
    sixteen: c('about sixteen years', 1), quicksort: c('Quicksort less than'), minute: c('less than a minute'), descendants: c('Descendants of it'), end: c('In 1984') - 0.07,
  };
}

// ---- the stage
const KNUTH_AT: V3 = [-6.2, 0, -0.5], KNUTH_H = 4.3, KNUTH_ASPECT = 0.6758;
const ALL = GROWN[3].heights;                                              // the 64 cards: the first 8, then 8 more, then 16, then 32
const TABLE = {x0: -6, x1: 42, z0: -4, z1: 42};                             // the table's edge
/** Each card's place in the row of the first n cards, once they stand in order. */
const RANK = [8, 16, 32, 64].map((n) => ALL.map((h, i) => (i < n ? ALL.slice(0, n).filter((x) => x < h).length : -1)));
/** The mean number of checks the split makes on each card of a row of n, when its picks are as good as random: 2(n+1)H(n)/n - 4.
 *  For 8 cards 2.1 (16.9 checks), for 64 cards 5.6 (the film's row: 360 checks), for a million 24.8, for a billion 38.6. */
export const perCard = (n: number) => (2 * (n + 1) * (Math.log(n) + 0.5772156649 + 1 / (2 * n))) / n - 4;
const FAR = 0.2, BIG = 260;                                                // the far view: the table drawn a fifth of the size; BIG is further than the picture reaches
/** When each row arrives. */
const stages = (T: CountTimes) => [T.start - 10, T.strip8 + 0.3, T.strip8 + 0.9, T.sixtyfour + 0.2];

const view = (T: CountTimes, t: number, v: Omit<CamKey, 't'>): CamKey => ({t, ...v, az: v.az - 0.22 * (t - T.start)});
export function countCamera(t: number, S: MethodTimes): CamPose {
  const T = S.count, from = badDayCamera(S.badday.end, S).key, at = stages(T);
  const knuth: Omit<CamKey, 't'> = {target: [-2.2, 1.3, 0.8], az: 8, el: 22, dist: 18};
  const s8: Omit<CamKey, 't'> = {target: [0.3, 0.5, 2.2], az: 26, el: 36, dist: 14.5};
  const s16: Omit<CamKey, 't'> = {target: [2.6, 0.2, 4.6], az: 25, el: 40, dist: 27};
  const s32: Omit<CamKey, 't'> = {target: [7.4, 0, 9.4], az: 24, el: 43, dist: 52};
  const s64: Omit<CamKey, 't'> = {target: [17, 0, 19], az: 24, el: 46, dist: 100};
  const table: Omit<CamKey, 't'> = {target: [18, 0, 20.5], az: 22, el: 53, dist: 128};
  const wide: Omit<CamKey, 't'> = {target: [25, 0, 25], az: 22, el: 53, dist: 128};         // the far view looks at the same table, drawn smaller (see FAR): its corner is up and to the left
  return boomCamera([
    {t: T.start, ...from},
    view(T, T.start + 2.4, knuth), view(T, T.watch - 0.5, knuth),
    view(T, T.eight - 0.1, s8), view(T, at[1] - 0.1, s8),
    view(T, at[1] + 0.5, s16), view(T, at[2] + 0.5, s32),
    view(T, at[3] + 1.0, s64), view(T, T.million - 0.3, s64),
    view(T, T.million + 1.6, table), view(T, T.billion - 0.3, table),
    view(T, T.billion + 2.2, wide), view(T, T.end, wide),
  ], t, 24, 0.22);
}

export function countState(t: number, S: MethodTimes): ModelState {
  const T = S.count, base = badDayState(S.badday.end, S), at = stages(T), pose = countCamera(t, S);
  const stage = at.filter((a) => t >= a).length - 1;                      // which row stands: 0 = eight cards
  const area = ease(T.million - 0.1, T.million + 0.7, t);                  // past 64 cards the shapes are areas, not tiles
  const back = ease(T.billion - 0.3, T.billion + 2.2, t), k = lerp(1, FAR, back);   // the camera pulls back: everything on the table is drawn smaller

  // ---- the cards: each row holds the one before; new cards rise between the old, and the old make room
  const uprights: UprightView[] = ALL.map((h, i) => {
    const born = i < 8 ? 0 : i < 16 ? 1 : i < 32 ? 2 : 3;
    if (stage < born) return {key: `card${i}`, at: [0, 0, ROW_Z] as V3, w: CARD_W, h: UNIT * h, show: 0, glow: 0, edge: 0};
    let place = RANK[born][i];
    for (let k = born + 1; k <= stage; k++) place = lerp(place, RANK[k][i], ease(at[k], at[k] + 0.5, t));
    const up = born === 0 ? 1 : ease(at[born] + 0.05, at[born] + 0.5, t);
    return {key: `card${i}`, at: [slotX(place) * k, 0, ROW_Z * k] as V3, w: CARD_W * k, h: UNIT * h * k, show: up, glow: 0, edge: i < 8 ? base.uprights![i].edge ?? 1 : up};
  });

  // ---- the tiles. The triangle: one for every check the obvious method makes on this row. The strip: the split's real checks.
  const amber: TileView[] = [], cyan: TileView[] = [], shrink = 1 - area;
  if (shrink > 0.01 && t > T.watch - 0.2) {
    const n = [8, 16, 32, 64][stage];
    for (let k = 0; k < n - 1; k++) for (let j = 0; j <= n - 2 - k; j++) {
      const s = j + k <= 6 ? 0 : j + k <= 14 ? 1 : j + k <= 30 ? 2 : 3, [x, z] = tileAt(k, j);
      const a = s === 0 ? T.watch + 0.3 + k * 0.08 : at[s] + 0.1 + (k / [1, 15, 31, 63][s]) * 0.45;
      amber.push({x, z, show: ease(a, a + 0.3, t) * shrink, lit: 0.5});
    }
  }
  if (shrink > 0.01) {
    const old = base.tiles!.find((g) => g.key === 'split')!.tiles, fade0 = 1 - ease(at[1], at[1] + 0.35, t), ripple = (z: number) => 0.4 * bump(T.count + 0.3 + (z - 0.85) * 0.15, 0.2, 0.6, t);
    if (fade0 > 0.01) old.forEach((c) => cyan.push({...c, show: c.show * fade0, lit: c.lit + ripple(c.z)}));
    for (let s = 1; s <= stage; s++) {
      const out = s < 3 ? 1 - ease(at[s + 1], at[s + 1] + 0.35, t) : 1, show = ease(at[s] + 0.2, at[s] + 0.6, t) * out * shrink;
      if (show > 0.01) GROWN[s].rounds.forEach((r) => r.checks.forEach((c) => { const [x, z] = splitTileAt(c); cyan.push({x, z, show, lit: 0.7}); }));
    }
  }
  const tiles: TilesView[] = [{key: 'checks', size: TILE, tint: AMBER, y: FLOOR, tiles: amber}, {key: 'split', size: TILE, tint: CYAN, y: FLOOR + 0.002, tiles: cyan}];

  // ---- the table's edge, and past 64 cards the two shapes as areas: the triangle grows over the edge, the strip stays a band
  const edge = ease(T.watch + 0.2, T.watch + 1.2, t) * 0.7;
  const line = (key: string, a: [number, number], b: [number, number]): StripView => ({key, a: [a[0] * k, a[1] * k], b: [b[0] * k, b[1] * k], f: 1, y: 0.034, w: 0.14, color: '#e6f1f7', to: '#e6f1f7', mix: 0,
    gain: 1.0 + 0.5 * ease(T.left - 0.6, T.left + 0.4, t), opacity: edge});   // drawn over the areas, so the edge still shows when the triangle crosses it
  const strips: StripView[] = edge > 0.01 ? [line('edge-n', [TABLE.x0, TABLE.z0], [TABLE.x1, TABLE.z0]), line('edge-s', [TABLE.x0, TABLE.z1], [TABLE.x1, TABLE.z1]), line('edge-w', [TABLE.x0, TABLE.z0], [TABLE.x0, TABLE.z1]), line('edge-e', [TABLE.x1, TABLE.z0], [TABLE.x1, TABLE.z1])] : [];
  if (area > 0.01) {
    // how many cards: 64, slowly to the table's edge (78), then a million, then a billion
    const n = lerp(64, 78, ease(T.million + 0.3, T.left - 0.6, t)) * Math.pow(1e6 / 78, ease(T.left - 0.6, T.left + 0.9, t)) * Math.pow(1000, back);
    const x0 = slotX(0) * k, zB = (TILE_Z - PITCH / 2) * k, side = (n - 1) * PITCH * k, deep = perCard(n) * PITCH * k, LINES = 56;
    const quiet = ease(T.left - 0.6, T.left + 0.6, t);                    // once it fills the picture the area dims, for the words that lie over it
    const top = zB + deep, dz = (Math.min(side, BIG) - deep) / LINES, w = dz + 0.01;   // the triangle, in lines, from under the strip outwards
    for (let i = 0; i < LINES; i++) {
      const zc = top + (i + 0.5) * dz, len = Math.max(Math.min(side - (zc - zB), BIG), w);
      strips.push({key: `tri${i}`, a: [x0 + w / 2, zc], b: [x0 + len - w / 2, zc], f: 1, y: 0.008, w, color: AMBER, to: AMBER, mix: 0, gain: lerp(0.5, 0.3, quiet), opacity: lerp(0.85, 0.7, quiet) * area});
    }
    const long = Math.min(side + PITCH * k, BIG);                           // the strip is as long as the row
    strips.push({key: 'band', a: [x0 + deep / 2, zB + deep / 2], b: [x0 + long - deep / 2, zB + deep / 2], f: 1, y: 0.014, w: deep, color: CYAN, to: CYAN, mix: 0, gain: 0.62 + 0.3 * bump(T.descendants + 0.6, 0.5, 1.6, t), opacity: 0.9 * area});
    if (n > 64.5) strips.push({key: 'rowline', a: [slotX(63) * k, ROW_Z * k], b: [x0 + long, ROW_Z * k], f: 1, y: 0.03, w: lerp(0.3, 0.16, back), color: '#cfe0ea', to: '#cfe0ea', mix: 0, gain: 0.8, opacity: area});
  }

  // ---- the light: one machine. At a billion checks a second it only shimmers.
  const was = base.sparks![0], fast = ease(T.billion + 1.2, T.second, t);
  const beat = was.show * (1 + 0.25 * bump(T.machine + 0.1, 0.3, 0.8, t)) * (1 - 0.12 * fast * (0.5 + 0.5 * Math.sin(2 * Math.PI * 11 * t)));
  const small = (p: V3): V3 => [p[0] * k, p[1] * k, p[2] * k];
  const sparks: SparkView[] = [{...was, at: small(was.at), show: clamp(beat, 0, 1.2), r: lerp(was.r!, 0.5, ease(at[1], T.million + 1.4, t)) * lerp(1, 0.7, back), pool: lerp(was.pool!, 9, ease(at[1], T.million + 1.4, t)) * lerp(1, 0.5, back)},
    {...base.sparks![1], at: small(base.sparks![1].at)}];

  // ---- Knuth, the counts, and the two times
  const man = ease(T.knuth - 0.4, T.knuth + 0.6, t) * (1 - ease(T.watch - 0.5, T.watch + 0.3, t)), foot: V3 = [KNUTH_AT[0], 0, KNUTH_AT[2]];
  const stands: StandView[] = [{key: 'knuth', image: 'portraits/knuth', at: [KNUTH_AT[0], (man - 1) * 0.5, KNUTH_AT[2]], height: KNUTH_H, aspect: KNUTH_ASPECT, show: man, tint: MONEY, backing: true}];
  const prize = ease(T.award + 0.5, T.award + 1.0, t), gone = 1 - ease(T.award + 0.1, T.award + 0.45, t), mid = pose.lookAt, counts = ease(T.eight - 0.2, T.eight + 0.3, t) * (1 - ease(T.million - 0.3, T.million + 0.2, t));
  const texts: TextView[] = [
    ...base.texts.map((x) => ({...x, opacity: x.opacity * (1 - ease(T.watch - 0.4, T.watch + 0.2, t))})).filter((x) => x.opacity > 0.01),
    {key: 'knuth', at: foot, dy: 58, opacity: ease(T.knuth - 0.05, T.knuth + 0.45, t) * man, style: 'name', text: 'Donald Knuth'},
    {key: 'from', at: foot, dy: 104, opacity: ease(T.from + 0.1, T.from + 0.6, t) * gone * man, style: 'tag', text: 'from 1968'},
    {key: 'art', at: foot, dy: 146, opacity: ease(T.art - 0.05, T.art + 0.5, t) * man, style: 'credit', text: 'The Art of Computer Programming'},
    {key: 'prize', at: foot, dy: 104, opacity: prize * man, style: 'tag', text: 'Turing Award · 1974', tint: MONEY},
    {key: 'n-triangle', at: mid, dx: -190, dy: 395, opacity: counts, style: 'tally', text: String(GROWN[stage].triangle.toLocaleString('en-US')), sub: 'the triangle', tint: AMBER},
    {key: 'n-strip', at: mid, dx: 190, dy: 395, opacity: counts, style: 'tally', text: String(GROWN[stage].strip), sub: 'the strip', tint: CYAN},
    {key: 'million', at: mid, dy: 330, opacity: ease(T.million - 0.05, T.million + 0.4, t) * (1 - ease(T.billion - 0.5, T.billion - 0.1, t)), style: 'tag', text: 'a million'},
    {key: 'twenty', at: mid, dy: 395, opacity: ease(T.twenty - 0.05, T.twenty + 0.4, t) * (1 - ease(T.billion - 0.5, T.billion - 0.1, t)), style: 'serif', text: 'twenty thousand times'},
    {key: 'billion', at: mid, dy: 300, opacity: ease(T.billion - 0.05, T.billion + 0.4, t), style: 'tag', text: 'a billion cards'},
    {key: 'years', at: mid, dx: -330, dy: 385, opacity: ease(T.sixteen - 0.35, T.sixteen + 0.2, t), style: 'side', align: 'center', text: 'about sixteen years', sub: 'the obvious method', tint: '#ffdcae'},
    {key: 'minute', at: mid, dx: 330, dy: 385, opacity: ease(T.minute - 0.1, T.minute + 0.45, t), style: 'side', align: 'center', text: 'less than a minute', sub: 'Quicksort', tint: '#c4f1ff'},
  ];
  return {...base, uprights, tiles, strips, sparks, stands, texts};
}
