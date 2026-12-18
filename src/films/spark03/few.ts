import {boomCamera, cueTime, ease, lerp, type CamPose, type Word} from '../../story/kit';
import {AMBER, type BeamView, type ModelState, type NotebookCell, type TextView, type V3} from '../../story/model';
import {MONEY, PART, VIOLET, archive, between, machines, paneAt, planPane, yearLabels, type PaneLine, type PaneNode, type PartLook, type PartView,
  type PathView, type SheetView, type SparkState, type View} from '../../story/spark/model';
import {CUT_HALF, REACH, SOURCE_V, fileAt} from '../spark02/stage';
import {CYAN} from '../../story/spark/model';
import {FRAME_Y, NEUTRAL, along, arc, frame, slot, task} from '../spark02/stages';
import {COALESCE_AT, COALESCE_CELL, L, NEAR_VIEW, NOTEBOOK3, PACK_VIEW, PLAIN_AT, REPART_CELL, REPART_MAP_AT, REPART_WRITE_AT, REST_FILES, YEAR0, Y2025,
  drawerFiles, driverTag, executorTags, notebookText, secs, sparkModel, viewAt} from './stage';
import {piecesState} from './pieces';
import type {Spark03Times} from './times';

// Scene 4, Few: too few pieces. It starts on Pieces' last picture (all ten years packed, the cores idle).
//   "So too few pieces is one way to lose: cores with nothing to do."   all ten years' packing leaves the pane; the other
//                                                                     drawers shut; the camera comes back beside the notebook
//   "You can also ask for it."                                        the notebook comes back: this run's cells and their times
//   "To write one file instead of four,"                              the write's cell lights; on "four" the plain write's four
//                                                                     files lie in front of the cores that wrote them
//   "it is tempting to add coalesce one before the write."            the files go; the write's cell gives way to the coalesce
//                                                                     one, typed
//   "Coalesce merges pieces without a shuffle,"                       its plan on the pane, uncut: read, withColumn, coalesce,
//                                                                     write; four boxes over the cores slide together into one
//   "so the merge reaches back to the start of the stage, here the read:"   a light runs down the plan from coalesce to the read
//   "the whole stage becomes one task."                               the one box lights; a frame round one core on the table
//   "One core reads, cleans and writes all four hundred thousand receipts, while three wait."   the task goes down to that
//                                                                     core and runs alone (its cell burns, with no time printed),
//                                                                     and one file lies in front of it
//   "Repartition one shuffles instead."                               the cell gives way to the repartition one; the plan's third
//                                                                     step becomes the exchange, and a cut runs across the pane
//   "Four tasks read and clean,"                                      four boxes below the cut go down to the four cores and run
//   "every row crosses an exchange,"                                  every pile turns amber; three cross on amber arcs to the
//                                                                     core of the last task (the fourth is on it already)
//   "and one more task writes the file."                              a box above the cut goes down to that core; one file
//   "Either way, one task does the writing."                          the file and its core light
//   "And the more work each piece holds, the longer the idle cores wait."   the picture holds
// The writes are the run's (public/spark03/ui.json, writePlain, writeCoalesce1, writeRepartition1), placed as the run placed
// them. No time is shown for coalesce(1) or repartition(1): this machine's four cores share two, so "too few" cannot be
// timed honestly here (the visual design's decision 5).

export type FewTimes = Record<'start' | 'so' | 'nothing' | 'ask' | 'toWrite' | 'four' | 'tempting' | 'coalesce' | 'merges' | 'piecesW' | 'reaches' | 'here'
  | 'readW' | 'whole' | 'oneTask' | 'oneCore' | 'wait3' | 'repart' | 'shuffles' | 'fourTasks' | 'every' | 'exchange' | 'oneMore' | 'writesW' | 'either'
  | 'more' | 'idle' | 'end', number>;
