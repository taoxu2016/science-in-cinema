import {boomCamera, clamp, cueTime, ease, lerp, type CamKey, type CamPose, type Word} from '../../story/kit';
import {AMBER, CYAN, MONEY, type BeamView, type ModelState, type SparkView, type StandView, type StripView, type TextView, type TileView, type TilesView, type UprightView, type V3} from '../../story/model';
import {CARD_W, FIRST, FLOOR, ROW_Z, TILE, UNIT, bump, evenly, mixV, obvious, outline, slotX, split, splitLaid, splitLight, splitStanding, splitTileAt, splitTileTime, tileAt, type SplitRun} from './row';
import type {MethodTimes} from './times';
import {triangleCamera, triangleState} from './triangle';

// Scene 3, Split: Hoare's idea. It starts on the last picture of Triangle.
//   "Moscow, 1959. Tony Hoare, a visiting student from Britain"   the long row and its triangle go; the first eight cards stand as they first stood; his photograph
//   "how a machine might translate Russian into English"          the eight cards light in turn, like the words of a sentence being read
//   "The dictionary is on a long magnetic tape, in alphabetical order"   a tape across the table, its entries standing in rising order
//   "To look up a sentence in one pass, its words must be put in order first"   the light runs once along the tape; as it passes each entry that the sentence needs,
//                                                                 a line goes to that card: the lines cross, because the cards are not in the tape's order
//   "He thinks of the obvious method, and sees it will be slow"   the triangle again, 28 tiles; it dims, leaving its outline
//   "Pick one card"                                               the first card is picked: its edge turns cyan
//   "Move every shorter card to its left and every taller card to its right"   seven checks, each leaving a cyan tile; then the cards move
//   "That card is now where it belongs"                           its top edge stays lit
//   "Do the same to the group on each side, and to the groups inside those"   five checks, then three, then one: one line of tiles a round
//   "Where the triangle was, there is a thin strip"               16 cyan tiles in four lines, inside and beside the outline of the 28
// The split is run for real on the film's cards (row.ts): first card picked each time, 16 checks, in rounds of 7, 5, 3 and 1.

export type SplitTimes = Record<'start' | 'moscow' | 'hoare' | 'translate' | 'dictionary' | 'tape' | 'alphabetical' | 'look' | 'pass' | 'first' | 'obvious' | 'slow' | 'another' | 'pick' | 'move' | 'left'
  | 'taller' | 'that' | 'belongs' | 'same' | 'side' | 'and2' | 'those' | 'where' | 'thin' | 'end', number>;
export function splitTimes(words: Word[]): SplitTimes {
  const first = cueTime(words, 'Moscow');
  const c = (phrase: string, which = 0) => cueTime(words, phrase, first, which);
  return {
    start: first - 0.07, moscow: first, hoare: c('Tony Hoare'), translate: c('translate Russian'), dictionary: c('The dictionary', 1), tape: c('magnetic tape', 1), alphabetical: c('in alphabetical order', 1),
    look: c('To look up'), pass: c('in one pass', 2), first: c('in order first', 2), obvious: c('the obvious method', 1), slow: c('will be slow', 2), another: c('Then he thinks of another'),
    pick: c('Pick one card'), move: c('Move every shorter'), left: c('to its left', 2), taller: c('and every taller', 2), that: c('That card is now'), belongs: c('where it belongs', 2),
    same: c('Do the same'), side: c('on each side', 2), and2: c('and to the groups inside'), those: c('inside those', 1), where: c('Where the triangle was'), thin: c('a thin strip', 1),
    end: c('In 1960') - 0.07,
  };
}

// ---- the stage
export const HOARE_AT: V3 = [-6.3, 0, -0.5], HOARE_H = 3.9;
const TAPE_Z = 2.7, ENTRIES = Array.from({length: 27}, (_, i) => 4 + i);          // the dictionary: an entry for every height from 4 to 30, in order
const entryX = (v: number) => (v - 17) * 0.34, entryH = (v: number) => 0.032 * v;
const REST: V3 = [0, 3.45, 0.2];                                                    // where the light waits, over the row
const START = FIRST.map((_, i) => i);

