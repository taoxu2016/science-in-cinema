import {boomCamera, cueTime, ease, lerp, type CamPose, type Word} from '../../story/kit';
import {AMBER, type BeamView, type ModelState, type NotebookCell, type TextView, type V3} from '../../story/model';
import {CYAN, MAGENTA, MONEY, PART, STEEL, VIOLET, between, machines, packBlock, packMark, packOutline, paneAt, planPane, slotAt,
  type FieldBlock, type FieldItem, type FieldView, type PaneLine, type PaneNode, type PartLook, type PartView, type PathView, type SheetView, type View} from '../../story/spark/model';
import {CUT_HALF, REACH, SOURCE_V, fileAt} from '../spark02/stage';
import {NEUTRAL, along, arc, task} from '../spark02/stages';
import {AQE_AIM, L, MiB, NEAR_VIEW, OFF_MAP_AT, OFF_REDUCE, OFF_REDUCE_AT, ON_MAP_AT, ON_REDUCE_AT, SHUFFLE_BYTES, SHUFFLE_PARTITIONS,
  TOTALS_CELL, TOTALS_WRITE_OFF, TOTALS_WRITE_ON, paneWord, secs, sparkModel, viewAt} from './stage';
import {filesState} from './files';
import type {Spark03Times} from './times';

// Scene 6, Merge: too many pieces out of a shuffle, and adaptive query execution (AQE) folding them into one. It starts on
// Files' last picture (the copy's 250 pieces counted, its folders in front).
//   "Too many pieces can also come out of a shuffle."               the pieces and the folders go; 2025's count and the copy's
//                                                                   cells give way; the camera lifts a little, so the front of
//                                                                   the table is in view
//   "Total 2025 by store."                                          the totals cell, typed; its plan on the pane: read, sum,
//                                                                   exchange, sum
//   "Each store's partial totals must meet in one place,"           the write cell; the plan's write; four tasks go down to the
//                                                                   cores and add up their receipts, store by store
//   "so they cross an exchange,"                                    their piles turn amber (written to the shuffle); the cut
//   "into Spark's default of two hundred shuffle partitions."       two hundred dashed partitions in front of the executors;
//                                                                   amber crosses into them: "200 shuffle partitions"
//   "Turn adaptive query execution off,"                            the setting, as a pill on the pane: false
//   "and that is two hundred tasks, each adding up about ten stores,"   the partitions' tasks run on the four cores, as the run
//                                                                   launched them: "200 tasks"
//   "and two hundred files of about ten rows each."                 each leaves a file, as big as the rows it wrote: "200 files"
//   "Leave it on, as it is by default,"                             the pill: true; the files go; the write again, in a cell of
//                                                                   its own; its four tasks run, and the partitions fill
//   "and it checks what the first stage wrote before it plans the rest."   a magenta light passes over the partitions; the
//                                                                   plan above the cut lights
//   "Like the read, it shares the bytes the shuffle wrote among the cores,"   on the pane, the shuffle's bytes as a bar, cut in
//                                                                   four by dashed marks over four cores
//   "but it never aims below a megabyte a partition."              a dashed outline of 1 MB round the bar: "1 MB"
//   "All two hundred partitions together hold about a hundred and seventy kilobytes, so they become one:"   "about 170 KB";
//                                                                   the two hundred fold into one partition, as full of its 1 MB
//                                                                   as its bytes make it
//   "one task, and one file."                                       it goes to its core as one task and runs; one file
//   "The same totals were written more than ten times faster."      the two writes' times light
// The runs are ui.json's totalsAqeOff and totalsAqeOn; the aim is Spark 4.3's (stage.ts, AQE_AIM: the shuffle's bytes shared
// among the four cores, never below spark.sql.adaptive.coalescePartitions.minPartitionSize, 1 MB). Each partition holds as many
// partial totals as its task read, and each file as many rows as its task wrote (both the run's).

export type MergeTimes = Record<'start' | 'other' | 'total' | 'storeW' | 'each' | 'meet' | 'cross' | 'exchangeW' | 'into' | 'shuffleP' | 'turnOff' | 'offW'
  | 'tasksW' | 'tenStores' | 'filesW' | 'rows' | 'leaveOn' | 'onW' | 'checks' | 'wrote' | 'plansRest' | 'likeRead' | 'bytesW' | 'amongCores' | 'never'
  | 'megabyte' | 'all200' | 'kilobytes' | 'becomeOne' | 'oneTask' | 'oneFile' | 'same' | 'tenTimes' | 'end', number>;
