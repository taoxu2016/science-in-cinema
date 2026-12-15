import {boomCamera, cueTime, ease, type CamKey, type CamPose, type Word} from '../../story/kit';
import {AMBER, MONEY, pullFor, type BeamView, type BenchView, type CardView, type ModelState, type SparkView, type StandView, type TextView, type V3} from '../../story/model';
import {SHORT_LEN} from './case';
import {LINE_W, LINE_Y, STATION, lin, lineCamera, lineState} from './line';
import {BACK_Z, BENCH, CARD_D, KINDS, LANE, OLD, OLD_CELLS, bump, cardLen, hop, mixV, padAt, spot, tabAt} from './workshop';
import type {FasterTimes} from './times';

// Scene 7, Test: the fair test of 1991, as a race on one clock.
//   "comes, in the end, from Digital itself"           the other machine's line lights
//   "In 1991 two of its engineers"                     the paper's title page stands beside it
//   "compare one of their own machines with a simple one of similar build"   the same job is laid out for both lines: six long cards, thirteen short ones
//   "counting every tick of the clock"                 two counts for each line: instructions and ticks; both lines run to the same beat
//   "more than twice as many instructions"             thirteen against six
//   "finishes in well under half the ticks"            seventeen against forty-five
//   "One of the two authors is Douglas Clark"          the page again, and beside it the reply of 1980
// The numbers keep the proportions the 1991 paper measured (about 2.2 to 1 in instructions, 1 to 2.7 in ticks). They are not its figures.
// This file is the choreography (plain numbers). ModelScene.tsx only draws what it says.

export type TestTimes = Record<'start' | 'digital' | 'in1991' | 'compare' | 'own' | 'simple' | 'build' | 'counting' | 'runs' | 'twice' | 'instructions' | 'still' | 'half' | 'ticks' | 'one' | 'clark' | 'end', number>;
export function testTimes(words: Word[]): TestTimes {
  const first = cueTime(words, 'The fair test asked');
  const c = (phrase: string, which = 0) => cueTime(words, phrase, first, which);
  return {
    start: first - 0.07, digital: c('from Digital itself', 1), in1991: c('In 1991 two'), compare: c('compare one of their own'), own: c('their own machines', 1), simple: c('with a simple one', 2), build: c('of similar build', 2),
    counting: c('counting every tick'), runs: c('The simple machine runs', 3), twice: c('more than twice', 2), instructions: c('as many instructions', 2), still: c('and still finishes', 1), half: c('well under half', 2),
    ticks: c('half the ticks', 2), one: c('One of the two authors'), clark: c('is Douglas Clark', 1),
    end: c('Today the descendants') - 0.07,
  };
}

// ---- the job, as each machine takes it
const SIMPLE_N = 13, HOLD = [6, 5, 7, 6, 7, 5];                               // thirteen short cards; six long ones, and how many ticks each waits for its list
const OLD_AT = HOLD.reduce((a, h, k) => [...a, a[k] + 1 + h], [0]).slice(0, HOLD.length);   // the tick at which each long card starts
const LAST = OLD_AT[HOLD.length - 1] + 4 + HOLD[HOLD.length - 1];             // 45: the tick at which the old line is done; the simple one is done at 13 + 4 = 17
const SIMPLE_LAST = SIMPLE_N + 4;
const OLD_DRAWER = [[2, 3], [-3, 2], [0, 4], [3, 2], [-1, 3], [1, 4]];
const SIMPLE_PIPS = [0, 3, 1, 4, 0, 2, 3, 5, 1, 0, 4, 2, 3].map((k) => KINDS[k].pips);
// where the cards wait: a block beside each line
const waitSimple = (i: number): V3 => [-LINE_W / 2 - 0.45 - SHORT_LEN / 2 - Math.floor(i / 4) * (SHORT_LEN + 0.1), LANE.y, LANE.z + ((i % 4) - 1.5) * 0.58];
const OLD_LEN = cardLen(13);
const waitOld = (k: number): V3 => [-LINE_W / 2 - 0.45 - OLD_LEN / 2 - Math.floor(k / 3) * (OLD_LEN + 0.2), LANE.y, BACK_Z + ((k % 3) - 1) * 0.62];
const COUNT_X = [4.8, 6.9];                                                   // where each line's two counts stand: instructions, ticks
const PAGE_AT: V3 = [-5.7, 0, -3.55], REPLY_AT: V3 = [-10.0, 0, -3.55], PAGE_H = 3.6, PAGE_ASPECT = 1320 / 1720;   // in the gap between the two beds

