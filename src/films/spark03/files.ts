import {boomCamera, cueTime, ease, lerp, type CamPose, type Word} from '../../story/kit';
import type {ModelState, NotebookCell, TextView, V3} from '../../story/model';
import {CYAN, MONEY, PART, STEEL, VIOLET, archive, between, machines, packBlock, packLevel, packOutline, planPane, slotAt,
  type FieldBlock, type FieldItem, type FieldView, type PaneLine, type PartView, type View} from '../../story/spark/model';
import {task} from '../spark02/stages';
import {FOLDER_SIZES, GRID, L, LISTED, LIST_TASKS, LIST_AT, MiB, NEAR_VIEW, NOTEBOOK3, OPEN_COST, REPART_CELL, STORE_COUNT_AT,
  STORE_COUNT_CELL, STORE_COUNT_TASKS, STORE_PIECE_BYTES, STORE_READ_CELL, STORE_WRITE_AT, STORE_WRITE_CELL, STORE_WRITE_TASKS,
  YEAR0, driverTag, executorTags, folderAt, notebookText, paneWord, secs, sparkModel, viewAt} from './stage';
import {fewState} from './few';
import {yearLabels} from '../../story/spark/model';
import type {Spark03Times} from './times';

// Scene 5, Files: far too many pieces. It starts on Few's last picture (repartition(1)'s one file in front of its core).
//   "The other way to lose is far too many pieces."                 Few's plan, frames and file go
//   "Say we write 2025 again, with one folder for each store,"      the notebook: repartition(1) gives way to the plain write
//                                                                   as it ran (its time), and the by-store write is typed under it
//   "so that a question about one store need open only one folder." its partitionBy("store") lights
//   "Each of the four tasks holds receipts from every store,"       four tasks in the four slots fill with 2025's receipts
//   "so each writes a file into every folder:"                      the camera comes down over the front of the table; the four
//                                                                   write folder after folder, in the order of the folders' names
//                                                                   (the plan sorted each task's rows by store), a file from each
//   "two thousand folders, eight thousand files, of about five kilobytes each."   the grid fills: "2,000 folders",
//                                                                   "8,000 files", "about 5 KB each"; every file at its own size
//   "The write took more than a minute, instead of about a second." the cell's time, then the plain write's, light
//   "A warning about the word: partition by makes folders."         partitionBy lights in the cell; the folders light
//   "Spark calls those partitions too, but they are not the pieces it works in."   the folders light again; then the four
//                                                                   pieces in the slots
//   "Now read the copy back."                                       the write cells give way to the read, typed
//   "Before it reads a receipt, Spark lists the folders: a job of two thousand tasks, one for each folder."   every folder
//                                                                   lights as its task lists it, in the order the run listed them;
//                                                                   the four cores busy; "2,000 tasks"
//   "Then it counts every tiny file as four megabytes, the cost of opening it."   back to the pane: 32 files, each a hairline
//                                                                   of receipts, take their 4 MB caps
//   "So the ceiling decides again: thirty-two files fill a piece."  the 128 MB ceiling; the 32 stack to it in one outline
//   "Two hundred and fifty pieces, each with less than a quarter of a megabyte of receipts."   the piece takes its place in a
//                                                                   block of 250, each nearly all steel; their receipts light
//   "Reading and counting the same four hundred thousand receipts took more than fifty times as long."   the count cell; its
//                                                                   250 tasks run on the four cores, piece after piece; 2025's
//                                                                   times and the copy's light in the notebook
// Everything is the run's (public/spark03/ui.json: byStoreWrite, byStoreCount, byStoreFiles) and the copy's own folders
// (public/spark03/folders.json). Sizes on the pane are to the scale of Pieces' ceiling; a file's receipts (about 5 KB, too thin
// to see at that scale) are drawn as a hairline at its foot, inside its cap, so the stack stays true.