export function mergeTimes(words: Word[], start: number, end: number): MergeTimes {
  const c = (phrase: string, which = 0) => cueTime(words, phrase, start, which);
  return {start, other: c('Too many pieces can also come'), total: c('Total 2025 by store'), storeW: c('Total 2025 by store', 3),
    each: c("Each store's partial totals"), meet: c('must meet in one place', 1), cross: c('so they cross an exchange'), exchangeW: c('so they cross an exchange', 4),
    into: c("into Spark's default of two"), shuffleP: c('hundred shuffle partitions', 1), turnOff: c('Turn adaptive query execution off'),
    offW: c('Turn adaptive query execution off', 4), tasksW: c('that is two hundred tasks', 4), tenStores: c('each adding up about ten stores'),
    filesW: c('and two hundred files of about', 3), rows: c('about ten rows each', 2), leaveOn: c('Leave it on as it is'), onW: c('Leave it on as it is', 2),
    checks: c('and it checks what the first stage', 2), wrote: c('what the first stage wrote', 4), plansRest: c('before it plans the rest'),
    likeRead: c('Like the read it shares'), bytesW: c('shares the bytes the shuffle wrote', 2), amongCores: c('wrote among the cores', 1),
    never: c('but it never aims below'), megabyte: c('below a megabyte a partition', 2), all200: c('All two hundred partitions together'),
    kilobytes: c('a hundred and seventy kilobytes', 4), becomeOne: c('so they become one'), oneTask: c('one task and one file'), oneFile: c('one task and one file', 4),
    same: c('The same totals were written'), tenTimes: c('more than ten times faster', 2), end};
}

const span = (t: number, a: number, b: number, len = 0.35) => ease(a, a + len, t) * (1 - ease(b, b + len, t));
const flash = (t: number, a: number, up = 0.12, hold = 0.4, down = 0.55) => ease(a, a + up, t) * (1 - ease(a + up + hold, a + up + hold + down, t));
const fade = <X extends {opacity?: number}>(x: X, k: number): X => (k < 0.999 ? {...x, opacity: (x.opacity ?? 1) * k} : x);
const slot = (mc: [number, number]): V3 => slotAt(L, mc[0], mc[1]);
const PLAN_TINT = '#e9e2ff', COST_TINT = '#ffe0b8';
const FLY = 0.6;

// ---- the camera: a little higher than NEAR_VIEW, so the front of the table, where the partitions lie, is in view
export const MERGE_VIEW: View = {target: [-2.1, 0.9, -0.4], az: 8, el: 22, dist: 15.0};
export function mergeCamera(t: number, S: Spark03Times): CamPose {
  const T = S.merge, v = (time: number, view: View) => viewAt(T.start, time, view);
  return boomCamera([{t: T.start, ...NEAR_VIEW}, v(T.other + 0.4, NEAR_VIEW), v(T.other + 2.9, MERGE_VIEW), v(T.end, MERGE_VIEW)], t);
}

// ---- when things happen: the write twice, AQE off and then on. Each run's four tasks: their boxes appear on the pane, fly
// down, add up their receipts, turn amber (written to the shuffle), and the partitions fill from them.
type Run = {cell: number; boxes: number; fly: number; amber: number; fill: number; at: [number, number][]; key: string};
const runs = (T: MergeTimes): {off: Run; on: Run} => ({
  off: {cell: T.each - 0.05, boxes: T.each + 0.6, fly: T.meet, amber: T.cross + 0.1, fill: T.into + 0.4, at: OFF_MAP_AT, key: 'off'},
  on: {cell: T.leaveOn + 0.1, boxes: T.leaveOn + 0.6, fly: T.leaveOn + 1.0, amber: T.leaveOn + 2.45, fill: T.leaveOn + 2.65, at: ON_MAP_AT, key: 'on'},
});
const mapRun = (r: Run) => ({from: r.fly + FLY, to: r.amber - 0.05});
const CROSS = 1.5;                                                   // how long the partial totals take to cross into the partitions
/** AQE off: the two hundred tasks as the run launched them, laid over "two hundred tasks" to "two hundred files". */
const R0 = (T: MergeTimes) => T.tasksW - 0.35, R1 = (T: MergeTimes) => T.filesW - 0.1;
const at0 = (x: {launch: string}) => Date.parse(x.launch.replace('GMT', 'Z'));
const RED_T0 = Math.min(...OFF_REDUCE.map(at0)), RED_SPAN = Math.max(...OFF_REDUCE.map((x) => at0(x) + x.runMs)) - RED_T0;
const reduceRun = (T: MergeTimes, i: number) => {
  const s = (R1(T) - R0(T)) / RED_SPAN, from = at0(OFF_REDUCE[i]) - RED_T0;
  return {from: R0(T) + from * s, to: R0(T) + (from + OFF_REDUCE[i].runMs) * s};
};
/** AQE on: the check, the fold, and the one task. */
const checkAt = (T: MergeTimes) => T.wrote + 0.1, CHECK = 1.3;
const foldAt = (T: MergeTimes) => T.becomeOne + 0.1, FOLD = 0.85;
const oneFly = (T: MergeTimes) => T.oneTask - 0.05, oneRun = (T: MergeTimes) => ({from: oneFly(T) + FLY, to: T.oneFile + 0.2});