/** The split as this scene shows it: a round to each sentence of the narration. */
export function splitRun(T: SplitTimes): SplitRun {
  return {
    heights: FIRST, rounds: split(FIRST, START),
    pick: [T.pick + 0.25, T.same + 0.2, T.and2 + 0.1, T.those + 0.5],
    at: [evenly(T.move + 0.05, T.left - 0.35, 7), evenly(T.same + 0.75, T.side + 0.2, 5), evenly(T.and2 + 0.45, T.and2 + 1.05, 3), [T.those + 0.72]],
    move: [[T.left - 0.05, T.taller + 1.0], [T.side + 0.3, T.side + 0.55], [T.and2 + 1.15, T.and2 + 1.7], [T.those + 0.88, T.those + 1.05]],
  };
}
/** The cards, tiles and light of a run of the split at time t. */
export function splitParts(r: SplitRun, t: number): {uprights: UprightView[]; tiles: TileView[]; light: V3; drops: SparkView[]; lit: number} {
  const here = splitStanding(r, t);
  const uprights: UprightView[] = r.heights.map((h, card) => {
    const s = here[card];
    return {key: `card${card}`, at: [slotX(s.place), 0, ROW_Z + s.swing * 0.34] as V3, w: CARD_W, h: UNIT * h, show: 1, glow: clamp(s.lit), edge: clamp(Math.max(s.placed, s.picked)), ...(s.picked > 0.5 ? {tint: CYAN} : {})};
  });
  const tiles: TileView[] = [], drops: SparkView[] = [];
  r.rounds.forEach((round, k) => round.checks.forEach((c, i) => {
    const at = splitTileTime(r, k, i), [x, z] = splitTileAt(c);
    if (t >= at - 0.03) tiles.push({x, z, show: ease(at - 0.03, at + 0.08, t), lit: 0.62 + 0.38 * (1 - ease(at + 0.04, at + 0.5, t))});
    const d = Math.min(0.16, 0.8 * (at - r.at[k][i])), u = ease(at - d, at, t);
    if (t > at - d && t < at + 0.02) drops.push({key: `fall${k}-${i}`, at: [x, lerp(UNIT * r.heights[c.card] + 0.42, FLOOR + 0.05, u * u), lerp(ROW_Z, z, u)], show: Math.sin(Math.PI * clamp(u * 0.9 + 0.1)), tint: CYAN, r: 0.04, pool: 0.5});
  }));
  return {uprights, tiles, light: splitLight(r, t), drops, lit: Math.max(...here.map((s) => s.lit))};
}

const view = (T: SplitTimes, t: number, v: Omit<CamKey, 't'>): CamKey => ({t, ...v, az: v.az - 0.22 * (t - T.start)});
export function splitCamera(t: number, S: MethodTimes): CamPose {
  const T = S.split, from = triangleCamera(S.triangle.end, S).key;
  const moscow: Omit<CamKey, 't'> = {target: [-1.9, 1.35, 0.6], az: 9, el: 21, dist: 17};
  const tape: Omit<CamKey, 't'> = {target: [-0.5, 0.8, 1.3], az: 14, el: 30, dist: 16.5};
  const think: Omit<CamKey, 't'> = {target: [-0.9, 0.9, 1.3], az: 13, el: 28, dist: 16.5};
  const row: Omit<CamKey, 't'> = {target: [0.7, 0.75, 1.7], az: 19, el: 33, dist: 14.2};          // close on the row: his photograph is away by now
  const strip: Omit<CamKey, 't'> = {target: [0.6, 0.6, 2.0], az: 25, el: 37, dist: 14.8};
  return boomCamera([
    {t: T.start, ...from},
    view(T, T.moscow + 2.2, moscow), view(T, T.dictionary - 0.3, moscow),
    view(T, T.dictionary + 1.6, tape), view(T, T.obvious - 0.3, tape),
    view(T, T.obvious + 1.2, think), view(T, T.another + 0.7, think),
    view(T, T.pick + 1.0, row), view(T, T.those, row),
    view(T, T.where + 1.3, strip), view(T, T.end, strip),
  ], t);
}

