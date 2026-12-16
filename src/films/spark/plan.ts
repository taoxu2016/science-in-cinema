import {boomCamera, clamp, cueTime, ease, lerp, type CamKey, type CamPose, type Word} from '../../story/kit';
import type {ModelState, TextView, V3} from '../../story/model';
import {CAM, PART, STEEL, VIOLET, archive, between, columnTip, drawerAt, machines, paneAt, partitions, planPane, slotNodes, slotOnPane,
  type PaneLine, type PaneNode, type PathView, type SparkState, type View} from '../../story/spark/model';
import {AMOUNT, L, LAST_YEAR, MEMORY_END_VIEW, MEMORY_PANE, QUESTION, QUESTION_V, STORE, YEAR0, memoryEndSpark, sparkModel} from './stage';
import {yearLabels} from '../../story/spark/model';
import type {SparkTimes} from './times';

// Scene 5, Plan (the style test). It starts on the last picture of Memory (stage.ts) and ends where Catch begins.
//   "Then Spark learned the databases' lesson as well."            the plan pane wakes; the kept piles and their recipes fade
//   "In 2014 came Spark SQL, with a planner called Catalyst."      "2014", "Spark SQL", "Catalyst" on the pane
//   "A year later came the DataFrame API"                          "DataFrame API"
//   "So when we ask our question, nothing moves at first."         the question on the pane; the table is perfectly still
//   "Spark reads the whole question, and draws a plan."            a dashed line runs under the question; the plan's first step
//   "split by year, so the plan opens one drawer of ten"           the plan runs to above the tenth drawer and down to it; nine dim, one opens
//   "every field is stored as its own column"                      the forty columns light, one after another
//   "two columns of forty: store, and amount"                      two lift out, named
//   "Spark calls this pruning."                                    "pruning"; the other thirty-eight go dark
//   "about one two-hundredth of everything. The rest never leaves its drawer."   "one two-hundredth"
//   "that year comes in twenty partitions, one for each core"      the plan runs along the pane to a dashed box over every slot; a dashed
//   "so all twenty can work at once"                               outline in every slot, counted; all twenty brighten together. Nothing has run.

export type PlanTimes = Record<'start' | 'y2014' | 'sql' | 'catalyst' | 'dataframe' | 'ask' | 'nothing' | 'reads' | 'draws' | 'split' | 'opens' | 'inside' | 'column' | 'two'
  | 'store' | 'amount' | 'pruning' | 'fraction' | 'rest' | 'comes' | 'twenty' | 'each' | 'all' | 'end', number>;
export function planTimes(words: Word[], start: number, end: number): PlanTimes {
  const c = (phrase: string, which = 0) => cueTime(words, phrase, start, which);
  return {
    start, y2014: c('In 2014', 1), sql: c('Spark SQL'), catalyst: c('called Catalyst', 1), dataframe: c('the DataFrame API', 1), ask: c('So when we ask'), nothing: c('nothing moves'),
    reads: c('Spark reads the whole'), draws: c('draws a plan'), split: c('split by year'), opens: c('opens one drawer'), inside: c('Inside every field'), column: c('its own column', 2),
    two: c('two columns of forty'), store: c('store and amount'), amount: c('store and amount', 2), pruning: c('calls this pruning', 2), fraction: c('one two-hundredth'),
    rest: c('The rest never'), comes: c('that year comes in'), twenty: c('twenty partitions'), each: c('one for each core'), all: c('all twenty can work'), end,
  };
}

// ---- the plan, in the pane's coordinates (u across, v up)
const U_DRAWER = drawerAt(L, LAST_YEAR)[0];
const ROOT: [number, number] = [0, 1.42], READ: [number, number] = [U_DRAWER, 1.06], JOIN: [number, number] = [U_DRAWER, 0.68];
const Q_V = QUESTION_V, Q_HALF = 2.85;                   // the question: how high on the pane, and half the length of the line under it
const NOTE: V3 = [U_DRAWER - 1.15, 0.05, L.archiveZ + 1.3];   // beside the open drawer: where "pruning" and "one two-hundredth" are set
const SLOTS = Array.from({length: L.machines * L.cores}, (_, i) => ({m: Math.floor(i / L.cores), c: i % L.cores}));
/** When the plan reaches the box over a slot: it runs along the pane from the drawer's side to the far side. */
function reach(T: PlanTimes, m: number, c: number) {
  const u = slotOnPane(L, m, c)[0], far = slotOnPane(L, 0, 0)[0], d = Math.abs(u - U_DRAWER) / Math.abs(far - U_DRAWER);
  return lerp(T.comes + 0.55, T.twenty + 1.35, d);
}

