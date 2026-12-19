import {boomCamera, cueTime, ease, lerp, mixHex, type CamPose, type Word} from '../../story/kit';
import {CYAN, type ModelState, type NotebookCell, type TextView, type V3} from '../../story/model';
import {AMBER, PART, between, drawerAt, machineAt, machines, paneAt, slotAt, type ArchiveDrawerView, type ChipView, type FieldItem, type FieldView, type PartLook,
  type PartView, type PathView, type SparkState, type View} from '../../story/spark/model';
import {along, arc, task} from '../spark02/stages';
import {notebookText, secs} from '../spark03/stage';
import {COST_TINT, EXEC, L, MAP_AT, NEUTRAL_TINT, REDUCE_AT, paneWord, sparkModel, streamEndTexts, viewAt} from './stage';
import {FILES, SEG, TRAY, TRAY_GLOW, lineFor, traySheet} from './shuffle';
import {PILL_VIEW, pullState} from './pull';
import {trayEdge} from './trays';
import type {Spark04Times} from './times';
import UI from '../../../public/spark04/ui.json';
import COLUMNS from '../../../public/spark04/columns.json';

// Scene 5, Cost: why moving the files is expensive. It starts on Pull's last picture (the one task fetching, two files read from
// its own tray and two over the network; the setting on the pane).
//   "Why is that expensive?"                                        the reads, the bytes on the arcs and the setting go; the task
//                                                                   ends; the camera comes close on executor 1
//   "Follow one row across."                                        a row: a small cyan number in the core where the first file's
//                                                                   map task ran: "row"
//   "It is turned into bytes, compressed and written to disk."      "bytes": it opens into a strip of its 36 bytes (amber);
//                                                                   "compressed": they close into a bar 56% as long; "disk": the bar
//                                                                   goes down into that task's data file in the tray, which glows
//   "Then it is read back, sent across the network if the next task is elsewhere, uncompressed, and turned back into a row."
//                                                                   "read back": it rises out of the file; "network": the camera
//                                                                   draws back and it crosses on an amber arc to core 0 of executor
//                                                                   0, where the second stage's task ran; "uncompressed": it opens
//                                                                   into its 36 bytes again; "row": they close into the small cyan
//                                                                   number. Each step's word stands by the row as it is said:
//                                                                   pale cyan for work in a core, pale amber for disk and network
//   "Our totals send little."                                       back beside the notebook, which returns with the totals' cells
//                                                                   (this run's) once the camera has arrived; the executors' names
//                                                                   come back
//   "The first stage adds up each store before it writes, so four hundred thousand receipts become eight thousand partial totals:"
//                                                                   the four map tasks in their cores, full of 2025's receipts:
//                                                                   "400,000 receipts"; they shrink to thin bars, 2% of a pile:
//                                                                   "8,000 partial totals"
//   "about a hundred and seventy kilobytes."                        the bars turn amber and go down into their data files, which
//                                                                   glow; on the pane, a small amber square: "about 170 KB"
//   "Ask for every receipt to cross instead, with repartition by store,"   the cell `(y2025.repartition("store")` /
//                                                                   `.write.parquet("receipts_by_store"))`, typed; four full piles
//                                                                   in the cores
//   "and the same two hundred segments fill with whole receipts: about thirty-four megabytes."   beside the small square, a square
//                                                                   14.6 times as wide, drawn as its 200 segments (each by its bytes
//                                                                   over the four files); the piles turn amber and go down into the
//                                                                   trays as the segments fill: "about 34 MB"
//   "That is more than two hundred times as much,"                  "more than 200×", in the big square
//   "and more than the thirty megabytes the year takes in its own files."   a faint cyan square, a little smaller: "30 MB", in its
//                                                                   eight files; 2025's drawer opens, its eight files lit
//   "So a shuffle costs what crosses it."                           the two amber squares brighten
//   "Spark already leaves out the columns and rows your query never uses;"   in 2025's drawer, store and amount lift and the other
//                                                                   columns go dark; on "rows" the other nine years dim
//   "what crosses is what the question asks for."                   the small square glows, the totals' cell is lit, and the large
//                                                                   squares dim
// The squares stand on the pane, as Episode 3 drew the shuffle's bytes there (the driver knows each map output's size); their
// areas are the bytes (ui.json crossing and wholeFiles: 169,804 B; 36,056,743 B, 212.3 times; 2025's files 32,003,638 B). The row
// is S-1042's partial total in the first file (no name drawn): its segment's 396 bytes hold 11 rows of 36 bytes and compress to
// 220 (Inside's numbers), so the strip is 36 bytes and the bar 56% of it.

