import {boomCamera, cueTime, ease, lerp, mixHex, type CamPose, type Word} from '../../story/kit';
import {CYAN, type ModelState, type NotebookCell, type TextView, type V3} from '../../story/model';
import {AMBER, PART, STEEL, between, broadcast, machineAt, machines, paneAt, slotAt, type ChipView, type PaneLine, type PaneNode, type PartView, type PathView,
  type SheetView, type SparkState, type View} from '../../story/spark/model';
import {arc, task} from '../spark02/stages';
import {trayEdgePts} from '../spark04/dies';
import {NEUTRAL_TINT} from '../spark04/stage';
import {mapStage} from './mapstage';
import {COPY, DIR_FILE_AT, DIR_FILE_OUT, GAUGE, PANE_CARD, bytesOn, castLines, castNode, dirFile, drawerEdge, fileTop, flash, footWord, gaugeH, gaugeLines,
  limitWord, span, trayMid} from './parts';
import {FILE_CORE, FILE_OUT} from './places';
import {CELL, FILE_DIR_TASK, FILE_ESTIMATE, FILE_FINAL_TASK, FILE_MAP_TASKS, PARTIAL_BYTES, printedLines, ranCell} from './run';
import {COST_VIEW, L, notebookText, sparkModel, viewAt} from './stage';
import {FILE_TASKS, WIDE_VIEW} from './twice';
import {guessesState} from './guesses';
import type {Spark05Times} from './times';

// Scene 3, Known: a size Spark knows. It starts on Guesses' last picture (the whole table; the card; the gauge's empty frame on
// the pane). The run is the drawn join from the file (run.ts), its events in its own order, stretched to the words; no time is
// drawn.
//   "First, the directory read from its file."                     Cost's view, the notebook beside the model: the receipts'
//                                                                   read and filter, already run; the file's read is typed, and
//                                                                   the file appears under the card
//   "For a table read from files, Spark's estimate comes from the size of the files."   a steel thread from the file to the gauge
//   "Ask for it, and the notebook prints eight point seven kilobytes: the size of its file."   explain is typed and run (violet:
//                                                                   it only plans) and prints its two lines; "8.7 KiB" lights in
//                                                                   them; the estimate lands at the gauge's foot as a hairline:
//                                                                   "8.7 KB"; on "the size of its file" the file and the mark glow
//   "Spark copies a side of a join that it estimates at ten megabytes or less."   the level glows far above the hairline: "10 MB"
//   "So the plan is a broadcast join, made before anything runs."   the join is typed (violet); Episode 0's broadcast line is
//                                                                   drawn on the pane; nothing on the table moves
//   "The driver collects the directory, builds it into a lookup table, and sends one copy to each executor."   the collect runs:
//                                                                   one task reads the file (a cyan thread) and its rows rise to
//                                                                   the pane, where a small card forms at the line's start; a
//                                                                   copy comes down to each bench
//   "Each task reads its piece of twenty twenty-five and finds every receipt's region in its executor's copy."   the four tasks
//                                                                   fill where the run placed them, from 2025's files; each
//                                                                   executor's copy glows
//   "Each task adds up its own receipts by region, so only twenty partial totals cross the network: five regions from each of
//    four tasks."                                                   each pile sinks into five small numbers, which sink into its
//                                                                   tray as a speck; one task on executor 1 takes them: the other
//                                                                   executor's on high arcs with bytes moving, its own on low arcs
//                                                                   from its own tray; "20 partial totals"; they glow five by five
//   "The receipts never move."                                     the drawer's files glow; the trays hold only specks
// Known's sentence says twenty cross; the run fetched ten across the network and read ten on the task's own executor, and the
// picture shows the run (the maker kept the recording).

export type KnownTimes = Record<'start' | 'readFrom' | 'file' | 'forA' | 'sizeOf' | 'files' | 'ask' | 'prints' | 'eight' | 'kilobytes' | 'sizeOfIts' | 'itsFile'
  | 'copies' | 'ten' | 'less' | 'soPlan' | 'broadcast' | 'bjoin' | 'made' | 'runs' | 'driver' | 'collects' | 'builds' | 'lookup' | 'table' | 'oneCopy' | 'toEach'
  | 'eachTask' | 'reads' | 'finds' | 'copy' | 'adds' | 'byRegion' | 'twenty' | 'cross' | 'fiveRegions' | 'fourTasks' | 'never' | 'move' | 'end', number>;