// ---- the plan on the pane: read, sum, exchange, sum, write (Few's place and look)
const CHAIN_U = 1.5, CHAIN_V = [0.4, 0.76, 1.12, 1.48, 1.84], CUT_V = CHAIN_V[2], NAMES = ['read', 'sum', 'exchange', 'sum', 'write'];
const BOX_V = 0.72;                                                  // a map task's box: over its core, below the cut
function mergePlan(t: number, T: MergeTimes): {lines: PaneLine[]; nodes: PaneNode[]; texts: TextView[]} {
  const R = runs(T), f = ease(T.storeW - 0.1, T.storeW + 0.7, t), fw = ease(T.each + 0.2, T.each + 0.8, t);
  if (f < 0.004) return {lines: [], nodes: [], texts: []};
  const maps = Math.max(span(t, mapRun(R.off).from, R.off.amber, 0.3), span(t, mapRun(R.on).from, R.on.amber, 0.3));
  const rest = flash(t, T.plansRest - 0.05, 0.2, 0.9, 0.7);                   // AQE plans the rest: the steps above the cut light
  const reduce = Math.max(span(t, R0(T), R1(T), 0.3), span(t, oneRun(T).from, oneRun(T).to, 0.3));
  const lit = [0.5 * maps, 0.5 * maps, Math.max(flash(t, T.exchangeW - 0.05, 0.15, 0.6, 0.6), 0.8 * rest), Math.max(0.5 * reduce, rest), Math.max(0.5 * reduce, rest)];
  const gain = (k: number) => 1.7 + 0.9 * k, u = CHAIN_U, V = CHAIN_V;
  const shown = (k: number) => (k === 4 ? f * fw : f);
  const lines: PaneLine[] = [
    {key: 'mergeFoot', pts: [[REACH[0], SOURCE_V], [u, V[0] - 0.08]], f, gain: gain(lit[0])},
    {key: 'mergeReach', pts: [[REACH[0], SOURCE_V], [REACH[1], SOURCE_V]], f, w: 0.024, gain: gain(lit[0])},
    ...[0, 1, 2, 3].map((k): PaneLine => ({key: `mergeStem${k}`, pts: [[u, V[k] + 0.08], [u, V[k + 1] - 0.08]], f: k === 3 ? f * fw : f,
      gain: gain(Math.max(lit[k], lit[k + 1])), ...(k >= 2 && rest > 0.01 ? {tint: rest > 0.5 ? MAGENTA : VIOLET} : {})})),
  ];
  const cut = ease(T.exchangeW - 0.1, T.exchangeW + 0.9, t);
  if (cut > 0.004) lines.push({key: 'mergeCut', pts: [[-CUT_HALF, CUT_V], [u - 0.1, CUT_V]], f: cut, tint: NEUTRAL, dash: false, w: 0.02, gain: 1.25 + 0.7 * flash(t, T.exchangeW, 0.15, 0.5, 0.6)});
  const nodes: PaneNode[] = V.map((v, k) => ({key: `mergeStep${k}`, at: [u, v] as [number, number], shape: 'dot' as const, show: shown(k), lit: lit[k],
    ...(k > 2 && rest > 0.01 ? {tint: rest > 0.5 ? MAGENTA : VIOLET} : {})}));
  const texts: TextView[] = NAMES.map((n, k) => ({key: `mergeStep${k}Name`, at: paneAt(L, u + 0.2, V[k], 0.03), style: 'count' as const, align: 'left' as const, text: n,
    tint: k === 2 ? COST_TINT : PLAN_TINT, opacity: shown(k)}));
  return {lines, nodes, texts};
}

