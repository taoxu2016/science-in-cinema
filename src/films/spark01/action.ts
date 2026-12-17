import {boomCamera, cueTime, ease, lerp, type CamKey, type CamPose, type Word} from '../../story/kit';
import type {ModelState, NotebookCell, TextView, V3} from '../../story/model';
import {PART, STEEL, archive, between, columnSpans, drawerAt, machines, paneAt, partition, planPane, slotAt, yearLabels,
  type PaneLine, type PaneNode, type PathView, type SparkState, type View} from '../../story/spark/model';
import {CODE, COLUMNS, L, PLAN_V, REACH, SOURCE_HALF, SOURCE_V, STEPS, STEP_U, STEP_V, TIMES, Y2025, YEAR0, fileAt, newFiles, notebookText, planLabels,
  planOnPane, secs, sparkModel} from './stage';
import {WIDE_VIEW} from './cells';
import {PLAN_VIEW, stillCamera} from './still';
import type {Spark01Times} from './times';

// Scene 3, Action: transformations and actions; the write runs the plan, slowly. It starts on Still's last picture.
//   "Spark sorts what you write into two kinds."                      the four cells light: what you wrote
//   "A filter, a new column, a join: these are transformations."      cells 2 and 3 light; each is marked "transformation"
//   "They describe the data you want, and Spark only writes them down."   their steps light on the plan
//   "Transformations are lazy."                                       "lazy" beside the plan
//   "A write, a count, a show: these are actions."                    the fourth cell is marked "action"
//   "When the write arrives, Spark reads the whole plan, top to bottom, before anything moves."   the fourth cell runs (its
//                                                                     edge burns cyan until it is done); "write" goes on top of
//                                                                     the plan; a light runs down it; nothing on the table moves
//   "You wrote: read the receipts, then keep 2025."                   the read lights with its cell, then the filter with its
//   "Spark moves that filter down into the read itself,"              the filter sinks into the read; the steps above follow
//   "so the plan opens one drawer of ten."                            the read's reach narrows to 2025's drawer, which opens;
//                                                                     the other nine dim
//   "The write needs every field, so it lifts all four columns ... id, store, amount, and the note."   close on the drawer:
//                                                                     the four columns lift; each is named as it is said
//   "The notes alone are nearly nine tenths of the bytes."            the note's name lights (its width is its share)
//   "That year is read in four pieces, called partitions, one for each core."   back to the whole model: four dashed
//                                                                     outlines in the four slots, "partitions"; the cores in turn
//   "Each core reads its notes, pulls out the references, and writes its part of the new files."   the piles fill cyan,
//                                                                     glow, cross in amber and land as four files
//   "So the last cell was not slow because writing is slow ..."       the fourth cell's time, 0.82 s; it is the cell that worked
//   "It did the work of all four."                                    the four cells and the plan light together
// It ends on the write's plan as Again and Proof draw it (stage.ts: planOnPane), four files, the camera on the whole model.

export type ActionTimes = Record<'start' | 'sorts' | 'what' | 'kinds' | 'filterWord' | 'newColumn' | 'transformations' | 'describe' | 'writesDown'
  | 'lazy' | 'writeCountShow' | 'actions' | 'answer' | 'arrives' | 'reads' | 'bottom' | 'before' | 'readReceipts' | 'keep' | 'moves' | 'itself'
  | 'opens' | 'oneDrawer' | 'ofTen' | 'needs' | 'lifts' | 'id' | 'store' | 'amount' | 'note' | 'notes' | 'nineTenths' | 'year' | 'fourPieces'
  | 'partitions' | 'eachCore' | 'coreReads' | 'itsNotes' | 'pulls' | 'writesPart' | 'newFiles' | 'soLast' | 'firstCell' | 'all' | 'end', number>;
