import {boomCamera, clamp, cueTime, ease, lerp, type CamKey, type CamPose, type Word} from '../../story/kit';
import {AMBER, CYAN, MONEY, type ModelState, type SparkView, type StandView, type StripView, type TextView, type TileView, type TilesView, type UprightView, type V3} from '../../story/model';
import {raceCamera, raceState} from './race';
import {CARD_W, FIRST, FLOOR, MORE, PITCH, TILE, UNIT, bump, mixV, slotX} from './row';
import type {MethodTimes} from './times';

// Scene 8, Tower: the same cards, a different question. It starts on the last picture of Race.
//   "Now ask the same cards a different question"       the race goes; the eight cards stand again, as they first stood
//   "Lay them end to end in two lines"                  each card lies down, as long as it was tall, in one of two lines
//   "Can the two lines come out exactly the same length?"   a mark at the end of each line, and the gap between the marks
//   "A deal is easy to check"                           the light looks at the two ends; one check, one tile
//   "Finding the right one is the hard part"            another way of dealing them, and another: two more tiles
//   "The obvious method is to try every way of dealing them"   the machine tries them in order, at a steady rate; lines of eight tiles
//   "But each card you add doubles the number of ways"  each further card that joins the dealing takes twice as long as the one before
//   "The tiles make a tower"                            256 tiles in 32 lines, behind the cards; the cards rest on the way that came out equal
//   "A machine twice as fast buys you one more card"    the light quickens; a ninth card; the tower is twice as tall
//   "In 1971 Stephen Cook, in Toronto ..."              the camera draws far back: other towers, a vast family; one of them, and a line no tower passes
//   "In 1972 Richard Karp, at Berkeley ..."             twenty-one of them, ours among them, all as tall as that line
//   "A good method for one would be a good method for all"   a cyan mark near the foot of one, then of all twenty-one
//   "Nobody has found that method. Nobody has proved there is none"   the marks go dim, and do not go out
// The film tries every way for real (ways): a tile for each, and the ways whose two lines come out equal are found, not placed.

export type TowerTimes = Record<'start' | 'same' | 'lay' | 'can' | 'exactly' | 'deal' | 'check' | 'finding' | 'hard' | 'obvious' | 'every' | 'but' | 'doubles' | 'ways' | 'tiles' | 'tower' | 'machine' | 'twice' | 'onemore'
  | 'in1971' | 'cook' | 'toronto' | 'one' | 'hard2' | 'vast' | 'in1972' | 'karp' | 'berkeley' | 'twentyone' | 'thisone' | 'same2' | 'disguise' | 'good' | 'forone' | 'forall' | 'award' | 'y1982' | 'karp2' | 'y1985'
  | 'nobody' | 'found' | 'nobody2' | 'none' | 'end', number>;
export function towerTimes(words: Word[]): TowerTimes {
  const first = cueTime(words, 'Now ask the same cards');
  const c = (phrase: string, which = 0) => cueTime(words, phrase, first, which);
  return {
    start: first - 0.07, same: c('the same cards', 1), lay: c('Lay them end to end'), can: c('Can the two lines'), exactly: c('exactly the same length'), deal: c('A deal is easy', 1), check: c('easy to check', 2),
    finding: c('Finding the right one'), hard: c('the hard part', 1), obvious: c('The obvious method is to try'), every: c('try every way', 1), but: c('But each card'), doubles: c('doubles the number'), ways: c('number of ways', 2),
    tiles: c('The tiles make'), tower: c('make a tower', 2), machine: c('A machine twice', 1), twice: c('twice as fast'), onemore: c('one more card'),
    in1971: c('In 1971'), cook: c('Stephen Cook'), toronto: c('in Toronto', 1), one: c('one problem of this kind'), hard2: c('as hard as every other', 1), vast: c('a vast family', 1),
    in1972: c('In 1972'), karp: c('Richard Karp'), berkeley: c('at Berkeley', 1), twentyone: c('twenty-one familiar problems'), thisone: c('this one among them'), same2: c('are the same problem', 2), disguise: c('in disguise', 1),
    good: c('A good method for one', 1), forone: c('for one would', 1), forall: c('for all', 1), award: c('Cook receives the Turing Award'), y1982: c('Award in 1982', 2), karp2: c('Karp in 1985'), y1985: c('Karp in 1985', 2),
    nobody: c('Nobody has found'), found: c('found that method'), nobody2: c('Nobody has proved'), none: c('there is none', 2), end: c('So which helps more') - 0.07,
  };
}