export type CostTimes = Record<'start' | 'why' | 'follow' | 'rowA' | 'bytes' | 'compressed' | 'written' | 'disk' | 'readBack' | 'sent' | 'network'
  | 'uncompressed' | 'turned' | 'rowB' | 'ours' | 'first' | 'adds' | 'fourHundred' | 'become' | 'eight' | 'partial' | 'about' | 'kilobytes'
  | 'ask' | 'cross' | 'repartition' | 'same' | 'segments' | 'fill' | 'whole' | 'about34' | 'moreThan' | 'thirty' | 'year' | 'ownFiles' | 'so'
  | 'crosses' | 'spark' | 'leaves' | 'columns' | 'rows' | 'never' | 'whatCrosses' | 'question' | 'asksFor' | 'end', number>;
export function costTimes(words: Word[], start: number, end: number): CostTimes {
  const c = (phrase: string, which = 0) => cueTime(words, phrase, start, which);
  return {start, why: c('Why is that expensive'), follow: c('Follow one row across'), rowA: c('Follow one row across', 2),
    bytes: c('turned into bytes compressed', 2), compressed: c('into bytes compressed and written', 2), written: c('compressed and written to disk', 2),
    disk: c('written to disk', 2), readBack: c('Then it is read back', 3), sent: c('sent across the network if'), network: c('sent across the network if', 3),
    uncompressed: c('elsewhere uncompressed and turned', 1), turned: c('uncompressed and turned back into a row', 2), rowB: c('turned back into a row', 4),
    ours: c('Our totals send little'), first: c('The first stage adds up'), adds: c('The first stage adds up', 3),
    fourHundred: c('so four hundred thousand receipts', 1), become: c('receipts become eight thousand', 1), eight: c('become eight thousand partial', 1),
    partial: c('eight thousand partial totals', 2), about: c('about a hundred and seventy kilobytes'), kilobytes: c('about a hundred and seventy kilobytes', 5),
    ask: c('Ask for every receipt'), cross: c('every receipt to cross instead', 3), repartition: c('with repartition by store', 1),
    same: c('and the same two hundred segments', 2), segments: c('the same two hundred segments', 4), fill: c('segments fill with whole receipts', 1),
    whole: c('fill with whole receipts', 2), about34: c('about thirty-four megabytes'), moreThan: c('That is more than two hundred times', 2),
    thirty: c('and more than the thirty megabytes', 4), year: c('the year takes in its own files', 1), ownFiles: c('in its own files', 2),
    so: c('So a shuffle costs what crosses it'), crosses: c('costs what crosses it', 2), spark: c('Spark already leaves out'),
    leaves: c('Spark already leaves out', 2), columns: c('out the columns and rows', 2), rows: c('the columns and rows your', 3),
    never: c('query never uses', 1), whatCrosses: c('what crosses is what the question'), question: c('what the question asks for', 2),
    asksFor: c('question asks for', 1), end};
}

const flash = (t: number, a: number, up = 0.12, hold = 0.35, down = 0.55) => ease(a, a + up, t) * (1 - ease(a + up + hold, a + up + hold + down, t));
const span = (t: number, a: number, b: number, inLen = 0.35, outLen = 0.4) => ease(a, a + inLen, t) * (1 - ease(b, b + outLen, t));

// ---- the camera: close on executor 1 for the row's first steps; both executors for its way across; then beside the notebook
/** Close on executor 1's first core and its tray. */
export const ROW_CLOSE: View = {target: [0.6, 0.3, 0.98], az: 4, el: 42, dist: 4.0};
/** Both executors and their trays: the row's way across. */
export const ACROSS_VIEW: View = {target: [0.0, 0.35, 0.95], az: 4, el: 40, dist: 4.8};
/** Beside the notebook: the pane, the archive and the executors (Episode 3's Merge view, a little nearer and lower in the frame). */
export const COST_VIEW: View = {target: [-2.05, 1.32, -0.45], az: 8, el: 22, dist: 14.3};
export function costCamera(t: number, S: Spark04Times): CamPose {
  const T = S.cost, v = (time: number, view: View) => viewAt(T.start, time, view);
  return boomCamera([v(T.start, PILL_VIEW), v(T.why + 0.05, PILL_VIEW), v(T.rowA + 0.15, ROW_CLOSE), v(T.sent - 0.25, ROW_CLOSE), v(T.network + 0.9, ACROSS_VIEW),
    v(T.ours + 0.05, ACROSS_VIEW), v(T.ours + 1.85, COST_VIEW), v(T.end, COST_VIEW)], t);
}

