import {boomCamera, cueTime, ease, lerp, type CamPose, type Word} from '../../story/kit';
import {CYAN, MONEY, type ModelState, type NotebookCell, type TextView, type V3} from '../../story/model';
import {AMBER, PART, STEEL, VIOLET, between, broadcast, drawerAt, machines, paneAt, slotAt, type ChipView, type FieldItem, type FieldView, type PaneLine,
  type PaneNode, type PartView, type PathView, type SheetView, type SparkState, type View} from '../../story/spark/model';
import {arc, task} from '../spark02/stages';
import {trayEdgePts} from '../spark04/dies';
import {NEUTRAL_TINT} from '../spark04/stage';
import {mapStage, type MapTask} from './mapstage';
import {CAST, CASE_TOP, COPY, DRAWER_OUT, GAUGE, PANE_CARD, bytesOn, castLines, castNode, dbCase, dirFile, flash, footWord, gaugeH, gaugeLines,
  span, topWord} from './parts';
import {BACK_AT, HINT_AT} from './places';
import {BACK, CELL, DIR_REAL, FILE_ESTIMATE, HINT, MORE_CELLS, TOTALS_ESTIMATE, printedLines, ranCell} from './run';
import {COST_VIEW, DB_ESTIMATE, L, notebookText, paneWord, sparkModel, viewAt} from './stage';
import {lateState} from './late';
import type {Spark05Times} from './times';

// Scene 6, Hint: tell Spark before it plans; or keep the small table in files; and the same trap for a small table Spark sizes
// wrongly (Episode 4's totals, estimated from all ten years). It starts on Late's last picture (the case round the card, the 78 KB
// hairline on the gauge, the broadcast line with its lookup table, a copy on each bench, the stacks in the trays). The runs are
// the hint's (run.ts: HINT) and Episode 4's totals joined back (BACK), each in its own order, stretched to the words; no time is
// drawn.
//   "So tell Spark before it plans."              Late's run goes (its stacks, copies, lookup table and line); before it plans,
//                                                  Spark knows only the database's estimate: the bar rises back to 8 EiB; the
//                                                  plan's place glows
//   "Wrap the directory in broadcast, and the plan copies it from the start. Not one receipt is written."   the join and collect
//                                                  close up; the hint is typed, "broadcast" lit; the broadcast line is drawn on
//                                                  "the plan copies it", the gauge still at 8 EiB; the collect runs as this run
//                                                  did: one task on executor 0 reads the case, its rows rise to the pane, a copy
//                                                  comes down to each bench; the four tasks add up their own and leave specks;
//                                                  on "written" the trays glow, all but empty
//   "Or keep a small table where Spark can size it: in files."   the run goes and the directory's cells close; the case sinks;
//                                                  on "in files" the file is back under the card, its read is typed, and the bar
//                                                  falls to the file's hairline: "8.7 KB"
//   "The same trap catches a small table that Spark sizes wrongly, like one built from a huge one."   the gauge glows on "sizes
//                                                  wrongly"
//   "Episode 4's totals are two thousand rows, but Spark estimates them from all ten years of receipts: about a hundred and sixty
//    megabytes."                                   the totals' cell is typed; a thread from 2025's drawer to a small block of
//                                                  2,000 green cells by the drawer: "2,000 rows"; the ten drawers' fronts glow and a
//                                                  steel thread runs from them to the gauge; the bar rises past the level and off
//                                                  the pane: "about 160 MB"
//   "Join them back to the receipts, and every receipt is shuffled again."   the join back and its collect are typed; the
//                                                  receipts' four tasks fill, turn amber and sink into the trays as stacks