const view = (T: PlanTimes, t: number, v: View): CamKey => ({t, ...v, az: v.az - 0.22 * (t - T.start)});
export function planCamera(t: number, S: SparkTimes): CamPose {
  const T = S.plan;
  const pane: View = CAM.pane(L);                             // nearer the pane; the still table below it
  const reachDown: View = {target: [U_DRAWER - 1.3, 0.8, -1.95], az: 14, el: 31, dist: 10.6};           // the plan's step, the thread, and the drawer it opens
  const columns: View = CAM.drawer(L, LAST_YEAR);
  return boomCamera([
    {t: T.start, ...MEMORY_END_VIEW},
    view(T, T.y2014 - 0.4, MEMORY_END_VIEW), view(T, T.sql + 1.6, pane), view(T, T.split - 0.2, pane),
    view(T, T.opens + 0.1, reachDown), view(T, T.inside - 0.25, reachDown),
    view(T, T.inside + 2.3, columns), view(T, T.rest - 0.1, columns),
    view(T, T.comes - 0.2, CAM.whole(L)), view(T, T.end, CAM.whole(L)),
  ], t);
}

/** The model at time t. The scene after this one (Catch) calls planState(S.plan.end, S). */
export function planSpark(t: number, S: SparkTimes): SparkState {
  const T = S.plan, base = memoryEndSpark();
  const wake = ease(T.start + 0.15, T.start + 2.4, t), gone = ease(T.start + 1.6, T.y2014 + 2.6, t);
  // the plan on the pane
  const under = ease(T.reads + 0.1, T.reads + 1.7, t), rootOn = ease(T.draws - 0.1, T.draws + 0.5, t);
  const toDrawer = ease(T.split - 0.1, T.opens - 0.35, t), thread = ease(T.opens - 0.45, T.opens + 0.25, t);
  const busF = ease(T.comes + 0.4, T.twenty + 1.4, t), far = slotOnPane(L, 0, 0)[0], near = slotOnPane(L, L.machines - 1, L.cores - 1)[0];
  const together = ease(T.all + 0.05, T.all + 0.6, t) * (1 - 0.65 * ease(T.all + 0.9, T.all + 2.0, t));          // "all twenty": they brighten as one
  const lines: PaneLine[] = [
    {key: 'read', pts: [[-Q_HALF, Q_V - 0.27], [Q_HALF, Q_V - 0.27]], f: under, opacity: 1 - 0.45 * ease(T.draws + 0.6, T.draws + 1.6, t), w: 0.022},
    {key: 'stem', pts: [[0, Q_V - 0.27], ROOT], f: rootOn, w: 0.026},
    {key: 'toRead', pts: [ROOT, [U_DRAWER, ROOT[1]], READ], f: toDrawer},
    {key: 'toJoin', pts: [READ, JOIN], f: thread},
    {key: 'busFar', pts: [JOIN, [far, JOIN[1]]], f: busF},
    {key: 'busNear', pts: [JOIN, [near, JOIN[1]]], f: ease(T.comes + 0.4, T.comes + 0.7, t)},
    ...SLOTS.map(({m, c}) => ({key: `drop${m}-${c}`, pts: [[slotOnPane(L, m, c)[0], JOIN[1]], [slotOnPane(L, m, c)[0], 0.3 + 0.13]] as [number, number][], f: ease(reach(T, m, c), reach(T, m, c) + 0.3, t), w: 0.022})),
  ];
  const nodes: PaneNode[] = [
    ...slotNodes(L, 'card', () => 1 - gone),
    {key: 'root', at: ROOT, shape: 'dot', show: rootOn},
    {key: 'readNode', at: READ, shape: 'dot', show: ease(T.opens - 0.5, T.opens, t), lit: 1 - ease(T.opens, T.opens + 1.5, t)},
    ...slotNodes(L, 'box', (m, c) => ease(reach(T, m, c) + 0.2, reach(T, m, c) + 0.55, t), () => together),
  ];
  // the thread from the plan down to the drawer it opens
  const d = drawerAt(L, LAST_YEAR);
  const hx = L.drawer.w / 2 + 0.05, hy = L.drawer.h + 0.05, mark = ease(T.opens - 0.1, T.opens + 0.7, t);
  const paths: PathView[] = [
    // the plan marks the drawer it will open: a dashed line round its top
    {key: 'mark', pts: [[d[0] - hx, hy, d[2] - 0.02], [d[0] + hx, hy, d[2] - 0.02], [d[0] + hx, hy, d[2] - L.drawer.deep], [d[0] - hx, hy, d[2] - L.drawer.deep], [d[0] - hx, hy, d[2] - 0.02]], f: mark, w: 0.02},
    {key: 'thread', pts: [paneAt(L, JOIN[0], JOIN[1], 0.02), [d[0], L.drawer.h + 0.05, d[2] - 0.02]], f: ease(T.opens - 0.4, T.opens + 0.2, t)},
  ];
  // the archive: nine drawers dim, one opens; its columns light; two lift out; the rest go dark
  const pruned = ease(T.split + 0.9, T.opens + 0.1, t), pull = L.drawer.pull * ease(T.opens + 0.05, T.opens + 1.45, t);
  return {
    ...base,
    machines: machines(L),
    parts: partitions(L, (m, c) => (t < T.comes
      ? {...PART.kept, fill: 1 - ease(T.start + 2.6, T.y2014 + 2.6, t), dim: gone}
      : between(PART.none, {...PART.planned, plan: 0.82 + 0.5 * together}, ease(reach(T, m, c) + 0.3, reach(T, m, c) + 0.75, t)))),
    archive: archive(L, {
      dim: (i) => (i === LAST_YEAR ? 0 : pruned), pull: (i) => (i === LAST_YEAR ? pull : 0),
      sweep: lerp(0, L.cols, clamp((t - T.inside - 0.5) / (T.column + 0.7 - T.inside - 0.5))),
      rest: ease(T.pruning - 0.15, T.pruning + 0.9, t),
      picks: (i) => (i === LAST_YEAR ? [{i: STORE, out: ease(T.two + 0.05, T.two + 1.0, t)}, {i: AMOUNT, out: ease(T.two + 0.45, T.two + 1.4, t)}] : undefined),
    }),
    pane: planPane(L, lerp(MEMORY_PANE, 1, wake), lines, nodes),
    paths,
  };
}