// ---- one row's way: S-1042's partial total in the first file (map task 0, on executor 1), to the second stage's core
const SEG0 = FILES[0].segments[SEG];
/** One row as the shuffle writes it (bytes), and how much its segment shrank when compressed. */
export const ROW_RAW = SEG0.raw / SEG0.stores.length, SQUEEZE = SEG0.bytes / SEG0.raw;
export const BYTE = {pitch: 0.0118, w: 0.0084, d: 0.034};
export const STRIP = ROW_RAW * BYTE.pitch;
const UP = 0.035;                                                     // the row lies just above the bench top
const FROM_C = slotAt(L, MAP_AT[FILES[0].index][0], MAP_AT[FILES[0].index][1]), TO_C = slotAt(L, REDUCE_AT[0], REDUCE_AT[1]);
export const P_FROM: V3 = [FROM_C[0], FROM_C[1] + UP, FROM_C[2]], P_TO: V3 = [TO_C[0], TO_C[1] + UP, TO_C[2]];
export const FILE0 = traySheet(FILES[0].index, 'data').at;
export const IN_FILE: V3 = [FILE0[0], FILE0[1] + 0.03, FILE0[2]], RISEN: V3 = [FILE0[0], FILE0[1] + 0.25, FILE0[2] + 0.02];
export const DOWN = arc(P_FROM, IN_FILE, 0.2), ACROSS = arc(RISEN, P_TO, 0.5);

type RowNow = {at: V3; chip: number; cells: number; spread: number; k: number; bar: number; inFile: number; across: number};
function rowNow(t: number, T: CostTimes): RowNow {
  const gone = 1 - ease(T.ours + 0.1, T.ours + 0.6, t);
  const born = ease(T.rowA - 0.2, T.rowA + 0.2, t), unfold = ease(T.bytes - 0.12, T.bytes + 0.38, t), comp = ease(T.compressed - 0.06, T.compressed + 0.4, t);
  const uncomp = ease(T.uncompressed - 0.06, T.uncompressed + 0.4, t), fold = ease(T.turned + 0.25, T.rowB + 0.12, t);
  const down = ease(T.written - 0.1, T.disk + 0.1, t), sink = ease(T.disk - 0.02, T.disk + 0.2, t), rise = ease(T.readBack - 0.2, T.readBack + 0.35, t);
  const across = ease(T.sent - 0.05, T.network + 1.0, t);
  const at: V3 = across > 0 ? along(ACROSS, across) : rise > 0 ? [lerp(IN_FILE[0], RISEN[0], rise), lerp(IN_FILE[1], RISEN[1], rise), lerp(IN_FILE[2], RISEN[2], rise)]
    : down > 0 ? along(DOWN, down) : P_FROM;
  const inFile = sink * (1 - ease(T.readBack - 0.2, T.readBack + 0.05, t));
  if (t < T.uncompressed - 0.06)
    return {at, chip: born * (1 - unfold) * gone, cells: unfold * (1 - comp) * gone, spread: unfold, k: lerp(1, SQUEEZE, comp), bar: comp * (1 - inFile) * gone, inFile, across};
  return {at, chip: fold * gone, cells: uncomp * (1 - fold) * gone, spread: 1 - fold, k: lerp(SQUEEZE, 1, uncomp), bar: (1 - uncomp) * gone, inFile: 0, across};
}

// ---- the squares on the pane, side by side on one line: the totals' shuffle, every receipt's, and 2025's own files. Areas are bytes.
const WHOLE = UI.wholeFiles as unknown as {outputs: {segmentBytes: number[]; dataBytes: number}[]};
const SEG_BYTES = WHOLE.outputs[0].segmentBytes.map((_, j) => WHOLE.outputs.reduce((a, o) => a + o.segmentBytes[j], 0));
export const TOTALS_BYTES = FILES.reduce((a, f) => a + f.dataBytes, 0), WHOLE_BYTES = SEG_BYTES.reduce((a, b) => a + b, 0), YEAR_BYTES = UI.crossing.year2025Bytes;
if (TOTALS_BYTES !== UI.crossing.totalsBytes || WHOLE_BYTES !== UI.crossing.wholeBytes || WHOLE_BYTES !== WHOLE.outputs.reduce((a, o) => a + o.dataBytes, 0))
  throw new Error('Cost: the shuffles\' bytes on disk and the run\'s figures disagree');
export const SMALL = 0.1, BIG = SMALL * Math.sqrt(WHOLE_BYTES / TOTALS_BYTES), YEAR_SIDE = SMALL * Math.sqrt(YEAR_BYTES / TOTALS_BYTES);
/** Where the squares stand on the pane: their feet on one line (u across from the pane's middle, v up from its foot). */
export const SQUARES = {v0: 0.32, small: -1.0 - SMALL / 2, big: -0.65, year: 1.15};
/** The big square as its 200 segments: ten columns of twenty in order, each column as wide as its bytes, each segment as deep. */
const COLS = 10, PER = SEG_BYTES.length / COLS;
export const CELLS = (() => {
  const out: {u: number; v: number; w: number; d: number; j: number}[] = [];
  let u = SQUARES.big;
  for (let c = 0; c < COLS; c++) {
    const col = SEG_BYTES.slice(c * PER, (c + 1) * PER), sum = col.reduce((a, b) => a + b, 0), w = (BIG * sum) / WHOLE_BYTES;
    let v = SQUARES.v0;
    col.forEach((b, r) => { const d = (BIG * b) / sum; out.push({u: u + w / 2, v: v + d / 2, w, d, j: c * PER + r}); v += d; });
    u += w;
  }
  return out;
})();
/** 2025's own files: eight, drawn equal (they differ by under 1%), as its drawer draws them; and its columns as Parquet stores
 *  them, each file holding every column (demos/spark/ep04_columns.py read their footers: public/spark04/columns.json). Each
 *  column is as wide as its bytes; the totals' query reads store and amount (ui.json leftOut: struct<store, amount>). */
