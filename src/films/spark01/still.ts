import {boomCamera, cueTime, ease, type CamKey, type CamPose, type Word} from '../../story/kit';
import type {ModelState, NotebookCell, TextView, V3} from '../../story/model';
import {VIOLET, archive, machines, paneAt, planPane, type PaneLine, type PaneNode, type PathView, type SparkState, type View} from '../../story/spark/model';
import {CODE, L, SOURCE_HALF, SOURCE_V, STEPS, STEP_U, STEP_V, TIMES, newFiles, notebookText, secs, sparkModel, stepAt, yearTexts} from './stage';
import {WIDE_VIEW, cellsCamera} from './cells';
import type {Spark01Times} from './times';

// Scene 2, Still: the wrong idea, and the table that never moved. It starts on Cells' last picture.
//   "It is natural to read a notebook one cell at a time."     "Why?" goes; the notebook's outputs clear, and with them what the
//                                                               run made: the plan on the pane and the four files
//   "The first cell loads the receipts." ... "The third reads every note."   each cell runs again as it is named: its edge
//                                                               flashes violet, its time comes back, its step comes back on the
//                                                               pane (the read's one tiny task: one faint flicker of one core)
//   "And the last is slow, because writing is slow."           the fourth cell is the one read; it does not run
//   "That is how most Python works. You run a line ..."        the camera goes to the table; the notebook steps back
//   "But look at the table. Nothing has moved. No drawer opened. No core lit."   the camera has arrived; nothing moves
//   "Each of the three cells did one thing: it added a step to the plan."   each cell lights with its step; then the plan
//   "The name in the third cell, clean, holds no receipts at all. It holds a plan."   "clean" lights in the cell; on the pane
//                                                               a bracket holds the three steps, named "clean"
//   "The read did a little more. It ran one tiny job, to learn the columns from a file. It read no receipts."
//                                                               the read lights; a thread from it down to one core, which
//                                                               lights; the four columns' names come beside the read; the
//                                                               core goes dark, no drawer opens
// It ends with the three cells run, the fourth waiting, and the plan of three steps on the pane: Action runs the write.

export type StillTimes = Record<'start' | 'natural' | 'loads' | 'throws' | 'reads' | 'c1' | 'c2' | 'c3' | 'last' | 'lastW' | 'python' | 'runLine'
  | 'look' | 'nothing' | 'drawer' | 'core' | 'each' | 'three' | 'added' | 'plan' | 'name' | 'clean' | 'holds' | 'aPlan' | 'readMore'
  | 'tiny' | 'learn' | 'columns' | 'noReceipts' | 'end', number>;
export function stillTimes(words: Word[], start: number, end: number): StillTimes {
  const c = (phrase: string, which = 0) => cueTime(words, phrase, start, which);
  return {
    start, natural: c('It is natural to read'), c1: c('The first cell loads'), loads: c('The first cell loads', 3), c2: c('The second throws away'),
    throws: c('The second throws away', 2), c3: c('The third reads every note'), reads: c('The third reads every note', 2), last: c('And the last is slow'),
    lastW: c('And the last is slow', 2), python: c('That is how most Python'), runLine: c('You run a line'), look: c('But look at the table'),
    nothing: c('Nothing has moved'), drawer: c('No drawer opened'), core: c('No core lit'), each: c('Each of the three cells'), three: c('Each of the three cells', 3),
    added: c('it added a step to the plan'), plan: c('it added a step to the plan', 6), name: c('The name in the third cell'), clean: c('clean holds no receipts'),
    holds: c('It holds a plan'), aPlan: c('It holds a plan', 3), readMore: c('The read did a little more'), tiny: c('It ran one tiny job'),
    learn: c('to learn the columns from a file'), columns: c('to learn the columns from a file', 3), noReceipts: c('It read no receipts'), end,
  };
}