export type FilesTimes = Record<'start' | 'other' | 'say' | 'again' | 'withFolder' | 'storeW' | 'question' | 'onlyOne' | 'each' | 'holds' | 'everyStore'
  | 'writes' | 'twoK' | 'eightK' | 'fiveKB' | 'took' | 'instead' | 'second' | 'warning' | 'partitionBy' | 'makes' | 'calls' | 'partitionsW' | 'notW'
  | 'piecesW' | 'now' | 'before' | 'lists' | 'job' | 'tasksW' | 'oneEach' | 'then' | 'tiny' | 'fourMB' | 'cost' | 'ceiling' | 'thirtyTwo' | 'fill'
  | 'twoFifty' | 'quarter' | 'reading' | 'fifty' | 'end', number>;
export function filesTimes(words: Word[], start: number, end: number): FilesTimes {
  const c = (phrase: string, which = 0) => cueTime(words, phrase, start, which);
  return {start, other: c('The other way to lose'), say: c('Say we write 2025 again'), again: c('Say we write 2025 again', 4),
    withFolder: c('with one folder for each store'), storeW: c('with one folder for each store', 5), question: c('so that a question about one store'),
    onlyOne: c('need open only one folder', 2), each: c('Each of the four tasks holds'), holds: c('holds receipts from every store'),
    everyStore: c('holds receipts from every store', 3), writes: c('so each writes a file into every folder'),
    twoK: c('two thousand folders eight thousand files', 2), eightK: c('eight thousand files of about'), fiveKB: c('of about five kilobytes each', 2),
    took: c('The write took more than a minute'), instead: c('instead of about a second'), second: c('instead of about a second', 4),
    warning: c('A warning about the word'), partitionBy: c('partition by makes folders'), makes: c('partition by makes folders', 3),
    calls: c('Spark calls those partitions too'), partitionsW: c('Spark calls those partitions too', 3), notW: c('but they are not the pieces it works in'),
    piecesW: c('but they are not the pieces it works in', 5), now: c('Now read the copy back'), before: c('Before it reads a receipt'),
    lists: c('Spark lists the folders'), job: c('a job of two thousand tasks', 1), tasksW: c('a job of two thousand tasks', 4),
    oneEach: c('one for each folder'), then: c('Then it counts every tiny file'), tiny: c('Then it counts every tiny file', 4),
    fourMB: c('as four megabytes the cost', 1), cost: c('the cost of opening it'), ceiling: c('So the ceiling decides again'),
    thirtyTwo: c('thirtytwo files fill a piece'), fill: c('thirtytwo files fill a piece', 2), twoFifty: c('Two hundred and fifty pieces'),
    quarter: c('less than a quarter of a megabyte', 3), reading: c('Reading and counting the same'), fifty: c('took more than fifty times as long', 3), end};
}

const span = (t: number, a: number, b: number, len = 0.35) => ease(a, a + len, t) * (1 - ease(b, b + len, t));
const flash = (t: number, a: number, up = 0.12, hold = 0.4, down = 0.55) => ease(a, a + up, t) * (1 - ease(a + up + hold, a + up + hold + down, t));
const fade = <X extends {opacity?: number}>(x: X, k: number): X => (k < 0.999 ? {...x, opacity: (x.opacity ?? 1) * k} : x);
const slot = (mc: [number, number]): V3 => slotAt(L, mc[0], mc[1]);
export const FOLDER_TINT = '#dfeaf0';

// ---- when things happen
/** The write: the four tasks appear, fill with their receipts (read and sorted), then write folder after folder. Each task
 *  writes at its own pace (its run time against the slowest's): within half a percent of one another. */