export function actionTimes(words: Word[], start: number, end: number): ActionTimes {
  const c = (phrase: string, which = 0) => cueTime(words, phrase, start, which);
  return {
    start, sorts: c('Spark sorts what you write'), what: c('Spark sorts what you write', 2), kinds: c('into two kinds', 2), filterWord: c('A filter a new column', 1),
    newColumn: c('a new column a join', 1), transformations: c('these are transformations', 2), describe: c('They describe the data'),
    writesDown: c('Spark only writes them down', 2), lazy: c('Transformations are lazy', 2), writeCountShow: c('A write a count a show'),
    actions: c('these are actions', 2), answer: c('An action needs an answer'), arrives: c('When the write arrives'), reads: c('Spark reads the whole plan', 1),
    bottom: c('top to bottom', 2), before: c('before anything moves'), readReceipts: c('read the receipts then'), keep: c('then keep 2025', 1),
    moves: c('Spark moves that filter'), itself: c('into the read itself', 3), opens: c('the plan opens one drawer', 2), oneDrawer: c('one drawer of ten'),
    ofTen: c('one drawer of ten', 2), needs: c('The write needs every field'), lifts: c('so it lifts all four columns', 2), id: c('id store amount'),
    store: c('id store amount', 1), amount: c('id store amount', 2), note: c('and the note', 2), notes: c('The notes alone are'),
    nineTenths: c('nearly nine tenths', 1), year: c('That year is read'), fourPieces: c('in four pieces', 1), partitions: c('called partitions', 1),
    eachCore: c('one for each core'), coreReads: c('Each core reads its notes'), itsNotes: c('Each core reads its notes', 4), pulls: c('pulls out the references'),
    writesPart: c('and writes its part'), newFiles: c('of the new files', 3), soLast: c('So the last cell was not slow'), firstCell: c('it was the first cell'),
    all: c('It did the work of all four', 5), end,
  };
}

// ---- when things happen
const span = (t: number, a: number, b: number, len = 0.35) => ease(a, a + len, t) * (1 - ease(b, b + len, t));
const flash = (t: number, a: number, up = 0.08, hold = 0.14, down = 0.35) => ease(a, a + up, t) * (1 - ease(a + up + hold, a + up + hold + down, t));
/** The write's edge burns from "When the write arrives" until its files land; then it is done, and prints its time. */
const landed = (T: ActionTimes) => T.newFiles + 0.35;
/** The plan's lines burn while the cores work (as Cells' did while the write ran). */
const working = (T: ActionTimes, t: number) => span(t, T.coreReads - 0.3, landed(T) - 0.1, 0.4);
/** "It did the work of all four": the four cells and the plan, together. */
const allFour = (T: ActionTimes, t: number) => span(t, T.all - 0.15, T.end - 0.85, 0.35);

// ---- the camera: the plan; close on 2025's drawer for its columns; the whole model for the work
const DRAWER_VIEW2: View = {target: [drawerAt(L, Y2025)[0] - 0.15, 0.62, L.archiveZ + 0.9], az: 4, el: 26, dist: 4.3};   // 2025's drawer from the front, its columns lifted
const view = (T: ActionTimes, t: number, v: View): CamKey => ({t, ...v, az: v.az - 0.22 * (t - T.start)});
export function actionCamera(t: number, S: Spark01Times): CamPose {
  const T = S.action;
  return boomCamera([
    {t: T.start, ...stillCamera(S.still.end, S).key},
    view(T, T.needs - 0.15, PLAN_VIEW), view(T, T.lifts - 0.15, DRAWER_VIEW2), view(T, T.notes + 2.3, DRAWER_VIEW2),
    view(T, T.fourPieces - 0.25, WIDE_VIEW), view(T, T.end, WIDE_VIEW),
  ], t);
}