// ---- the partitions in front of the executors: 25 across, 8 deep. Each holds its share of the partial totals (amber, as many
// records as its task read); with AQE off its task reads it (cyan) and leaves a file (green, as many rows as it wrote).
const PGRID = {cols: 25, rows: 8, pitch: [0.16, 0.11] as [number, number], z0: 1.75};
const partAt = (i: number): [number, number] => [((i % PGRID.cols) - (PGRID.cols - 1) / 2) * PGRID.pitch[0], PGRID.z0 + (Math.floor(i / PGRID.cols) + 0.5) * PGRID.pitch[1]];
const PSIZE = {w: 0.13, d: 0.085};
type Reduced = {shuffleRead: number; outRecords: number};
const readOf = (i: number) => (OFF_REDUCE[i] as unknown as Reduced).shuffleRead, rowsOf = (i: number) => (OFF_REDUCE[i] as unknown as Reduced).outRecords;
const MOST_READ = Math.max(...OFF_REDUCE.map((_, i) => readOf(i))), MOST_ROWS = Math.max(...OFF_REDUCE.map((_, i) => rowsOf(i)));
/** Where the partial totals land: the middle of the block. */
const MID_Z = PGRID.z0 + PGRID.rows * PGRID.pitch[1] * 0.68;
/** Where the one partition stands, once the two hundred have folded: in front of the block, so that its 1 MB outline stands
 *  clear of the executors' names. */
const ONE_AT: V3 = [0, 0, 3.1];
/** Its task's way to its core: up first, so that it passes between the executors' names, then over to the slot. */
const ONE_PATH: V3[] = (() => {
  const a = ONE_AT, b = slot(ON_REDUCE_AT), c: V3 = [0, 1.6, 2.6];
  return Array.from({length: 33}, (_, i) => { const e = i / 32, u = 1 - e; return [0, 1, 2].map((k) => u * u * a[k] + 2 * u * e * c[k] + e * e * b[k]) as V3; });
})();
/** The one partition: 1 MB tall (AQE's aim), as full as the two hundred's bytes make it. */
export const ONE_BOX = {w: 0.46, d: 0.46, h: 0.5};
/** When partition i takes its amber: the four tasks' partial totals arrive together; the partitions fill in hash order. */
const fillOf = (r: Run, i: number) => r.fill + 0.9 * (((i * 73) % SHUFFLE_PARTITIONS) / SHUFFLE_PARTITIONS);
function partitionField(t: number, T: MergeTimes): FieldView | null {
  const R = runs(T), in1 = ease(T.into - 0.05, T.into + 0.7, t), out1 = ease(T.leaveOn + 0.1, T.leaveOn + 0.9, t);
  const in2 = ease(R.on.fill - 0.5, R.on.fill + 0.2, t), fold = ease(foldAt(T), foldAt(T) + FOLD, t), gone2 = ease(foldAt(T) + FOLD * 0.55, foldAt(T) + FOLD, t);
  const second = t > T.leaveOn + 0.5, k = second ? in2 * (1 - gone2) : in1 * (1 - out1);
  if (k < 0.004) return null;
  const r = second ? R.on : R.off, all = flash(t, T.all200 - 0.05, 0.2, 1.6, 0.6), items: FieldItem[] = [];
  for (let i = 0; i < SHUFFLE_PARTITIONS; i++) {
    const [x0, z0] = partAt(i), show = k * (second ? 1 : ease(T.into - 0.05 + 0.004 * i, T.into + 0.25 + 0.004 * i, t));
    if (show < 0.004) continue;
    const got = ease(fillOf(r, i), fillOf(r, i) + 0.3, t);
    const red = second ? null : reduceRun(T, i), running = red ? span(t, red.from - 0.02, red.to, 0.06) : 0, done = red ? ease(red.to, red.to + 0.15, t) : 0;
    // the magenta check passes over the partitions, left to right, back to front
    const chk = second ? flash(t, checkAt(T) + CHECK * (0.75 * ((i % PGRID.cols) / PGRID.cols) + 0.25 * (Math.floor(i / PGRID.cols) / PGRID.rows)), 0.06, 0.12, 0.35) : 0;
    const x = lerp(x0, ONE_AT[0], fold), z = lerp(z0, ONE_AT[2], fold), sh = 1 - 0.8 * fold;
    const blocks: FieldBlock[] = [];
    if (got > 0.004 && done < 0.999) blocks.push({at: [0, 0], w: (PSIZE.w - 0.03) * sh, d: (PSIZE.d - 0.03) * Math.max(0.25, readOf(i) / MOST_READ) * sh, h: 0.006,
      tint: running > 0.3 ? CYAN : AMBER, gain: got * (1 - done) * (0.85 + 0.9 * running + 0.6 * all)});
    if (done > 0.004) blocks.push({at: [0, 0], w: (PSIZE.w - 0.03) * 0.85, d: (PSIZE.d - 0.03) * Math.max(0.2, rowsOf(i) / MOST_ROWS), h: 0.006, tint: MONEY,
      gain: done * (1.0 + 1.2 * (1 - ease(red!.to + 0.1, red!.to + 0.5, t)))});
    const tint = chk > 0.02 ? MAGENTA : running > 0.3 ? CYAN : done > 0.5 ? STEEL : VIOLET;
    items.push({at: [x, z], w: PSIZE.w * sh, d: PSIZE.d * sh, tint, dash: tint === VIOLET, gain: show * (1.25 + 1.0 * running + 1.6 * chk + 0.5 * all) * (done > 0.5 ? 0.5 : 1), blocks});
  }
  return {key: 'partitions', on: 'table', items, line: 0.006, dash: [0.03, 0.02]};
}