export function fewTimes(words: Word[], start: number, end: number): FewTimes {
  const c = (phrase: string, which = 0) => cueTime(words, phrase, start, which);
  return {start, so: c('So too few pieces'), nothing: c('cores with nothing to do'), ask: c('You can also ask for it'), toWrite: c('To write one file instead'),
    four: c('one file instead of four', 4), tempting: c('it is tempting to add'), coalesce: c('to add coalesce one before', 2),
    merges: c('Coalesce merges pieces without'), piecesW: c('Coalesce merges pieces without', 2), reaches: c('so the merge reaches back'),
    here: c('here the read'), readW: c('here the read', 2), whole: c('the whole stage becomes one task'), oneTask: c('the whole stage becomes one task', 4),
    oneCore: c('One core reads cleans'), wait3: c('while three wait'), repart: c('Repartition one shuffles instead'), shuffles: c('Repartition one shuffles instead', 2),
    fourTasks: c('Four tasks read and clean'), every: c('every row crosses an exchange'), exchange: c('every row crosses an exchange', 4),
    oneMore: c('and one more task writes the file'), writesW: c('and one more task writes the file', 4), either: c('Either way one task'),
    more: c('And the more work each piece'), idle: c('the longer the idle cores wait', 3), end};
}

const span = (t: number, a: number, b: number, len = 0.35) => ease(a, a + len, t) * (1 - ease(b, b + len, t));
const flash = (t: number, a: number, up = 0.12, hold = 0.4, down = 0.55) => ease(a, a + up, t) * (1 - ease(a + up + hold, a + up + hold + down, t));
const fade = <X extends {opacity?: number}>(x: X, k: number): X => (k < 0.999 ? {...x, opacity: (x.opacity ?? 1) * k} : x);

// ---- the write's plan on the pane: read, withColumn, then coalesce or the exchange, then write, at Episode 2's write's place
const CHAIN_U = 1.5, CHAIN_V = [0.46, 0.9, 1.34, 1.78], CUT_V = CHAIN_V[2];
const PLAN_TINT = '#e9e2ff', COST_TINT = '#ffe0b8';
/** Where a task's box stands on the pane: over its core, below the cut (BOX_V 0.72) or above it (1.72), as in Episode 2. */
const BOX = {map: 0.72, add: 1.72};
const boxWorld = (mc: [number, number], v: number): V3 => paneAt(L, slot(mc)[0], v, 0.02);
const CORES: [number, number][] = [[0, 0], [0, 1], [1, 0], [1, 1]];

// ---- when things happen
const planAt = (T: FewTimes) => T.merges - 0.1;
const boxesAt = (T: FewTimes) => T.merges + 0.45;
const mergeAt = (T: FewTimes) => T.piecesW, MERGE = 0.85;
const backAt = (T: FewTimes) => T.reaches + 0.2, BACK = 1.8;                     // the light down the plan
const flyAt = (T: FewTimes) => T.oneCore - 0.05, FLY = 0.6;
const oneRun = (T: FewTimes) => ({from: flyAt(T) + FLY, to: T.wait3 - 0.25});    // the one task: from landing to "while three wait"
const repartAt = (T: FewTimes) => T.repart;
const mapFly = (T: FewTimes) => T.fourTasks + 0.05, mapRun = (T: FewTimes) => ({from: mapFly(T) + FLY, to: T.every - 0.15});
const amberAt = (T: FewTimes) => T.every, crossAt = (T: FewTimes) => T.every + 0.5, CROSS = 1.15;
const addFly = (T: FewTimes) => T.oneMore + 0.1, addRun = (T: FewTimes) => ({from: addFly(T) + 0.5, to: T.writesW + 0.25});

// ---- the camera: Pieces' last view; beside the notebook again before it comes back
export function fewCamera(t: number, S: Spark03Times): CamPose {
  const T = S.few, v = (time: number, view: View) => viewAt(T.start, time, view);
  return boomCamera([{t: T.start, ...PACK_VIEW}, v(T.so + 2.0, PACK_VIEW), v(T.ask - 0.25, NEAR_VIEW), v(T.end, NEAR_VIEW)], t);
}