// ---- the plan: Still's three steps; the write on top; the filter moved into the read; the reach narrowed to 2025
/** From here on the plan wears the names Again and Proof give it (stage.ts: planOnPane('write')): the same picture. */
const switched = (T: ActionTimes, t: number) => t >= T.ofTen + 1.0;
function actionPlan(t: number, T: ActionTimes): {lines: PaneLine[]; nodes: PaneNode[]; labels: TextView[]} {
  const run = working(T, t), all = allFour(T, t);
  const topDown = (k: number) => span(t, T.reads + 0.45 * (3 - k) - 0.05, T.before + 0.55, 0.25);           // a light down the plan
  const written = (k: number) => (k === 1 || k === 2 ? Math.max(span(t, T.writesDown - 0.1, T.lazy - 0.45), span(t, T.lazy - 0.1, T.writeCountShow - 0.4)) : 0);
  const wrote = (k: number) => (k === 0 ? span(t, T.readReceipts - 0.1, T.moves + 0.2) : k === 1 ? span(t, T.keep - 0.1, T.itself + 0.45) : 0);
  const p = ease(T.moves + 0.35, T.itself + 0.25, t);                // the filter sinks into the read; the steps above follow
  const fused = 0.8 * flash(t, T.itself + 0.15, 0.12, 0.2, 0.5);    // the read takes it in
  const lit = (k: number) => Math.max(topDown(k), written(k), wrote(k), run, all, k === 0 ? fused : 0);
  const gain = (k: number) => 1.7 + 0.9 * Math.max(topDown(k), written(k), wrote(k), run, all);
  if (switched(T, t)) {
    const g = 1.7 + 0.9 * Math.max(run, all), plan = planOnPane('write', 1, g);
    return {lines: plan.lines, nodes: plan.nodes.map((n, k) => ({...n, lit: Math.max(run, all, k === 0 ? fused : 0)})), labels: planLabels('write')};
  }
  const n = ease(T.opens - 0.25, T.oneDrawer + 0.45, t), a = lerp(-SOURCE_HALF, REACH[0], n), b = lerp(SOURCE_HALF, REACH[1], n);
  const v = [STEP_V[0], lerp(STEP_V[1], PLAN_V[0], p), lerp(STEP_V[2], PLAN_V[1], p), lerp(STEP_V[3], PLAN_V[2], p)];
  const top = ease(T.arrives + 0.25, T.arrives + 0.8, t);            // "When the write arrives": its step, on top
  const pa = T.moves + 0.35, pb = T.itself + 0.25;
  const filterOn = 1 - ease(pa + 0.6 * (pb - pa), pb, t), filterName = 1 - ease(pa, pa + 0.45 * (pb - pa), t);   // its name goes first
  const foot = Math.max(a, STEP_U);
  const lines: PaneLine[] = [
    ...(a < STEP_U - 0.004 ? [{key: 'sourceL', pts: [[STEP_U, SOURCE_V], [a, SOURCE_V]] as [number, number][], f: 1, w: 0.024, gain: gain(0)}] : []),
    {key: 'sourceR', pts: [[foot, SOURCE_V], [b, SOURCE_V]], f: 1, w: 0.024, gain: gain(0)},
    {key: 'stem0', pts: [[foot, SOURCE_V], [STEP_U, STEP_V[0] - 0.08]], f: 1, gain: gain(0)},
    ...(v[1] - 0.08 > STEP_V[0] + 0.09 ? [{key: 'stem1', pts: [[STEP_U, STEP_V[0] + 0.08], [STEP_U, v[1] - 0.08]] as [number, number][], f: 1, gain: gain(1)}] : []),
    {key: 'stem2', pts: [[STEP_U, v[1] + 0.08], [STEP_U, v[2] - 0.08]], f: 1, gain: gain(2)},
    ...(top > 0.004 ? [{key: 'stem3', pts: [[STEP_U, v[2] + 0.08], [STEP_U, v[3] - 0.08]] as [number, number][], f: top, gain: gain(3)}] : []),
  ];
  const show = [1, filterOn, 1, top], named = [1, filterName, 1, top];
  const nodes: PaneNode[] = STEPS.map((_, k) => ({key: `step${k}`, at: [STEP_U, v[k]] as [number, number], shape: 'dot' as const, show: show[k], lit: lit(k)}));
  const labels: TextView[] = STEPS.map((name, k) => ({key: `stepText${k}`, at: paneAt(L, STEP_U + 0.2, v[k], 0.03), style: 'count' as const, align: 'left' as const,
    text: name, tint: '#e9e2ff', opacity: named[k]}));
  return {lines: lines.filter((l) => l.f > 0.004), nodes: nodes.filter((x) => x.show > 0.004), labels: labels.filter((x) => x.opacity > 0.004)};
}