export const YEAR_FILES = COLUMNS.files;
if (COLUMNS.bytes !== YEAR_BYTES) throw new Error('Cost: 2025\'s columns were read from another archive than the run\'s');
const COL_SUM = COLUMNS.columns.reduce((a, c) => a + c.bytes, 0);
const YEAR_COLS = COLUMNS.columns.map((c, k) => {
  const before = COLUMNS.columns.slice(0, k).reduce((a, x) => a + x.bytes, 0);
  return {name: c.name, x0: (before / COL_SUM) * YEAR_SIDE, w: (c.bytes / COL_SUM) * YEAR_SIDE, used: c.name === 'store' || c.name === 'amount'};
});

// ---- the two writes' first stages, in the cores: the totals' (this run's placement) and every receipt's (repartition by store)
type RunTask = {index: number; executor: string; launch: string};
const WHOLE_TASKS = (UI.whole as unknown as {tasks: Record<string, RunTask[]>; stages: {id: number; status: string; shuffleWriteRecords: number}[]});
const WHOLE_MAP_STAGE = WHOLE_TASKS.stages.filter((s) => s.status === 'COMPLETE').reduce((a, s) => (s.shuffleWriteRecords > a.shuffleWriteRecords ? s : a));
/** Where each of the repartition's map tasks ran, [machine, core]: tasks that start together take an executor's cores in index order. */
const WHOLE_AT: [number, number][] = (() => {
  const xs = WHOLE_TASKS.tasks[`${WHOLE_MAP_STAGE.id}.0`].slice().sort((a, b) => Date.parse(a.launch.replace('GMT', 'Z')) - Date.parse(b.launch.replace('GMT', 'Z')) || a.index - b.index);
  const used = EXEC.map(() => 0), out: [number, number][] = [];
  for (const x of xs) { const m = EXEC.indexOf(x.executor); out[x.index] = [m, used[m]++]; }
  return out;
})();
/** How much of a pile is left when its receipts are added up by store: partial totals written over rows read (8,000 of 400,000). */
const TOTALS_STAGE = (UI.totals as unknown as {stages: {status: string; shuffleWriteRecords: number; inputRecords: number}[]}).stages
  .filter((s) => s.status === 'COMPLETE').reduce((a, s) => (s.shuffleWriteRecords > a.shuffleWriteRecords ? s : a));
const THIN = TOTALS_STAGE.shuffleWriteRecords / TOTALS_STAGE.inputRecords;

// ---- the notebook: this run's cells for the totals (the definitions they use, the totals and their write), then every receipt's write
type Ran = {code: string; seconds: number};
const TOTALS_CELLS = (UI.totals.cells as Ran[]).filter((c) => !c.code.startsWith('clean'));
const WHOLE_CELL = (UI.whole.cells as Ran[])[0];
const kindOf = (code: string): 'plan' | 'work' => (code.includes('.write') ? 'work' : 'plan');
function costCells(t: number, T: CostTimes): NotebookCell[] {
  const typing = (from: number, to: number) => { const ty = ease(from, to, t); return {type: ty, ...(ty > 0.004 && ty < 0.999 ? {cursor: 1} : {})}; };
  const grow = (a: number) => { const g = ease(a, a + 0.4, t); return {show: g, ...(g < 0.999 ? {grow: g} : {})}; };
  const totalsLit = span(t, T.ours + 0.3, T.ask - 0.3, 0.35) + span(t, T.question - 0.1, T.end + 2, 0.35);
  const cells: NotebookCell[] = TOTALS_CELLS.map((c) => ({code: c.code, show: 1, type: 1, kind: kindOf(c.code), done: 1, out: secs(c.seconds),
    ...(c.code.startsWith('totals') ? {focus: totalsLit} : {})}));
  if (t > T.ask - 0.06) cells.push({code: WHOLE_CELL.code, ...grow(T.ask - 0.05), ...typing(T.ask + 0.15, T.ask + 1.3), kind: 'work',
    run: span(t, T.repartition - 0.05, T.whole + 0.55, 0.2), done: ease(T.whole + 0.55, T.whole + 0.85, t), out: secs(WHOLE_CELL.seconds),
    focus: span(t, T.ask, T.question - 0.3, 0.3)});
  return cells;
}

