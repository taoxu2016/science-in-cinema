import {boomCamera, cueTime, ease, lerp, type CamKey, type CamPose, type Word} from '../../story/kit';
import {AMBER, CYAN, type BenchView, type CardView, type DrawerView, type ModelState, type PaneView, type StandView, type TextView, type V3} from '../../story/model';
import {countCamera, countState} from './count';
import {BACK_Z, BENCH, CARD_D, KINDS, LANE, OLD, OLD_CELLS, PAD_X, bump, cardLen, mixV, plinth} from './workshop';
import type {FasterTimes} from './times';

// Scene 5, Case: the argument of 1980, and the objection that has to be answered.
//   "Patterson ... and ... David Ditzel put the case for the simple machine in print"   the paper's title page stands beside the simple machine
//   "Douglas Clark and William Strecker, reply in the same issue"                        their reply stands on the other side
//   "They are not persuaded"                                                             the line under it says so
//   "building both kinds of machine and measuring them"   the other kind of machine is built behind the first; a marked bed is drawn round each
//   "A simple machine needs more instructions to do the same job"   the same three cards in both lanes; in the simple machine's lane they break into seven
//   "How can more be faster?"                              the question, between the lanes
// This file is the choreography (plain numbers). ModelScene.tsx only draws what it says.

export type CaseTimes = Record<'start' | 'in1980' | 'patterson' | 'ditzel' | 'thecase' | 'print' | 'two' | 'digital' | 'clark' | 'strecker' | 'reply' | 'not' | 'fair'
  | 'building' | 'measuring' | 'objection' | 'simple' | 'needs' | 'same' | 'how' | 'end', number>;
export function caseTimes(words: Word[]): CaseTimes {
  const first = cueTime(words, 'In 1980 Patterson');
  const c = (phrase: string, which = 0) => cueTime(words, phrase, first, which);
  return {
    start: first - 0.07, in1980: c('In 1980 Patterson', 1), patterson: c('In 1980 Patterson', 2), ditzel: c('David Ditzel'), thecase: c('put the case', 2), print: c('in print', 1),
    two: c('Two engineers at Digital'), digital: c('Two engineers at Digital', 3), clark: c('Douglas Clark and'), strecker: c('William Strecker'), reply: c('reply in the same issue'),
    not: c('They are not persuaded', 2), fair: c('A fair test', 1), building: c('building both kinds'), measuring: c('and measuring them', 1),
    objection: c('The obvious objection'), simple: c('A simple machine needs', 1), needs: c('A simple machine needs', 3), same: c('to do the same job', 3), how: c('How can more be faster'),
    end: c('The answer is in the workshop') - 0.07,
  };
}

// ---- the stage
const PAGE_ASPECT = 1320 / 1720, PAGE_H = 3.8;
const FOR: V3 = [-5.7, 0, -2.65], AGAINST: V3 = [5.7, 0, -2.65];             // the two title pages, between the two beds
const BED = {x: -1.0, w: 16.6, d: 4.0, front: 0.3, back: OLD.at[2] + 0.3};   // a marked bed round each machine and its lane
// The same job, as each machine takes it. Three long cards; in the simple machine's lane they break into seven.
export const QUEUE_X = -2.7;
const GAP = 0.2;
const JOB = [{steps: 12, into: [0, 3, 1]}, {steps: 9, into: [4, 0]}, {steps: 14, into: [2, 3]}];
export const LONGS = (() => { let x = QUEUE_X; return JOB.map((j) => { const len = cardLen(j.steps), at = x - len / 2; x -= len + GAP; return {...j, len, at}; }); })();
export const SHORT_LEN = cardLen(3), PITCH = SHORT_LEN + 0.1;
/** The seven pieces, in the order they will go: which instruction each is, how long its card is (they are not yet all one size), and where it waits. */
export const PIECES = (() => { let x = QUEUE_X; return JOB.flatMap((j) => j.into).map((kind) => { const len = 0.66 + 0.18 * (KINDS[kind].steps.length - 3), at = x - len / 2; x -= len + 0.1; return {kind, len, at}; }); })();

export function caseCamera(t: number, S: FasterTimes): CamPose {
  const T = S.case, from = countCamera(T.start, S).key;
  const debate: Omit<CamKey, 't'> = {target: [0, 1.4, -1.6], az: -6, el: 22, dist: 21};
  const both: Omit<CamKey, 't'> = {target: [0, 1.9, -2.8], az: -8, el: 27, dist: 25};
  const job: Omit<CamKey, 't'> = {target: [-3.3, 0.2, -1.6], az: -6, el: 44, dist: 17.5};
  return boomCamera([
    {t: T.start, ...from}, {t: T.start + 0.2, ...from},
    {t: T.patterson + 0.7, ...debate}, {t: T.fair, ...debate},
    {t: T.building + 0.9, ...both}, {t: T.objection - 0.1, ...both},
    {t: T.objection + 1.9, ...job}, {t: T.end, ...job},
  ], t);
}

/** What the next scene changes about this one: `clear` takes the question and the waiting cards away. */
export type CaseRest = {clear?: number};