// ---- the table
/** 2025's columns, where they stand in the open drawer: middle x and width (their measured shares). */
const SPANS = columnSpans(L.drawer.w, L.colw!);
const drawerX = drawerAt(L, Y2025)[0];
const opened = (T: ActionTimes, t: number) => ease(T.oneDrawer - 0.15, T.ofTen + 0.55, t) * (1 - ease(landed(T) + 0.1, T.soLast + 0.9, t));
const lifted = (T: ActionTimes, t: number) => ease(T.lifts - 0.1, T.lifts + 0.7, t) * (1 - ease(landed(T) - 0.1, landed(T) + 0.7, t));
export function actionSpark(t: number, S: Spark01Times): SparkState {
  const T = S.action, plan = actionPlan(t, T), run = working(T, t);
  const pruned = ease(T.oneDrawer + 0.3, T.ofTen + 0.8, t) * (1 - ease(landed(T) + 0.3, T.soLast + 1.1, t));
  // four pieces: dashed outlines in the four slots; they fill as the cores read, glow as they pull out the references,
  // then cross in amber to the front and land as four files (as Cells' blink did, slowly)
  const go = ease(T.writesPart + 0.15, T.writesPart + 1.1, t), land = ease(T.writesPart + 0.85, landed(T), t);
  const parts = t < T.fourPieces || land > 0.999 ? [] : [0, 1, 2, 3].map((c) => {
    const planned = ease(T.fourPieces + 0.05 + 0.12 * c, T.fourPieces + 0.5 + 0.12 * c, t);
    const fill = ease(T.coreReads + 0.1 + 0.1 * c, T.itsNotes + 0.35 + 0.1 * c, t);
    const glow = 0.45 + 0.55 * span(t, T.pulls - 0.1, T.writesPart + 0.1, 0.3);
    const from = slotAt(L, 0, c), to = fileAt(c), lift = Math.sin(Math.PI * go) * 0.35;
    const at: V3 = [lerp(from[0], to[0], go), lerp(from[1], to[1], go) + lift, lerp(from[2], to[2], go)];
    const look = go < 0.02 ? {...between(PART.planned, PART.working, fill), plan: planned * (1 - fill), glow: glow * fill} : between(PART.working, PART.moving, ease(0, 0.35, go));
    return partition(L, 0, c, {...look, fill: (look.fill ?? 0) * (1 - 0.6 * go) * (1 - land)}, go > 0.004 ? at : undefined);
  }).filter((x) => x.plan > 0.004 || x.fill > 0.004);
  const coreIn = (c: number) => flash(t, T.eachCore + 0.15 + 0.22 * c, 0.08, 0.12, 0.3);   // "one for each core": in turn
  const files = newFiles(land).map((f) => ({...f, glow: 0.8 * land * (1 - ease(landed(T) + 0.4, landed(T) + 1.8, t))}));
  // the columns' names: the note's over its column; the three thin ones stacked left of the drawer, a leader to each
  const up = lifted(T, t);
  return {
    machines: machines(L, {work: (_m, c) => Math.max(coreIn(c), span(t, T.coreReads - 0.15, landed(T) - 0.25, 0.3))}),
    parts,
    archive: archive(L, {
      pull: (i) => (i === Y2025 ? L.drawer.pull * opened(T, t) : 0),
      dim: (i) => (i === Y2025 ? 0 : pruned),
      picks: (i) => (i === Y2025 && up > 0.004 ? COLUMNS.map((_, k) => ({i: k, out: up})) : undefined),
    }),
    pane: {...planPane(L, 0.34 + 0.3 * run, plan.lines, plan.nodes, 1), draw: 1},
    paths: leaders(t, T),
    sheets: land > 0.004 ? files : [],
  };
}

// ---- the names of 2025's columns, in the close-up
const TIP_Z = L.archiveZ + L.drawer.pull - 0.06;                    // the near end of a column, its drawer open
const TIP_Y = 0.21 + 0.4 + 0.152;                                   // the top of a lifted column (Parts.tsx: PICK.up)
const NAMED = (T: ActionTimes) => [T.id, T.store, T.amount, T.note];
const named = (T: ActionTimes, t: number, k: number) => ease(NAMED(T)[k] - 0.05, NAMED(T)[k] + 0.35, t) * (1 - ease(T.notes + 2.0, T.year - 0.1, t));
/** The three thin columns' names stand left of the drawer, in the plane of the columns' near ends, one above another:
 *  id lowest, so that no leader crosses another. A leader runs from each name across, then down to its column's top.
 *  Each name is set to the left of its point (its width in pixels, about). */
const LABEL_X = drawerX - 0.43;
const THIN_AT = (k: number): V3 => [LABEL_X, TIP_Y + 0.24 + 0.16 * k, TIP_Z];
const THIN_W = [38, 100, 126];
function leaders(t: number, T: ActionTimes): PathView[] {
  return [0, 1, 2].map((k) => {
    const on = named(T, t, k), at = THIN_AT(k), x = drawerX + SPANS[k].x;
    return {key: `leader${k}`, pts: [at, [x, at[1], TIP_Z], [x, TIP_Y + 0.004, TIP_Z]] as V3[], f: on, w: 0.006, gain: 1.1, tint: STEEL, dash: false};
  }).filter((x) => x.f > 0.004);
}