const W0 = (T: FilesTimes) => T.writes + 0.05, W1 = (T: FilesTimes) => T.took - 0.2;
const SLOWEST = Math.max(...STORE_WRITE_TASKS.map((x) => x.runMs));
const writeAt = (T: FilesTimes, k: number, g: number) => W0(T) + (W1(T) - W0(T)) * (STORE_WRITE_TASKS[k].runMs / SLOWEST) * ((g + 0.5) / FOLDER_SIZES.length);
const bornAt = (T: FilesTimes, g: number) => Math.min(...[0, 1, 2, 3].map((k) => writeAt(T, k, g)));
const doneAt = (T: FilesTimes, k: number) => writeAt(T, k, FOLDER_SIZES.length - 0.5);
/** The listing job: its 2,000 tasks, as the run launched them, laid over "lists the folders" to "one for each folder". */
const L0 = (T: FilesTimes) => T.lists - 0.1, L1 = (T: FilesTimes) => T.oneEach + 0.85;
const LIST_T0 = Math.min(...LIST_TASKS.map((x) => Date.parse(x.launch.replace('GMT', 'Z'))));
const LIST_SPAN = Math.max(...LIST_TASKS.map((x) => Date.parse(x.launch.replace('GMT', 'Z')) + x.runMs)) - LIST_T0;
const listedAt = (T: FilesTimes, i: number) => L0(T) + ((Date.parse(LIST_TASKS[i].launch.replace('GMT', 'Z')) - LIST_T0 + LIST_TASKS[i].runMs / 2) / LIST_SPAN) * (L1(T) - L0(T));
/** When each folder was listed (its task's middle). */
export const FOLDER_TASK = (() => { const out = new Array<number>(LISTED.length); LISTED.forEach((g, i) => { out[g] = i; }); return out; })();
/** The count: its 250 tasks as the run launched them, laid over the count cell's run. */
const C0 = (T: FilesTimes) => T.reading + 0.75, C1 = (T: FilesTimes) => T.fifty - 0.25;
const COUNT_T0 = Math.min(...STORE_COUNT_TASKS.map((x) => Date.parse(x.launch.replace('GMT', 'Z'))));
const COUNT_SPAN = Math.max(...STORE_COUNT_TASKS.map((x) => Date.parse(x.launch.replace('GMT', 'Z')) + x.runMs)) - COUNT_T0;
const countRun = (T: FilesTimes, i: number) => {
  const s = (C1(T) - C0(T)) / COUNT_SPAN, from = Date.parse(STORE_COUNT_TASKS[i].launch.replace('GMT', 'Z')) - COUNT_T0;
  return {from: C0(T) + from * s, to: C0(T) + (from + STORE_COUNT_TASKS[i].runMs) * s};
};

// ---- the camera: Few's (beside the notebook); down over the front of the table for the write and the listing; back for the pane
/** Looking down on the copy's folders, with the two executors behind them, clear of the notebook. */
export const WRITE_VIEW: View = {target: [-1.25, 0.3, 2.25], az: 3, el: 42, dist: 9.0};
const downAt = (T: FilesTimes) => T.holds + 0.35, DOWN = 3.6;
const upAt = (T: FilesTimes) => T.oneEach + 0.9, UP = 2.9;
export function filesCamera(t: number, S: Spark03Times): CamPose {
  const T = S.files, v = (time: number, view: View) => viewAt(T.start, time, view);
  return boomCamera([{t: T.start, ...NEAR_VIEW}, v(downAt(T), NEAR_VIEW), v(downAt(T) + DOWN, WRITE_VIEW), v(upAt(T), WRITE_VIEW), v(upAt(T) + UP, NEAR_VIEW),
    v(T.end, NEAR_VIEW)], t);
}