export function knownTimes(words: Word[], start: number, end: number): KnownTimes {
  const c = (phrase: string, which = 0) => cueTime(words, phrase, start, which);
  return {start, readFrom: c('directory read from its file', 1), file: c('read from its file', 3), forA: c('For a table read from files'),
    sizeOf: c('from the size of the files', 2), files: c('the size of the files', 3), ask: c('Ask for it and'), prints: c('the notebook prints eight', 2),
    eight: c('prints eight point seven', 1), kilobytes: c('point seven kilobytes', 2), sizeOfIts: c('the size of its file', 1), itsFile: c('size of its file', 3),
    copies: c('Spark copies a side'), ten: c('at ten megabytes or less', 1), less: c('megabytes or less', 2), soPlan: c('So the plan is a broadcast'),
    broadcast: c('is a broadcast join made', 2), bjoin: c('broadcast join made', 1), made: c('join made before anything', 1), runs: c('made before anything runs', 3),
    driver: c('The driver collects the directory'), collects: c('driver collects the directory', 1), builds: c('builds it into a lookup'), lookup: c('a lookup table and', 1),
    table: c('lookup table and sends', 1), oneCopy: c('sends one copy to', 1), toEach: c('copy to each executor', 1), eachTask: c('Each task reads its piece'),
    reads: c('task reads its piece', 1), finds: c("and finds every receipt's region", 1), copy: c("in its executor's copy", 2), adds: c('Each task adds up its own', 2),
    byRegion: c('receipts by region so', 1), twenty: c('only twenty partial totals', 1), cross: c('partial totals cross the network', 2),
    fiveRegions: c('five regions from each of four tasks'), fourTasks: c('of four tasks', 1), never: c('The receipts never move', 2), move: c('receipts never move', 2), end};
}

// ---- the camera: from the whole table round to Cost's view as the notebook comes beside the model; held there
export function knownCamera(t: number, S: Spark05Times): CamPose {
  const T = S.known, v = (time: number, view: View) => viewAt(T.start, time, view);
  return boomCamera([v(T.start, WIDE_VIEW), v(T.start + 1.8, COST_VIEW), v(T.end, COST_VIEW)], t);
}

// ---- Guesses' last picture, computed once for a table of times
let memo: {S: Spark05Times; state: ModelState} | null = null;
export const guessesEnd = (S: Spark05Times) => (memo && memo.S === S ? memo.state : (memo = {S, state: guessesState(S.guesses.end, S)}).state);

/** The share of a pile the broadcast's read holds: the directory's 2,000 rows against a piece of 2025's (Late's thin pile). */
const THIN = FILE_DIR_TASK.task.records / FILE_MAP_TASKS[0].task.records;
/** The last task's twenty partial totals against a piece of 2025's: too little to fill anything (a flat card of light). */
const FINAL_FILL = 0.004;
/** The size a print's mark lights in: a measure, so steel, brightened. */
export const SIZE_MARK = mixHex(STEEL, '#ffffff', 0.45);
const FILE_TOP_AT: V3 = [DIR_FILE_AT[0], DIR_FILE_AT[1] + 0.02, DIR_FILE_AT[2] + 0.1];
const DIR_SLOT = slotAt(L, FILE_DIR_TASK.m, FILE_CORE.dir), FINAL_SLOT = slotAt(L, FILE_FINAL_TASK.m, FILE_CORE.final);

/** The notebook in Known: the receipts' cells, run; the directory's read from its file, explain, the join and the collect, each
 *  typed on its words (Unknown takes these four away). */