// ---- every way of dealing the cards into two lines
export const NINTH = MORE[0];                                              // the one more card
const CARDS = [...FIRST, NINTH], LONG = CARDS.map((h) => h * UNIT);
/** The order in which the cards join the dealing: the shortest first, the ninth last. So the first few ways differ only a little. */
const JOINS = CARDS.map((h, k) => (k === 8 ? 8 : FIRST.filter((x) => x < h).length));
/** In way i, does card k lie in the near line? The first way deals them far, near, far, near along the row; after that the
 *  ways are counted in twos, so each further card that joins doubles them. */
const nearIn = (i: number, k: number) => (((i >> JOINS[k]) & 1) === 1) !== (k % 2 === 1 && k < 8);
/** The lengths of the two lines when the first n cards are dealt in way i: [far, near]. */
export function lines(i: number, n: number): [number, number] {
  let far = 0, near = 0;
  for (let k = 0; k < n; k++) if (nearIn(i, k)) near += CARDS[k]; else far += CARDS[k];
  return [far, near];
}
/** The ways of dealing the first n cards whose two lines come out exactly the same length. */
export const equalWays = (n: number) => Array.from({length: 2 ** n}, (_, i) => i).filter((i) => { const [far, near] = lines(i, n); return far === near; });
const EQUAL8 = equalWays(8), EQUAL9 = equalWays(9);
if (!EQUAL8.length) throw new Error('The eight cards cannot be dealt into two equal lines');
const FOUND8 = EQUAL8[0], FOUND9 = EQUAL9.find((i) => i >= 256) ?? 511;     // where the cards come to rest: the first way found, with eight cards and with nine

// ---- the stage
const FAR_Z = 0.75, NEAR_Z = 1.65, ROW0_Z = 1.2, LOW = 0.34;               // the two lines; where the cards first stand; how high a card lies
const TOWER_Z = -0.6;                                                      // the tower's first line of tiles; the rest lie behind it
/** Where the tile of way i lies: lines of eight, each line further from the viewer. */
export const wayAt = (i: number): [number, number] => [slotX(i % 8), TOWER_Z - Math.floor(i / 8) * PITCH];
const PALE = '#e6f1f7';

// ---- the far view (Cook and Karp): everything on the table is drawn smaller about a point well behind the table's middle,
// which gives the picture of a camera seven times as far away, and puts the other towers beyond the table's pool of light
// (a flat strip lying under that pool is dulled by it).
const FAR = 0.14, FAR_AT = -18;
const TOWERS = {pitch: 0.8, w: 4.7 * FAR, deep: 64 * PITCH * FAR, foot: FAR_AT + (TOWER_Z + PITCH / 2 - FAR_AT) * FAR, gap: 1.1, stub: 4 * PITCH * FAR};   // the other towers, as they lie in the far view
const KARP = 10;                                                           // ten towers on each side of ours: twenty-one
const COOK_J = -4;                                                         // which of them lights first
const PEOPLE = {x: 10.3, z: -14.6, h: 4.5};                                 // where the two photographs stand in the far view: at the ends of the twenty-one
/** How tall another tower is, as a share of ours: never taller. Invented; only the twenty-one are as tall as ours. */
const share = (row: number, j: number) => { const v = Math.sin(row * 127.1 + j * 311.7) * 43758.5453; return 0.28 + 0.72 * (v - Math.floor(v)); };
/** Where both lines start: so that two equal lines of the first n cards are centred a little left of the tower. */
const lineStart = (n: number) => -LONG.slice(0, n).reduce((a, b) => a + b, 0) / 4 - 0.9;
/** Where each of the first n cards lies when they are dealt in way i: the middle of its foot. The two lines start level, and are centred when they are equal. */
function lying(i: number, n: number): [number, number][] {
  const x0 = lineStart(n);
  let far = 0, near = 0;
  return LONG.slice(0, n).map((len, k) => {
    const isNear = nearIn(i, k), from = isNear ? near : far;
    if (isNear) near += len; else far += len;
    return [x0 + from + len / 2, isNear ? NEAR_Z : FAR_Z];
  });
}