// ---- the copy on the table: 2,000 folders, each with four files (one from each task) at their own sizes
export const FOLDER = {w: 0.054, d: 0.042}, TILE = {w: 0.0105, pitch: 0.013, h: 0.004};
export const BIGGEST = Math.max(...FOLDER_SIZES.flat());
function folderField(t: number, T: FilesTimes): FieldView | null {
  if (t < bornAt(T, 0)) return null;
  const warn = Math.max(flash(t, T.makes - 0.05, 0.15, 0.55, 0.7), flash(t, T.partitionsW - 0.05, 0.15, 0.5, 0.7));
  const away = 1 - 0.62 * ease(upAt(T), upAt(T) + UP, t);                          // dimmer once the pane has the story
  const pieces = span(t, T.piecesW - 0.2, T.now - 0.2, 0.4);                         // the folders step back for the pieces
  const items: FieldItem[] = [];
  for (let g = 0; g < FOLDER_SIZES.length; g++) {
    const born = bornAt(T, g);
    if (t < born) break;                                                            // they are made in order: none after this
    const [x, z] = folderAt(g), made = ease(born, born + 0.15, t);
    const lt = listedAt(T, FOLDER_TASK[g]), listed = ease(lt - 0.03, lt + 0.05, t), lit = flash(t, lt - 0.04, 0.06, 0.12, 0.45);
    const blocks: FieldBlock[] = [];
    for (let k = 0; k < 4; k++) {
      const tk = writeAt(T, k, g);
      if (t < tk) continue;
      const e = ease(tk, tk + 0.1, t), hot = 1 - ease(tk + 0.1, tk + 0.55, t), d = (FOLDER.d - 0.006) * (FOLDER_SIZES[g][k] / BIGGEST);
      blocks.push({at: [(k - 1.5) * TILE.pitch, (FOLDER.d - 0.006) / 2 - d / 2], w: TILE.w, d, h: TILE.h, tint: MONEY,
        gain: (0.8 + 1.4 * hot) * e * away * (1 - 0.5 * pieces)});
    }
    items.push({at: [x, z], w: FOLDER.w, d: FOLDER.d, tint: FOLDER_TINT, floor: made,
      gain: made * (0.38 + 0.25 * listed + 1.1 * lit + 0.9 * warn) * away * (1 - 0.5 * pieces), blocks});
  }
  return {key: 'folders', on: 'table', items, line: 0.0035};
}
/** The words under the copy. */
const LABEL_Z = GRID.z0 + GRID.rows * GRID.pitch[1] + 0.3;
const tableWord = (key: string, x: number, text: string, opacity: number, lit = 0): TextView =>
  ({key, at: [x, 0.02, LABEL_Z], style: 'count', align: 'center', text, tint: lit > 0.01 ? `rgba(255,255,255,${(0.85 + 0.15 * lit).toFixed(3)})` : '#d7e3ea', opacity});
function copyWords(t: number, T: FilesTimes): TextView[] {
  const gone = 1 - ease(upAt(T) - 0.3, upAt(T) + 0.3, t), out = 1 - ease(T.now - 0.1, T.now + 0.4, t);
  return [
    tableWord('foldersW', -1.05, '2,000 folders', ease(T.twoK - 0.35, T.twoK + 0.05, t) * gone, Math.max(flash(t, T.makes - 0.05, 0.15, 0.55, 0.7), flash(t, T.partitionsW - 0.05, 0.15, 0.5, 0.7))),
    tableWord('filesW', 0.05, '8,000 files', ease(T.eightK - 0.15, T.eightK + 0.25, t) * out),
    tableWord('sizeW', 1.1, 'about 5 KB each', ease(T.fiveKB - 0.3, T.fiveKB + 0.1, t) * out),
    tableWord('tasksW', 0.05, '2,000 tasks', ease(T.tasksW - 0.45, T.tasksW - 0.05, t) * gone),
  ].filter((x) => x.opacity > 0.004);
}

// ---- the pane: the copy's files packed (Pieces' ceiling scale), then the 250 pieces as a block
export const S2 = 0.01156, V_FOOT = 0.36, CEIL_V = V_FOOT + 128 * S2, CAP_H = (OPEN_COST / MiB) * S2, HAIR = 0.005;
const PIECE_W = 0.28, FILL_W = 0.2, U_BIG = -2.55;
/** The 32 largest files (the first piece's), largest first, in bytes. */
const FIRST32 = FOLDER_SIZES.flat().sort((a, b) => b - a).slice(0, 32);
const rowU = (j: number) => -1.62 + 0.11 * j, V_ROW = 0.17;
const stackV = (j: number) => V_FOOT + FIRST32.slice(0, j).reduce((a, b) => a + (b + OPEN_COST) / MiB, 0) * S2;
/** The block of 250: 25 across and 10 up, over the cores; each piece to a scale of its own (128 MB a piece). */
export const BLOCK = {cols: 25, rows: 10, u0: -2.85, u1: 2.85, w: 0.17, h: 0.12};
export const cellAt = (i: number): [number, number] => {
  const c = i % BLOCK.cols, r = Math.floor(i / BLOCK.cols), pu = (BLOCK.u1 - BLOCK.u0) / BLOCK.cols, pv = (CEIL_V - V_FOOT) / BLOCK.rows;
  return [BLOCK.u0 + pu * (c + 0.5), CEIL_V - pv * (r + 0.5)];
};
const capAt = (T: FilesTimes, j: number) => T.fourMB - 0.05 + 0.03 * j, CAP_GROW = 0.25;
const flyAt = (T: FilesTimes, j: number) => T.thirtyTwo + 0.05 + 0.042 * j, FLY = 0.38;
const shrinkAt = (T: FilesTimes) => T.twoFifty + 0.05, SHRINK = 0.75;
const blockAt = (T: FilesTimes, i: number) => T.twoFifty + 0.45 + 0.0042 * i;

