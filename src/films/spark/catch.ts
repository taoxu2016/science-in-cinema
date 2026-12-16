import {boomCamera, cueTime, ease, mixHex, type CamKey, type CamPose, type Word} from '../../story/kit';
import type {ModelState, TextView, V3} from '../../story/model';
import {CAM, PART, RED, VIOLET, between, broadcast, columnTip, drawerAt, machineAt, machines, paneAt, paneShuffle, partitions, slotNodes,
  type PaneLine, type PaneNode, type SheetView, type SparkState, type View} from '../../story/spark/model';
import {planCamera, planSpark, planState} from './plan';
import {L, LAST_YEAR, STORE, sparkModel} from './stage';
import type {SparkTimes} from './times';

// Scene 6, Catch: the join. It starts on the last picture of Plan and ends where Shrink begins.
//   "Then comes a catch. Each receipt carries only a store number."     near the open drawer: the store column, and one of its values, "S-1042"
//   "in a directory of two thousand stores and five regions"            back to the whole table: a small sheet stands at the front left; "directory", "2,000 stores", "5 regions"
//   "On the plan, the plain way ... from every machine to every other"  on the pane, a dashed arc from every machine to every other (planned: violet)
//   "Moving data between machines is called a shuffle."                 "shuffle"
//   "And a shuffle is where the time goes."                             the arcs turn red. They are only on the plan: nothing on the table has moved
//   "But the directory is small."                                       the sheet glows
//   "So Catalyst chooses a broadcast join." (pause)                     the red arcs are wiped; the plan is redrawn: one line from the directory's side to a point over every machine; "broadcast join"
//   "Only now does anything move. One copy of the directory goes to each machine"   five copies of the sheet fly, one to each machine
//   "and every receipt finds its region where it lies"                  every planned outline fills with cyan; cores light; each box on the pane becomes that piece's recipe card
// Shrink keeps this scene's last pane, so anything drawn on the plan here carries through the rest of the film.

export type CatchTimes = Record<'start' | 'receipt' | 'which' | 'directory' | 'onPlan' | 'every' | 'shuffle' | 'goes' | 'small' | 'catalyst' | 'join' | 'now' | 'copy' | 'finds' | 'end', number>;
export function catchTimes(words: Word[], start: number, end: number): CatchTimes {
  const c = (phrase: string, which = 0) => cueTime(words, phrase, start, which);
  return {start, receipt: c('Each receipt carries'), which: c('Which region a store'), directory: c('in a directory', 2), onPlan: c('On the plan'), every: c('from every machine'),
    shuffle: c('called a shuffle', 2), goes: c('where the time goes'), small: c('But the directory is small'), catalyst: c('So Catalyst chooses'), join: c('a broadcast join', 1),
    now: c('Only now does'), copy: c('One copy of the directory'), finds: c('every receipt finds'), end};
}

export const DIRECTORY_AT: V3 = [machineAt(L, 0)[0] - 0.1, 0.5, L.frontZ + 0.4];     // where the directory stands: front left
const U_DIR = -5.3, V_CAST = 1.0;                                                     // the broadcast on the pane: from the directory's side, along this height
const SLOTS = Array.from({length: L.machines * L.cores}, (_, i) => ({m: Math.floor(i / L.cores), c: i % L.cores, i}));
/** When a partition's data arrives: from the drawer's side across to the far side. */
const arrive = (T: CatchTimes, m: number, c: number) => T.finds - 0.5 + 0.06 * (L.machines * L.cores - 1 - (m * L.cores + c));

const view = (T: CatchTimes, t: number, v: View): CamKey => ({t, ...v, az: v.az - 0.22 * (t - T.start)});
export function catchCamera(t: number, S: SparkTimes): CamPose {
  const T = S.catch, from = planCamera(S.plan.end, S).key;
  const near: View = {target: [drawerAt(L, LAST_YEAR)[0] - 1.7, 0.85, -1.3], az: 12, el: 28, dist: 12.5};       // the open drawer, the machines near it, the plan above
  return boomCamera([{t: T.start, ...from}, view(T, T.receipt + 0.3, near), view(T, T.which + 0.2, near), view(T, T.directory, CAM.whole(L)), view(T, T.end, CAM.whole(L))], t);
}