export type HintTimes = Record<'start' | 'so' | 'before' | 'plans' | 'wrap' | 'inBroadcast' | 'plan' | 'copies' | 'fromStart' | 'startW' | 'notOne' | 'written'
  | 'or' | 'small' | 'canSize' | 'inFiles' | 'files' | 'same' | 'wrongly' | 'ep4' | 'totalsW' | 'twoThousand' | 'rows' | 'estimates' | 'allTen' | 'years'
  | 'hundred' | 'sixty' | 'megabytes' | 'join' | 'receipts' | 'every' | 'shuffled' | 'again' | 'end', number>;
export function hintTimes(words: Word[], start: number, end: number): HintTimes {
  const c = (phrase: string, which = 0) => cueTime(words, phrase, start, which);
  return {start, so: c('So tell Spark before it plans'), before: c('before it plans'), plans: c('before it plans', 2), wrap: c('Wrap the directory in broadcast'),
    inBroadcast: c('directory in broadcast and', 2), plan: c('and the plan copies it', 2), copies: c('the plan copies it', 2), fromStart: c('from the start'),
    startW: c('from the start', 2), notOne: c('Not one receipt is written'), written: c('receipt is written', 2), or: c('Or keep a small table'),
    small: c('keep a small table', 2), canSize: c('where Spark can size it', 3), inFiles: c('it in files', 1), files: c('in files The same', 1),
    same: c('The same trap catches'), wrongly: c('Spark sizes wrongly', 1), ep4: c("Episode 4's totals are"), totalsW: c("4's totals are two", 1),
    twoThousand: c('are two thousand rows', 1), rows: c('two thousand rows but', 2), estimates: c('Spark estimates them', 1), allTen: c('from all ten years', 1),
    years: c('all ten years of', 2), hundred: c('about a hundred and sixty', 2), sixty: c('hundred and sixty megabytes', 2), megabytes: c('sixty megabytes', 1),
    join: c('Join them back to the receipts'), receipts: c('back to the receipts and', 3), every: c('and every receipt is shuffled', 1),
    shuffled: c('is shuffled again', 1), again: c('shuffled again', 1), end};
}

// ---- the camera: Cost's view, held (the notebook beside the model)
export function hintCamera(t: number, S: Spark05Times): CamPose {
  const T = S.hint, v = (time: number, view: View) => viewAt(T.start, time, view);
  return boomCamera([v(T.start, COST_VIEW), v(T.end, COST_VIEW)], t);
}

// ---- Late's last picture, computed once for a table of times
let memo: {S: Spark05Times; state: ModelState} | null = null;
export const lateEnd = (S: Spark05Times) => (memo && memo.S === S ? memo.state : (memo = {S, state: lateState(S.late.end, S)}).state);

// ---- the runs' tasks, as each placed them (places.ts)
const HINT_TASKS: MapTask[] = HINT.map.map((r, p) => ({p, m: r.m, c: HINT_AT.core[`r${p}`], slot: slotAt(L, r.m, HINT_AT.core[`r${p}`]), out: HINT_AT.out[`r${p}`],
  bytes: HINT.written[p]}));
export const BACK_TASKS: MapTask[] = BACK.map.map((r, p) => ({p, m: r.m, c: BACK_AT.core[`r${p}`], slot: slotAt(L, r.m, BACK_AT.core[`r${p}`]), out: BACK_AT.out[`r${p}`],
  bytes: BACK.written[p]}));
const BACK_FINISH = [...BACK.map.keys()].sort((a, b) => BACK.map[a].to - BACK.map[b].to || a - b);
const HINT_DIR_SLOT = slotAt(L, HINT.dir!.m, HINT_AT.core.dir);
/** The share of a pile the directory's read holds: its 2,000 rows against a piece of 2025's. */
const THIN = HINT.dir!.task.records / HINT.map[0].task.records;