function packing(t: number, T: FilesTimes): {lines: PaneLine[]; field: FieldView | null; texts: TextView[]} {
  const lines: PaneLine[] = [], texts: TextView[] = [];
  const on = ease(T.then - 0.05, T.then + 0.6, t);
  if (on < 0.004) return {lines, field: null, texts};
  const capsLit = flash(t, T.cost - 0.05, 0.15, 0.6, 0.6);
  const shrink = ease(shrinkAt(T), shrinkAt(T) + SHRINK, t);
  // the ceiling and the first piece's outline, on "So the ceiling decides again"; they give way to the block
  const ceil = ease(T.ceiling - 0.05, T.ceiling + 0.8, t) * (1 - ease(shrinkAt(T) + 0.1, shrinkAt(T) + 0.6, t));
  if (ceil > 0.004) lines.push(packLevel('storeCeil', -2.95, 2.1, CEIL_V, {f: Math.min(1, ceil * 1.4), opacity: Math.min(1, ceil * 2), lit: flash(t, T.ceiling + 0.2, 0.15, 0.5, 0.6)}));
  texts.push(paneWord('storeCeilMB', 2.16, CEIL_V, '128 MB', ceil, {align: 'left'}));
  const outline = ease(T.ceiling + 0.25, T.ceiling + 1.1, t);
  // the big piece shrinks into the block's first cell
  const [cu, cv] = cellAt(0);
  const bigU = lerp(U_BIG, cu, shrink), bigFoot = lerp(V_FOOT, cv - BLOCK.h / 2, shrink), bigH = lerp(128 * S2, BLOCK.h, shrink), bigW = lerp(PIECE_W, BLOCK.w, shrink);
  const scale = bigH / (128 * S2), fillW = lerp(FILL_W, BLOCK.w - 0.04, shrink);
  if (outline > 0.004 && shrink < 0.999) lines.push(packOutline('storeBig', bigU, bigFoot, bigW, bigH, {f: outline, lit: flash(t, T.fill - 0.05, 0.15, 0.6, 0.6)}));
  // the 32 files: a hairline of receipts each, in a row under the cores' band; their caps come on "four megabytes"; on
  // "thirty-two files fill a piece" they go into the outline, largest first, each from its place in the row
  if (shrink < 0.999) for (let j = 0; j < 32; j++) {
    const seen = ease(T.then + 0.1 + 0.018 * j, T.then + 0.3 + 0.018 * j, t), cap = ease(capAt(T, j), capAt(T, j) + CAP_GROW, t);
    const go = ease(flyAt(T, j), flyAt(T, j) + FLY, t);
    const u = lerp(rowU(j), bigU, go), v = lerp(V_ROW, bigFoot + (stackV(j) - V_FOOT) * scale, go) + Math.sin(Math.PI * go) * 0.12;
    const w = lerp(0.07, fillW, go), capH = CAP_H * cap * lerp(1, scale, go), lit = flash(t, T.tiny - 0.05 + 0.01 * j, 0.1, 0.35, 0.5);
    lines.push(...packBlock(`sc${j}`, u, v, w, capH, 'cap', {opacity: seen, lit: capsLit + 0.4 * flash(t, capAt(T, j), 0.08, 0.15, 0.4), gap: 0}));
    lines.push(...packBlock(`sb${j}`, u, v, w, HAIR * lerp(1, Math.max(scale, 0.6), shrink), 'bytes', {opacity: seen, lit: 0.6 + lit, gap: 0}));
  }
  texts.push(paneWord('storeCapMB', rowU(0) - 0.08, V_ROW + CAP_H / 2, '4 MB', ease(capAt(T, 0) + 0.1, capAt(T, 0) + 0.4, t) * (1 - ease(flyAt(T, 0) - 0.1, flyAt(T, 0) + 0.2, t))));
  texts.push(paneWord('storeThirtyTwo', U_BIG + PIECE_W / 2 + 0.08, V_FOOT + (64 * S2), '32 files', ease(T.fill - 0.15, T.fill + 0.25, t) * (1 - ease(shrinkAt(T), shrinkAt(T) + 0.3, t)), {align: 'left'}));
  // the block: 250 pieces, each its 32 caps (steel) over a hairline of receipts; the first is the big piece, shrunk
  let field: FieldView | null = null;
  if (shrink > 0.85) {
    const quarter = flash(t, T.quarter - 0.1, 0.15, 0.9, 0.7), items: FieldItem[] = [];
    for (let i = 0; i < STORE_PIECE_BYTES.length; i++) {
      const shown = i === 0 ? ease(shrinkAt(T) + SHRINK * 0.85, shrinkAt(T) + SHRINK, t) : ease(blockAt(T, i), blockAt(T, i) + 0.25, t);
      if (shown < 0.004) continue;
      const [u, v] = cellAt(i), run = countRun(T, i), running = span(t, run.from - 0.02, run.to, 0.06), done = ease(run.to, run.to + 0.2, t);
      const inner = BLOCK.h - 0.012, w = BLOCK.w - 0.04;
      items.push({at: [u, v], w: BLOCK.w, d: BLOCK.h, tint: running > 0.02 ? CYAN : VIOLET, dash: running < 0.5, gain: shown * (1.35 + 1.2 * running) * (1 - 0.45 * done),
        blocks: [
          {at: [0, 0.003], w, d: inner - 0.006, h: 0.002, tint: STEEL, gain: shown * (0.55 + 0.25 * capsLit) * (1 - 0.35 * done)},
          {at: [0, -inner / 2 + 0.003], w, d: 0.006, h: 0.003, tint: CYAN, gain: shown * (0.9 + 1.2 * quarter + 1.2 * running)},
        ]});
    }
    field = {key: 'storePieces', on: 'pane', items, dash: [0.02, 0.013], line: 0.006};
  }
  texts.push(paneWord('storePieces', BLOCK.u1, CEIL_V + 0.12, '250 pieces', ease(T.twoFifty + 0.6, T.twoFifty + 1.0, t)));
  return {lines, field, texts};
}