// ---- when things happen
/** The cell named in each of the first three sentences runs again on its verb ("loads", "throws", "reads"). */
const runAt = (T: StillTimes, k: number) => [T.loads, T.throws, T.reads][k] - 0.05;
/** The outputs clear, and what the run made goes with them, as the first sentence is said. */
const cleared = (T: StillTimes, t: number) => ease(T.natural - 0.05, T.natural + 0.85, t);
/** A step comes back on the pane as its cell runs again (as in Cells). */
const stepOn = (T: StillTimes, k: number, t: number) => ease(runAt(T, k) + 0.08, runAt(T, k) + 0.5, t);
/** "Each of the three cells did one thing": cell k and its step light in turn. */
const eachAt = (T: StillTimes, k: number) => T.three + 0.35 * k;
const flash = (t: number, a: number, up = 0.08, hold = 0.14, down = 0.35) => ease(a, a + up, t) * (1 - ease(a + up + hold, a + up + hold + down, t));
/** A light that comes up at a and goes at b (each over `len` seconds). */
const span = (t: number, a: number, b: number, len = 0.35) => ease(a, a + len, t) * (1 - ease(b, b + len, t));

// ---- the camera: from Cells' last view, back to the whole model; down to the table; up to the plan
const TABLE_VIEW: View = {target: [-2.05, 0.55, -0.9], az: 9, el: 24, dist: 14.2};     // the drawers and the machine, the pane's top out of sight
export const PLAN_VIEW: View = {target: [-2.2, 1.55, -1.9], az: 9, el: 13, dist: 14.6};  // the pane, with the machine below it
const view = (T: StillTimes, t: number, v: View): CamKey => ({t, ...v, az: v.az - 0.22 * (t - T.start)});
export function stillCamera(t: number, S: Spark01Times): CamPose {
  const T = S.still;
  return boomCamera([
    {t: T.start, ...cellsCamera(S.cells.end, S).key},
    view(T, T.natural + 2.4, WIDE_VIEW), view(T, T.python + 0.1, WIDE_VIEW), view(T, T.look - 0.15, TABLE_VIEW),
    view(T, T.each - 0.6, TABLE_VIEW), view(T, T.added - 0.1, PLAN_VIEW), view(T, T.end, PLAN_VIEW),
  ], t);
}

// ---- the model
/** Where the read's one tiny task ran: the light of core 0 (Cells flickers the same core). */
const CORE0: V3 = [-0.69, 0.446, 0.085];
/** A path through these points with its corners rounded (a fifth of each side), as a thread hangs. */
function rounded(pts: V3[], cut = 0.2, n = 8): V3[] {
  const at = (a: V3, b: V3, s: number): V3 => [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s, a[2] + (b[2] - a[2]) * s];
  const out: V3[] = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const a = at(pts[i], pts[i - 1], cut), b = at(pts[i], pts[i + 1], cut);
    for (let k = 0; k <= n; k++) { const s = k / n; out.push(at(at(a, pts[i], s), at(pts[i], b, s), s)); }
  }
  out.push(pts[pts.length - 1]);
  return out;
}
/** The tiny task's thread: from the read step down to core 0. It drops between the drawers of 2019 and 2020, touching
 *  none (which file the task opened is not known, so the picture names no year), and comes to the core from above. */