/** The plan's lines, dots and names: k3 the third step's name (coalesce, then the exchange). */
function fewPlan(t: number, T: FewTimes): {lines: PaneLine[]; nodes: PaneNode[]; texts: TextView[]} {
  const f = ease(planAt(T), planAt(T) + 0.9, t);
  if (f < 0.004) return {lines: [], nodes: [], texts: []};
  const back = ease(backAt(T), backAt(T) + BACK, t) * (1 - ease(T.oneCore - 0.2, T.oneCore + 0.4, t));
  const readLit = Math.max(flash(t, T.readW - 0.05, 0.15, 0.6, 0.6), span(t, T.oneCore + 0.4, oneRun(T).to, 0.3) * 0.5, span(t, mapRun(T).from, mapRun(T).to, 0.3) * 0.5);
  const lit = [readLit, 0, Math.max(flash(t, T.merges - 0.05, 0.15, 0.6, 0.6), flash(t, T.exchange - 0.05, 0.15, 0.6, 0.6)),
    Math.max(span(t, oneRun(T).to - 0.6, T.repart - 0.4, 0.3), span(t, addRun(T).from, T.either + 1.2, 0.3) * 0.7)];
  const gain = (k: number) => 1.7 + 0.9 * k, u = CHAIN_U, V = CHAIN_V;
  const lines: PaneLine[] = [
    {key: 'fewFoot', pts: [[REACH[0], SOURCE_V], [u, V[0] - 0.08]], f, gain: gain(lit[0])},
    {key: 'fewReach', pts: [[REACH[0], SOURCE_V], [REACH[1], SOURCE_V]], f, w: 0.024, gain: gain(lit[0])},
    ...[0, 1, 2].map((k): PaneLine => ({key: `fewStem${k}`, pts: [[u, V[k] + 0.08], [u, V[k + 1] - 0.08]], f, gain: gain(Math.max(lit[k], lit[k + 1]))})),
  ];
  // "the merge reaches back to the start of the stage": a light from the coalesce step down to the read
  if (back > 0.004) lines.push({key: 'reachBack', pts: [[u + 0.07, V[2]], [u + 0.07, V[0]]], f: Math.min(1, back * 1.25), tint: '#f4f0ff', dash: false, w: 0.03,
    gain: 1.4, opacity: 1 - ease(backAt(T) + BACK + 0.6, backAt(T) + BACK + 1.2, t)});
  // the cut: across the pane through the exchange, drawn on "shuffles"
  const cut = ease(T.shuffles - 0.05, T.shuffles + 1.0, t);
  if (cut > 0.004) lines.push({key: 'fewCut', pts: [[-CUT_HALF, CUT_V], [u - 0.1, CUT_V]], f: cut, tint: NEUTRAL, dash: false, w: 0.02, gain: 1.25 + 0.7 * flash(t, T.exchange, 0.15, 0.5, 0.6)});
  const names = ['read', 'withColumn', '', 'write'];
  const nodes: PaneNode[] = V.map((v, k) => ({key: `fewStep${k}`, at: [u, v] as [number, number], shape: 'dot' as const, show: f, lit: lit[k]}));
  const coalesceOn = 1 - ease(repartAt(T) + 0.05, repartAt(T) + 0.45, t), exchangeOn = ease(T.shuffles - 0.1, T.shuffles + 0.35, t);
  const label = (key: string, k: number, text: string, opacity: number, tint = PLAN_TINT): TextView =>
    ({key, at: paneAt(L, u + 0.2, V[k], 0.03), style: 'count', align: 'left', text, tint, opacity});
  const texts: TextView[] = [
    ...names.map((n, k) => (n ? label(`fewStep${k}Name`, k, n, f) : null)).filter((x): x is TextView => x !== null),
    label('fewCoalesce', 2, 'coalesce', f * coalesceOn), label('fewExchange', 2, 'exchange', f * exchangeOn, COST_TINT),
  ];
  return {lines, nodes, texts};
}