export function planState(t: number, S: SparkTimes): ModelState {
  const T = S.plan, spark = planSpark(t, S);
  const fade = (a: number, b: number, len = 0.5) => ease(a, a + len, t) * (1 - ease(b - len, b, t));
  const pull = spark.archive[LAST_YEAR].pull, pruned = spark.archive[0].dim;
  const tip = (i: number, out: number): V3 => columnTip(L, LAST_YEAR, i, pull, out);
  const history = T.ask - 0.1, ink = '#e9e2ff';
  const planned = SLOTS.filter(({m, c}) => t >= reach(T, m, c) + 0.3).length;
  const texts: TextView[] = [
    ...yearLabels(L, YEAR0, {pull: (i) => (i === LAST_YEAR ? pull : 0), opacity: (i) => (i === LAST_YEAR ? 1 : 1 - 0.68 * pruned)}),
    {key: 'y2014', at: paneAt(L, -3.9, 1.74), style: 'count', align: 'left', text: '2014', tint: STEEL, opacity: fade(T.y2014 - 0.1, history)},
    {key: 'sql', at: paneAt(L, -3.9, 1.3), style: 'side', align: 'left', text: 'Spark SQL', opacity: fade(T.sql - 0.1, history)},
    {key: 'catalyst', at: paneAt(L, -0.75, 1.3), style: 'side', align: 'left', text: 'Catalyst', opacity: fade(T.catalyst - 0.1, history)},
    {key: 'dataframe', at: paneAt(L, 2.0, 1.3), style: 'side', align: 'left', text: 'DataFrame API', opacity: fade(T.dataframe - 0.1, history)},
    {key: 'question', at: paneAt(L, 0, Q_V), style: 'serif', text: QUESTION, world: 0.34 / 0.6, opacity: ease(T.ask + 0.15, T.ask + 1.0, t)},
    {key: 'store', at: tip(STORE, 1), style: 'count', text: 'store', tint: ink, dx: -165, dy: -125, leader: true, opacity: fade(T.store - 0.05, T.rest + 0.9, 0.4)},
    {key: 'amount', at: tip(AMOUNT, 1), style: 'count', text: 'amount', tint: ink, dx: 175, dy: -150, leader: true, opacity: fade(T.amount - 0.05, T.rest + 0.9, 0.4)},
    {key: 'pruning', at: NOTE, style: 'tag', align: 'left', dx: -330, dy: -62, text: 'pruning', tint: ink, opacity: fade(T.pruning - 0.05, T.rest + 0.9)},
    {key: 'fraction', at: NOTE, style: 'serif', align: 'left', dx: -330, text: 'one two-hundredth', opacity: fade(T.fraction - 0.05, T.rest + 0.9)},
    {key: 'count', at: [0, 0, L.frontZ + 0.1], style: 'tally', text: String(planned), sub: 'partitions', tint: '#cdbfff', opacity: ease(T.twenty - 0.1, T.twenty + 0.4, t)},
  ];
  return sparkModel(spark, texts);
}