const TINY_THREAD = rounded([stepAt(0), [-0.6, 0.9, -2.45], [-0.53, 0.36, -1.2], CORE0]);
export function stillSpark(t: number, S: Spark01Times): SparkState {
  const T = S.still, gone = cleared(T, t);
  // the plan: the run's four steps fade with the outputs; the first three come back as their cells run again. The write's
  // stays away: it has not run.
  const was = (k: number) => t < runAt(T, Math.min(k, 2)) || k === 3;       // still the old run's line (fading), not yet the new
  const fading = gone > 0 ? {opacity: 1 - gone} : {};                         // (left out until it starts: Cells' lines have none)
  const each = (k: number) => span(t, eachAt(T, k) - 0.05, T.name - 0.2, 0.3);
  const whole = span(t, T.plan - 0.35, T.name - 0.1, 0.4) + span(t, T.aPlan - 0.15, T.readMore - 0.3, 0.4);   // "the plan", "a plan"
  const readLit = span(t, T.readMore - 0.1, T.noReceipts + 0.6, 0.4);
  const gain = (k: number) => 1.7 + 0.9 * Math.max(whole, each(k));
  const stepLine = (key: string, k: number, pts: [number, number][], w?: number): PaneLine =>
    was(k) ? {key, pts, f: 1, ...fading, gain: 1.7, ...(w ? {w} : {})} : {key, pts, f: stepOn(T, k, t), gain: gain(k), ...(w ? {w} : {})};
  const reach = (key: string, side: number): PaneLine => (t < runAt(T, 0)
    ? {key, pts: [[STEP_U, SOURCE_V], [side * SOURCE_HALF, SOURCE_V]], f: 1, w: 0.024, gain: 1.7, ...fading}
    : {key, pts: [[STEP_U, SOURCE_V], [side * SOURCE_HALF, SOURCE_V]], f: ease(runAt(T, 0) + 0.1, runAt(T, 0) + 0.75, t), w: 0.024, gain: 1.7 + 0.9 * Math.max(whole, readLit)});
  // "It holds a plan": a bracket left of the three steps, from the read to withColumn (its name beside it, in the texts)
  const held = ease(T.aPlan - 0.2, T.aPlan + 0.45, t) * (1 - ease(T.readMore - 0.2, T.readMore + 0.4, t));
  const BU = STEP_U - 0.3, B0 = STEP_V[0] - 0.1, B1 = STEP_V[2] + 0.1;
  const lines: PaneLine[] = [
    reach('sourceL', -1), reach('sourceR', 1),
    stepLine('stem0', 0, [[STEP_U, SOURCE_V], [STEP_U, STEP_V[0] - 0.08]]),
    ...[1, 2, 3].map((k) => stepLine(`stem${k}`, k, [[STEP_U, STEP_V[k - 1] + 0.08], [STEP_U, STEP_V[k] - 0.08]])),
    ...(held > 0.004 ? [{key: 'clean', pts: [[BU + 0.12, B0], [BU, B0], [BU, B1], [BU + 0.12, B1]] as [number, number][], f: held, w: 0.022, gain: 1.9}] : []),
  ].filter((l) => (l.opacity ?? 1) > 0.004);
  const nodes: PaneNode[] = STEPS.map((_, k) => ({key: `step${k}`, at: [STEP_U, STEP_V[k]] as [number, number], shape: 'dot' as const,
    show: was(k) ? 1 - gone : stepOn(T, k, t), lit: k === 3 ? 0 : Math.max(each(k), whole, k === 0 ? readLit : 0)}));
  // the machine: the read's tiny task flickers core 0 as cell 1 runs again (as in Cells); "It ran one tiny job" lights it
  // while the thread is down; "It read no receipts" puts it out
  const tiny = 0.4 * flash(t, runAt(T, 0) + 0.05, 0.05, 0.06, 0.25);
  const job = 0.8 * span(t, T.tiny + 0.45, T.noReceipts + 0.15, 0.3);
  // the thread from the read step down to that core
  const down = ease(T.tiny - 0.05, T.tiny + 0.75, t), up = 1 - ease(T.noReceipts + 0.1, T.noReceipts + 0.8, t);
  const paths: PathView[] = down * up > 0.004 ? [{key: 'tinyJob', pts: TINY_THREAD, f: down, opacity: up, w: 0.02, gain: 1.6, tint: VIOLET}] : [];
  return {
    machines: machines(L, {work: (_m, c) => (c === 0 ? Math.max(tiny, job) : 0)}),
    parts: [],
    archive: archive(L),
    pane: {...planPane(L, 0.34, lines, nodes, 1), draw: 1},
    paths,
    sheets: gone < 0.996 ? newFiles(1 - gone) : [],
  };
}