export function testCamera(t: number, S: FasterTimes): CamPose {
  const T = S.test, from = lineCamera(T.start, S).key;
  const race: Omit<CamKey, 't'> = {target: [0.35, 0.5, -1.7], az: -5, el: 38, dist: 23};
  const clark: Omit<CamKey, 't'> = {target: [-6.6, 1.3, -2.6], az: -3, el: 28, dist: 19};
  return boomCamera([
    {t: T.start, ...from}, {t: T.start + 0.2, ...from},
    {t: T.digital - 0.6, ...race}, {t: T.one - 0.2, ...race},
    {t: T.one + 1.5, ...clark}, {t: T.end, ...clark},
  ], t);
}

/** What the next scene changes about this one: `away` puts the pages, the counts and their lines away. */
export type TestRest = {away?: number};

export function testState(t: number, S: FasterTimes, rest: TestRest = {}): ModelState {
  const T = S.test, keep = 1 - (rest.away ?? 0);
  const base = lineState(t, S, {away: ease(T.start + 0.1, T.start + 1.2, t)});
  const t0 = T.counting - 0.05, beat = (T.ticks + 0.35 - t0) / LAST, tick = (k: number) => t0 + k * beat, now = (t - t0) / beat;
  const cards: CardView[] = [...(base.cards ?? [])], sparks: SparkView[] = [...(base.sparks ?? [])], beams: BeamView[] = [...base.beams];
  const s0 = spot(1), z = s0[2], zb = BACK_Z, stationX = (s: number) => BENCH.at[0] + STATION[s], off = LINE_W / 2 + 0.75, move = 0.12;
  const along = (at: (s: number) => number) => STATION.reduce((x, _, s) => (s === 0 ? x : x + (stationX(s) - stationX(s - 1)) * ease(at(s) - move, at(s), t)), stationX(0));

  // ---- the simple line: one card in at every tick, one station on at every tick
  for (let i = 0; i < SIMPLE_N; i++) {
    const a = T.simple - 0.25 + Math.floor(i / 4) * 0.12 + (i % 4) * 0.04, wait = waitSimple(i), enter = tick(i), leave = tick(i + 5);
    const at: V3 = t < enter - 0.3 ? [wait[0] - 2.5 * (1 - ease(a, a + 0.8, t)), wait[1], wait[2]] : t < enter ? hop(wait, [stationX(0), LINE_Y, z], ease(enter - 0.3, enter, t), 0.35)
      : t < leave - 0.1 ? [along((s) => tick(i + s)), LINE_Y, z] : hop([stationX(4), LINE_Y, z], [off, LANE.y, z], ease(leave - 0.1, leave + 0.12, t), 0.25);
    cards.push({key: `race${i}`, at, len: SHORT_LEN, d: CARD_D, pips: SIMPLE_PIPS[i], done: [0, 1, 2, 3, 4].reduce((n, s) => n + ease(tick(i + s) + 0.03, tick(i + s) + 0.1, t), 0) / 5, glow: 0.4 * bump(leave + 0.1, 0.1, 0.4, t),
      show: ease(a, a + 0.3, t) * (1 - lin(leave + 0.25, leave + 0.6, t)), marks: 1});
  }

  // ---- the old line: every card waits at the second station while its drawer is opened and its list worked
  const stalls = HOLD.map((h, k) => {
    const [col, row] = OLD_DRAWER[k], cell = OLD_CELLS.find((c) => c.col === col && c.row === row)!, a = OLD_AT[k], steps = 2 * h;
    return {k, h, a, steps, cell, key: `old-${cell.key}`, at: [a, a + 1, a + 1 + h, a + 2 + h, a + 3 + h, a + 4 + h].map(tick), list: Array.from({length: steps}, (_, j) => tick(a + 1) + 0.1 + (j * (h * beat - 0.2)) / steps)};
  });
  stalls.forEach((o) => {
    const a = T.own - 0.3 + Math.floor(o.k / 3) * 0.15 + (o.k % 3) * 0.05, wait = waitOld(o.k), enter = o.at[0], leave = o.at[5];
    const at: V3 = t < enter - 0.3 ? [wait[0] - 2.5 * (1 - ease(a, a + 0.8, t)), wait[1], wait[2]] : t < enter ? hop(wait, [stationX(0), LINE_Y, zb], ease(enter - 0.3, enter, t), 0.35)
      : t < leave - 0.1 ? [along((s) => o.at[s]), LINE_Y, zb] : hop([stationX(4), LINE_Y, zb], [off + 0.2, LANE.y, zb], ease(leave - 0.1, leave + 0.12, t), 0.25);
    const done = 0.1 * ease(o.at[0], o.at[0] + 0.1, t) + 0.6 * (o.list.reduce((n, x) => n + ease(x, x + 0.05, t), 0) / o.steps) + [2, 3, 4].reduce((n, s) => n + 0.1 * ease(o.at[s], o.at[s] + 0.1, t), 0);
    cards.push({key: `oldrace${o.k}`, at, len: OLD_LEN, d: CARD_D, pips: 0, done, glow: 0.4 * bump(leave + 0.1, 0.1, 0.4, t), show: ease(a, a + 0.3, t) * (1 - lin(leave + 0.25, leave + 0.6, t))});
    const front: V3 = [o.cell.at[0] + OLD.at[0], o.cell.at[1], o.cell.at[2] + OLD.at[2]], pull = pullFor(o.steps), pad = padAt(1, 1), to: V3 = [stationX(1), pad[1], pad[2] + OLD.at[2]];
    sparks.push({key: `racecall${o.k}`, at: hop([stationX(1), LINE_Y + 0.08, zb], [front[0], front[1], front[2] + 0.1], ease(o.at[1] - 0.12, o.at[1] + 0.08, t), 0.6), show: bump(o.at[1] - 0.02, 0.08, 0.14, t)});
    const span = o.list[1] - o.list[0];
    o.list.forEach((x, j) => { if (t > x - 0.05 && t < x + span + 0.1) beams.push({key: `race${o.k}-${j}`, from: tabAt(front, pull, j), to, f: ease(x, x + 0.04, t), opacity: 0.9 * (1 - ease(x + span - 0.02, x + span + 0.04, t)), lift: 0.3, gain: 1.4, tint: '#ffd9a0'}); });
  });
  const stall = new Map(stalls.map((o) => [o.key, o]));
  const drawers = base.drawers!.map((d) => {
    const o = stall.get(d.key);
    if (!o || t < o.at[1] - 0.5) return d;
    const end = o.at[2];
    return {...d, steps: o.steps, pull: pullFor(o.steps) * ease(o.at[1] - 0.05, o.at[1] + 0.2, t) * (1 - ease(end, end + 0.3, t)), active: t < end + 0.3 ? [...o.list, end].reduce((n, x) => n + ease(x - 0.03, x + 0.02, t), -1) : -1};
  });

  const lit = ease(T.digital - 0.3, T.digital + 0.3, t) * (1 - ease(T.digital + 0.9, T.digital + 1.8, t));
  const benches: BenchView[] = base.benches!.map((b) => {
    if (b.key === 'bench') return {...b, glow: Math.max(b.glow ?? 0, 1.2 * bump(tick(SIMPLE_LAST) + 0.1, 0.15, 0.9, t)), pads: b.pads.map((pad, p) => ({...pad, fire: Math.max(pad.fire, ...Array.from({length: SIMPLE_N}, (_, i) => bump(tick(i + p) + 0.05, 0.04, 0.16, t)))}))};
    if (b.key === 'old-bench') return {...b, glow: Math.max(b.glow ?? 0, 1.3 * lit, 1.0 * bump(tick(LAST) + 0.1, 0.15, 0.9, t)),
      pads: b.pads.map((pad, p) => ({...pad, fire: Math.max(pad.fire, ...stalls.map((o) => (p === 1 ? Math.max(0, ...o.list.map((x) => bump(x + 0.04, 0.03, 0.1, t))) : bump(o.at[p] + 0.05, 0.04, 0.16, t))))}))};
    return b;
  });

  // ---- the counts, the pages, and the few words the narration gives the screen
  const counted = ease(T.counting - 0.3, T.counting + 0.2, t) * keep;
  const doneSimple = Array.from({length: SIMPLE_N}, (_, i) => (t >= tick(i + 5) ? 1 : 0)).reduce<number>((a, b) => a + b, 0), doneOld = stalls.filter((o) => t >= o.at[5]).length;
  const ticksSimple = Math.max(0, Math.min(SIMPLE_LAST, Math.floor(now))), ticksOld = Math.max(0, Math.min(LAST, Math.floor(now)));
  const stressI = bump(T.instructions, 1.2, 1.0, t), stressT = ease(T.half - 0.3, T.half + 0.3, t), dim = (stress: number, other: number) => counted * (1 - 0.5 * other * (1 - stress));
  const count = (key: string, col: number, zLane: number, n: number, label: string, opacity: number): TextView[] => [
    {key: `${key}-n`, at: [COUNT_X[col], 0, zLane], opacity, style: 'count', text: String(n), tint: MONEY, world: 2.3},
    {key: `${key}-l`, at: [COUNT_X[col], 0, zLane], dy: -56, opacity: opacity * 0.9, style: 'credit', text: label},
  ];
  const first = ease(T.in1991 + 0.1, T.in1991 + 1.0, t) * (1 - ease(T.compare - 0.3, T.compare + 0.4, t)), again = ease(T.one - 0.1, T.one + 0.9, t) * keep, page = Math.max(first, again);
  const reply = ease(T.clark + 0.5, T.clark + 1.4, t) * keep;
  const stand = (key: string, image: string, at: V3, show: number): StandView => ({key, image: `portraits/${image}`, at: [at[0], (show - 1) * 0.5, at[2]], height: PAGE_H, aspect: PAGE_ASPECT, show, tint: AMBER, backing: false});
  // the two beds are drawn in to fit the race: the waiting cards at one end, the counts at the other
  const fit = ease(T.start + 0.3, T.start + 2.2, t), left = -9.3 + 2.4 * fit, right = 7.3 + 0.7 * fit;
  const panes = (base.panes ?? []).map((p) => (p.key.startsWith('bed-') ? {...p, at: [(left + right) / 2, p.at[1], p.at[2]] as V3, w: right - left} : p));
  const texts: TextView[] = [
    ...base.texts,
    ...count('si', 0, z, doneSimple, 'instructions', dim(stressI, stressT)), ...count('st', 1, z, ticksSimple, 'ticks', dim(stressT, stressI)),
    ...count('oi', 0, zb, doneOld, 'instructions', dim(stressI, stressT)), ...count('ot', 1, zb, ticksOld, 'ticks', dim(stressT, stressI)),
    {key: 'page-tag', at: PAGE_AT, dy: 92, opacity: Math.max(ease(T.in1991 + 0.5, T.in1991 + 1.0, t) * first, ease(T.one + 0.5, T.one + 1.0, t) * again), style: 'tag', text: 'Digital · 1991', tint: AMBER},
    {key: 'page-clark', at: PAGE_AT, dy: 50, opacity: ease(T.clark - 0.1, T.clark + 0.4, t) * again, style: 'name', text: 'Douglas Clark'},
    {key: 'reply-clark', at: REPLY_AT, dy: 50, opacity: ease(T.clark + 0.9, T.clark + 1.4, t) * reply, style: 'name', text: 'Douglas Clark'},
    {key: 'reply-tag', at: REPLY_AT, dy: 92, opacity: ease(T.clark + 1.0, T.clark + 1.5, t) * reply, style: 'tag', text: 'not persuaded · 1980', tint: AMBER},
  ];

  return {...base, benches, drawers, cards, sparks, beams, panes, texts, stands: [...base.stands, stand('page-1991', 'test1991', PAGE_AT, page), stand('page-1980', 'reply1980', REPLY_AT, reply)]};
}