/** When each way is tried. Three by hand; then the machine, at a steady rate; with the ninth card, the second half comes in a sweep. */
function when(T: TowerTimes) {
  const hand = [T.check + 0.1, T.finding + 0.62, T.hard + 0.25], go = T.obvious + 0.25, stop = T.ways + 0.3, rate = 253 / (stop - go);
  const more = T.onemore + 0.95, moreEnd = T.in1971 - 0.1;
  const at = (i: number) => (i < 3 ? hand[i] : i < 256 ? go + (i - 2) / rate : more + ((i - 255) / 256) * (moreEnd - more));
  return {hand, go, stop, rate, more, moreEnd, at};
}

const view = (T: TowerTimes, t: number, v: Omit<CamKey, 't'>): CamKey => ({t, ...v, az: v.az - 0.22 * (t - T.start)});
export function towerCamera(t: number, S: MethodTimes): CamPose {
  const T = S.tower, from = raceCamera(S.race.end, S).key, W = when(T);
  const row: Omit<CamKey, 't'> = {target: [0.1, 0.5, 1.1], az: 8, el: 27, dist: 15.5};
  const two: Omit<CamKey, 't'> = {target: [0.5, 0.2, 0.8], az: 8, el: 31, dist: 18.5};
  const t8: Omit<CamKey, 't'> = {target: [0.9, 0, -1.2], az: 6, el: 38, dist: 25};         // 8 lines of tiles
  const t16: Omit<CamKey, 't'> = {target: [0.5, 0, -3.6], az: 5, el: 42, dist: 34};
  const t32: Omit<CamKey, 't'> = {target: [0, 0, -8.4], az: 4, el: 46, dist: 55};          // the tower
  const t64: Omit<CamKey, 't'> = {target: [0, 0, -17.8], az: 4, el: 48, dist: 100};        // and with one more card
  const family: Omit<CamKey, 't'> = {target: [0, 0.8, -19.4], az: -1, el: 38, dist: 42};    // the far view: everything is drawn smaller (FAR)
  const family2: Omit<CamKey, 't'> = {target: [0, 0.8, -19.4], az: 1, el: 38, dist: 41};
  return boomCamera([
    {t: T.start, ...from},
    view(T, T.same + 1.4, row), view(T, T.lay - 0.1, row),
    view(T, T.lay + 1.6, two), view(T, W.go, two),
    view(T, W.at(64), t8), view(T, W.at(128), t16), view(T, W.stop + 0.3, t32), view(T, T.twice, t32),
    view(T, W.moreEnd, t64), view(T, T.in1971 + 0.1, t64),
    view(T, T.in1971 + 2.0, family), view(T, T.end, family2),
  ], t, 24, 0.22);
}