// ---- the notebook
function actionCells(t: number, T: ActionTimes): NotebookCell[] {
  const what = span(t, T.what - 0.1, T.kinds + 0.4), all = allFour(T, t), gone = 1 - ease(T.end - 1.1, T.end - 0.5, t);
  const lazy = span(t, T.lazy - 0.1, T.writeCountShow - 0.45);
  return CODE.map((code, k): NotebookCell => {
    if (k === 3) {
      const done = ease(landed(T) - 0.05, landed(T) + 0.3, t);
      const mark = ease(T.actions - 0.1, T.actions + 0.35, t) * gone;
      return {code, show: 1, type: 1, kind: 'work', run: 0.85 * span(t, T.arrives - 0.05, landed(T) - 0.05, 0.25), done, out: secs(TIMES[3]),
        outLit: Math.max(flash(t, landed(T), 0.2, 0.6, 0.8), span(t, T.soLast - 0.1, T.all - 0.4)),
        focus: Math.max(what, span(t, T.writeCountShow - 0.1, T.before + 0.6), span(t, T.soLast - 0.1, T.all - 0.4), all),
        ...(mark > 0.004 ? {note: {text: 'action', tint: '#c9f3ff', on: mark}} : {})};
    }
    const said = k === 1 ? span(t, T.filterWord - 0.1, T.writesDown + 0.8) : k === 2 ? span(t, T.newColumn - 0.1, T.writesDown + 0.8) : 0;
    const wrote = k === 0 ? span(t, T.readReceipts - 0.1, T.moves + 0.2) : k === 1 ? span(t, T.keep - 0.1, T.itself + 0.45) : 0;
    const mark = k > 0 ? ease(T.transformations - 0.1 + 0.15 * (k - 1), T.transformations + 0.35 + 0.15 * (k - 1), t) * gone : 0;
    return {code, show: 1, type: 1, kind: 'plan', done: 1, out: secs(TIMES[k]), focus: Math.max(what, said, k > 0 ? lazy : 0, wrote, all),
      ...(mark > 0.004 ? {note: {text: 'transformation', tint: '#e9e2ff', on: mark}} : {})};
  });
}

export function actionState(t: number, S: Spark01Times): ModelState {
  const T = S.action, spark = actionSpark(t, S), plan = actionPlan(t, T);
  // the notebook steps away while the camera is close on the drawer, and comes back for the work
  const level = 1 - ease(T.needs - 0.2, T.lifts - 0.3, t) * (1 - ease(T.year - 0.6, T.fourPieces - 0.4, t));
  const up = lifted(T, t);
  // each name as it is said, bright, then a little quieter; the note's again for "The notes alone"
  const names: TextView[] = COLUMNS.map((name, k) => {
    const said = span(t, NAMED(T)[k] - 0.05, NAMED(T)[k] + 0.9), notes = k === 3 ? span(t, T.notes - 0.1, T.year - 0.6) : 0;
    const at: V3 = k === 3 ? [drawerX + SPANS[3].x + SPANS[3].w / 2 + 0.06, TIP_Y - 0.05, TIP_Z - 0.4] : THIN_AT(k);    // the note's: beside its column
    return {key: `columnName${k}`, at, style: 'count', ...(k === 3 ? {align: 'left' as const} : {dx: -(THIN_W[k] / 2 + 14)}), text: name, tint: '#e9e2ff',
      opacity: named(T, t, k) * up * (0.72 + 0.28 * Math.max(said, notes))};
  });
  const texts: TextView[] = [
    notebookText(actionCells(t, T), level),
    ...yearLabels(L, YEAR0, {pull: (i) => spark.archive[i].pull, opacity: (i) => 1 - 0.6 * spark.archive[i].dim}),   // a pruned year's name dims with it
    ...plan.labels,
    {key: 'lazy', at: paneAt(L, STEP_U - 0.75, (STEP_V[1] + STEP_V[2]) / 2, 0.03), style: 'tag', text: 'lazy', tint: '#e9e2ff',
      opacity: ease(T.lazy - 0.05, T.lazy + 0.45, t) * (1 - ease(T.arrives - 0.3, T.arrives + 0.3, t))},
    ...names,
    {key: 'partitions', at: [0, 0.06, 1.62], style: 'tag', text: 'partitions', tint: '#e9e2ff',
      opacity: ease(T.partitions - 0.05, T.partitions + 0.4, t) * (1 - ease(T.writesPart - 0.4, T.writesPart + 0.2, t))},
  ];
  return sparkModel(spark, texts.filter((x) => x.opacity > 0.004 || x.key === 'notebook'));
}