/** Pull's last picture, where Cost starts (computed once for a table of times). */
let memo: {S: Spark04Times; state: ModelState} | null = null;
const pullEnd = (S: Spark04Times) => (memo && memo.S === S ? memo.state : (memo = {S, state: pullState(S.pull.end, S)}).state);

export function costState(t: number, S: Spark04Times): ModelState {
  const T = S.cost, before = pullEnd(S), base = before.spark![0], lw = lineFor(costCamera(t, S).key.dist);
  const parts: PartView[] = [], paths: PathView[] = [], chips: ChipView[] = [], fields: FieldView[] = [];
  const work = [[0, 0], [0, 0]];

  // -- Pull's reads go: the arcs and the bytes on them fade (still moving), the setting goes, and the task ends
  const away = ease(T.why - 0.05, T.why + 0.55, t);
  if (away < 0.999) {
    const still = pullState(t, S).spark![0];
    for (const p of still.paths ?? []) paths.push(away > 0 ? {...p, opacity: (p.opacity ?? 1) * (1 - away)} : p);
    for (const c of still.chips ?? []) chips.push(away > 0 ? {...c, show: c.show * (1 - away)} : c);
    for (const p of base.parts) parts.push(away > 0 ? {...p, fill: p.fill * (1 - away), glow: (p.glow ?? 0) * (1 - away)} : p);
    work[REDUCE_AT[0]][REDUCE_AT[1]] = 1 - away;
  }

  // -- the row
  const R = rowNow(t, T);
  if (R.chip > 0.004) chips.push({key: 'rowChip', at: R.at, w: 0.065, d: 0.045, tint: CYAN, show: R.chip, lit: 0.7});
  if (R.bar > 0.004) chips.push({key: 'rowBar', at: R.at, w: STRIP * R.k, d: BYTE.d, tint: AMBER, show: R.bar, lit: 0.9});
  if (R.cells > 0.004) {
    const items: FieldItem[] = [];
    for (let n = 0; n < ROW_RAW; n++) items.push({at: [R.at[0] + (n - (ROW_RAW - 1) / 2) * BYTE.pitch * R.k * R.spread, R.at[2]], w: BYTE.w * lerp(1, 0.9, 1 - R.k),
      d: BYTE.d, gain: 1.7 * R.cells, tint: AMBER, blocks: [{at: [0, 0], w: BYTE.w * 0.55, d: BYTE.d * 0.6, h: 0.002, tint: AMBER, gain: 0.5 * R.cells}]});
    fields.push({key: 'rowBytes', on: 'table', items, line: lw, y: R.at[1]});
  }
  const way = ease(T.sent - 0.05, T.network + 1.0, t), wayGone = ease(T.ours + 0.1, T.ours + 0.7, t);
  if (way > 0.004 && wayGone < 0.999) paths.push({key: 'rowWay', pts: ACROSS, f: way, tint: AMBER, dash: false, w: 0.014, opacity: 1 - wayGone,
    gain: lerp(1.6, 0.9, ease(T.network + 1.0, T.network + 1.6, t))});
  work[MAP_AT[FILES[0].index][0]][MAP_AT[FILES[0].index][1]] += 0.7 * span(t, T.rowA - 0.2, T.written - 0.1, 0.3, 0.4);
  work[REDUCE_AT[0]][REDUCE_AT[1]] += 0.7 * span(t, T.uncompressed - 0.1, T.rowB + 0.6, 0.3, 0.5);

  // -- the totals' first stage: four piles of receipts, added up into thin bars, turned amber and written into their files
  const fileGlow = [0, 0, 0, 0];
  fileGlow[FILES[0].index] += 0.9 * R.inFile;
  MAP_AT.forEach((mc, i) => {
    const born = ease(T.first - 0.05 + 0.06 * i, T.first + 0.3 + 0.06 * i, t), sinkAt = T.about + 0.1 + 0.05 * i, sink = ease(sinkAt, sinkAt + 0.6, t);
    if (born < 0.004 || sink > 0.999) return;
    const full = ease(T.adds - 0.25, T.adds + 0.35, t), shrink = ease(T.become - 0.05, T.partial + 0.25, t), amber = ease(T.about - 0.25, T.about + 0.1, t);
    const fill = full * lerp(1, THIN, shrink);
    const look: PartLook = amber > 0.004 ? {...between(PART.working, PART.moving, amber), fill, glow: 0.5 * (1 - amber)}
      : full < 0.004 ? {...PART.planned, plan: born} : {...between(PART.planned, PART.working, Math.min(1, full * 3)), fill: Math.max(0.004, fill), glow: lerp(1, 0.45, shrink)};
    const slot = slotAt(L, mc[0], mc[1]), to = traySheet(i, 'data').at, at = sink > 0.001 ? along(arc(slot, [to[0], to[1] - 0.05, to[2]], 0.25), sink) : slot;
    parts.push(task(`totalsMap${i}`, at, look, lerp(1, 0.4, sink)));
    work[mc[0]][mc[1]] += span(t, T.adds - 0.3, T.about - 0.2, 0.3, 0.35) * lerp(1, 0.5, shrink);
    fileGlow[i] += 0.9 * flash(t, sinkAt + 0.5, 0.1, 0.35, 0.6);
  });

  // -- every receipt's first stage: four full piles, turned amber and written into the trays, as the big square fills
  const trayLit = [0, 0];
  WHOLE_AT.forEach((mc, i) => {
    const born = ease(T.ask + 0.4 + 0.06 * i, T.ask + 0.75 + 0.06 * i, t), sinkAt = T.fill + 0.1 + 0.05 * i, sink = ease(sinkAt, sinkAt + 0.6, t);
    if (born < 0.004 || sink > 0.999) return;
    const full = ease(T.cross - 0.1, T.cross + 0.5, t), amber = ease(T.fill - 0.25, T.fill + 0.1, t);
    const look: PartLook = amber > 0.004 ? {...between(PART.working, PART.moving, amber), fill: 1, glow: 0.5 * (1 - amber)}
      : full < 0.004 ? {...PART.planned, plan: born} : {...between(PART.planned, PART.working, Math.min(1, full * 3)), fill: full, glow: 1};
    const slot = slotAt(L, mc[0], mc[1]), x = machineAt(L, mc[0])[0], to: V3 = [x + (mc[1] - 0.5) * 0.24, TRAY.floor - 0.02, TRAY.back + TRAY.deep * 0.45];
    const at = sink > 0.001 ? along(arc(slot, to, 0.25), sink) : slot;
    parts.push(task(`wholeMap${i}`, at, look, lerp(1, 0.4, sink)));
    work[mc[0]][mc[1]] += span(t, T.cross - 0.1, T.fill - 0.1, 0.3, 0.35);
    trayLit[mc[0]] = Math.max(trayLit[mc[0]], flash(t, sinkAt + 0.45, 0.1, 0.35, 0.6));
  });
  trayLit.forEach((o, m) => { if (o > 0.004) paths.push(trayEdge(m, o)); });

  // -- the squares on the pane
  const items: FieldItem[] = [];
  const smallOn = ease(T.about + 0.6, T.kilobytes + 0.15, t), bigOn = ease(T.same - 0.1, T.segments + 0.45, t), yearOn = ease(T.thirty - 0.1, T.thirty + 0.5, t);
  const bright = span(t, T.crosses - 0.3, T.whatCrosses - 0.1, 0.4, 0.5), quiet = ease(T.whatCrosses, T.whatCrosses + 0.6, t);
  const smallGlow = ease(T.question - 0.1, T.asksFor + 0.3, t);
  if (smallOn > 0.004) items.push({at: [SQUARES.small + SMALL / 2, SQUARES.v0 + SMALL / 2], w: SMALL, d: SMALL, gain: smallOn * (1.6 + 0.6 * bright + 1.6 * smallGlow), tint: AMBER,
    blocks: [{at: [0, 0], w: SMALL * 0.86, d: SMALL * 0.86, h: 0.002, tint: AMBER, gain: smallOn * (0.8 + 0.3 * bright + 1.2 * smallGlow)}]});
  if (bigOn > 0.004) {
    const dimBig = lerp(1, 0.45, quiet);
    for (const c of CELLS) {
      const drawn = ease(T.same - 0.1 + 0.9 * ((c.u - SQUARES.big) / BIG), T.same + 0.2 + 0.9 * ((c.u - SQUARES.big) / BIG), t);
      const at = T.fill + 0.15 + 0.9 * (c.j / CELLS.length), full = ease(at, at + 0.3, t);
      items.push({at: [c.u, c.v], w: c.w, d: c.d, gain: drawn * (0.42 + 0.25 * bright) * dimBig, tint: AMBER,
        ...(full > 0.004 ? {blocks: [{at: [0, 0], w: Math.max(c.w * 0.82, c.w - 2 * lw), d: Math.max(c.d * 0.82, c.d - 2 * lw), h: 0.002, tint: AMBER,
          gain: full * (0.42 + 0.25 * bright) * dimBig}]} : {})});
    }
    items.push({at: [SQUARES.big + BIG / 2, SQUARES.v0 + BIG / 2], w: BIG, d: BIG, gain: bigOn * (1.5 + 0.6 * bright) * dimBig, tint: AMBER});
  }
  const colLines = ease(T.leaves - 0.1, T.leaves + 0.35, t), unused = ease(T.columns + 0.1, T.columns + 0.7, t);
  if (yearOn > 0.004) {
    const dimYear = lerp(1, 0.6, quiet), fd = YEAR_SIDE / YEAR_FILES, gap = 0.006;
    // the eight files, each holding every column: a slab across the square, its columns' bytes side by side in it
    for (let s = 0; s < YEAR_FILES; s++) items.push({at: [SQUARES.year + YEAR_SIDE / 2, SQUARES.v0 + (s + 0.5) * fd], w: YEAR_SIDE, d: fd, gain: yearOn * 0.38 * dimYear, tint: CYAN,
      blocks: YEAR_COLS.map((c) => ({at: [c.x0 + c.w / 2 - YEAR_SIDE / 2, 0] as [number, number], w: Math.max(0.002, c.w - gap), d: fd * 0.8, h: 0.002, tint: CYAN,
        gain: yearOn * dimYear * (c.used ? lerp(0.16, 0.75, unused) : lerp(0.16, 0.025, unused))}))});
    // its columns, once they are named
    if (colLines > 0.004) for (const c of YEAR_COLS) items.push({at: [SQUARES.year + c.x0 + c.w / 2, SQUARES.v0 + YEAR_SIDE / 2], w: c.w, d: YEAR_SIDE,
      gain: colLines * dimYear * (c.used ? lerp(0.5, 1.3, unused) : lerp(0.5, 0.3, unused)), tint: CYAN});
    items.push({at: [SQUARES.year + YEAR_SIDE / 2, SQUARES.v0 + YEAR_SIDE / 2], w: YEAR_SIDE, d: YEAR_SIDE, gain: yearOn * 1.1 * dimYear * lerp(1, 0.6, unused), tint: CYAN});
  }
  if (items.length) fields.push({key: 'squares', on: 'pane', items, line: 0.008});

  // -- 2025's drawer: it opens with its eight files lit (the year's own files); then only store and amount lift, and the other years dim
  const open = ease(T.year - 0.1, T.ownFiles + 0.4, t), filesLit = ease(T.year + 0.3, T.ownFiles + 0.5, t) * (1 - ease(T.leaves - 0.1, T.leaves + 0.5, t));
  const pick = ease(T.columns - 0.15, T.columns + 0.5, t), rest = ease(T.columns + 0.1, T.columns + 0.7, t), others = ease(T.rows - 0.1, T.rows + 0.5, t);
  const Y = base.archive.length - 1;
  const archive: ArchiveDrawerView[] = base.archive.map((d, i) => {
    if (i !== Y) return others > 0.001 ? {...d, dim: lerp(d.dim, 0.88, others)} : d;
    if (open < 0.001) return d;
    return {...d, pull: L.drawer.pull * open, files: {n: YEAR_FILES, show: open, lit: Array.from({length: YEAR_FILES}, () => filesLit)},
      ...(pick > 0.001 ? {picks: [{i: 1, out: pick}, {i: 2, out: pick}]} : {}), ...(rest > 0.001 ? {rest} : {})};
  });

  // the year's files and their square: a faint cyan thread from the open drawer up to the square's foot
  const link = ease(T.ownFiles - 0.15, T.ownFiles + 0.6, t) * (1 - ease(T.so - 0.1, T.so + 0.5, t));
  if (link > 0.004) {
    const a: V3 = [drawerAt(L, Y)[0], 0.42, drawerAt(L, Y)[2] + L.drawer.pull * 0.5], b = paneAt(L, SQUARES.year + YEAR_SIDE / 2, SQUARES.v0, 0.02);
    paths.push({key: 'yearLink', pts: [a, [lerp(a[0], b[0], 0.35), b[1] * 0.75, lerp(a[2], b[2], 0.5)], b], f: link, tint: CYAN, dash: true, w: 0.012, gain: 1.1});
  }

  // -- the files in the trays: the row's file while the row is in it, and each totals file as its bar goes in
  const sheets = (base.sheets ?? []).map((s) => {
    const i = FILES.findIndex((f) => s.key === `shuffledata${f.index}`);
    return i >= 0 && fileGlow[FILES[i].index] > 0.001 ? {...s, glow: TRAY_GLOW + fileGlow[FILES[i].index]} : s;
  });

  // -- the words
  const CPU = mixHex(CYAN, '#ffffff', 0.45), IO = COST_TINT;
  const say = (key: string, text: string, tint: string, a: number, b: number, at: V3, o: Partial<TextView>): TextView =>
    ({key, at, style: 'count', align: 'left', text, tint, opacity: ease(a - 0.05, a + 0.15, t) * (1 - ease(b - 0.2, b - 0.05, t)), leader: true, ...o});
  const gone = 1 - ease(T.ours + 0.1, T.ours + 0.5, t);
  const mid = along(ACROSS, 0.5);
  const steps: TextView[] = [
    say('stepRow', 'row', CPU, T.rowA, T.bytes, R.at, {align: 'right', dx: -150, dy: -110}),
    say('stepBytes', 'bytes', CPU, T.bytes, T.compressed, R.at, {dx: 150, dy: -110}),
    say('stepCompressed', 'compressed', CPU, T.compressed, T.disk, R.at, {dx: 150, dy: -110}),
    say('stepDisk', 'disk', IO, T.disk, T.readBack, IN_FILE, {dx: 150, dy: 70}),
    say('stepReadBack', 'read back', IO, T.readBack, T.network, RISEN, {dx: 150, dy: -60}),
    say('stepNetwork', 'network', IO, T.network, T.uncompressed, [mid[0], mid[1] + 0.06, mid[2]], {align: 'center', dy: -40, leader: false}),
    say('stepUncompressed', 'uncompressed', CPU, T.uncompressed, T.rowB, P_TO, {align: 'right', dx: -150, dy: -110}),
    {...say('stepRowAgain', 'row', CPU, T.rowB, T.end + 5, P_TO, {align: 'right', dx: -150, dy: -110}), opacity: ease(T.rowB - 0.05, T.rowB + 0.15, t) * gone},
  ];
  const LABEL_AT: V3 = [0, 0.9, 0.3];                                // above the two executors, between them
  const label = (key: string, text: string, opacity: number, at: V3): TextView => ({key, at, style: 'count', align: 'center', text, tint: NEUTRAL_TINT, opacity});
  // the notebook comes once the camera has arrived: during the move the archive's labels pass where it stands (drawn over it)
  const notebookOn = ease(T.ours + 1.75, T.ours + 2.35, t), namesOn = ease(T.ours + 0.9, T.ours + 1.6, t);
  const baseNotebook = before.texts.find((x) => x.key === 'notebook')!;
  const texts: TextView[] = [
    notebookOn > 0.001 ? notebookText(costCells(t, T), notebookOn) : baseNotebook,
    ...before.texts.filter((x) => x.key !== 'notebook' && x.key !== 'hostLocalPill').map((x) => {
      if (!x.key.startsWith('yearText')) return x;
      if (x.key === `yearText${Y}`) return open > 0.001 ? {...x, at: [x.at[0], x.at[1], x.at[2] + L.drawer.pull * open] as V3} : x;
      return others > 0.001 ? {...x, opacity: x.opacity * lerp(1, 0.45, others)} : x;
    }),
    ...(away < 0.999 ? before.texts.filter((x) => x.key === 'hostLocalPill').map((x) => ({...x, opacity: x.opacity * (1 - away)})) : []),
    ...streamEndTexts().filter((x) => x.key.startsWith('executorTag')).map((x) => ({...x, opacity: x.opacity * namesOn})),
    ...steps.map((x) => ({...x, opacity: x.opacity * gone})),
    label('receipts400k', '400,000 receipts', span(t, T.fourHundred - 0.1, T.become - 0.15, 0.3, 0.15), LABEL_AT),
    label('partials8k', '8,000 partial totals', span(t, T.eight - 0.1, T.about + 0.35, 0.3, 0.4), LABEL_AT),
    paneWord('kb170', SQUARES.small - 0.12, SQUARES.v0 + SMALL / 2, 'about 170 KB', ease(T.about + 0.6, T.about + 0.95, t)),
    paneWord('mb34', SQUARES.big + BIG / 2, SQUARES.v0 + BIG + 0.16, 'about 34 MB', ease(T.about34 - 0.05, T.about34 + 0.3, t) * lerp(1, 0.6, quiet), {align: 'center'}),
    paneWord('times200', SQUARES.big - 0.14, SQUARES.v0 + BIG * 0.5, 'more than 200×', span(t, T.moreThan - 0.05, T.so + 0.2, 0.3, 0.5)),
    paneWord('mb30', SQUARES.year + YEAR_SIDE / 2, SQUARES.v0 + YEAR_SIDE + 0.16, '30 MB', ease(T.thirty + 0.05, T.thirty + 0.4, t) * lerp(1, 0.6, quiet), {align: 'center'}),
  ];

  const spark: SparkState = {...base, machines: machines(L, {tray: () => 1, work: (m, c) => Math.min(1, work[m][c])}), parts, sheets, archive,
    ...(fields.length ? {fields} : {}), ...(paths.length ? {paths} : {}), ...(chips.length ? {chips} : {})};
  if (!fields.length) delete spark.fields;
  if (!paths.length) delete spark.paths;
  if (!chips.length) delete spark.chips;
  return sparkModel(spark, texts.filter((x) => x.opacity > 0.004 || x.key === 'notebook'));
}
