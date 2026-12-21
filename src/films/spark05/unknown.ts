import {boomCamera, cueTime, ease, lerp, mixHex, type CamPose, type Word} from '../../story/kit';
import {type ModelState, type NotebookCell, type TextView, type V3} from '../../story/model';
import {STEEL, VIOLET, drawerAt, machines, paneAt, type PaneLine, type PaneNode, type PathView, type SheetView, type SparkState, type View} from '../../story/spark/model';
import {arc} from '../spark02/stages';
import {COST_TINT, NEUTRAL_TINT, paneWord} from '../spark04/stage';
import {BLOCK, BLOCK_H, BLOCK_W, BOX, CASE_TOP, COLS, DRAWER_OUT, GAUGE, RECEIPTS_EDGE, castLines, castNode, caseWord, dbCase, dirFile, flash, gaugeH, gaugeLines,
  planBoxes, span, sweepAt, topWord} from './parts';
import {CELL, FILE_ESTIMATE, printedLines, ranCell} from './run';
import {COST_VIEW, DB_ESTIMATE, L, notebookText, sparkModel, viewAt} from './stage';
import {SIZE_MARK, knownCells, knownState} from './known';
import type {Spark05Times} from './times';

// Scene 4, Unknown: a size Spark can't know. It starts on Known's last picture (Cost's view; the file's run as it ended: the
// copies, the specks, the broadcast line and its card, the gauge's hairline at 8.7 KB) and ends on Late's first picture,
// exactly (stage.ts, unknownEndState).
//   "Now the same directory, read from a database."                 the run's picture goes: the copies, the specks, the pane's
//                                                                   line and card, the file's cells; the database's read is
//                                                                   typed; the file under the card goes, and on "a database" a
//                                                                   steel case rises round the card and hides it: "database"
//   "Read this way, a table comes with no size."                    explain is typed; on "no size" the hairline goes, and a dashed
//                                                                   steel thread from the case to the gauge finds nothing
//   "So Spark assumes one far too big to copy: eight exbibytes."    explain runs and prints its two lines; a steel bar rises from
//                                                                   the gauge's foot through the level and off the top of the
//                                                                   pane: "8 EiB", with "8.0 EiB" lit in the print
//   "On its own, Spark won't copy a table unless it knows the table is small."   the level glows
//   "So the plan is a sort-merge join."                             the join is typed again (the same code); the plan's place on
//                                                                   the pane lights violet
//   "Both tables would be shuffled by store into two hundred partitions, so every receipt would cross to the task for its store:
//    Episode 4's cost, paid on four hundred thousand rows."         two blocks of 200 dashed boxes, the directory's and the
//                                                                   receipts', with dashed threads up to them from the case and
//                                                                   the drawer: "200 partitions"; threads from 2025's four pieces
//                                                                   into their block; on "Episode 4's cost" its edges turn amber:
//                                                                   "400,000"
//   "Then each partition's rows would be sorted by store, and the two sides merged."   a light runs through every box in order;
//                                                                   the blocks slide together, box into box; the collect is typed
// All of the plan stays dashed (it is only planned), and nothing on the table moves.

export type UnknownTimes = Record<'start' | 'same' | 'readFrom' | 'database' | 'read' | 'comes' | 'no' | 'size' | 'assumes' | 'far' | 'copy' | 'eight' | 'exbi' | 'onIts'
  | 'wont' | 'copyA' | 'unless' | 'small' | 'soPlan' | 'sortMerge' | 'join' | 'both' | 'shuffled' | 'two' | 'partitions' | 'every' | 'cross' | 'episode4' | 'cost'
  | 'paid' | 'rows' | 'then' | 'sorted' | 'byStore' | 'twoSides' | 'merged' | 'end', number>;
export function unknownTimes(words: Word[], start: number, end: number): UnknownTimes {
  const c = (phrase: string, which = 0) => cueTime(words, phrase, start, which);
  return {start, same: c('Now the same directory', 1), readFrom: c('directory read from a database', 1), database: c('from a database', 2), read: c('Read this way'),
    comes: c('a table comes with no', 2), no: c('comes with no size', 2), size: c('with no size', 2), assumes: c('So Spark assumes one', 2), far: c('one far too big', 1),
    copy: c('big to copy eight', 2), eight: c('copy eight exbibytes', 1), exbi: c('eight exbibytes', 1), onIts: c('On its own Spark'), wont: c("Spark won't copy a table", 1),
    copyA: c("won't copy a table", 1), unless: c('a table unless it knows', 2), small: c('the table is small', 3), soPlan: c('So the plan is a sort-merge'),
    sortMerge: c('is a sort-merge join', 2), join: c('a sort-merge join', 2), both: c('Both tables would be shuffled'), shuffled: c('would be shuffled by store', 2),
    two: c('into two hundred partitions', 1), partitions: c('two hundred partitions', 2), every: c('so every receipt would cross', 1), cross: c('receipt would cross to', 2),
    episode4: c("Episode 4's cost paid"), cost: c("Episode 4's cost paid", 2), paid: c('cost paid on four', 1), rows: c('hundred thousand rows', 2),
    then: c("Then each partition's rows"), sorted: c('would be sorted by store', 2), byStore: c('sorted by store and', 1), twoSides: c('the two sides merged', 1),
    merged: c('two sides merged', 2), end};
}