// ---- Episode 4's totals: a small block of 2,000 green cells lying by 2025's drawer, column by column (Episode 4 laid its 2,000
// totals out the same way, larger). Its outlines are the table's rows; filled, they are computed (Kept).
export const TOTALS_GRID = {cols: 50, rows: 40, pitch: 0.022, cell: 0.017, at: [2.3, -0.7] as [number, number]};
export const totalsCellAt = (g: number): [number, number] => {
  const G = TOTALS_GRID, col = Math.floor(g / G.rows), row = g % G.rows;
  return [G.at[0] + (col + 0.5 - G.cols / 2) * G.pitch, G.at[1] + (row + 0.5 - G.rows / 2) * G.pitch];
};
export const TOTALS_IN: V3 = [TOTALS_GRID.at[0], 0.03, TOTALS_GRID.at[1] - (TOTALS_GRID.rows / 2) * TOTALS_GRID.pitch + 0.06];
/** The block: each cell's outline (shown: how far the block has come, column by column), and its green (fill 0..1). */
export function totalsBlock(shown: number, o: {fill?: (g: number) => number; gain?: number; glow?: number} = {}): FieldView | null {
  const G = TOTALS_GRID, n = G.cols * G.rows, items: FieldItem[] = [];
  if (shown < 0.004) return null;
  for (let g = 0; g < n; g++) {
    const col = Math.floor(g / G.rows), on = Math.min(1, Math.max(0, shown * (G.cols + 6) - col) / 6);
    if (on < 0.004) continue;
    const f = o.fill?.(g) ?? 0;
    items.push({at: totalsCellAt(g), w: G.cell, d: G.cell, gain: (o.gain ?? 1.1) * on * (1 - 0.4 * f), tint: MONEY,
      ...(f > 0.004 ? {blocks: [{at: [0, 0], w: G.cell - 0.004, d: G.cell - 0.004, h: 0.002, tint: MONEY, gain: f * on * (0.75 + 0.6 * (o.glow ?? 0))}]} : {})});
  }
  return items.length ? {key: 'totalsBlock', on: 'table', items, line: 0.0026} : null;
}
export const TOTALS_WORD_AT: V3 = [TOTALS_GRID.at[0], 0.03, TOTALS_GRID.at[1] + (TOTALS_GRID.rows / 2) * TOTALS_GRID.pitch + 0.08];

/** The ten drawers' fronts, lit (Spark's estimate counts all ten years' files): a steel line round each front. */
export function frontsLit(opacity: number): PathView[] {
  if (opacity < 0.004) return [];
  return Array.from({length: L.drawers}, (_, i): PathView => {
    const d = drawerAt(L, i), z = d[2] + (i === L.drawers - 1 ? L.drawer.pull : 0) + 0.012, hw = L.drawer.w / 2 + 0.015, y0 = 0.015, y1 = L.drawer.h + 0.015;
    return {key: `front${i}`, pts: [[d[0] - hw, y0, z], [d[0] + hw, y0, z], [d[0] + hw, y1, z], [d[0] - hw, y1, z], [d[0] - hw, y0, z]], f: 1, tint: STEEL, dash: false,
      w: 0.012, gain: 1.7, opacity};
  });
}
/** Where the estimate's thread leaves the archive: over the middle of the drawers' fronts. */
const FRONTS_TOP: V3 = [0, L.drawer.h + 0.08, drawerAt(L, 0)[2] + 0.05];

/** The gauge lit as a whole (Spark's sizes): a steel frame round its level, its foot and the words beside them. */
export const gaugeFrame = (opacity: number): PaneLine => {
  const u0 = GAUGE.level[0] - 0.62, u1 = GAUGE.level[1] + 0.12, v0 = GAUGE.v0 - 0.1, v1 = GAUGE.v0 + GAUGE.lim + 0.14;
  return {key: 'gaugeFrame', pts: [[u0, v0], [u1, v0], [u1, v1], [u0, v1], [u0, v0]], f: 1, tint: STEEL, dash: false, w: 0.014, gain: 1.8, opacity};
};
/** The totals' estimate beside the bar that runs off the pane (right of it: the words are longer than "8 EiB"). */
export const totalsWord = (opacity: number): TextView => paneWord('totalsTag', GAUGE.u + 0.12, 1.5, 'about 160 MB', opacity, {align: 'left'});
/** A gauge bar's height between two sizes, along a log scale (exact at both ends). */
const between2 = (a: number, b: number, f: number) => (f < 1e-9 ? gaugeH(a) : f > 1 - 1e-9 ? gaugeH(b) : Math.exp(lerp(Math.log(gaugeH(a)), Math.log(gaugeH(b)), f)));