export function towerState(t: number, S: MethodTimes): ModelState {
  const T = S.tower, base = raceState(S.race.end, S), pose = towerCamera(t, S), mid = pose.lookAt, W = when(T);
  const gone = 1 - ease(T.start + 0.1, T.start + 0.9, t);                  // the race goes
  const strips: StripView[] = base.strips.map((s) => ({...s, opacity: s.opacity * gone})).filter((s) => s.opacity > 0.01);
  const far = ease(T.in1971 + 0.1, T.in1971 + 1.95, t), k = lerp(1, FAR, far);   // the far view: the table's things are drawn smaller
  const small = (p: V3): V3 => [p[0] * k, p[1] * k, FAR_AT + (p[2] - FAR_AT) * k];
  const mine = bump(T.thisone + 0.25, 0.3, 0.9, t);                        // "this one among them"
  // "a good method for one would be a good method for all": for a moment, the tower above a thin strip goes dim; first ours, then all twenty-one
  const backUp = 1 - ease(T.forall + 0.45, T.forall + 1.05, t), wouldOne = ease(T.forone - 0.3, T.forone + 0.25, t) * backUp, wouldAll = ease(T.forall - 0.9, T.forall - 0.4, t) * backUp;

  // ---- which way the cards lie now, and how far along the film is in trying them
  const nine = ease(T.onemore + 0.45, T.onemore + 0.9, t);                 // the ninth card lies down
  const tried = t < W.go ? W.hand.filter((h) => h <= t).length : t < W.stop ? Math.min(256, 3 + Math.floor((t - W.go) * W.rate)) : t < W.more ? 256 : Math.min(512, 256 + Math.floor(((t - W.more) / (W.moreEnd - W.more)) * 256));
  // the cards' places: by hand they slide from one way to the next; the machine's ways follow one another too fast to slide
  const slide = (a: [number, number][], b: [number, number][], u: number) => a.map((p, k) => [lerp(p[0], b[k][0], u), lerp(p[1], b[k][1], u)] as [number, number]);
  let place: [number, number][], len: [number, number];
  const mixLen = (a: [number, number], b: [number, number], u: number): [number, number] => [lerp(a[0], b[0], u), lerp(a[1], b[1], u)];
  if (t < W.go) {
    const u1 = ease(T.finding + 0.05, T.finding + 0.5, t), u2 = ease(T.hard - 0.35, T.hard + 0.1, t);
    place = slide(slide(lying(0, 8), lying(1, 8), u1), lying(2, 8), u2); len = mixLen(mixLen(lines(0, 8), lines(1, 8), u1), lines(2, 8), u2);
  } else if (t < W.stop) { const i = Math.min(255, tried); place = lying(i, 8); len = lines(i, 8); }
  else if (t < T.onemore + 0.45) { const u = ease(W.stop + 0.1, W.stop + 0.7, t); place = slide(lying(255, 8), lying(FOUND8, 8), u); len = mixLen(lines(255, 8), lines(FOUND8, 8), u); }
  else {
    const u = ease(W.moreEnd - 0.1, W.moreEnd + 0.5, t), now = t < W.more ? FOUND8 : t < W.moreEnd ? Math.min(511, tried) : FOUND8;
    const a = slide(lying(FOUND8, 8).concat([[0, FAR_Z]]), lying(FOUND8, 9), nine);    // the eight make room; the ninth joins the far line
    place = t < W.more ? a : t < W.moreEnd ? lying(now, 9) : slide(lying(511, 9), lying(FOUND9, 9), u);
    len = t < W.more ? mixLen(lines(FOUND8, 8), lines(FOUND8, 9), nine) : t < W.moreEnd ? lines(now, 9) : mixLen(lines(511, 9), lines(FOUND9, 9), u);
  }

  // ---- the cards: they stand as they first stood, then each lies down, as long as it was tall
  const uprights: UprightView[] = CARDS.map((_, c) => {
    const long = LONG[c];
    if (c === 8) {
      const up = ease(T.onemore - 0.05, T.onemore + 0.4, t), here = t < W.more ? lying(FOUND8, 9)[8] : place[8];
      return {key: 'card8', at: small([here[0], 0, here[1]]), w: lerp(CARD_W, long - 0.05, nine) * k, h: lerp(long, LOW, nine) * k, show: up, glow: 0.5 * bump(T.onemore + 0.3, 0.3, 0.8, t), edge: up};
    }
    const up = ease(T.same - 0.1 + c * 0.06, T.same + 0.5 + c * 0.06, t), down = ease(T.lay + 0.1 + c * 0.07, T.lay + 1.0 + c * 0.07, t);
    const joined = JOINS[c] < 2 ? W.hand[JOINS[c] + 1] - 0.5 : W.at(2 ** JOINS[c]);   // when this card first changes lines: the ways double
    return {key: `card${c}`, at: small([lerp(slotX(c), place[c][0], down), 0, lerp(ROW0_Z, place[c][1], down)]), w: lerp(CARD_W, long - 0.05, down) * k, h: lerp(long, LOW, down) * k, show: up,
      glow: 0.55 * bump(joined + 0.12, 0.12, 0.7, t), edge: lerp(0.3 + 0.7 * bump(T.same + 0.75 + c * 0.06, 0.15, 0.5, t), 0.55, down)};
  });

  // ---- the end of each line, and the gap between the two ends
  const x0 = lerp(lineStart(8), lineStart(9), nine), ends = [x0 + len[0] * UNIT, x0 + len[1] * UNIT];
  const marks = ease(T.can - 0.1, T.can + 0.5, t), level = Math.abs(len[0] - len[1]) < 0.01 ? 1 : 0;
  const settled = (t >= W.stop + 0.7 && t < T.onemore + 0.45) || t >= W.moreEnd + 0.5 ? level : 0, glowing = settled * (t < T.onemore ? ease(W.stop + 0.7, W.stop + 1.1, t) : ease(W.moreEnd + 0.5, W.moreEnd + 0.9, t));
  const flat = (x: number, z: number): [number, number] => { const p = small([x, 0, z]); return [p[0], p[2]]; };
  if (marks > 0.01) {
    const end = (key: string, x: number, z: number): StripView => ({key, a: flat(x, z - 0.42), b: flat(x, z + 0.42), f: 1, y: 0.02, w: lerp(0.06, 0.03, far), color: PALE, to: PALE, mix: 0, gain: 1.0 + 0.8 * glowing + 0.5 * bump(T.exactly + 0.3, 0.3, 0.8, t), opacity: marks});
    strips.push(end('end-far', ends[0], FAR_Z), end('end-near', ends[1], NEAR_Z));
    const lo = Math.min(...ends), hi = Math.max(...ends);
    if (hi - lo > 0.07) strips.push({key: 'gap', a: flat(lo + 0.03, ROW0_Z), b: flat(hi - 0.03, ROW0_Z), f: 1, y: 0.02, w: 0.03, color: PALE, to: PALE, mix: 0, gain: 0.7 + 0.6 * bump(T.exactly + 0.3, 0.3, 0.8, t), opacity: 0.8 * marks});
  }

  // ---- the tiles: one for every way tried, in lines of eight. The lines are banded by which card was the last to join, so each band is twice the one before.
  const band = (i: number) => (i < 8 ? 0 : Math.floor(Math.log2(i / 8)) + 1), isEqual = (i: number) => (t >= W.more ? EQUAL9 : EQUAL8).includes(i);   // with nine cards, other ways come out equal
  const again = bump(T.onemore + 0.95, 0.35, 0.5, t);                      // with a ninth card every way so far is a different way: they are looked at again
  const amber: TileView[] = [], right: TileView[] = [];
  for (let i = 0; i < tried; i++) {
    const [wx, wz] = wayAt(i), [x, z] = flat(wx, wz), at = W.at(i), show = ease(at, at + 0.12, t), fresh = 1 - ease(at, at + 0.45, t);
    amber.push({x, z, show, lit: (0.42 + 0.17 * (band(i) % 2)) * lerp(1, 1.12, far) * (i < 32 ? 1 : 1 - 0.8 * wouldOne) + 0.5 * fresh + 0.3 * again + 0.3 * mine});
    if (isEqual(i)) right.push({x, z, show, lit: 0.75});
  }
  const tiles: TilesView[] = [{key: 'checks', size: TILE * k, tint: AMBER, y: FLOOR, tiles: amber}, {key: 'split', size: TILE, tint: CYAN, y: FLOOR + 0.002, tiles: []}, ...(right.length ? [{key: 'right', size: TILE * k, tint: PALE, y: FLOOR + 0.004, tiles: right}] : [])];

  // ---- the far view: other towers, as areas. A vast family, in rows to the edge of the picture; none is taller than ours.
  const fam = ease(T.in1971 + 0.9, T.in1971 + 2.2, t);
  if (fam > 0.01) {
    const {pitch, w, deep, foot, gap, stub} = TOWERS, top = foot - deep;
    const cook = ease(T.one - 0.1, T.one + 0.5, t), karp = (j: number) => ease(T.twentyone - 0.1 + Math.abs(j) * 0.05, T.twentyone + 0.4 + Math.abs(j) * 0.05, t), together = bump(T.disguise + 0.2, 0.35, 0.9, t);
    // a stretch of a tower, from one depth to another (a strip is a line with a width: a stretch shorter than the tower is wide is drawn across it)
    const area = (key: string, x: number, from: number, to: number, gain: number, opacity: number): StripView => {
      const long = from - to, mid = (from + to) / 2, look = {key, f: 1, y: 0.01, color: AMBER, to: AMBER, mix: 0, gain, opacity};
      return long >= w ? {...look, a: [x, from - w / 2], b: [x, to + w / 2], w} : {...look, a: [x - w / 2 + long / 2, mid], b: [x + w / 2 - long / 2, mid], w: long};
    };
    for (let row = 0; row < 5; row++) for (let j = -(19 + 5 * row); j <= 19 + 5 * row; j++) {
      if (row === 0 && j === 0) continue;                                  // ours: the tiles
      const one = row === 0 && Math.abs(j) <= KARP, z0 = foot - row * (deep + gap), see = 0.9 * fam;
      if (!one) { strips.push(area(`tower${row}.${j}`, j * pitch, z0, z0 - share(row, j) * deep, 0.085 * (1 - 0.12 * row), see)); continue; }
      // one of the twenty-one: as tall as ours. Its foot, a thin strip's worth, is drawn apart from the rest, which can go dim.
      const lit = lerp(0.085, 0.34, Math.max(j === COOK_J ? cook : 0, karp(j))) + 0.14 * together;
      strips.push(area(`tower0.${j}`, j * pitch, z0 - stub, top, lit * (1 - 0.72 * wouldAll), see), area(`foot${j}`, j * pitch, z0, z0 - stub, lit, see));
    }
    // "as hard as every other": a line at the height of that one tower. No tower in its row passes it.
    const reach = ease(T.hard2 - 0.2, T.hard2 + 1.3, t), lineZ = top - 0.16, cx = COOK_J * pitch;
    const line = (key: string, a: [number, number], b: [number, number], f: number, gain: number): StripView => ({key, a, b, f, y: 0.02, w: 0.055, color: PALE, to: PALE, mix: 0, gain, opacity: 0.85});
    if (reach > 0.01) strips.push(line('line-l', [cx, lineZ], [-34, lineZ], reach, 1), line('line-r', [cx, lineZ], [34, lineZ], reach, 1));
    // "the same problem in disguise": one line under the feet of the twenty-one
    const joinUp = ease(T.same2 - 0.3, T.same2 + 0.7, t), footZ = foot + 0.18, half = KARP * pitch + w / 2;
    if (joinUp > 0.01) strips.push(line('feet-l', [0, footZ], [-half, footZ], joinUp, 1 + 0.5 * together), line('feet-r', [0, footZ], [half, footZ], joinUp, 1 + 0.5 * together));
    // where a thin strip would end, on each of the twenty-one. Nobody has found the method: the marks go dim, and do not go out.
    const dim = lerp(1, 0.18, ease(T.nobody + 0.3, T.found + 0.7, t)) + 0.42 * ease(T.nobody2 + 0.4, T.none + 0.3, t);
    for (let j = -KARP; j <= KARP; j++) {
      const on = j === 0 ? ease(T.forone - 0.3, T.forone + 0.25, t) : ease(T.forall - 0.9 + Math.abs(j) * 0.02, T.forall - 0.5 + Math.abs(j) * 0.02, t);
      if (on > 0.01) strips.push({key: `good${j}`, a: [j * pitch - w / 2 + 0.04, foot - stub - 0.03], b: [j * pitch + w / 2 - 0.04, foot - stub - 0.03], f: 1, y: 0.03, w: 0.11, color: CYAN, to: CYAN, mix: 0, gain: 1.3, opacity: on * dim});
    }
  }

  // ---- the light: the machine again, alone. It hangs past the ends of the two lines.
  const was = base.sparks![0], back = ease(T.start + 0.1, T.start + 1.6, t), fast = ease(T.machine - 0.1, T.twice + 0.5, t);
  const rest: V3 = [-3.3, 1.5, ROW0_Z], watch: V3 = [3.4, 0.95, ROW0_Z], toEnds = ease(T.deal - 0.3, T.deal + 0.5, t);
  const light = small(mixV(mixV(was.at, rest, back), [watch[0] + nine * 0.6, watch[1], watch[2]], toEnds));
  const beat = 0.5 + 0.5 * Math.sin(2 * Math.PI * (0.9 * t + 5 * (clamp(t, W.go, W.stop) - W.go) + 10 * (clamp(t, W.more, W.moreEnd) - W.more))), looking = Math.max(...W.hand.map((h) => bump(h - 0.05, 0.25, 0.3, t)));
  const show = lerp(was.show, 0.78 + 0.22 * Math.max(beat, looking), back) * (1 + 0.3 * mine), r = lerp(lerp(was.r!, 0.075, back), 0.105, fast) * lerp(1, 0.6, far), pool = lerp(lerp(was.pool!, 1.3, back), 1.9, fast) * lerp(1, 0.55, far);
  const wasPool = base.sparks![1];
  const sparks: SparkView[] = [
    {...was, at: light, show, r, pool, orb: true},
    {...wasPool, at: mixV(wasPool.at, [light[0], FLOOR + 0.04, light[2] + 0.3 * k], back), show: lerp(wasPool.show, 0.5 * show, back), pool: lerp(wasPool.pool!, pool * 1.1, back)},
    ...base.sparks!.slice(2).map((s) => ({...s, show: s.show * gone})).filter((s) => s.show > 0.01),
  ];
  // by hand, a tile falls from the light to its place
  W.hand.forEach((h, i) => {
    const fall = ease(h - 0.3, h, t), [x, z] = wayAt(i);
    if (fall > 0.01 && fall < 0.99) sparks.push({key: `drop${i}`, at: [lerp(light[0], x, fall), lerp(light[1], FLOOR + 0.05, fall) + 0.5 * Math.sin(Math.PI * fall), lerp(light[2], z, fall)], show: 0.9, tint: AMBER, r: 0.05, pool: 0.5, orb: true});
  });

  // ---- Cook and Karp, each beside the towers; and the words
  // (the camera looks down on the far view, which would squash a photograph standing upright; each is drawn taller by as much, so it keeps its shape)
  const person = (key: string, image: string, x: number, aspect: number, rise: number): StandView => {
    const lean = Math.cos(Math.atan2(pose.position[1] - PEOPLE.h / 2, Math.hypot(pose.position[0] - x, pose.position[2] - PEOPLE.z)));
    return {key, image, at: [x, (rise - 1) * 0.6, PEOPLE.z], height: PEOPLE.h / lean, aspect: aspect * lean, show: rise, tint: PALE, backing: true};
  };
  const cookUp = ease(T.cook + 0.2, T.cook + 1.0, t), karpUp = ease(T.karp - 0.5, T.karp + 0.4, t);
  const stands: StandView[] = [person('cook', 'portraits/cook', -PEOPLE.x, 0.8031, cookUp), person('karp', 'portraits/karp', PEOPLE.x, 0.9525, karpUp)];
  const cookFoot: V3 = [-PEOPLE.x, 0, PEOPLE.z], karpFoot: V3 = [PEOPLE.x, 0, PEOPLE.z];
  const prize1 = ease(T.y1982 - 0.1, T.y1982 + 0.4, t), prize2 = ease(T.y1985 - 0.1, T.y1985 + 0.4, t);
  const counting = ease(W.go - 0.1, W.go + 0.3, t) * (1 - ease(T.in1971, T.in1971 + 0.6, t));
  const texts: TextView[] = [
    ...base.texts.map((x) => ({...x, opacity: x.opacity * (1 - ease(T.start + 0.05, T.start + 0.6, t))})).filter((x) => x.opacity > 0.01),
    {key: 'count', at: mid, dx: -640, dy: 300, opacity: counting, style: 'tally', text: String(tried), sub: 'checks', tint: MONEY},
    {key: 'cook', at: cookFoot, dx: 14, dy: 58, opacity: ease(T.cook + 0.4, T.cook + 0.9, t), style: 'name', text: 'Stephen Cook'},
    {key: 'toronto', at: cookFoot, dx: 14, dy: 104, opacity: ease(T.toronto + 0.3, T.toronto + 0.8, t) * (1 - ease(T.y1982 - 0.5, T.y1982 - 0.15, t)), style: 'tag', text: 'Toronto · 1971'},
    {key: 'prize1', at: cookFoot, dx: 14, dy: 104, opacity: prize1, style: 'tag', text: 'Turing Award · 1982', tint: PALE},
    {key: 'karp', at: karpFoot, dx: -14, dy: 58, opacity: ease(T.karp - 0.05, T.karp + 0.45, t), style: 'name', text: 'Richard Karp'},
    {key: 'berkeley', at: karpFoot, dx: -14, dy: 104, opacity: ease(T.berkeley - 0.05, T.berkeley + 0.45, t) * (1 - ease(T.y1985 - 0.5, T.y1985 - 0.15, t)), style: 'tag', text: 'Berkeley · 1972'},
    {key: 'prize2', at: karpFoot, dx: -14, dy: 104, opacity: prize2, style: 'tag', text: 'Turing Award · 1985', tint: PALE},
  ];
  return {...base, uprights, tiles, strips, sparks, stands: stands.filter((p) => p.show > 0.01), texts};
}