export function knownCells(t: number, T: KnownTimes, finalDone: number): NotebookCell[] {
  const typing = (from: number, to: number) => { const ty = ease(from, to, t); return {type: ty, ...(ty > 0.004 && ty < 0.999 ? {cursor: 1} : {})}; };
  const grow = (a: number) => { const g = ease(a, a + 0.4, t); return {show: g, ...(g < 0.999 ? {grow: g} : {})}; };
  const opt = (k: string, x: number) => (x > 0.0005 ? {[k]: x} : {});
  const cells: NotebookCell[] = [ranCell(CELL.receipts, 'plan'), ranCell(CELL.y2025, 'plan')];
  if (t > T.readFrom - 0.3) cells.push({code: CELL.storesFile.code, ...grow(T.readFrom - 0.3), ...typing(T.readFrom - 0.1, T.file + 0.15), kind: 'plan',
    ...opt('run', span(t, T.file + 0.15, T.file + 0.5, 0.15, 0.3)), ...opt('done', ease(T.file + 0.45, T.file + 0.75, t)), ...opt('focus', 0.5 * span(t, T.readFrom - 0.3, T.ask - 0.3, 0.3, 0.4))});
  if (t > T.ask - 0.2) {
    const mark = Math.max(span(t, T.eight - 0.05, T.kilobytes + 0.8, 0.25, 0.5), flash(t, T.sizeOfIts - 0.05, 0.15, 0.6, 0.6));
    cells.push({code: CELL.explainFile.code, ...grow(T.ask - 0.2), ...typing(T.ask, T.ask + 0.7), kind: 'plan',
      ...opt('run', span(t, T.prints - 0.15, T.prints + 0.3, 0.15, 0.3)), ...opt('done', ease(T.prints + 0.25, T.prints + 0.55, t)),
      ...opt('focus', 0.5 * span(t, T.ask - 0.2, T.copies - 0.3, 0.3, 0.4)),
      printed: {lines: printedLines(CELL.explainFile), show: ease(T.prints - 0.05, T.prints + 0.5, t), ...(mark > 0.004 ? {marks: [{text: '8.7 KiB', tint: SIZE_MARK, on: mark}]} : {})}});
  }
  if (t > T.soPlan - 0.2) cells.push({code: CELL.join.code, ...grow(T.soPlan - 0.2), ...typing(T.soPlan, T.broadcast + 0.2), kind: 'plan',
    ...opt('run', span(t, T.broadcast + 0.2, T.bjoin + 0.4, 0.15, 0.3)), ...opt('done', ease(T.bjoin + 0.3, T.bjoin + 0.6, t)),
    ...opt('focus', 0.5 * span(t, T.soPlan - 0.2, T.driver - 0.3, 0.3, 0.4))});
  if (t > T.driver - 0.35) cells.push({code: CELL.collect.code, ...grow(T.driver - 0.35), ...typing(T.driver - 0.15, T.collects + 0.05), kind: 'work',
    ...opt('run', span(t, T.collects + 0.05, finalDone, 0.25, 0.4)), ...opt('done', ease(finalDone + 0.2, finalDone + 0.6, t)),
    ...opt('focus', 0.5 * span(t, T.driver - 0.3, T.eachTask, 0.3, 0.5))});
  return cells;
}