export function caseState(t: number, S: FasterTimes, rest: CaseRest = {}): ModelState {
  const T = S.case, keep = 1 - (rest.clear ?? 0);
  const base = countState(t, S, {away: ease(T.start + 0.1, T.start + 1.2, t)});

  // ---- the other kind of machine, built behind the first
  const oldShow = ease(T.building - 0.5, T.building + 0.4, t);
  const oldBench: BenchView = {key: 'old-bench', at: BENCH.at, w: BENCH.w, d: BENCH.d, h: BENCH.h, rise: 1, show: oldShow, pads: PAD_X.map((x) => ({x, fire: 0, valve: 0})), glow: 0.9 * bump(T.building + 0.5, 0.6, 0.9, t), frame: OLD};
  const oldDrawers: DrawerView[] = OLD_CELLS.map((c) => ({key: `old-${c.key}`, at: c.at, pull: 0, steps: c.steps, active: -1, show: ease(T.building - 0.3 + c.far * 0.1, T.building + 0.25 + c.far * 0.1, t), pips: c.core >= 0 ? KINDS[c.core].pips : undefined, frame: OLD}))
    .filter((d) => d.show > 0.01);
  const benches = [...base.benches!, oldBench, {...plinth(-4, 4, oldShow), key: 'old-plinth', frame: OLD}];

  // ---- "and measuring them": a bed marked out round each
  const bed = (key: string, z: number, at: number): PaneView => ({key, kind: 'frame', at: [BED.x, 0.012, z], w: BED.w, d: BED.d, show: ease(at, at + 0.9, t), tint: '#cfe3ec', gain: 0.8});
  const panes = [...(base.panes ?? []), bed('bed-simple', BED.front, T.measuring + 0.3), bed('bed-old', BED.back, T.measuring + 0.5)];

  // ---- the same job in both lanes
  const cards: CardView[] = [];
  const y = LANE.y, come = (k: number) => T.objection + 0.7 + k * 0.22;
  LONGS.forEach((j, k) => {
    const a = come(k), x = lerp(j.at - 7.5, j.at, ease(a, a + 0.9, t)), show = ease(a, a + 0.3, t) * keep, split = T.needs - 0.05 + k * 0.42, cut = ease(split, split + 0.25, t);
    const glow = 0.3 * bump(a + 0.9, 0.2, 0.5, t) + 0.35 * bump(T.same + 0.15, 0.3, 0.7, t);
    cards.push({key: `old-job${k}`, at: [x, y, BACK_Z], len: j.len, d: CARD_D, pips: 0, done: 0, glow, show});
    cards.push({key: `job${k}`, at: [x, y, LANE.z], len: j.len, d: CARD_D, pips: 0, done: 0, glow, show: show * (1 - cut)});
    const before = LONGS.slice(0, k).reduce((n, q) => n + q.into.length, 0), n = j.into.length, u = ease(split, split + 0.6, t);
    j.into.forEach((kind, i) => {
      const piece = PIECES[before + i], from: V3 = [j.at + j.len / 2 - ((i + 0.5) * j.len) / n, y, LANE.z], to: V3 = [piece.at, y, LANE.z];
      cards.push({key: `piece${k}-${i}`, at: mixV(from, to, u), len: lerp(j.len / n - 0.03, piece.len, u), d: CARD_D, pips: KINDS[kind].pips, done: 0, glow: 0.45 * bump(split + 0.3, 0.25, 0.6, t) + 0.35 * bump(T.same + 0.15, 0.3, 0.7, t), show: cut * keep});
    });
  });

  // ---- the two title pages, and the few words the narration gives the screen
  const gone = 1 - ease(T.measuring - 0.4, T.measuring + 0.4, t);
  const forShow = ease(T.in1980 + 0.2, T.patterson + 0.3, t) * gone, againstShow = ease(T.two - 0.2, T.digital + 0.4, t) * gone;
  const page = (key: string, image: string, at: V3, show: number, tint: string): StandView => ({key, image: `portraits/${image}`, at: [at[0], (show - 1) * 0.5, at[2]], height: PAGE_H, aspect: PAGE_ASPECT, show, tint, backing: false});
  const said = ease(T.not - 0.15, T.not + 0.35, t);
  const texts: TextView[] = [
    ...base.texts,
    {key: 'for-1', at: FOR, dy: 56, opacity: ease(T.patterson - 0.1, T.patterson + 0.4, t) * gone, style: 'name', text: 'David A. Patterson'},
    {key: 'for-2', at: FOR, dy: 108, opacity: ease(T.ditzel - 0.1, T.ditzel + 0.4, t) * gone, style: 'name', text: 'David Ditzel'},
    {key: 'for-3', at: FOR, dy: 164, opacity: ease(T.thecase + 0.3, T.thecase + 0.8, t) * gone, style: 'tag', text: 'for the simple machine', tint: CYAN},
    {key: 'against-1', at: AGAINST, dy: 56, opacity: ease(T.clark - 0.1, T.clark + 0.4, t) * gone, style: 'name', text: 'Douglas Clark'},
    {key: 'against-2', at: AGAINST, dy: 108, opacity: ease(T.strecker - 0.1, T.strecker + 0.4, t) * gone, style: 'name', text: 'William Strecker'},
    {key: 'against-3', at: AGAINST, dy: 164, opacity: ease(T.digital - 0.1, T.digital + 0.4, t) * (1 - said) * gone, style: 'tag', text: 'at Digital', tint: AMBER},
    {key: 'against-4', at: AGAINST, dy: 164, opacity: said * gone, style: 'tag', text: 'not persuaded', tint: AMBER},
    {key: 'how', at: [-5.6, 0, -2.65], opacity: ease(T.how - 0.05, T.how + 0.5, t) * keep, style: 'serif', text: 'How can more be faster?'},
  ];

  return {
    ...base, benches, drawers: [...base.drawers!, ...oldDrawers], cards, panes, texts,
    stands: [...base.stands, page('case-for', 'case1980', FOR, forShow, CYAN), page('case-against', 'reply1980', AGAINST, againstShow, AMBER)],
  };
}