/** What the next scene changes about this one: `calm` takes the count and the line round the triangle down a little. */
export function splitState(t: number, S: MethodTimes): ModelState {
  const T = S.split, R = splitRun(T), base = triangleState(S.triangle.end, S);
  const away = ease(T.moscow + 0.05, T.moscow + 1.3, t), home = ease(T.moscow + 0.3, T.moscow + 1.9, t);
  const tapeOn = ease(T.dictionary + 0.2, T.tape + 0.5, t) * (1 - ease(T.obvious - 0.45, T.obvious + 0.35, t));
  const a = T.look + 0.1, b = T.pass + 0.6, x0 = entryX(4) - 0.6, x1 = entryX(30) + 0.6;            // the one pass along the tape, at a steady speed
  const passes = (v: number) => a + ((entryX(v) - x0) / (x1 - x0)) * (b - a);
  const splitting = t >= R.pick[0] - 0.3, parts = splitParts(R, Math.max(t, R.pick[0] - 0.3));

  // ---- the cards
  const uprights: UprightView[] = base.uprights!.map((u, card) => {
    if (card >= 8) return {...u, show: u.show * (1 - ease(T.moscow + 0.1 + (card - 8) * 0.05, T.moscow + 0.8 + (card - 8) * 0.05, t)), edge: (u.edge ?? 0) * (1 - away)};
    if (splitting) return parts.uprights[card];
    const far = slotX(card) - u.at[0], reading = bump(T.translate + 0.1 + card * 0.09, 0.12, 0.4, t), found = bump(passes(FIRST[card]) + 0.3, 0.12, 0.7, t);
    return {...u, at: [lerp(u.at[0], slotX(card), home), 0, ROW_Z + Math.sin(Math.PI * home) * -Math.sign(far) * Math.min(1.5, Math.abs(far) * 0.3) * 0.34] as V3,
      glow: clamp(0.3 * reading + 0.7 * found), edge: clamp(Math.max((u.edge ?? 0) * (1 - away), reading, found))};
  });
  // the dictionary's entries, standing on the tape in rising order
  if (tapeOn > 0.01) ENTRIES.forEach((v) => {
    const wanted = FIRST.includes(v), at = passes(v);
    uprights.push({key: `entry${v}`, at: [entryX(v), 0.02, TAPE_Z], w: 0.17, h: entryH(v), show: ease(T.tape + 0.05 + (v - 4) * 0.03, T.tape + 0.45 + (v - 4) * 0.03, t) * tapeOn,
      glow: clamp((wanted ? 1 : 0.4) * bump(at, 0.07, wanted ? 2.5 : 0.25, t)), edge: clamp(Math.max(bump(T.alphabetical + 0.1 + (v - 4) * 0.025, 0.1, 0.35, t), wanted ? ease(at - 0.05, at + 0.05, t) : 0))});
  });

  // ---- lines from the tape to the cards: in the tape's order, not the row's
  const beams: BeamView[] = FIRST.map((v, card) => {
    const at = passes(v);
    return {key: `look${card}`, from: [entryX(v), entryH(v) + 0.06, TAPE_Z] as V3, to: [slotX(card), UNIT * v + 0.03, ROW_Z] as V3, f: ease(at, at + 0.3, t), opacity: 0.85 * (1 - ease(T.obvious - 0.45, T.obvious + 0.2, t)), lift: 0.35, gain: 1.25, tint: '#ffe9cc'};
  });

  // ---- tiles: the long row's go; the obvious method is thought of, and dims; the split lays its own
  const amber: TileView[] = away < 1 ? base.tiles![0].tiles.map((c) => ({...c, show: c.show * (1 - away)})) : [];
  const thought = ease(T.slow - 0.1, T.slow + 0.8, t), gone = ease(T.another - 0.1, T.another + 0.7, t);
  if (t > T.obvious - 0.2 && gone < 1) obvious(FIRST, START).forEach((c) => {
    const [x, z] = tileAt(c.pass, c.pair), at = T.obvious + 0.05 + c.pass * 0.1 + c.pair * 0.03;
    amber.push({x, z, show: ease(at, at + 0.3, t) * (1 - gone), lit: 0.55 * (1 - 0.8 * thought)});
  });
  const tiles: TilesView[] = [{key: 'checks', size: TILE, tint: AMBER, y: FLOOR, tiles: amber}];
  if (splitting && parts.tiles.length) tiles.push({key: 'split', size: TILE, tint: CYAN, y: FLOOR + 0.002, tiles: parts.tiles.map((c) => ({...c, lit: c.lit + 0.35 * bump(T.thin + 0.3, 0.3, 0.9, t)}))});

  // ---- the light
  const was = base.sparks![0], tick = 0.5 + 0.5 * Math.sin(2 * Math.PI * 0.9 * (t - T.start));
  let light: V3 = mixV(was.at, REST, ease(T.start + 0.1, T.moscow + 2.0, t));
  if (t > T.look - 1.0) light = mixV(light, [x0, 1.2, TAPE_Z], ease(T.look - 1.0, a, t));
  if (t > a) light = [lerp(x0, x1, clamp((t - a) / (b - a))), 1.2, TAPE_Z];
  if (t > b) light = mixV([x1, 1.2, TAPE_Z], REST, ease(b + 0.1, T.obvious + 0.3, t));
  if (splitting) light = mixV(REST, parts.light, ease(R.pick[0] - 0.3, R.pick[0], t));
  const done = R.move[3][1] + 0.1;
  if (t > done) light = mixV(parts.light, [slotX(3.5), 3.2, ROW_Z], ease(done, done + 0.9, t));
  const beat = lerp(was.show, 0.78 + 0.22 * Math.max(tick, splitting ? parts.lit : 0), ease(T.start, T.start + 0.5, t));
  const sparks: SparkView[] = [
    {...was, at: light, show: beat, r: lerp(was.r!, 0.085, away), pool: lerp(was.pool!, 1.4, away)},
    {...base.sparks![1], at: [light[0], FLOOR + 0.04, light[2] + 0.32], show: 0.5 * beat, pool: lerp(base.sparks![1].pool!, 1.6, away)},
    ...(splitting ? parts.drops : []),
  ];

  // ---- the tape, the lines round the shapes, and the words
  const ghost = ease(T.obvious + 0.5, T.obvious + 1.4, t);
  const strips: StripView[] = [
    ...base.strips.map((s) => ({...s, opacity: s.opacity * (1 - away)})).filter((s) => s.opacity > 0.01),
    ...(tapeOn > 0.01 ? [{key: 'tape', a: [-14, TAPE_Z] as [number, number], b: [14, TAPE_Z] as [number, number], f: ease(T.dictionary + 0.2, T.tape + 0.4, t), y: 0.012, w: 0.52, color: '#7a5a3c', to: '#7a5a3c', mix: 0, gain: 0.62, opacity: tapeOn}] : []),
    ...outline('ghost', 8, ghost, '#ffe9cc', 1.25, 0.9 * (1 - 0.5 * thought * (1 - ease(T.where - 0.1, T.where + 0.6, t)))),
  ];
  // his photograph stands while the story is told, and is away while the camera is close on the row
  const man = ease(T.hoare - 0.6, T.hoare + 0.5, t) * (1 - ease(T.pick - 0.4, T.pick + 0.5, t)), foot: V3 = [HOARE_AT[0], 0, HOARE_AT[2]];
  const stands: StandView[] = [{key: 'hoare', image: 'portraits/hoare', at: [HOARE_AT[0], (man - 1) * 0.5, HOARE_AT[2]], height: HOARE_H, aspect: 1, show: man, tint: CYAN, backing: true}];
  const count = base.texts.map((x) => ({...x, opacity: x.opacity * (1 - away)})).filter((x) => x.opacity > 0.01);
  const texts: TextView[] = [
    ...count,
    {key: 'hoare', at: foot, dy: 58, opacity: ease(T.hoare - 0.15, T.hoare + 0.35, t) * (1 - ease(T.pick - 0.4, T.pick + 0.3, t)), style: 'name', text: 'Tony Hoare'},
    {key: 'place', at: foot, dy: 104, opacity: ease(T.moscow + 0.9, T.moscow + 1.5, t) * man, style: 'tag', text: 'Moscow · 1959'},
    {key: 'tally', at: [slotX(6.3), 0, tileAt(5.0, 0)[1]], opacity: ease(T.move + 0.2, T.move + 0.7, t), style: 'tally', text: String(splitLaid(R, t)), sub: 'checks', tint: MONEY},
  ];

  return {...base, uprights, tiles, sparks, strips, beams, stands, texts};
}