export function unknownCamera(t: number, S: Spark05Times): CamPose {
  const T = S.unknown, v = (time: number, view: View) => viewAt(T.start, time, view);
  return boomCamera([v(T.start, COST_VIEW), v(T.end, COST_VIEW)], t);
}

// ---- Known's last picture, computed once for a table of times
let memo: {S: Spark05Times; state: ModelState} | null = null;
const knownEnd = (S: Spark05Times) => (memo && memo.S === S ? memo.state : (memo = {S, state: knownState(S.known.end, S)}).state);

/** The middle of a block's foot, on the pane: where a table's dashed thread comes up to its 200 boxes. */
const blockFoot = (u0: number, n = 0.03): V3 => paneAt(L, u0 + BLOCK_W / 2, BOX.v0 - 0.02, n);
/** 2025's four pieces in the open drawer: each holds two of its eight files (Episodes 3 and 4), front to back. */
const PIECE_AT = (k: number): V3 => { const d = drawerAt(L, L.drawers - 1), z0 = d[2] + 0.1, z1 = d[2] + L.drawer.pull - 0.06; return [d[0], 0.4, lerp(z1, z0, (k + 0.5) / 4)]; };

/** The notebook in Unknown: the file's four cells go; the database's read, explain, the join and the collect are typed on their words. */
function unknownCells(t: number, T: UnknownTimes, S: Spark05Times): NotebookCell[] {
  const typing = (from: number, to: number) => { const ty = ease(from, to, t); return {type: ty, ...(ty > 0.004 && ty < 0.999 ? {cursor: 1} : {})}; };
  const grow = (a: number) => { const g = ease(a, a + 0.4, t); return {show: g, ...(g < 0.999 ? {grow: g} : {})}; };
  const opt = (k: string, x: number) => (x > 0.0005 ? {[k]: x} : {});
  // the file's cells fade, then close up
  const fade = ease(T.start + 0.1, T.start + 0.45, t), close = ease(T.start + 0.4, T.start + 0.85, t);
  const fileCells = knownCells(S.known.end, S.known, S.known.never - 0.3).slice(2);
  const cells: NotebookCell[] = [ranCell(CELL.receipts, 'plan'), ranCell(CELL.y2025, 'plan')];
  if (close < 0.999) cells.push(...fileCells.map((c) => (fade > 0 ? {...c, show: c.show * (1 - fade), ...(close > 0 ? {grow: 1 - close} : {})} : c)));
  if (t > T.start + 0.8) cells.push({code: CELL.storesDb.code, ...grow(T.start + 0.8), ...typing(T.start + 1.0, T.database - 0.05), kind: 'plan',
    ...opt('run', span(t, T.database - 0.05, T.database + 0.3, 0.15, 0.3)), ...opt('done', ease(T.database + 0.25, T.database + 0.55, t)),
    ...opt('focus', 0.5 * span(t, T.same - 0.05, T.read - 0.3, 0.3, 0.4))});
  if (t > T.read - 0.25) {
    const mark = span(t, T.eight - 0.05, T.exbi + 1.3, 0.25, 0.5);
    cells.push({code: CELL.explainDb.code, ...grow(T.read - 0.25), ...typing(T.read - 0.05, T.read + 0.6), kind: 'plan',
      ...opt('run', span(t, T.far - 0.1, T.far + 0.35, 0.15, 0.3)), ...opt('done', ease(T.far + 0.3, T.far + 0.6, t)),
      ...opt('focus', 0.5 * span(t, T.read - 0.25, T.onIts - 0.3, 0.3, 0.4)),
      printed: {lines: printedLines(CELL.explainDb), show: ease(T.far - 0.05, T.far + 0.5, t), ...(mark > 0.004 ? {marks: [{text: '8.0 EiB', tint: SIZE_MARK, on: mark}]} : {})}});
  }
  if (t > T.soPlan - 0.2) cells.push({code: CELL.joinDb.code, ...grow(T.soPlan - 0.2), ...typing(T.soPlan, T.sortMerge + 0.3), kind: 'plan',
    ...opt('run', span(t, T.sortMerge + 0.3, T.join + 0.5, 0.15, 0.3)), ...opt('done', ease(T.join + 0.4, T.join + 0.7, t)),
    ...opt('focus', 0.5 * span(t, T.soPlan - 0.2, T.then - 0.3, 0.3, 0.4))});
  if (t > T.merged + 0.25) cells.push({code: CELL.collectDb.code, ...grow(T.merged + 0.25), ...typing(T.merged + 0.45, T.merged + 1.15), kind: 'work'});
  return cells;
}