function fewSpark(t: number, S: Spark03Times): {spark: SparkState; beams: BeamView[]; planTexts: TextView[]} {
  const T = S.few, base = piecesState(S.pieces.end, S).spark![0];
  const work = [[0, 0], [0, 0]];
  const busy = (mc: [number, number], x: number) => { work[mc[0]][mc[1]] = Math.max(work[mc[0]][mc[1]], x); };
  const parts: PartView[] = [], paths: PathView[] = [], sheets: SheetView[] = [], beams: BeamView[] = [];
  // all ten years' packing leaves the pane
  const packed = 1 - ease(T.so + 0.05, T.so + 0.85, t);
  const plan = fewPlan(t, T);
  const lines: PaneLine[] = [...(packed > 0.004 ? base.pane!.lines.map((x) => fade(x, packed)) : []), ...plan.lines];
  const nodes: PaneNode[] = [...plan.nodes];

  // the plain write's four files, on "instead of four"; they go as the coalesce cell comes
  const plainFiles = ease(T.four - 0.1, T.four + 0.45, t) * (1 - ease(T.tempting + 0.35, T.tempting + 0.9, t));
  if (plainFiles > 0.004) PLAIN_AT.forEach((mc, k) => sheets.push({key: `plainFile${k}`, at: fileAt(mc), w: 0.36, h: 0.46, show: plainFiles, stand: 0.22, tint: MONEY,
    glow: 0.5 * flash(t, T.four + 0.05 * k, 0.12, 0.3, 0.6)}));

  // coalesce: four boxes over the cores slide together into one, over the core its task ran on; it lights as "one task"
  const boxes = ease(boxesAt(T) - 0.1, boxesAt(T) + 0.3, t), merge = ease(mergeAt(T), mergeAt(T) + MERGE, t);
  const oneGone = ease(flyAt(T), flyAt(T) + 0.12, t);
  CORES.forEach((mc, k) => {
    const isOne = mc[0] === COALESCE_AT[0] && mc[1] === COALESCE_AT[1];
    const show = boxes * (isOne ? 1 - oneGone : 1 - ease(mergeAt(T) + MERGE - 0.25, mergeAt(T) + MERGE, t));
    if (show < 0.004) return;
    const u = lerp(slot(mc)[0], slot(COALESCE_AT)[0], merge);
    nodes.push({key: `coalesceBox${k}`, at: [u, BOX.map], shape: 'box', show, size: 0.3, lit: isOne ? 0.7 * flash(t, T.oneTask - 0.1, 0.15, 0.7, 0.6) : 0});
  });
  // the task flies to its core and runs alone, its stage's frame round that one core; one file in front of it
  const frames: PathView[] = [];
  const f1 = ease(T.whole + 0.2, T.whole + 0.8, t) * (1 - ease(repartAt(T) + 0.05, repartAt(T) + 0.55, t));
  const r1 = oneRun(T), running1 = span(t, r1.from, r1.to, 0.15);
  if (f1 > 0.004) frames.push(fade<PathView>({key: 'coalesceFrame', pts: frame([slot(COALESCE_AT)], FRAME_Y, [0.16, 0.33]), f: 1, tint: running1 > 0.5 ? CYAN : t < r1.from ? VIOLET : NEUTRAL,
    dash: t < r1.from, w: 0.018, gain: (t < r1.from ? 1.3 : 1.05) + 0.9 * Math.max(flash(t, T.oneTask - 0.1, 0.15, 0.7, 0.6), 0.5 * running1)}, f1));
  const flyTask = (key: string, mc: [number, number], v: number, t0: number, run: {from: number; to: number}, sinkLen = 0.35) => {
    if (t < t0) return;
    const e = ease(t0, t0 + FLY, t), path = arc(boxWorld(mc, v), slot(mc), 0.6);
    const thread = e * (1 - ease(t0 + FLY + 0.3, t0 + FLY + 1.3, t));
    if (thread > 0.004) paths.push({key: `${key}Thread`, pts: path, f: e, tint: VIOLET, opacity: 0.85 * thread, w: 0.022});
    const fill = ease(run.from, run.to, t), sink = ease(run.to, run.to + sinkLen, t);
    if (sink < 0.999) {
      const look: PartLook = fill < 0.004 ? PART.planned : {...between(PART.planned, PART.working, Math.min(1, fill * 3)), fill: fill * (1 - sink), glow: 1 - sink};
      parts.push(task(key, e < 0.999 ? along(path, e) : slot(mc), look, lerp(0.42, 1, e)));
    }
    busy(mc, span(t, run.from, run.to - 0.1, 0.15));
  };
  const coalesceGone = 1 - ease(repartAt(T) + 0.05, repartAt(T) + 0.55, t);
  if (coalesceGone > 0.004) flyTask('coalesceTask', COALESCE_AT, BOX.map, flyAt(T), r1, 0.4);
  const oneFile = ease(r1.to - 0.05, r1.to + 0.45, t) * coalesceGone;
  if (oneFile > 0.004) sheets.push({key: 'coalesceFile', at: fileAt(COALESCE_AT), w: 0.36, h: 0.46, show: oneFile, stand: 0.22, tint: MONEY, glow: 0.5 * flash(t, r1.to, 0.12, 0.3, 0.6)});

  // repartition: four tasks below the cut run; their piles turn amber (written to the shuffle) and cross to the last task's core
  const mapBoxes = ease(mapFly(T) - 0.45, mapFly(T) - 0.1, t);
  const rm = mapRun(T), running2 = span(t, rm.from, rm.to, 0.15);
  const ADD = REPART_WRITE_AT, isAdd = (mc: [number, number]) => mc[0] === ADD[0] && mc[1] === ADD[1];
  REPART_MAP_AT.forEach((mc, k) => {
    const sent = ease(mapFly(T) - 0.02, mapFly(T) + 0.1, t);
    if (mapBoxes * (1 - sent) > 0.004) nodes.push({key: `repartBox${k}`, at: [slot(mc)[0], BOX.map], shape: 'box', show: mapBoxes * (1 - sent), size: 0.3});
    if (t < mapFly(T)) return;
    const e = ease(mapFly(T), mapFly(T) + FLY, t), path = arc(boxWorld(mc, BOX.map), slot(mc), 0.6);
    const thread = e * (1 - ease(mapFly(T) + FLY + 0.3, mapFly(T) + FLY + 1.3, t));
    if (thread > 0.004) paths.push({key: `repartMap${k}Thread`, pts: path, f: e, tint: VIOLET, opacity: 0.85 * thread, w: 0.022});
    const fill = ease(rm.from, rm.to, t), amber = ease(amberAt(T) + 0.05 * k, amberAt(T) + 0.4 + 0.05 * k, t);
    const go = isAdd(mc) ? 0 : ease(crossAt(T) + 0.08 * k, crossAt(T) + CROSS + 0.08 * k, t);
    const ar = addRun(T), eaten = ease(ar.from + 0.05 * k, ar.from + 0.45 + 0.05 * k, t);
    if (eaten < 0.999) {
      const look: PartLook = fill < 0.004 ? PART.planned : amber > 0.004 ? {...between(PART.working, PART.moving, amber), fill: 1 - eaten, glow: (1 - amber) * 0.6}
        : {...between(PART.planned, PART.working, Math.min(1, fill * 3)), fill, glow: 1};
      const at = go > 0.001 ? along(arc(slot(mc), slot(ADD), 0.5), go) : e < 0.999 ? along(path, e) : slot(mc);
      parts.push(task(`repartMap${k}`, at, look, e < 0.999 ? lerp(0.42, 1, e) : 1 - 0.25 * go));
    }
    busy(mc, span(t, rm.from, rm.to - 0.1, 0.15));
    const beamOn = 0.9 * (1 - ease(crossAt(T) + CROSS + 0.4, crossAt(T) + CROSS + 1.4, t));
    if (!isAdd(mc) && go > 0.004 && beamOn > 0.004) beams.push({key: `repartCross${k}`, from: [slot(mc)[0], L.bench.h + 0.03, slot(mc)[2]], to: [slot(ADD)[0], L.bench.h + 0.03, slot(ADD)[2]],
      f: go, opacity: beamOn, lift: 0.42, gain: 1.7, tint: AMBER});
  });
  // the frames: the first stage's round the four (cyan while they run), the second's round the last task's core
  const repartOn = ease(repartAt(T) + 0.6, repartAt(T) + 1.2, t);
  if (repartOn > 0.004) {
    frames.push(fade<PathView>({key: 'repartFrame1', pts: frame(CORES.map((mc) => slot(mc)), FRAME_Y), f: 1, tint: running2 > 0.5 ? CYAN : t < rm.from ? VIOLET : NEUTRAL,
      dash: t < rm.from, w: 0.018, gain: (t < rm.from ? 1.3 : 1.05) + 0.9 * Math.max(0.5 * running2, flash(t, T.fourTasks - 0.05, 0.15, 0.6, 0.6))}, repartOn));
    const ar = addRun(T), running3 = span(t, ar.from, ar.to, 0.15), waiting = t < ar.from;
    frames.push(fade<PathView>({key: 'repartFrame2', pts: frame([slot(ADD)], FRAME_Y + 0.03, [0.16, 0.33]), f: 1, tint: running3 > 0.5 ? CYAN : waiting ? VIOLET : NEUTRAL,
      dash: waiting, w: 0.018, gain: (waiting ? 1.3 : 1.05) + 0.9 * Math.max(0.5 * running3, flash(t, T.either - 0.05, 0.15, 0.8, 0.6))}, repartOn));
  }
  // the last task: its box above the cut, down to its core; it writes the one file
  const addBox = ease(T.oneMore - 0.2, T.oneMore + 0.1, t) * (1 - ease(addFly(T) - 0.02, addFly(T) + 0.1, t));
  if (addBox > 0.004) nodes.push({key: 'repartAddBox', at: [slot(ADD)[0], BOX.add], shape: 'box', show: addBox, size: 0.3});
  flyTask('repartAdd', ADD, BOX.add, addFly(T), addRun(T), 0.4);
  const lastFile = ease(addRun(T).to - 0.05, addRun(T).to + 0.45, t);
  if (lastFile > 0.004) sheets.push({key: 'repartFile', at: fileAt(ADD), w: 0.36, h: 0.46, show: lastFile, stand: 0.22, tint: MONEY,
    glow: 0.5 * Math.max(flash(t, addRun(T).to, 0.12, 0.3, 0.6), flash(t, T.either - 0.05, 0.15, 0.9, 0.7))});
  busy(ADD, 0.6 * flash(t, T.either - 0.05, 0.15, 0.9, 0.7));

  // the drawers: the other nine shut; 2025's stays open, its files as Pieces left them
  const shut = ease(T.so + 0.25, T.so + 1.15, t);
  const opened = (i: number) => (i === Y2025 ? 1 : 1 - shut);
  return {
    spark: {
      ...base,
      machines: machines(L, {work: (m, c) => work[m][c]}),
      parts,
      archive: archive(L, {pull: (i) => L.drawer.pull * opened(i), dim: (i) => (i === Y2025 ? 0 : 0.55 * (1 - opened(i))), rest: (i) => (opened(i) > 0.004 ? REST_FILES : 0),
        files: (i) => (opened(i) > 0.004 ? drawerFiles(8, (s) => base.archive[i].files?.lit?.[s] ?? 0.3, opened(i)) : undefined)}),
      pane: planPane(L, base.pane!.lit, lines, nodes),
      paths: [...paths, ...frames],
      sheets,
    },
    beams, planTexts: plan.texts,
  };
}