export function knownState(t: number, S: Spark05Times): ModelState {
  const T = S.known, before = guessesEnd(S), base = before.spark![0];
  const parts: PartView[] = [], paths: PathView[] = [], chips: ChipView[] = [], sheets: SheetView[] = [...(base.sheets ?? [])];
  const paneLines: PaneLine[] = [], paneNodes: PaneNode[] = [];
  const work = [[0, 0], [0, 0]], trayLit = [0, 0];
  const finalDone = T.never - 0.3;

  // -- the directory's file, under the card; it glows on "the size of the files" and on "the size of its file"
  const fileGlow = Math.max(0.6 * flash(t, T.sizeOf - 0.05, 0.15, 0.8, 0.6), flash(t, T.sizeOfIts - 0.05, 0.15, 0.6, 0.6));
  sheets.push(...dirFile(ease(T.file - 0.15, T.file + 0.35, t), fileGlow));
  // its size, read by the plan: a steel thread from the file to the gauge's foot
  const sized = ease(T.sizeOf - 0.05, T.files + 0.3, t) * (1 - ease(T.itsFile + 0.4, T.itsFile + 1.0, t));
  if (sized > 0.004) {
    const b = paneAt(L, GAUGE.u, GAUGE.v0, 0.03);
    paths.push({key: 'fileSize', pts: [FILE_TOP_AT, [lerp(FILE_TOP_AT[0], b[0], 0.4), 1.1, lerp(FILE_TOP_AT[2], b[2], 0.55)], b], f: sized, tint: STEEL, dash: false, w: 0.012, gain: 1.4});
  }

  // -- the gauge: the level (from Guesses), the estimate's hairline at its foot, the level lit on "ten megabytes or less"
  const hairLit = 0.8 * flash(t, T.sizeOfIts - 0.05, 0.15, 0.6, 0.6) + 0.5 * flash(t, T.kilobytes - 0.1, 0.15, 0.5, 0.5);
  const levelLit = 0.9 * flash(t, T.ten - 0.05, 0.15, 0.9, 0.6);
  paneLines.push(...gaugeLines({level: 1, levelLit, h: gaugeH(FILE_ESTIMATE), bar: ease(T.kilobytes - 0.3, T.kilobytes + 0.1, t), barLit: 0.6 + hairLit}));

  // -- the plan: Episode 0's broadcast line, drawn on "broadcast join"; it brightens on "made before anything runs"
  const cast = ease(T.broadcast - 0.1, T.broadcast + 0.9, t), castLit = 0.6 * flash(t, T.made - 0.05, 0.15, 0.6, 0.6);
  paneLines.push(...castLines(cast, castLit > 0.004 ? {gain: 1.7 + castLit} : {}));
  paneNodes.push(...castNode(ease(T.broadcast - 0.2, T.broadcast + 0.25, t)));

  // -- the collect: the broadcast's read of the directory, one task, reading the file; its rows rise to the pane
  {
    const come = ease(T.collects - 0.1, T.collects + 0.25, t), full = ease(T.collects + 0.15, T.collects + 0.9, t), off = ease(T.table, T.table + 0.4, t);
    if (come * (1 - off) > 0.004) parts.push(task('knownDir', DIR_SLOT, full < 0.004 ? {...PART.planned, plan: come * (1 - off)}
      : {...between(PART.planned, PART.working, Math.min(1, full * 3)), fill: Math.max(0.004, THIN * full) * (1 - off), glow: 0.9 * (1 - off)}, 1));
    work[FILE_DIR_TASK.m][FILE_CORE.dir] += span(t, T.collects + 0.15, T.table, 0.25, 0.4);
    const thread = ease(T.collects - 0.05, T.collects + 0.5, t) * (1 - ease(T.lookup - 0.3, T.lookup + 0.2, t));
    if (thread > 0.004) paths.push({key: 'readFile', pts: arc(DIR_FILE_OUT, [DIR_SLOT[0], DIR_SLOT[1] + 0.12, DIR_SLOT[2]], 0.4), f: thread, tint: CYAN, dash: true, w: 0.012, gain: 1.3});
    const upOn = span(t, T.builds - 0.4, T.table + 0.4, 0.35, 0.45);
    if (upOn > 0.004) {
      const pts = arc([DIR_SLOT[0], DIR_SLOT[1] + 0.1, DIR_SLOT[2]], [PANE_CARD[0], PANE_CARD[1] - 0.12, PANE_CARD[2] + 0.04], 0.5);
      paths.push({key: 'rowsUp', pts, f: Math.min(1, ease(T.builds - 0.4, T.builds + 0.05, t)), tint: AMBER, dash: false, w: 0.014, gain: 1.5, opacity: upOn});
      bytesOn(chips, 'rowsUpBytes', pts, t, T.builds - 0.2, upOn, 0.4);
    }
  }
  // the lookup table on the pane, and the copies it sends down: one to each bench; they glow as each executor's tasks look in them
  const cardOn = ease(T.lookup - 0.1, T.lookup + 0.35, t);
  if (cardOn > 0.004) sheets.push({key: 'paneCard', at: PANE_CARD, ...COPY, show: cardOn, stand: 1, ...(flash(t, T.lookup, 0.15, 0.6, 0.6) > 0.0005 ? {glow: 0.4 * flash(t, T.lookup, 0.15, 0.6, 0.6)} : {})});
  const flown = (m: number) => ease(T.oneCopy + 0.22 * m, T.oneCopy + 1.25 + 0.22 * m, t);
  const copyGlow = Math.max(0.5 * flash(t, T.oneCopy + 1.1, 0.1, 0.4, 0.5), 0.9 * flash(t, T.finds - 0.05, 0.15, 1.2, 0.7), 0.6 * flash(t, T.copy - 0.05, 0.15, 0.5, 0.6));
  if (flown(0) > 0.001) sheets.push(...broadcast(L, PANE_CARD, flown, COPY).map((c) => (copyGlow > 0.0005 ? {...c, glow: copyGlow} : c)));

  // -- the receipts' four tasks, as the run placed them: each reads its piece, adds up its own by region, and its five small
  // numbers sink into its tray as a speck
  const lightIn = (p: number) => flash(t, T.fiveRegions - 0.05 + 0.45 * p, 0.12, 0.3, 0.45);
  const four = mapStage('known', t, FILE_TASKS, 'totals', {come: T.eachTask - 0.1, work: T.reads - 0.1, fill: 1.3,
    shrink: FILE_TASKS.map((_, p) => T.adds + 0.08 * p), done: FILE_TASKS.map((_, p) => T.byRegion + 0.3 + 0.08 * p), numbersLit: T.byRegion - 0.05},
  {lit: () => 0.5 * flash(t, T.eachTask - 0.05, 0.15, 1.0, 0.6), fileGlow: (p) => 1.2 * lightIn(p)});
  parts.push(...four.parts); chips.push(...four.chips); paths.push(...four.paths); sheets.push(...four.sheets);
  four.work.forEach((w, m) => w.forEach((x, c) => { work[m][c] += x; }));
  four.trayLit.forEach((x, m) => { trayLit[m] = Math.max(trayLit[m], x); });

  // -- the twenty partial totals: one task takes them, the other executor's fetched (high arcs, bytes moving), its own executor's
  // read where they lie (low arcs); they glow five by five
  {
    const come = ease(T.twenty - 0.15, T.twenty + 0.2, t), full = ease(T.twenty + 0.1, T.twenty + 0.8, t), off = ease(finalDone, finalDone + 0.5, t);
    if (come * (1 - off) > 0.004) parts.push(task('knownFinal', FINAL_SLOT, full < 0.004 ? {...PART.planned, plan: come * (1 - off)}
      : {...between(PART.planned, PART.working, Math.min(1, full * 3)), fill: FINAL_FILL * (1 - off), glow: 0.9 * (1 - off)}, 1));
    work[FILE_FINAL_TASK.m][FILE_CORE.final] += span(t, T.twenty + 0.1, finalDone, 0.3, 0.4);
    FILE_MAP_TASKS.forEach((r, p) => {
      const local = r.m === FILE_FINAL_TASK.m, top = fileTop(FILE_OUT[`r${p}`], PARTIAL_BYTES[p]);
      const pts = arc([top[0], top[1] + 0.03, top[2]], [FINAL_SLOT[0], FINAL_SLOT[1] + 0.08, FINAL_SLOT[2]], local ? 0.28 : 0.62);
      const shown = span(t, T.twenty + 0.05 * p, finalDone, 0.45, 0.5);
      if (shown < 0.004) return;
      paths.push({key: `partials${p}`, pts, f: Math.min(1, ease(T.twenty + 0.05 * p, T.twenty + 0.55 + 0.05 * p, t)), tint: AMBER, dash: false, w: 0.015,
        gain: (local ? 1.2 : 1.6) + 1.2 * lightIn(p), opacity: shown});
      if (!local) bytesOn(chips, `partialBytes${p}`, pts, t, T.twenty + 0.35, shown, 0.13 * p);
    });
  }

  // -- "The receipts never move": the drawer lights; the trays hold only specks
  const drawerLit = flash(t, T.never - 0.05, 0.15, 0.7, 0.6);
  if (drawerLit > 0.004) paths.push(drawerEdge(drawerLit));
  const specks = flash(t, T.move + 0.05, 0.15, 0.6, 0.6);
  trayLit[0] = Math.max(trayLit[0], specks); trayLit[1] = Math.max(trayLit[1], specks);
  trayLit.forEach((x, m) => { if (x > 0.004) paths.push({key: `trayEdge${m}`, ...trayEdgePts(m), opacity: x}); });

  // -- the words
  const nbOn = ease(T.start + 0.9, T.start + 1.6, t);
  const texts: TextView[] = [
    notebookText(knownCells(t, T, finalDone), nbOn),
    ...before.texts.filter((x) => x.key !== 'notebook' && !['rowsWord', 'kbWord'].includes(x.key)),
    footWord('estimateFile', '8.7 KB', ease(T.kilobytes - 0.1, T.kilobytes + 0.3, t)),
    limitWord(ease(T.ten - 0.05, T.ten + 0.35, t)),
    {key: 'partialsWord', at: [machineAt(L, 1)[0] + 0.36, 0.2, trayMid(1)[2] + 0.05], style: 'count', align: 'left', dx: 8, text: '20 partial totals', tint: NEUTRAL_TINT,
      opacity: ease(T.twenty + 0.3, T.twenty + 0.65, t) * (1 - ease(T.fourTasks + 0.6, T.fourTasks + 1.1, t))},
  ];

  const spark: SparkState = {
    ...base,
    machines: machines(L, {tray: () => 1, work: (m, c) => Math.min(1, work[m][c])}),
    parts, sheets,
    pane: {...base.pane!, lines: paneLines, nodes: paneNodes},
    ...(paths.length ? {paths} : {}), ...(chips.length ? {chips} : {}),
  };
  if (!paths.length) delete spark.paths;
  if (!chips.length) delete spark.chips;
  return sparkModel(spark, texts.filter((x) => x.opacity > 0.004 || x.key === 'notebook'));
}