// ---- the notebook and the words
function stillCells(t: number, T: StillTimes): NotebookCell[] {
  const gone = cleared(T, t), said = [T.c1, T.c2, T.c3, T.last], next = [T.c2, T.c3, T.last, T.python + 0.5];
  return CODE.map((code, k): NotebookCell => {
    const reading = span(t, said[k] - 0.1, next[k] - 0.25);                          // read one cell at a time
    if (k === 3) return {code, show: 1, type: 1, kind: 'work', done: 1 - gone, out: secs(TIMES[3]), outLit: 1 - gone, focus: Math.max(1 - gone, reading)};
    const r = runAt(T, k);
    const each = span(t, eachAt(T, k) - 0.05, T.name - 0.2, 0.3);
    const mine = k === 2 ? span(t, T.name - 0.1, T.readMore - 0.2) : k === 0 ? span(t, T.readMore - 0.1, T.noReceipts + 0.9) : 0;
    const clean = k === 2 ? span(t, T.clean - 0.1, T.readMore - 0.2) : 0;
    return {code, show: 1, type: 1, kind: 'plan', run: flash(t, r, 0.06, 0.1, 0.45), done: Math.max(1 - gone, ease(r + 0.08, r + 0.3, t)), out: secs(TIMES[k]),
      focus: Math.max(reading, each, mine), ...(clean > 0.004 ? {marks: [{text: 'clean', tint: VIOLET, on: clean}]} : {})};
  });
}

/** The four columns' names, as the read learns them from a file (invented example data: the archive's own columns). */
const NAMES = ['id', 'store', 'amount', 'note'];
export function stillState(t: number, S: Spark01Times): ModelState {
  const T = S.still, spark = stillSpark(t, S);
  // the notebook steps back while the camera looks at the table, and comes forward for "Each of the three cells"
  const level = 1 - 0.55 * ease(T.runLine, T.look - 0.1, t) * (1 - ease(T.each - 0.35, T.each + 0.35, t));
  const steps: TextView[] = STEPS.map((name, k) => ({key: `stepText${k}`, at: paneAt(L, STEP_U + 0.2, STEP_V[k], 0.03), style: 'count', align: 'left', text: name,
    tint: '#e9e2ff', opacity: spark.pane!.nodes[k].show}));
  const learnt = (i: number) => ease(T.columns - 0.05 + 0.22 * i, T.columns + 0.3 + 0.22 * i, t);
  const names = NAMES.filter((_, i) => learnt(i) > 0.004).join(', ');
  const texts: TextView[] = [
    notebookText(stillCells(t, T), level),
    ...yearTexts(),
    ...steps,
    {key: 'why', at: [0, 0, 0], screen: [112, 880], style: 'quote', align: 'left', text: 'Why?', opacity: 1 - ease(T.natural - 0.05, T.natural + 0.55, t)},
    // "It holds a plan": the name, left of the bracket that holds the three steps
    {key: 'cleanText', at: paneAt(L, STEP_U - 0.7, (STEP_V[0] + STEP_V[2]) / 2, 0.03), style: 'count', text: 'clean', tint: '#e9e2ff',
      opacity: ease(T.aPlan - 0.05, T.aPlan + 0.45, t) * (1 - ease(T.readMore - 0.2, T.readMore + 0.4, t))},
    // "to learn the columns from a file": their names come beside the read, one by one; they go before the scene ends
    {key: 'columnsText', at: paneAt(L, STEP_U + 0.78, STEP_V[0], 0.03), style: 'count', align: 'left', text: names, tint: '#e9e2ff', world: 0.45,
      opacity: (names ? 0.9 : 0) * (1 - ease(T.end - 1.3, T.end - 0.45, t))},
  ];
  return sparkModel(spark, texts.filter((x) => x.opacity > 0.004 || x.key === 'notebook'));
}