// ---- the aim, on the pane: the shuffle's bytes as a bar, shared among the cores; a 1 MB outline round it
const AIM_U0 = -2.75, AIM_V = 0.62, AIM_SCALE = 2.2 / (AQE_AIM / MiB);       // pane units a MB: the 1 MB outline is 2.2 long
const BAR_LEN = (SHUFFLE_BYTES / MiB) * AIM_SCALE;
function aim(t: number, T: MergeTimes): {lines: PaneLine[]; texts: TextView[]} {
  const bar = ease(T.bytesW - 0.1, T.bytesW + 0.5, t), marks = ease(T.amongCores - 0.05, T.amongCores + 0.5, t), outline = ease(T.never + 0.6, T.never + 1.6, t);
  const lines: PaneLine[] = [], texts: TextView[] = [];
  if (bar < 0.004) return {lines, texts};
  const one = flash(t, T.becomeOne - 0.05, 0.15, 1.0, 0.7), all = flash(t, T.all200 - 0.05, 0.2, 1.6, 0.6);
  lines.push(...packBlock('aimBar', AIM_U0, AIM_V, 0.1, BAR_LEN * bar, 'bytes', {angle: 90, lit: 0.3 + all + one, gap: 0}).map((x) => ({...x, tint: AMBER})));
  // three dashed marks cut it in four, one share for each core; the four cores drawn under it
  const cut = 1 - 0.75 * outline;
  for (let k = 1; k < 4; k++) if (marks > 0.004) lines.push({key: `aimMark${k}`, pts: [[AIM_U0 + (BAR_LEN * k) / 4, AIM_V - 0.09], [AIM_U0 + (BAR_LEN * k) / 4, AIM_V + 0.09]],
    f: marks, tint: VIOLET, dash: true, w: 0.012, on: 0.03, off: 0.02, gain: 1.6, opacity: cut});
  for (let k = 0; k < 4; k++) lines.push(...packMark(`aimCore${k}`, AIM_U0 + (BAR_LEN * (k + 0.5)) / 4, AIM_V - 0.24, {show: marks * cut, size: 0.045, work: 0.6 * flash(t, T.amongCores + 0.08 * k, 0.1, 0.3, 0.4)}));
  if (outline > 0.004) lines.push(packOutline('aimOutline', AIM_U0, AIM_V, 0.22, (AQE_AIM / MiB) * AIM_SCALE, {angle: 90, f: outline, lit: flash(t, T.megabyte - 0.05, 0.15, 0.6, 0.6) + one}));
  texts.push(paneWord('aimMB', AIM_U0 + (AQE_AIM / MiB) * AIM_SCALE + 0.08, AIM_V, '1 MB', ease(T.megabyte - 0.15, T.megabyte + 0.25, t), {align: 'left'}));
  texts.push(paneWord('aimKB', AIM_U0, AIM_V + 0.22, 'about 170 KB', ease(T.kilobytes - 0.2, T.kilobytes + 0.2, t), {align: 'left'}));
  return {lines, texts};
}