// ---- the notebook
const STORE_TINT = '#ffffff';
function filesCells(t: number, T: FilesTimes): NotebookCell[] {
  const fifty = ease(T.fifty - 0.1, T.fifty + 0.35, t);
  const cell = (k: number): NotebookCell => ({code: NOTEBOOK3[k].code, show: 1, type: 1, kind: k < 3 ? 'plan' : 'work', done: 1, out: secs(NOTEBOOK3[k].seconds),
    ...(k !== 4 && fifty > 0.004 ? {outLit: fifty} : {})});
  const cells: NotebookCell[] = [cell(0), cell(1), cell(2), cell(3)];
  // Few's last cell, repartition(1), gives way to the plain write as it ran; the by-store write is typed under it
  const toPlain = ease(T.say - 0.1, T.say + 0.45, t), away = ease(T.now - 0.1, T.now + 0.45, t);
  if (toPlain < 0.999) cells.push({code: REPART_CELL.code, show: 1 - toPlain, type: 1, kind: 'work', done: 1, ...(toPlain > 0.001 ? {grow: 1 - toPlain} : {})});
  const instead = span(t, T.instead - 0.1, T.warning - 0.4, 0.3);
  if (toPlain > 0.001 && away < 0.999) cells.push({...cell(4), show: toPlain * (1 - away), ...(toPlain < 0.999 ? {grow: toPlain} : away > 0.001 ? {grow: 1 - away} : {}),
    ...(instead > 0.004 ? {outLit: instead, focus: instead * 0.6} : {})});
  const inStore = ease(T.again - 0.05, T.again + 0.4, t), typed = ease(T.again + 0.2, T.storeW + 0.55, t);
  const marks = (on: number) => (on > 0.004 ? {marks: [{text: 'partitionBy', tint: STORE_TINT, on}, {text: 'store', tint: STORE_TINT, on: on * 0.8}]} : {});
  const runFrom = T.each - 0.05, runTo = W1(T);
  if (inStore > 0.001 && away < 0.999) cells.push({code: STORE_WRITE_CELL.code, show: inStore * (1 - away), type: typed, kind: 'work',
    ...(typed > 0.004 && typed < 0.999 ? {cursor: 1} : {}), ...(inStore < 0.999 ? {grow: inStore} : away > 0.001 ? {grow: 1 - away} : {}),
    run: span(t, runFrom, runTo, 0.2), done: ease(runTo, runTo + 0.3, t), out: secs(STORE_WRITE_CELL.seconds),
    outLit: span(t, T.took - 0.1, T.warning - 0.4, 0.3), focus: Math.max(span(t, T.took - 0.1, T.warning - 0.4, 0.3) * 0.6, span(t, T.warning - 0.1, T.now - 0.4, 0.3)),
    ...marks(Math.max(span(t, T.storeW - 0.05, T.onlyOne + 1.0, 0.3), span(t, T.partitionBy - 0.1, T.makes + 1.2, 0.3)))});
  // reading the copy back: the read (its time is the listing's), then the count
  const inRead = ease(T.now - 0.05, T.now + 0.4, t), typedR = ease(T.now + 0.2, T.now + 1.25, t);
  if (inRead > 0.001) cells.push({code: STORE_READ_CELL.code, show: inRead, type: typedR, kind: 'plan', ...(typedR > 0.004 && typedR < 0.999 ? {cursor: 1} : {}),
    ...(inRead < 0.999 ? {grow: inRead} : {}), run: span(t, L0(T) - 0.1, L1(T), 0.2), done: ease(L1(T), L1(T) + 0.3, t), out: secs(STORE_READ_CELL.seconds),
    ...(fifty > 0.004 ? {outLit: fifty} : {}), focus: span(t, T.now - 0.05, L1(T) + 0.4, 0.3)});
  const inCount = ease(T.reading - 0.1, T.reading + 0.35, t), typedC = ease(T.reading + 0.1, T.reading + 0.65, t);
  if (inCount > 0.001) cells.push({code: STORE_COUNT_CELL.code, show: inCount, type: typedC, kind: 'work', ...(typedC > 0.004 && typedC < 0.999 ? {cursor: 1} : {}),
    ...(inCount < 0.999 ? {grow: inCount} : {}), run: span(t, C0(T) - 0.1, C1(T), 0.2), done: ease(C1(T), C1(T) + 0.3, t), out: secs(STORE_COUNT_CELL.seconds),
    ...(fifty > 0.004 ? {outLit: ease(C1(T) + 0.1, C1(T) + 0.4, t) * fifty} : {}), focus: span(t, T.reading - 0.1, T.end + 1, 0.3)});
  return cells;
}