export function hintState(t: number, S: Spark05Times): ModelState {
  const T = S.hint, before = lateEnd(S), base = before.spark![0];
  const parts: PartView[] = [], paths: PathView[] = [], chips: ChipView[] = [], sheets: SheetView[] = [];
  const paneLines: PaneLine[] = [], paneNodes: PaneNode[] = [], fields: FieldView[] = [];
  const work = [[0, 0], [0, 0]], trayLit = [0, 0];

  // -- Late's run goes: its stacks, its lookup table and copies, its broadcast line
  const clear = ease(T.start + 0.05, T.start + 0.7, t);
  for (const s of base.sheets ?? []) {
    if (s.key === 'card') { sheets.push(s); continue; }
    if (clear < 0.999) sheets.push(clear > 0 ? {...s, show: s.show * (1 - clear)} : s);
  }
  const lateCast = 1 - ease(T.start + 0.1, T.start + 0.75, t);
  if (lateCast > 0.004) {
    paneLines.push(...castLines(1).map((x) => (lateCast < 0.999 ? {...x, opacity: lateCast} : x)));
    paneNodes.push(...castNode(lateCast));
  }

  // -- the gauge: 78 KB; before it plans, back to the database's 8 EiB; on "in files", the file's 8.7 KB; then Episode 4's totals
  const rise = ease(T.before - 0.05, T.plans + 0.5, t), fall = ease(T.inFiles, T.files + 0.6, t);
  const hairGone = ease(T.ep4 - 0.1, T.ep4 + 0.4, t), totalsUp = ease(T.hundred - 0.05, T.sixty + 0.35, t);
  const wrongLit = flash(t, T.wrongly - 0.05, 0.15, 0.8, 0.6);
  const levelLit = 0.9 * wrongLit;
  if (totalsUp > 0.0005) {
    paneLines.push(...gaugeLines({level: 1, levelLit, h: Math.max(gaugeH(FILE_ESTIMATE), totalsUp * gaugeH(TOTALS_ESTIMATE)), bar: 1, barLit: 0.6 + 0.5 * flash(t, T.megabytes - 0.05, 0.15, 0.5, 0.6)}));
  } else {
    const h = fall > 0 ? between2(DB_ESTIMATE, FILE_ESTIMATE, fall) : rise > 0 ? between2(DIR_REAL, DB_ESTIMATE, rise) : gaugeH(DIR_REAL);
    paneLines.push(...gaugeLines({level: 1, ...(levelLit > 0.0005 ? {levelLit} : {}), h, bar: 1 - hairGone, barLit: 0.6 + 0.8 * wrongLit}));
  }

  if (wrongLit > 0.004) paneLines.push(gaugeFrame(wrongLit));

  // -- before it plans: the plan's place glows (where the line will be drawn); the hint's plan: the broadcast line, drawn on "the
  // plan copies it", while the gauge still shows 8 EiB; it goes with the run, on "Or keep a small table"
  const place = ease(T.before - 0.05, T.plans + 0.3, t) * (1 - ease(T.plan - 0.1, T.copies + 0.3, t));
  if (place > 0.004) {
    const u0 = CAST.u0 - 0.14, u1 = 1.0, v0 = CAST.v - CAST.drop - 0.12, v1 = CAST.v + 0.14;
    paneLines.push({key: 'planPlace', pts: [[u0, v0], [u1, v0], [u1, v1], [u0, v1], [u0, v0]], f: place, tint: VIOLET, dash: true, w: 0.012, gain: 1.6});
  }
  const runGone = ease(T.small + 0.3, T.small + 0.9, t), drawn = ease(T.plan - 0.25, T.plan + 0.5, t);
  if (drawn * (1 - runGone) > 0.004) paneLines.push(...castLines(drawn).map((x) => (runGone > 0.0005 ? {...x, opacity: 1 - runGone} : x)));
  paneNodes.push(...castNode(ease(T.plan - 0.3, T.plan + 0.15, t) * (1 - runGone)));

  // -- the hint's collect, as this run did: one task on executor 0 reads the directory through the case, and its rows go up to the
  // pane, where the lookup table forms; a copy comes down to each bench; then (the directory's task gone, as in the run) the
  // receipts' four tasks add up their own
  const collect = collectOf(T), dirOff = collect + 0.75, copiesAt = collect + 0.7;
  {
    const come = ease(collect - 0.05, collect + 0.2, t), full = ease(collect + 0.1, collect + 0.45, t), off = ease(dirOff, dirOff + 0.3, t);
    if (come * (1 - off) > 0.004) parts.push(task('hintDir', HINT_DIR_SLOT, full < 0.004 ? {...PART.planned, plan: come * (1 - off)}
      : {...between(PART.planned, PART.working, Math.min(1, full * 3)), fill: Math.max(0.004, THIN * full) * (1 - off), glow: 0.9 * (1 - off)}, 1));
    work[HINT.dir!.m][HINT_AT.core.dir] += span(t, collect + 0.15, dirOff, 0.25, 0.35);
    const thread = ease(collect - 0.05, collect + 0.4, t) * (1 - ease(dirOff - 0.3, dirOff + 0.1, t));
    if (thread > 0.004) paths.push({key: 'hintReadDb', pts: arc(CASE_TOP, [HINT_DIR_SLOT[0], HINT_DIR_SLOT[1] + 0.12, HINT_DIR_SLOT[2]], 0.45), f: thread, tint: CYAN, dash: true,
      w: 0.012, gain: 1.3});
    const upOn = span(t, collect + 0.3, copiesAt + 0.25, 0.25, 0.4);
    if (upOn > 0.004) {
      const pts = arc([HINT_DIR_SLOT[0], HINT_DIR_SLOT[1] + 0.1, HINT_DIR_SLOT[2]], [PANE_CARD[0], PANE_CARD[1] - 0.12, PANE_CARD[2] + 0.04], 0.5);
      paths.push({key: 'hintRowsUp', pts, f: Math.min(1, ease(collect + 0.3, collect + 0.65, t)), tint: AMBER, dash: false, w: 0.014, gain: 1.5, opacity: upOn});
      bytesOn(chips, 'hintRowsUpBytes', pts, t, collect + 0.4, upOn, 0.4);
    }
  }
  const cardOn = ease(copiesAt - 0.15, copiesAt + 0.2, t) * (1 - runGone);
  if (cardOn > 0.004) sheets.push({key: 'hintPaneCard', at: PANE_CARD, ...COPY, show: cardOn, stand: 1});
  const flown = (m: number) => ease(copiesAt + 0.15 * m, copiesAt + 0.9 + 0.15 * m, t);
  if (flown(0) > 0.001 && runGone < 0.999) sheets.push(...broadcast(L, PANE_CARD, flown, COPY).map((c) => ({...c, key: `hint${c.key}`, show: c.show * (1 - runGone)})));
  const four = mapStage('hint', t, HINT_TASKS, 'totals', {come: T.notOne - 0.25, work: T.notOne + 0.05, fill: 0.75,
    shrink: HINT_TASKS.map((_, p) => T.written - 0.3 + 0.05 * p), done: HINT_TASKS.map((_, p) => T.written + 0.05 + 0.05 * p)}, {show: 1 - runGone});
  parts.push(...four.parts); chips.push(...four.chips); paths.push(...four.paths); sheets.push(...four.sheets);
  four.work.forEach((w, m) => w.forEach((x, c) => { work[m][c] += x; }));
  four.trayLit.forEach((x, m) => { trayLit[m] = Math.max(trayLit[m], x); });
  // "Not one receipt is written": the trays glow, all but empty
  const empty = flash(t, T.written + 0.25, 0.15, 0.6, 0.6);
  trayLit[0] = Math.max(trayLit[0], empty); trayLit[1] = Math.max(trayLit[1], empty);

  // -- "Or keep a small table where Spark can size it: in files": the case sinks; the file is back under the card
  const sink = ease(T.small - 0.1, T.small + 0.9, t);
  const fileOn = ease(T.inFiles - 0.15, T.inFiles + 0.35, t), fileGlow = flash(t, T.files - 0.05, 0.15, 0.6, 0.6);
  sheets.push(...dirFile(fileOn, fileGlow));

  // -- Episode 4's totals: a thread from 2025's drawer to the block, which stands on "two thousand rows"; "all ten years": the
  // ten drawers' fronts glow, and a steel thread runs from them to the gauge
  const totalsThread = ease(T.totalsW - 0.1, T.twoThousand + 0.2, t) * (1 - ease(T.estimates - 0.2, T.estimates + 0.4, t));
  if (totalsThread > 0.004) paths.push({key: 'totalsRead', pts: arc(DRAWER_OUT, TOTALS_IN, 0.75), f: totalsThread, tint: CYAN, dash: true, w: 0.012, gain: 1.3});
  const block = totalsBlock(ease(T.twoThousand - 0.1, T.rows + 0.2, t), {gain: 1.1 + 0.6 * flash(t, T.rows - 0.05, 0.15, 0.5, 0.6)});
  if (block) fields.push(block);
  const fronts = span(t, T.allTen - 0.1, T.megabytes + 0.3, 0.3, 0.6);
  paths.push(...frontsLit(fronts));
  const sized = ease(T.allTen, T.years + 0.4, t) * (1 - ease(T.megabytes + 0.1, T.megabytes + 0.7, t));
  if (sized > 0.004) {
    const b = paneAt(L, GAUGE.u, GAUGE.v0, 0.03);
    paths.push({key: 'tenYearsSize', pts: arc(FRONTS_TOP, b, 0.35), f: sized, tint: STEEL, dash: false, w: 0.012, gain: 1.4});
  }

  // -- "Join them back to the receipts, and every receipt is shuffled again": the receipts' four tasks as that run placed them
  const back = mapStage('back', t, BACK_TASKS, 'rows', {come: T.every - 0.25, work: T.every + 0.05, fill: 0.75,
    done: BACK_TASKS.map((x) => T.shuffled + 0.05 + 0.15 * BACK_FINISH.indexOf(x.p))});
  parts.push(...back.parts); chips.push(...back.chips); paths.push(...back.paths); sheets.push(...back.sheets);
  back.work.forEach((w, m) => w.forEach((x, c) => { work[m][c] += x; }));
  back.trayLit.forEach((x, m) => { trayLit[m] = Math.max(trayLit[m], x); });
  trayLit.forEach((x, m) => { if (x > 0.004) paths.push({key: `trayEdge${m}`, ...trayEdgePts(m), opacity: x}); });

  // -- the notebook
  const nb = hintCells(t, T, backDoneOf(T));

  // -- the words
  const texts: TextView[] = [
    notebookText(nb, 1),
    ...before.texts.filter((x) => !['notebook', 'realTag', 'realSub', 'databaseTag', 'gaugeLimit'].includes(x.key)),
    ...before.texts.filter((x) => x.key === 'realTag' || x.key === 'realSub').map((x) => ({...x, opacity: x.opacity * (1 - ease(T.start + 0.1, T.start + 0.6, t))})),
    ...before.texts.filter((x) => x.key === 'databaseTag' || x.key === 'gaugeLimit').map((x) => (x.key === 'databaseTag' && sink > 0 ? {...x, opacity: x.opacity * (1 - sink)} : x)),
    topWord('estimateTag', '8 EiB', ease(T.plans - 0.1, T.plans + 0.3, t) * (1 - ease(T.inFiles - 0.1, T.inFiles + 0.25, t))),
    footWord('estimateFile', '8.7 KB', ease(T.files + 0.3, T.files + 0.65, t) * (1 - hairGone)),
    {key: 'totalsRows', at: TOTALS_WORD_AT, style: 'count', align: 'center', dy: 16, text: '2,000 rows', tint: NEUTRAL_TINT,
      opacity: ease(T.rows - 0.1, T.rows + 0.25, t) * (1 - ease(T.join - 0.1, T.join + 0.4, t))},
    totalsWord(ease(T.megabytes - 0.15, T.megabytes + 0.25, t)),
  ];

  const spark: SparkState = {
    ...base,
    machines: machines(L, {tray: () => 1, work: (m, c) => Math.min(1, work[m][c])}),
    parts, sheets,
    workers: dbCase(1 - sink),
    pane: {...base.pane!, lines: paneLines, nodes: paneNodes},
    ...(fields.length ? {fields} : {}),
    ...(paths.length ? {paths} : {}), ...(chips.length ? {chips} : {}),
  };
  if (!fields.length) delete spark.fields;
  if (!paths.length) delete spark.paths;
  if (!chips.length) delete spark.chips;
  if (!spark.workers!.length) delete spark.workers;
  return sparkModel(spark, texts.filter((x) => x.opacity > 0.004 || x.key === 'notebook'));
}