/** The model at time t. Shrink starts from catchEndSpark(S), which is this scene's last picture. */
export function catchSpark(t: number, S: SparkTimes): SparkState {
  const T = S.catch, base = planSpark(S.plan.end, S), pane = base.pane!;
  const drawn = ease(T.every - 0.4, T.every + 1.6, t), costly = ease(T.goes - 0.1, T.goes + 0.7, t), wiped = ease(T.catalyst - 0.1, T.catalyst + 0.9, t);
  const cast = ease(T.join - 0.1, T.join + 1.5, t);
  const there = (m: number, c: number) => ease(arrive(T, m, c), arrive(T, m, c) + 0.9, t);
  const lines: PaneLine[] = [
    ...pane.lines,
    ...paneShuffle(L, drawn, mixHex(VIOLET, RED, costly), 0.8, [0.14, 0.1], 1 - wiped),
    {key: 'cast', pts: [[U_DIR, V_CAST], [machineAt(L, L.machines - 1)[0], V_CAST]], f: cast},
    ...Array.from({length: L.machines}, (_, m): PaneLine => ({key: `cast${m}`, pts: [[machineAt(L, m)[0], V_CAST], [machineAt(L, m)[0], V_CAST - 0.16]], f: ease(T.join + 0.3 + m * 0.2, T.join + 0.7 + m * 0.2, t), w: 0.022})),
  ];
  const boxLit = (pane.nodes.find((n) => n.shape === 'box')?.lit ?? 0) * (1 - ease(T.start, T.start + 1.2, t));     // Plan leaves the boxes a little lit: let that settle
  const nodes: PaneNode[] = [
    ...pane.nodes.filter((n) => n.shape !== 'box'),
    ...slotNodes(L, 'box', (m, c) => 1 - there(m, c), () => boxLit),
    ...slotNodes(L, 'card', (m, c) => there(m, c)),
    {key: 'castNode', at: [U_DIR, V_CAST], shape: 'dot', show: ease(T.join - 0.2, T.join + 0.3, t)},
  ];
  const planned = {...PART.planned, plan: base.parts[0].plan};
  const flown = (m: number) => ease(T.copy + 0.1 + m * 0.16, T.copy + 1.4 + m * 0.16, t);
  const sheets: SheetView[] = [
    {key: 'directory', at: DIRECTORY_AT, w: 0.9, h: 0.62, stand: 1, show: ease(T.directory - 0.5, T.directory + 0.3, t) * (1 - ease(T.finds, T.finds + 1.0, t)),
      glow: ease(T.small, T.small + 0.5, t) * (1 - ease(T.catalyst, T.catalyst + 1.0, t))},
    ...broadcast(L, DIRECTORY_AT, flown),
  ];
  return {
    ...base,
    machines: machines(L, {work: (m, c) => there(m, c)}),
    parts: partitions(L, (m, c) => between(planned, {...PART.working, glow: 0.7}, there(m, c))),
    pane: {...pane, lines, nodes},
    sheets,
  };
}

export function catchState(t: number, S: SparkTimes): ModelState {
  const T = S.catch, spark = catchSpark(t, S), before = planState(S.plan.end, S);
  const fade = (a: number, b: number, len = 0.5) => ease(a, a + len, t) * (1 - ease(b - len, b, t));
  const costly = ease(T.goes - 0.1, T.goes + 0.7, t), dirOn = fade(T.directory - 0.2, T.finds + 0.6);
  const texts: TextView[] = [
    ...before.texts.filter((x) => x.key.startsWith('yearText') || x.key === 'question'),
    ...before.texts.filter((x) => x.key === 'count').map((x) => ({...x, opacity: x.opacity * (1 - ease(T.start + 0.2, T.start + 1.0, t))})),
    {key: 'storeNo', at: columnTip(L, LAST_YEAR, STORE, L.drawer.pull, 1), style: 'count', text: 'store  S-1042', tint: '#e9e2ff', dx: -210, dy: -70, leader: true, opacity: fade(T.receipt + 0.5, T.which + 0.9, 0.4)},
    {key: 'directory', at: [DIRECTORY_AT[0], DIRECTORY_AT[1] + 0.35, DIRECTORY_AT[2]], style: 'tag', text: 'directory', tint: '#d7e3ea', dy: -34, opacity: dirOn},
    {key: 'stores', at: DIRECTORY_AT, style: 'count', align: 'left', dx: 78, dy: -20, text: '2,000 stores', tint: '#d7e3ea', opacity: fade(T.directory + 0.3, T.finds + 0.6)},
    {key: 'regions', at: DIRECTORY_AT, style: 'count', align: 'left', dx: 78, dy: 24, text: '5 regions', tint: '#d7e3ea', opacity: fade(T.directory + 1.6, T.finds + 0.6)},
    {key: 'shuffle', at: paneAt(L, -5.7, 1.42), style: 'tag', align: 'left', text: 'shuffle', tint: mixHex('#e9e2ff', '#ff9d90', costly), opacity: fade(T.shuffle - 0.05, T.catalyst + 0.8)},
    {key: 'broadcast', at: paneAt(L, -5.7, 1.42), style: 'tag', align: 'left', text: 'broadcast join', tint: '#e9e2ff', opacity: fade(T.join - 0.05, T.end - 0.3)},
  ];
  return sparkModel(spark, texts);
}

/** The picture Shrink starts from: this scene's last. Words that have faded are left out. */
export const catchEndSpark = (S: SparkTimes): SparkState => catchSpark(S.catch.end, S);
export const catchEndState = (S: SparkTimes): ModelState => { const end = catchState(S.catch.end, S); return {...end, texts: end.texts.filter((x) => x.opacity > 0.01)}; };
export const CATCH_END_VIEW: View = CAM.whole(L);