/** The notebook: this run's cells; the write gives way to coalesce(1), then to repartition(1), each typed; neither prints a time. */
function fewCells(t: number, T: FewTimes): NotebookCell[] {
  const cell = (k: number): NotebookCell => ({code: NOTEBOOK3[k].code, show: 1, type: 1, kind: k < 3 ? 'plan' : 'work', done: 1, out: secs(NOTEBOOK3[k].seconds)});
  const writeOn = span(t, T.toWrite - 0.1, T.tempting + 0.2, 0.3);
  const toCoalesce = ease(T.tempting + 0.2, T.tempting + 0.7, t), typed1 = ease(T.tempting + 0.45, T.coalesce + 0.75, t);
  const toRepart = ease(repartAt(T) + 0.05, repartAt(T) + 0.55, t), typed2 = ease(repartAt(T) + 0.3, T.shuffles + 0.6, t);
  const r1 = oneRun(T), r2 = {from: mapRun(T).from, to: addRun(T).to};
  const cells: NotebookCell[] = [cell(0), cell(1), cell(2), cell(3)];
  if (toCoalesce < 0.999) cells.push({...cell(4), focus: writeOn, ...(toCoalesce > 0.001 ? {grow: 1 - toCoalesce, show: 1 - toCoalesce} : {})});
  const mark = (text: string, tint: string, on: number) => (on > 0.004 ? {marks: [{text, tint, on}]} : {});
  if (toCoalesce > 0.001 && toRepart < 0.999) cells.push({code: COALESCE_CELL.code, show: toCoalesce * (1 - toRepart), type: typed1, kind: 'work',
    ...(typed1 > 0.004 && typed1 < 0.999 ? {cursor: 1} : {}), ...(toCoalesce < 0.999 ? {grow: toCoalesce} : toRepart > 0.001 ? {grow: 1 - toRepart} : {}),
    run: span(t, r1.from - 0.05, r1.to, 0.2), done: ease(r1.to, r1.to + 0.3, t), focus: span(t, T.merges - 0.1, r1.to + 0.4, 0.3),
    ...mark('coalesce', PLAN_TINT, span(t, T.merges - 0.1, T.piecesW + 1.2, 0.3))});
  if (toRepart > 0.001) cells.push({code: REPART_CELL.code, show: toRepart, type: typed2, kind: 'work', ...(typed2 > 0.004 && typed2 < 0.999 ? {cursor: 1} : {}),
    ...(toRepart < 0.999 ? {grow: toRepart} : {}), run: span(t, r2.from - 0.05, r2.to, 0.2), done: ease(r2.to, r2.to + 0.3, t),
    focus: span(t, repartAt(T) + 0.3, T.either + 1.4, 0.3), ...mark('repartition', COST_TINT, span(t, repartAt(T) + 0.3, T.shuffles + 1.4, 0.3))});
  return cells;
}

export function fewState(t: number, S: Spark03Times): ModelState {
  const T = S.few, {spark, beams, planTexts} = fewSpark(t, S);
  const base = piecesState(S.pieces.end, S).texts;
  const packed = 1 - ease(T.so + 0.05, T.so + 0.85, t);
  const level = ease(T.ask - 0.05, T.ask + 0.75, t);
  const texts: TextView[] = [
    notebookText(fewCells(t, T), level),
    ...yearLabels(L, YEAR0, {pull: (i) => spark.archive[i].pull, opacity: (i) => 1 - 0.6 * spark.archive[i].dim}),
    driverTag(1), ...executorTags(1),
    ...base.filter((x) => x.key === 'ceilMB').map((x) => fade(x, packed)),
    ...planTexts,
  ];
  return {...sparkModel(spark, texts.filter((x) => x.opacity > 0.004 || x.key === 'notebook')), beams};
}