// ---- the notebook: 2025's definitions; the totals; the write with AQE off, then on
function mergeCells(t: number, T: MergeTimes, before: NotebookCell[]): NotebookCell[] {
  const R = runs(T), was = 1 - ease(T.other - 0.05, T.other + 0.45, t), away = ease(T.other + 0.1, T.other + 0.7, t);
  const dim = (c: NotebookCell): NotebookCell => ({...c, ...(c.outLit !== undefined ? {outLit: c.outLit * was} : {}), ...(c.focus !== undefined ? {focus: c.focus * was} : {})});
  const cells = before.slice(0, 3).map(dim);
  // 2025's count and the copy's read and count give way
  if (away < 0.999) for (const c of before.slice(3)) cells.push({...dim(c), show: c.show * (1 - away), ...(away > 0.001 ? {grow: 1 - away} : {})});
  const ten = span(t, T.same - 0.1, T.end + 2, 0.35);
  const typing = (from: number, to: number) => { const ty = ease(from, to, t); return {type: ty, ...(ty > 0.004 && ty < 0.999 ? {cursor: 1} : {})}; };
  const grow = (a: number) => { const g = ease(a, a + 0.4, t); return {show: g, ...(g < 0.999 ? {grow: g} : {})}; };
  if (t > T.total - 0.06) cells.push({code: TOTALS_CELL.code, ...grow(T.total - 0.05), ...typing(T.total + 0.15, T.storeW + 0.4), kind: 'plan',
    run: span(t, T.storeW + 0.35, T.storeW + 0.55, 0.1), done: ease(T.storeW + 0.55, T.storeW + 0.8, t), out: secs(TOTALS_CELL.seconds),
    focus: span(t, T.total - 0.05, T.each - 0.2, 0.3)});
  if (t > R.off.cell - 0.01) cells.push({code: TOTALS_WRITE_OFF.code, ...grow(R.off.cell), ...typing(R.off.cell + 0.15, R.off.cell + 1.0), kind: 'work',
    run: span(t, R.off.fly - 0.05, R1(T), 0.2), done: ease(R1(T), R1(T) + 0.3, t), out: secs(TOTALS_WRITE_OFF.seconds),
    focus: span(t, R.off.cell, T.leaveOn - 0.2, 0.3), ...(ten > 0.004 ? {outLit: ten} : {})});
  if (t > R.on.cell - 0.01) cells.push({code: TOTALS_WRITE_ON.code, ...grow(R.on.cell), ...typing(R.on.cell + 0.15, R.on.cell + 1.0), kind: 'work',
    run: span(t, R.on.fly - 0.05, oneRun(T).to, 0.2), done: ease(oneRun(T).to, oneRun(T).to + 0.3, t), out: secs(TOTALS_WRITE_ON.seconds),
    focus: span(t, R.on.cell, T.end + 2, 0.3), ...(ten > 0.004 ? {outLit: ten} : {})});
  return cells;
}

// ---- the whole picture
/** Files' last picture, where Merge starts (computed once for a table of times). */
let memo: {S: Spark03Times; state: ModelState} | null = null;
const filesEnd = (S: Spark03Times) => (memo && memo.S === S ? memo.state : (memo = {S, state: filesState(S.files.end, S)}).state);