export function unknownState(t: number, S: Spark05Times): ModelState {
  const T = S.unknown, before = knownEnd(S), base = before.spark![0];
  const paths: PathView[] = [], sheets: SheetView[] = [], paneLines: PaneLine[] = [], paneNodes: PaneNode[] = [];

  // -- the file's run goes: the copies, the specks (and their indexes and checksums), the lookup table on the pane; the file
  // under the card goes just before the case rises
  const gone = ease(T.start + 0.1, T.start + 0.7, t), fileGone = ease(T.database - 0.6, T.database - 0.1, t);
  for (const s of base.sheets ?? []) {
    if (s.key === 'card') sheets.push(s);
    else if (s.key === 'dirFile') sheets.push(...dirFile((1 - fileGone) * s.show));
    else if (gone < 0.999) sheets.push(gone > 0 ? {...s, show: s.show * (1 - gone)} : s);
  }

  // -- the database: a steel case rises round the card and hides it; it lights as Spark asks it for a size
  const caseOn = ease(T.database - 0.1, T.database + 0.7, t), caseLit = 0.8 * flash(t, T.no - 0.1, 0.15, 0.7, 0.6);
  const workers = dbCase(caseOn, caseLit);
  // "no size": a dashed steel thread from the case to the gauge finds nothing, and fades
  const ask = ease(T.no - 0.15, T.size + 0.45, t) * 0.82, asked = ease(T.size + 0.5, T.size + 1.1, t);
  if (ask > 0.004 && asked < 0.999) {
    const b = paneAt(L, GAUGE.u, GAUGE.v0, 0.03);
    paths.push({key: 'askSize', pts: [CASE_TOP, [lerp(CASE_TOP[0], b[0], 0.4), 1.15, lerp(CASE_TOP[2], b[2], 0.55)], b], f: ask, tint: STEEL, dash: true, w: 0.012, gain: 1.4,
      opacity: 1 - asked});
  }

  // -- the gauge: the file's hairline goes on "no size"; on "far too big to copy" a bar rises through the level and off the pane;
  // the level glows on "won't copy a table"
  const hairGone = ease(T.no - 0.1, T.size + 0.2, t), rise = ease(T.far + 0.1, T.exbi + 0.1, t);
  const levelLit = 0.9 * flash(t, T.copyA - 0.1, 0.15, 0.9, 0.6);
  paneLines.push(...gaugeLines({level: 1, ...(levelLit > 0.0005 ? {levelLit} : {})}));
  if (hairGone < 0.999) paneLines.push(...gaugeLines({h: gaugeH(FILE_ESTIMATE), bar: 1 - hairGone}).filter((l) => l.key === 'gaugeBar'));
  if (rise > 0.004) {
    const bar = gaugeLines({h: rise > 0.999 ? gaugeH(DB_ESTIMATE) : lerp(0, gaugeH(DB_ESTIMATE), rise), bar: 1}).filter((l) => l.key === 'gaugeBar');
    // the level stays drawn over the bar (the order the contract has: level, bar, foot)
    paneLines.splice(1, 0, ...bar);
  }

  // -- Known's broadcast line and its node go with the run's picture
  if (gone < 0.999) {
    paneLines.push(...castLines(1).map((l) => (gone > 0 ? {...l, opacity: 1 - gone} : l)));
    paneNodes.push(...castNode(1 - gone));
  }

  // -- the sort-merge plan: its place lights violet; two blocks of 200 dashed boxes; every receipt's way into its block; edged
  // amber on "Episode 4's cost"; a light through every box on "sorted by store"; the two blocks slide together, box into box
  const place = ease(T.sortMerge - 0.05, T.join + 0.3, t) * (1 - ease(T.two - 0.1, T.partitions + 0.4, t));
  if (place > 0.004) {
    const u0 = BLOCK.dir - 0.07, u1 = BLOCK.receipts + BLOCK_W + 0.07, v0 = BOX.v0 - 0.05, v1 = BOX.v0 + BLOCK_H + 0.05;
    paneLines.push({key: 'planPlace', pts: [[u0, v0], [u1, v0], [u1, v1], [u0, v1], [u0, v0]], f: place, tint: VIOLET, dash: true, w: 0.012, gain: 1.6});
  }
  const appear = (c: number) => ease(T.two - 0.1 + 0.025 * c, T.two + 0.35 + 0.025 * c, t);
  const cost = ease(T.cost - 0.1, T.cost + 0.5, t);
  const merge = ease(T.twoSides - 0.05, T.merged + 0.45, t);
  const light = (t - (T.sorted - 0.1)) / 1.3 * (200 + 24) - 12;
  const lit = (j: number) => (t > T.sorted - 0.3 && t < T.sorted + 1.6 ? 0.9 * sweepAt(light, j, 12) : 0);
  const uDir = merge > 0.999 ? BLOCK.merged : lerp(BLOCK.dir, BLOCK.merged, merge), uRec = merge > 0.999 ? BLOCK.merged : lerp(BLOCK.receipts, BLOCK.merged, merge);
  const recTint = cost > 0.999 ? RECEIPTS_EDGE : mixHex(VIOLET, RECEIPTS_EDGE, cost);
  const boxes = planBoxes(
    (j) => { const a = appear(j % COLS); return a < 0.004 ? null : {u0: uDir, gain: 1.25 * a + lit(j)}; },
    (j) => { const a = appear(j % COLS); return a < 0.004 ? null : {u0: uRec, gain: 1.25 * a + lit(j), tint: recTint}; });
  // the threads: each table's way up to its block; then every receipt's, from 2025's four pieces
  const ways = ease(T.two, T.partitions + 0.5, t) * (1 - ease(T.then - 0.4, T.then + 0.2, t));
  if (ways > 0.004) {
    paths.push({key: 'dirWay', pts: arc(CASE_TOP, blockFoot(BLOCK.dir), 0.15), f: ways, tint: VIOLET, dash: true, w: 0.012, gain: 1.4});
    paths.push({key: 'receiptsWay', pts: arc(DRAWER_OUT, blockFoot(BLOCK.receipts), 0.15), f: ways, tint: VIOLET, dash: true, w: 0.012, gain: 1.4});
  }
  const crossOut = 1 - ease(T.then - 0.4, T.then + 0.2, t);
  if (crossOut > 0.004) for (let k = 0; k < 4; k++) {
    const f = ease(T.every - 0.05 + 0.1 * k, T.cross + 0.3 + 0.1 * k, t);
    if (f < 0.004) continue;
    const to = paneAt(L, BLOCK.receipts + (k * 5 + 2.5) * BOX.du, BOX.v0 - 0.02, 0.03);
    paths.push({key: `pieceWay${k}`, pts: arc(PIECE_AT(k), to, 0.2), f, tint: recTint, dash: true, w: 0.011, gain: 1.4 + 0.6 * cost, ...(crossOut < 0.999 ? {opacity: crossOut} : {})});
  }

  // -- the words: "8.7 KB" goes with its hairline; "database"; "8 EiB"; "200 partitions" and "400,000" over their blocks
  const words = 1 - ease(T.then + 0.2, T.then + 0.7, t);
  const texts: TextView[] = [
    notebookText(unknownCells(t, T, S), 1),
    ...before.texts.filter((x) => x.key !== 'notebook').map((x) => (x.key === 'estimateFile' ? {...x, opacity: x.opacity * (1 - hairGone)} : x)),
    caseWord(ease(T.database + 0.3, T.database + 0.7, t)),
    topWord('estimateTag', '8 EiB', ease(T.exbi - 0.15, T.exbi + 0.3, t)),
    // "200 partitions" over both blocks; it goes before "400,000" comes over the receipts' block, so the two never read as one
    paneWord('partitionsWord', (BLOCK.dir + BLOCK.receipts + BLOCK_W) / 2, BOX.v0 + BLOCK_H + 0.14, '200 partitions',
      ease(T.partitions - 0.1, T.partitions + 0.3, t) * (1 - ease(T.episode4 - 0.6, T.episode4 - 0.1, t)), {align: 'center', tint: NEUTRAL_TINT}),
    paneWord('rowsCost', BLOCK.receipts + BLOCK_W / 2, BOX.v0 + BLOCK_H + 0.14, '400,000', ease(T.paid + 0.2, T.paid + 0.55, t) * words, {align: 'center', tint: COST_TINT}),
  ];

  const spark: SparkState = {
    ...base,
    machines: machines(L, {tray: () => 1, work: () => 0}),
    parts: [], sheets,
    pane: {...base.pane!, lines: paneLines, nodes: paneNodes},
    workers,
    ...(boxes ? {fields: [boxes]} : {}),
    ...(paths.length ? {paths} : {}),
  };
  if (!boxes) delete spark.fields;
  if (!paths.length) delete spark.paths;
  delete spark.chips;
  return sparkModel(spark, texts.filter((x) => x.opacity > 0.004 || x.key === 'notebook'));
}