/** When the hint's collect runs: on "copies", the broadcast line drawn. */
const collectOf = (T: HintTimes) => T.copies - 0.05;
/** When the join back's last task has written its stack (its collect is done then). */
const backDoneOf = (T: HintTimes) => T.shuffled + 0.05 + 0.15 * 3 + 1.4;

/** The notebook in Hint: Late's join and collect close up; the hint and its collect; then the directory's cells close up and its
 *  read from the file is typed; then Episode 4's totals, the join back and its collect. */
export function hintCells(t: number, T: HintTimes, backDone: number): NotebookCell[] {
  const typing = (from: number, to: number) => { const ty = ease(from, to, t); return {type: ty, ...(ty > 0.004 && ty < 0.999 ? {cursor: 1} : {})}; };
  const grow = (a: number) => { const g = ease(a, a + 0.4, t); return {show: g, ...(g < 0.999 ? {grow: g} : {})}; };
  const opt = (k: string, x: number) => (x > 0.0005 ? {[k]: x} : {});
  const leave = (c: NotebookCell, at: number): NotebookCell | null => {
    const fade = ease(at, at + 0.35, t), close = ease(at + 0.3, at + 0.75, t);
    return close > 0.999 ? null : fade > 0 ? {...c, show: c.show * (1 - fade), ...(close > 0 ? {grow: 1 - close} : {})} : c;
  };
  const cells: (NotebookCell | null)[] = [ranCell(CELL.receipts, 'plan'), ranCell(CELL.y2025, 'plan')];
  // the database's read and its explain, until "Or keep a small table"
  const gone = T.small;
  cells.push(leave(ranCell(CELL.storesDb, 'plan'), gone), leave(ranCell(CELL.explainDb, 'plan', {printed: {lines: printedLines(CELL.explainDb), show: 1}}), gone));
  // Late's join and collect close up at once
  cells.push(leave(ranCell(CELL.joinDb, 'plan'), T.start + 0.1), leave(ranCell(CELL.collectDb, 'work'), T.start + 0.1));
  // the hint: typed on "Wrap the directory in broadcast", "broadcast" lit; it plans on "the plan copies it"
  if (t > T.wrap - 0.35) {
    const lit = span(t, T.inBroadcast - 0.05, T.startW + 0.4, 0.25, 0.5);
    cells.push(leave({code: MORE_CELLS.hint.code, ...grow(T.wrap - 0.35), ...typing(T.wrap - 0.15, T.inBroadcast + 0.35), kind: 'plan',
      ...opt('run', span(t, T.plan - 0.2, T.copies - 0.15, 0.15, 0.3)), ...opt('done', ease(T.copies - 0.2, T.copies + 0.1, t)),
      ...opt('focus', 0.5 * span(t, T.wrap - 0.35, T.notOne, 0.3, 0.4)), ...(lit > 0.004 ? {marks: [{text: 'broadcast', tint: VIOLET, on: lit}]} : {})}, gone));
  }
  // its collect: it runs as the run did, until the specks have landed
  if (t > T.inBroadcast + 0.4) {
    const run = collectOf(T), end = T.written + 0.05 + 0.05 * 3 + 1.0;
    cells.push(leave({code: MORE_CELLS.hintCollect.code, ...grow(T.inBroadcast + 0.4), ...typing(T.inBroadcast + 0.55, T.plan - 0.05), kind: 'work',
      ...opt('run', span(t, run, end, 0.2, 0.4)), ...opt('done', ease(end + 0.2, end + 0.6, t)), ...opt('focus', 0.5 * span(t, T.inBroadcast + 0.4, T.or, 0.3, 0.4))}, gone));
  }
  // "in files": the directory's read from its file
  if (t > T.inFiles - 0.35) cells.push({code: CELL.storesFile.code, ...grow(T.inFiles - 0.35), ...typing(T.inFiles - 0.15, T.files + 0.3), kind: 'plan',
    ...opt('run', span(t, T.files + 0.3, T.files + 0.65, 0.15, 0.3)), ...opt('done', ease(T.files + 0.6, T.files + 0.9, t)),
    ...opt('focus', 0.5 * span(t, T.inFiles - 0.35, T.same, 0.3, 0.4))});
  // Episode 4's totals (only planned: nothing runs)
  if (t > T.ep4 - 0.35) cells.push({code: MORE_CELLS.backTotals.code, ...grow(T.ep4 - 0.35), ...typing(T.ep4 - 0.15, T.twoThousand + 0.2), kind: 'plan',
    ...opt('run', span(t, T.twoThousand + 0.25, T.twoThousand + 0.6, 0.15, 0.3)), ...opt('done', ease(T.twoThousand + 0.55, T.twoThousand + 0.85, t)),
    ...opt('focus', 0.5 * span(t, T.ep4 - 0.35, T.join - 0.3, 0.3, 0.4))});
  // the join back, and its collect: every receipt shuffled again
  if (t > T.join - 0.35) cells.push({code: MORE_CELLS.shares.code, ...grow(T.join - 0.35), ...typing(T.join - 0.15, T.receipts + 0.35), kind: 'plan',
    ...opt('run', span(t, T.receipts + 0.35, T.receipts + 0.65, 0.15, 0.3)), ...opt('done', ease(T.receipts + 0.6, T.receipts + 0.9, t)),
    ...opt('focus', 0.5 * span(t, T.join - 0.35, T.every, 0.3, 0.4))});
  if (t > T.receipts + 0.25) cells.push({code: MORE_CELLS.sharesCollect.code, ...grow(T.receipts + 0.25), ...typing(T.receipts + 0.4, T.every + 0.15), kind: 'work',
    ...opt('run', span(t, T.every + 0.15, backDone, 0.2, 0.4)), ...opt('done', ease(backDone + 0.2, backDone + 0.6, t)), ...opt('focus', 0.5 * span(t, T.receipts + 0.25, T.end, 0.3, 0.5))});
  return cells.filter((c): c is NotebookCell => c !== null);
}