export function mergeState(t: number, S: Spark03Times): ModelState {
  const T = S.merge, R = runs(T), before = filesEnd(S), base = before.spark![0];
  const clear = ease(T.other, T.other + 0.9, t);
  const work = [[0, 0], [0, 0]];
  const busy = (mc: [number, number], x: number) => { work[mc[0]][mc[1]] = Math.max(work[mc[0]][mc[1]], x); };
  const parts: PartView[] = [], paths: PathView[] = [], beams: BeamView[] = [], sheets: SheetView[] = [], nodes: PaneNode[] = [];

  // each run's four tasks: boxes on the pane, down to the cores, add up (cyan), written to the shuffle (amber), cross into the
  // partitions (amber arcs), gone
  for (const r of [R.off, R.on]) {
    const boxes = ease(r.boxes - 0.1, r.boxes + 0.3, t) * (1 - ease(r.fly - 0.02, r.fly + 0.1, t));
    r.at.forEach((mc, k) => {
      if (boxes > 0.004) nodes.push({key: `${r.key}Box${k}`, at: [slot(mc)[0], BOX_V], shape: 'box', show: boxes, size: 0.3});
      if (t < r.fly) return;
      const e = ease(r.fly, r.fly + FLY, t), path = arc(paneAt(L, slot(mc)[0], BOX_V, 0.02), slot(mc), 0.6);
      const thread = e * (1 - ease(r.fly + FLY + 0.3, r.fly + FLY + 1.3, t));
      if (thread > 0.004) paths.push({key: `${r.key}Map${k}Thread`, pts: path, f: e, tint: VIOLET, opacity: 0.85 * thread, w: 0.022});
      const run = mapRun(r), fill = ease(run.from, run.to, t), amber = ease(r.amber + 0.05 * k, r.amber + 0.4 + 0.05 * k, t);
      const sent = ease(r.fill + 0.05, r.fill + CROSS, t);
      if (sent < 0.999) {
        const look: PartLook = fill < 0.004 ? PART.planned : amber > 0.004 ? {...between(PART.working, PART.moving, amber), fill: 1 - sent, glow: (1 - amber) * 0.6}
          : {...between(PART.planned, PART.working, Math.min(1, fill * 3)), fill, glow: 1};
        parts.push(task(`${r.key}Map${k}`, e < 0.999 ? along(path, e) : slot(mc), look, e < 0.999 ? lerp(0.42, 1, e) : 1));
      }
      busy(mc, span(t, run.from, run.to - 0.1, 0.15));
      // the partial totals cross into the partitions: an amber arc from the core to the block
      const go = ease(r.fill - 0.1, r.fill + CROSS, t), on = 0.9 * (1 - ease(r.fill + CROSS - 0.3, r.fill + CROSS + 0.5, t));
      if (go > 0.004 && on > 0.004) for (const dx of [-0.55, 0.55]) beams.push({key: `${r.key}Cross${k}${dx < 0 ? 'a' : 'b'}`, from: [slot(mc)[0], L.bench.h + 0.03, slot(mc)[2] + 0.2],
        to: [slot(mc)[0] * 1.3 + dx, 0.03, MID_Z], f: go, opacity: on, lift: 0.45, gain: 1.6, tint: AMBER});
    });
  }
  // AQE off: two hundred tasks on the four cores, as the run placed them
  if (t > R0(T) - 0.1 && t < R1(T) + 0.3) OFF_REDUCE_AT.forEach((mc, i) => { const r = reduceRun(T, i); if (t >= r.from - 0.03 && t <= r.to + 0.03) busy(mc, 0.9); });
  // AQE on: the folded partition (dashed, 1 MB tall, as full as its bytes), then its task, on its core; one file
  const born = ease(foldAt(T) + FOLD * 0.45, foldAt(T) + FOLD, t);
  if (born > 0.004) {
    const e = ease(oneFly(T), oneFly(T) + FLY, t), path = ONE_PATH, run = oneRun(T);
    const fill = ease(run.from, run.to, t), sink = ease(run.to, run.to + 0.4, t);
    if (sink < 0.999) {
      const big = ONE_BOX, sz = e < 0.999 ? e : 1;
      const look: PartLook = t < run.from ? {plan: born, fill: SHUFFLE_BYTES / AQE_AIM, tint: AMBER, glow: 0.4 * flash(t, T.becomeOne, 0.15, 0.6, 0.6)}
        : {...between(PART.planned, PART.working, Math.min(1, fill * 3)), fill: fill * (1 - sink), glow: 1 - sink};
      parts.push({key: 'oneTask', at: e > 0.001 ? along(path, e) : ONE_AT, w: lerp(big.w, L.part.w, sz), d: lerp(big.d, L.part.d, sz), h: lerp(big.h, L.part.h, sz), ...look});
    }
    const thread = e * (1 - ease(oneFly(T) + FLY + 0.3, oneFly(T) + FLY + 1.3, t));
    if (thread > 0.004) paths.push({key: 'oneThread', pts: path, f: e, tint: VIOLET, opacity: 0.85 * thread, w: 0.022});
    busy(ON_REDUCE_AT, span(t, run.from, run.to - 0.1, 0.15));
  }
  const file = ease(oneRun(T).to - 0.05, oneRun(T).to + 0.45, t);
  if (file > 0.004) sheets.push({key: 'oneFile', at: fileAt(ON_REDUCE_AT), w: 0.36, h: 0.46, show: file, stand: 0.22, tint: MONEY,
    glow: 0.5 * Math.max(flash(t, oneRun(T).to, 0.12, 0.3, 0.6), flash(t, T.same - 0.05, 0.15, 0.9, 0.7))});

  // the pane: the 250 pieces leave; the plan, the aim, the pill
  const plan = mergePlan(t, T), aimed = aim(t, T);
  const lines: PaneLine[] = [...(clear < 0.999 ? base.pane!.lines.map((x) => fade(x, 1 - clear)) : []), ...plan.lines, ...aimed.lines];
  const fields: FieldView[] = [];
  if (clear < 0.999) for (const f of base.fields ?? []) fields.push({...f, items: f.items.map((it) => ({...it, gain: it.gain * (1 - clear), ...(it.floor !== undefined ? {floor: it.floor * (1 - clear)} : {}),
    ...(it.blocks ? {blocks: it.blocks.map((b) => ({...b, gain: b.gain * (1 - clear)}))} : {})}))});
  const parted = partitionField(t, T);
  if (parted) fields.push(parted);
  const {fields: _was, ...rest} = base;
  void _was;
  const spark = {
    ...rest,
    machines: machines(L, {work: (m, c) => work[m][c]}),
    parts, paths, sheets,
    pane: planPane(L, base.pane!.lit, lines, [...(clear < 0.999 ? base.pane!.nodes : []), ...plan.nodes, ...nodes]),
    ...(fields.length ? {fields} : {}),
  };

  // the words
  const notebook = before.texts.find((x) => x.key === 'notebook')!;
  const label = (key: string, x: number, z: number, text: string, opacity: number): TextView => ({key, at: [x, 0.02, z], style: 'count', align: 'center', text, tint: '#d7e3ea', opacity});
  const firstGone = 1 - ease(T.leaveOn + 0.1, T.leaveOn + 0.6, t), LZ = PGRID.z0 + PGRID.rows * PGRID.pitch[1] + 0.25;
  const pill = ease(T.offW - 0.15, T.offW + 0.3, t);
  const texts: TextView[] = [
    {...notebook, cells: mergeCells(t, T, notebook.cells!)},
    ...before.texts.filter((x) => x.key.startsWith('yearText') || x.key === 'driverTag' || x.key.startsWith('executorTag')),
    ...before.texts.filter((x) => x.key.startsWith('store') || x.key.startsWith('folders')).map((x) => fade(x, 1 - clear)),
    ...plan.texts, ...aimed.texts,
    label('mergePartsW', -1.3, LZ, '200 shuffle partitions', Math.max(ease(T.shuffleP - 0.2, T.shuffleP + 0.2, t) * firstGone,
      ease(R.on.fill - 0.3, R.on.fill + 0.2, t) * (1 - ease(foldAt(T), foldAt(T) + 0.4, t)))),
    label('mergeTasksW', 0.4, LZ, '200 tasks', ease(T.tasksW - 0.25, T.tasksW + 0.15, t) * (1 - ease(T.filesW - 0.3, T.filesW, t))),
    label('mergeFilesW', 0.4, LZ, '200 files', ease(T.filesW - 0.05, T.filesW + 0.3, t) * firstGone),
    label('mergeRowsW', 1.65, LZ, 'about 10 rows each', ease(T.rows - 0.2, T.rows + 0.2, t) * firstGone),
    {key: 'aqePill', at: paneAt(L, -0.25, 2.06, 0.03), style: 'pill', text: 'spark.sql.adaptive.enabled', sub: t < T.onW ? 'false' : 'true', tint: MAGENTA,
      opacity: pill * (1 - span(t, T.onW - 0.2, T.onW + 0.05, 0.15) * 0.85)},
  ];
  return {...sparkModel(spark, texts.filter((x) => x.opacity > 0.004 || x.key === 'notebook')), beams};
}