// ---- the whole picture
export function filesState(t: number, S: Spark03Times): ModelState {
  const T = S.files, few = fewState(S.few.end, S), base = few.spark![0];
  const clear = ease(T.other, T.other + 0.9, t);
  const work = [[0, 0], [0, 0]];
  const busy = (mc: [number, number], x: number) => { work[mc[0]][mc[1]] = Math.max(work[mc[0]][mc[1]], x); };
  const parts: PartView[] = [];
  // the write's four tasks: they appear in their slots, fill with 2025's receipts (read and sorted), then empty into the folders
  const appear = ease(T.each - 0.05, T.each + 0.4, t), fillIn = ease(T.holds - 0.05, T.writes - 0.15, t);
  STORE_WRITE_AT.forEach((mc, k) => {
    if (appear < 0.004) return;
    const out = ease(W0(T), doneAt(T, k), t), gone = ease(doneAt(T, k), doneAt(T, k) + 0.4, t);
    if (gone > 0.999) return;
    const look = fillIn < 0.004 ? PART.planned : {...between(PART.planned, PART.working, Math.min(1, fillIn * 3)), fill: fillIn * (1 - out), glow: 1 - gone};
    parts.push(task(`storeWrite${k}`, slot(mc), {...look, plan: (look.plan ?? 0) * appear * (1 - gone)}));
    busy(mc, span(t, T.holds - 0.05, doneAt(T, k) - 0.1, 0.2));
  });
  // "they are not the pieces it works in": the four pieces, lit in their slots
  const pieces = span(t, T.piecesW - 0.15, T.now - 0.3, 0.35);
  if (pieces > 0.004) STORE_WRITE_AT.forEach((mc, k) => parts.push(task(`storePiece${k}`, slot(mc), {...PART.working, fill: pieces, glow: pieces})));
  // the listing: every core busy while its tasks run
  if (t > L0(T) - 0.1 && t < L1(T) + 0.3) {
    const on = span(t, L0(T) - 0.05, L1(T), 0.15);
    LIST_AT.forEach((mc, i) => { if (Math.abs(listedAt(T, i) - t) < 0.06) busy(mc, 0.85 * on); });
  }
  // the count: each piece's task on the core the run gave it
  if (t > C0(T) - 0.1 && t < C1(T) + 0.3) STORE_COUNT_AT.forEach((mc, i) => { const r = countRun(T, i); if (t >= r.from - 0.03 && t <= r.to + 0.03) busy(mc, 0.9); });

  // the pane: Few's plan leaves; the packing comes
  const pack = packing(t, T);
  const lines: PaneLine[] = [...(clear < 0.999 ? base.pane!.lines.map((x) => fade(x, 1 - clear)) : []), ...pack.lines];
  const nodes = clear < 0.999 ? base.pane!.nodes.map((n) => ({...n, show: n.show * (1 - clear)})) : [];
  // 2025's drawer: its files light while the four tasks read them; it shuts once they hold its receipts (the camera goes down)
  const reading = span(t, T.holds - 0.1, T.writes, 0.3), shut = ease(T.writes - 0.1, T.writes + 0.9, t);
  const fields = [folderField(t, T), pack.field].filter((f): f is FieldView => f !== null);
  const spark = {
    ...base,
    machines: machines(L, {work: (m, c) => work[m][c]}),
    parts,
    archive: reading > 0.004 || shut > 0.001 ? archive(L, {pull: (i) => base.archive[i].pull * (1 - shut), dim: (i) => base.archive[i].dim, rest: (i) => (shut < 0.999 ? base.archive[i].rest ?? 0 : 0),
      files: (i) => (base.archive[i].files && shut < 0.999 ? {...base.archive[i].files!, show: base.archive[i].files!.show * (1 - shut),
        lit: (base.archive[i].files!.lit ?? []).map((x) => Math.max(x, 0.9 * reading))} : undefined)}) : base.archive,
    pane: planPane(L, base.pane!.lit, lines, nodes),
    paths: clear < 0.999 ? (base.paths ?? []).map((p) => fade(p, 1 - clear)) : [],
    sheets: clear < 0.999 ? (base.sheets ?? []).map((x) => ({...x, show: x.show * (1 - clear)})) : [],
    ...(fields.length ? {fields} : {}),
  };
  const fewTexts = few.texts.filter((x) => x.key.startsWith('few')).map((x) => fade(x, 1 - clear)).filter((x) => x.opacity > 0.004);
  const texts: TextView[] = [
    notebookText(filesCells(t, T), 1),
    ...yearLabels(L, YEAR0, {pull: (i) => spark.archive[i].pull, opacity: (i) => 1 - 0.6 * spark.archive[i].dim}),
    driverTag(1), ...executorTags(1),
    ...fewTexts,
    ...copyWords(t, T),
    ...pack.texts.filter((x) => x.opacity > 0.004),
  ];
  return sparkModel(spark, texts);
}
