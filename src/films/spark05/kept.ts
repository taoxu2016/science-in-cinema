import {boomCamera, cueTime, ease, lerp, mixHex, type CamPose, type Word} from '../../story/kit';
import {CYAN, MONEY, type ModelState, type NotebookCell, type TextView, type V3} from '../../story/model';
import {PAPER, PART, VIOLET, between, broadcast, machines, slotAt, type ArchiveDrawerView, type ChipView, type FieldView, type PaneLine, type PartLook,
  type PartView, type PathView, type SheetView, type SparkState, type View} from '../../story/spark/model';
import {along, arc, task} from '../spark02/stages';
import {FILES25} from '../spark03/stage';
import {trayEdgePts} from '../spark04/dies';
import {COST_TINT, NEUTRAL_TINT} from '../spark04/stage';
import {mapStage, type MapTask} from './mapstage';
import {COPY, DIR_FILE_OUT, DRAWER_OUT, PANE_CARD, dirFile, fileTop, flash, footWord, gaugeH, gaugeLines, outputFiles, span} from './parts';
import {FIRST_AT, KEPT_AT, waitedOf} from './places';
import {CELL, FILE_ESTIMATE, FIRST, KEPT, MORE_CELLS, TOTALS_ESTIMATE, ranCell, type DrawnRun} from './run';
import {COST_VIEW, L, notebookText, sparkModel, viewAt} from './stage';
import {TOTALS_WORD_AT, hintState, totalsBlock} from './hint';
import type {Spark05Times} from './times';

// Scene 7, Kept: a join that stays slow even when Spark knows the size. A left join from the directory keeps every store, and for
// a join on a key Spark won't copy the kept side, not even when asked; so both tables are shuffled. Adding up the receipts by store
// first writes no receipt. It starts on Hint's last picture (the file under the card, the totals' bar off the pane, the join back's
// stacks in the trays). The runs are every store kept (run.ts: KEPT) and the totals added up first (FIRST), each in its own order,
// stretched to the words; no time is drawn.
//   "One more join stays slow, even when Spark knows the size."   Hint's stacks, totals and bar go; the file's hairline comes back
//                                                  and glows on "knows the size": "8.7 KB"
//   "Ask for every store's total, even for a store that sold nothing: a left join from the directory."   the left join is typed;
//                                                  the card turns green on "every store's total" (every row kept); "left" lights
//   "For a join on a key, Spark won't make the kept side the copy, not even when asked."   on "the kept side the copy" a dashed
//                                                  copy leaves the pane for the benches and is wiped before it lands; on "not even
//                                                  when asked", again
//   "Each task sees only its own piece of the receipts, so no task could tell that a store sold nothing anywhere."   a dashed copy
//                                                  on each bench; 2025's four pieces light one at a time, each with a thread to its
//                                                  task's bench; on "no task could tell" the copies fade
//   "So both tables are shuffled, and all four hundred thousand receipts are written again."   the collect runs as this run did:
//                                                  the directory's task on executor 1 reads the file and sinks into its tray as one
//                                                  sheet; the receipts' four fill, turn amber and sink as stacks (the fourth waits for
//                                                  the directory's core); "400,000" on "written again"
//   "Add up the receipts by store first, as Episode 4 did, and join the directory to those two thousand totals: not one receipt is
//    written."                                     the stacks go; the totals, the join and the collect are typed and run: the four
//                                                  tasks shrink to thin piles of 2,000 partial totals and sink as one sheet each, the
//                                                  directory's task writes its sheet; on "those two thousand totals" the block of
//                                                  2,000 stands, green once the totals are in; on "written" the trays glow

export type KeptTimes = Record<'start' | 'one' | 'even' | 'knows' | 'size' | 'ask' | 'everyStore' | 'total' | 'nothing' | 'leftJoin' | 'fromDir' | 'forKey'
  | 'wont' | 'kept' | 'copy' | 'notEven' | 'asked' | 'eachTask' | 'piece' | 'noTask' | 'tell' | 'anywhere' | 'so' | 'shuffled' | 'allFour' | 'writtenAgain'
  | 'add' | 'first' | 'asEp4' | 'joinDir' | 'those' | 'twoThousand' | 'totals' | 'notOne' | 'written' | 'end', number>;
export function keptTimes(words: Word[], start: number, end: number): KeptTimes {
  const c = (phrase: string, which = 0) => cueTime(words, phrase, start, which);
  return {start, one: c('One more join stays slow'), even: c('even when Spark knows the size'), knows: c('Spark knows the size', 1), size: c('knows the size', 2),
    ask: c("Ask for every store's total"), everyStore: c("for every store's total", 1), total: c("every store's total", 2), nothing: c('store that sold nothing a', 3),
    leftJoin: c('a left join from the directory', 1), fromDir: c('join from the directory', 3), forKey: c('For a join on a key'), wont: c("Spark won't make the kept", 1),
    kept: c('make the kept side the copy', 2), copy: c('side the copy not', 2), notEven: c('not even when asked'), asked: c('even when asked', 2),
    eachTask: c('Each task sees only its own piece'), piece: c('its own piece of the receipts', 2), noTask: c('so no task could tell', 1), tell: c('could tell that', 1),
    anywhere: c('sold nothing anywhere', 2), so: c('So both tables are shuffled'), shuffled: c('tables are shuffled', 2), allFour: c('and all four hundred thousand', 1),
    writtenAgain: c('are written again', 1), add: c('Add up the receipts by store first'), first: c('by store first as', 2), asEp4: c('as Episode 4 did'),
    joinDir: c('and join the directory to those', 1), those: c('to those two thousand totals', 1), twoThousand: c('those two thousand totals', 1),
    totals: c('two thousand totals not', 2), notOne: c('not one receipt is written'), written: c('receipt is written', 2), end};
}

// ---- the camera: Cost's view, held
export function keptCamera(t: number, S: Spark05Times): CamPose {
  const T = S.kept, v = (time: number, view: View) => viewAt(T.start, time, view);
  return boomCamera([v(T.start, COST_VIEW), v(T.end, COST_VIEW)], t);
}

// ---- Hint's last picture, computed once for a table of times
let memo: {S: Spark05Times; state: ModelState} | null = null;
export const hintEnd = (S: Spark05Times) => (memo && memo.S === S ? memo.state : (memo = {S, state: hintState(S.hint.end, S)}).state);

// ---- the two runs' tasks, as each placed them (places.ts)
const tasksOf = (r: DrawnRun, at: typeof KEPT_AT): MapTask[] => r.map.map((x, p) => ({p, m: x.m, c: at.core[`r${p}`], slot: slotAt(L, x.m, at.core[`r${p}`]),
  out: at.out[`r${p}`], bytes: r.written[p]}));
const KEPT_TASKS = tasksOf(KEPT, KEPT_AT), FIRST_TASKS = tasksOf(FIRST, FIRST_AT);
/** The receipts' task of each run that waited for the directory's core (both runs had one). */
const waited = (r: DrawnRun): number => { const p = waitedOf(r); if (p === null) throw new Error('Episode 5, Kept: a receipts\' task did not wait for the directory\'s core'); return p; };
const KEPT_WAITED = waited(KEPT), FIRST_WAITED = waited(FIRST);
/** The order each run's receipts' tasks finished in. */
const finishOf = (r: DrawnRun) => [...r.map.keys()].sort((a, b) => r.map[a].to - r.map[b].to || a - b);
const KEPT_FINISH = finishOf(KEPT), FIRST_FINISH = finishOf(FIRST);
/** A pile's share for 2,000 rows (the directory's, or a task's partial totals: one for each store) against a piece of 2025's. */
const THIN = 2000 / KEPT.map[0].task.records;

/** A copy that is only supposed: a dashed violet outline of a copy (COPY's size) standing as a sheet stands (stand 1: upright). */
function dashedCopy(key: string, at: V3, stand: number, f: number, opacity: number): PathView {
  const a = (Math.PI / 2) * (1 - stand), hw = COPY.w / 2, hh = COPY.h / 2, c = Math.cos(a), s = Math.sin(a);
  const p = (x: number, y: number): V3 => [at[0] + x, at[1] + y * c, at[2] - y * s];
  return {key, pts: [p(-hw, -hh), p(hw, -hh), p(hw, hh), p(-hw, hh), p(-hw, -hh)], f, tint: VIOLET, dash: true, w: 0.009, gain: 1.7, opacity};
}

/** The directory's task of a run: a thin pile reading the file under the card; it turns amber and sinks into its tray as one sheet. */
function dirTask(key: string, t: number, r: DrawnRun, at: typeof KEPT_AT, B: {come: number; done: number; gone?: number}, out: {parts: PartView[]; paths: PathView[];
  sheets: SheetView[]; work: number[][]; trayLit: number[]}) {
  const m = r.dir!.m, c = at.core.dir, slot = slotAt(L, m, c), bytes = r.dir!.task.shuffleWriteBytes, s = at.out.dir, to = fileTop(s, bytes);
  const come = ease(B.come, B.come + 0.3, t), full = ease(B.come + 0.15, B.come + 0.55, t), amber = ease(B.done - 0.15, B.done + 0.15, t);
  const path = arc(slot, [to[0], to[1] - 0.04, to[2]], 0.28), go = ease(B.done + 0.2, B.done + 0.75, t), land = B.done + 0.7, gone = B.gone === undefined ? 0 : ease(B.gone, B.gone + 0.5, t);
  if (come > 0.004 && go < 0.999) {
    const look: PartLook = amber > 0.004 ? {...between(PART.working, PART.moving, amber), fill: THIN, glow: 0.5 * (1 - amber)}
      : full < 0.004 ? {...PART.planned, plan: come} : {...between(PART.planned, PART.working, Math.min(1, full * 3)), fill: Math.max(0.004, THIN * full), glow: 0.9};
    out.parts.push(task(`${key}Dir`, go > 0.001 ? along(path, go) : slot, look, lerp(1, 0.4, go)));
  }
  out.work[m][c] += span(t, B.come + 0.15, B.done, 0.25, 0.3);
  const thread = come * (1 - ease(B.done - 0.3, B.done + 0.2, t));
  if (thread > 0.004) out.paths.push({key: `${key}ReadFile`, pts: arc(DIR_FILE_OUT, [slot[0], slot[1] + 0.12, slot[2]], 0.5), f: thread, tint: CYAN, dash: true, w: 0.012, gain: 1.3});
  const grow = ease(land - 0.2, land + 0.35, t);
  if (grow > 0.004 && gone < 0.999) out.sheets.push(...outputFiles(`${key}DirOut`, s, bytes, {grow, show: 1 - gone, glow: 0.2 + 0.8 * flash(t, land, 0.1, 0.4, 0.6)}));
  out.trayLit[m] = Math.max(out.trayLit[m], flash(t, land - 0.1, 0.1, 0.35, 0.6));
}

export function keptState(t: number, S: Spark05Times): ModelState {
  const T = S.kept, before = hintEnd(S), base = before.spark![0];
  const parts: PartView[] = [], paths: PathView[] = [], chips: ChipView[] = [], sheets: SheetView[] = [];
  const paneLines: PaneLine[] = [], fields: FieldView[] = [];
  const work = [[0, 0], [0, 0]], trayLit = [0, 0];

  // -- Hint's picture goes: the join back's stacks, the totals' block and bar
  const clear = ease(T.start + 0.05, T.start + 0.7, t);
  // -- the card: it turns green on "every store's total" (the side a left join keeps: every row) and glows on "the kept side"
  const green = ease(T.everyStore - 0.1, T.total + 0.2, t);
  const cardGlow = Math.max(0.7 * flash(t, T.total - 0.05, 0.15, 0.6, 0.6), 0.8 * flash(t, T.kept - 0.1, 0.15, 0.6, 0.6));
  for (const s of base.sheets ?? []) {
    if (s.key === 'card') sheets.push({...s, ...(green > 0.0005 ? {tint: mixHex(PAPER, MONEY, green)} : {}), ...(cardGlow > 0.0005 ? {glow: cardGlow} : {})});
    else if (s.key === 'dirFile') sheets.push(s);
    else if (clear < 0.999) sheets.push(clear > 0 ? {...s, show: s.show * (1 - clear)} : s);
  }
  // the file under the card glows with the hairline, on "knows the size"
  const sizeLit = flash(t, T.knows - 0.05, 0.15, 0.7, 0.6);
  const fileAt = sheets.findIndex((s) => s.key === 'dirFile');
  if (sizeLit > 0.0005 && fileAt >= 0) sheets[fileAt] = dirFile(1, 0.8 * sizeLit)[0];

  // -- the gauge: the totals' bar goes; the file's hairline comes back on "even when Spark knows the size", and glows
  const barGone = ease(T.start + 0.05, T.start + 0.6, t), hair = ease(T.even - 0.1, T.even + 0.4, t);
  paneLines.push(...(barGone < 0.999 ? gaugeLines({level: 1, h: gaugeH(TOTALS_ESTIMATE), bar: 1 - barGone, barLit: 0.6})
    : gaugeLines({level: 1, h: gaugeH(FILE_ESTIMATE), bar: hair, barLit: 0.6 + 0.9 * sizeLit})));

  // -- "the kept side the copy ... not even when asked": a dashed copy leaves the pane for the benches and is wiped before it lands
  [T.kept, T.notEven].forEach((at, k) => {
    const onPane = span(t, at - 0.2, at + 0.55, 0.2, 0.3);
    if (onPane > 0.004) paths.push(dashedCopy(`refusedCard${k}`, PANE_CARD, 1, 1, onPane));
    const flown = (m: number) => ease(at + 0.05 + 0.12 * m, at + 0.95 + 0.12 * m, t);
    broadcast(L, PANE_CARD, flown, COPY).forEach((c, m) => {
      const u = flown(m), wipe = ease(0.5, 0.72, u);
      if (u < 0.001 || wipe > 0.999) return;
      paths.push(dashedCopy(`refused${k}-${m}`, c.at, c.stand ?? 1, 1 - wipe, 1));
    });
  });

  // -- "Each task sees only its own piece": a dashed copy on each bench; 2025's four pieces light one at a time, each with a thread
  // to the bench its task ran on (this run's); on "no task could tell" the copies fade
  const supposed = ease(T.eachTask - 0.15, T.eachTask + 0.3, t) * (1 - ease(T.noTask - 0.05, T.noTask + 0.6, t));
  if (supposed > 0.004) broadcast(L, PANE_CARD, () => 1, COPY).forEach((c, m) => paths.push(dashedCopy(`supposed${m}`, c.at, c.stand ?? 1, 1, supposed)));
  const pieceAt = (p: number) => T.eachTask + 0.2 + 0.45 * p, pieceOn = (p: number) => ease(pieceAt(p) - 0.05, pieceAt(p) + 0.2, t);
  KEPT_TASKS.forEach((x) => {
    const on = span(t, pieceAt(x.p), T.noTask + 0.1, 0.35, 0.5);
    if (on < 0.004) return;
    const c = broadcast(L, PANE_CARD, () => 1, COPY)[x.m].at;
    paths.push({key: `sees${x.p}`, pts: arc(DRAWER_OUT, [c[0] + (x.p % 2 ? 0.08 : -0.08), c[1] + 0.1, c[2]], 0.5), f: Math.min(1, ease(pieceAt(x.p), pieceAt(x.p) + 0.35, t)),
      tint: CYAN, dash: true, w: 0.012, gain: 1.1 + 0.9 * flash(t, pieceAt(x.p), 0.15, 0.4, 0.5), opacity: on});
  });
  // 2025's files: they dim while the pieces are talked about, and each piece's two files light as its turn comes
  const shade = span(t, T.eachTask - 0.05, T.noTask + 0.3, 0.3, 0.6);
  const archive: ArchiveDrawerView[] = base.archive.map((d, i) => {
    if (i !== base.archive.length - 1 || !d.files || shade < 0.0005) return d;
    return {...d, files: {...d.files, lit: FILES25.map((f, s) => lerp(d.files!.lit?.[s] ?? 1, 0.22 + 0.78 * pieceOn(f.piece), shade))}};
  });

  // -- "So both tables are shuffled": the collect, as this run did
  const keptRun = T.shuffled - 0.45, keptDirDone = keptRun + 0.85;
  const keptDone = KEPT_TASKS.map((x) => T.writtenAgain - 0.72 + 0.2 * KEPT_FINISH.indexOf(x.p));
  if (keptDone[KEPT_WAITED] < keptDirDone + 0.25 + 0.45 + 1.1 - 1e-6) throw new Error('Episode 5, Kept: the waiting task would finish before it is full');
  const runOut = {parts, paths, sheets, work, trayLit};
  const keptGone = T.add - 0.05;
  dirTask('kept', t, KEPT, KEPT_AT, {come: keptRun, done: keptDirDone, gone: keptGone}, runOut);
  const kept = mapStage('kept', t, KEPT_TASKS, 'rows', {come: keptRun + 0.05, work: keptRun + 0.3, fill: 1.1, done: keptDone},
    {wait: {p: KEPT_WAITED, in: keptDirDone + 0.25}, show: 1 - ease(keptGone, keptGone + 0.5, t)});
  // -- "Add up the receipts by store first ... those two thousand totals": the totals, the join and the collect
  const firstRun = T.twoThousand + 0.3, firstDirDone = firstRun + 0.7, firstWaitIn = firstDirDone + 0.25;
  const firstThin = FIRST_TASKS.map((x) => (x.p === FIRST_WAITED ? firstWaitIn + 0.45 + 0.8 + 0.05 : firstRun + 0.2 + 0.8 + 0.05 + 0.05 * FIRST_FINISH.indexOf(x.p)));
  dirTask('first', t, FIRST, FIRST_AT, {come: firstRun - 0.05, done: firstDirDone}, runOut);
  const first = mapStage('first', t, FIRST_TASKS, 'rows', {come: firstRun, work: firstRun + 0.2, fill: 0.8, thin: {at: firstThin, fill: THIN},
    done: firstThin.map((x) => x + 0.35)}, {wait: {p: FIRST_WAITED, in: firstWaitIn}});
  for (const r of [kept, first]) {
    parts.push(...r.parts); chips.push(...r.chips); paths.push(...r.paths); sheets.push(...r.sheets);
    r.work.forEach((w, m) => w.forEach((x, c) => { work[m][c] += x; }));
    r.trayLit.forEach((x, m) => { trayLit[m] = Math.max(trayLit[m], x); });
  }
  // Hint's block of Episode 4's totals goes with Hint's picture
  if (clear < 0.999) { const old = totalsBlock(1, {gain: 1.1 * (1 - clear)}); if (old) fields.push(old); }
  // the totals: the block stands on "those two thousand totals", green once every partial total is in
  const allIn = Math.max(...firstThin) + 0.35 + 0.7 + 0.2;
  const block = totalsBlock(ease(T.twoThousand - 0.1, T.totals + 0.2, t), {fill: () => ease(allIn, allIn + 0.6, t), glow: flash(t, allIn + 0.4, 0.15, 0.5, 0.6)});
  if (block) fields.push(block);
  // "not one receipt is written": the trays glow, single sheets in them
  const singles = flash(t, T.written + 0.3, 0.15, 0.7, 0.6);
  trayLit[0] = Math.max(trayLit[0], singles); trayLit[1] = Math.max(trayLit[1], singles);
  trayLit.forEach((x, m) => { if (x > 0.004) paths.push({key: `trayEdge${m}`, ...trayEdgePts(m), opacity: x}); });

  // -- the notebook
  const nb = keptCells(t, T, Math.max(...keptDone) + 1.4, allIn + 0.3);

  // -- the words
  const texts: TextView[] = [
    notebookText(nb, 1),
    ...before.texts.filter((x) => !['notebook', 'totalsTag', 'estimateFile'].includes(x.key)),
    ...before.texts.filter((x) => x.key === 'totalsTag').map((x) => ({...x, opacity: x.opacity * (1 - barGone)})),
    footWord('estimateFile', '8.7 KB', ease(T.even + 0.1, T.even + 0.45, t)),
    {key: 'writtenWord', at: [0, 0.62, 1.25], style: 'count', align: 'center', text: '400,000', tint: COST_TINT,
      opacity: ease(T.writtenAgain + 0.05, T.writtenAgain + 0.4, t) * (1 - ease(T.add - 0.1, T.add + 0.3, t))},
    {key: 'totalsRows', at: TOTALS_WORD_AT, style: 'count', align: 'center', dy: 16, text: '2,000 totals', tint: NEUTRAL_TINT,
      opacity: ease(T.twoThousand - 0.05, T.twoThousand + 0.3, t)},
  ];

  const spark: SparkState = {
    ...base,
    machines: machines(L, {tray: () => 1, work: (m, c) => Math.min(1, work[m][c])}),
    parts, sheets, archive,
    pane: {...base.pane!, lines: paneLines},
    ...(fields.length ? {fields} : {}),
    ...(paths.length ? {paths} : {}), ...(chips.length ? {chips} : {}),
  };
  if (!fields.length) delete spark.fields;
  if (!paths.length) delete spark.paths;
  if (!chips.length) delete spark.chips;
  return sparkModel(spark, texts.filter((x) => x.opacity > 0.004 || x.key === 'notebook'));
}

/** The notebook in Kept: Hint's totals and join back close up; the left join, typed, and its collect; then they close up, and the
 *  totals added up first, the left join to them, and its collect. */
export function keptCells(t: number, T: KeptTimes, keptDone: number, firstDone: number): NotebookCell[] {
  const typing = (from: number, to: number) => { const ty = ease(from, to, t); return {type: ty, ...(ty > 0.004 && ty < 0.999 ? {cursor: 1} : {})}; };
  const grow = (a: number) => { const g = ease(a, a + 0.4, t); return {show: g, ...(g < 0.999 ? {grow: g} : {})}; };
  const opt = (k: string, x: number) => (x > 0.0005 ? {[k]: x} : {});
  const leave = (c: NotebookCell, at: number): NotebookCell | null => {
    const fade = ease(at, at + 0.35, t), close = ease(at + 0.3, at + 0.75, t);
    return close > 0.999 ? null : fade > 0 ? {...c, show: c.show * (1 - fade), ...(close > 0 ? {grow: 1 - close} : {})} : c;
  };
  const cells: (NotebookCell | null)[] = [ranCell(CELL.receipts, 'plan'), ranCell(CELL.y2025, 'plan'), ranCell(CELL.storesFile, 'plan')];
  // Hint's last cells close up
  const hintGone = T.start + 0.1;
  cells.push(leave(ranCell(MORE_CELLS.backTotals, 'plan'), hintGone), leave(ranCell(MORE_CELLS.shares, 'plan'), hintGone),
    leave({...ranCell(MORE_CELLS.sharesCollect, 'work'), focus: 0.5 * (1 - ease(T.start, T.start + 0.4, t))}, hintGone));
  // the left join: typed through "Ask for every store's total, even for a store that sold nothing"; "left" lit from "a left join"
  const keptGone = T.add + 0.05;
  if (t > T.ask - 0.35) {
    const left = span(t, T.leftJoin - 0.05, T.eachTask, 0.25, 0.5);
    cells.push(leave({code: MORE_CELLS.every.code, ...grow(T.ask - 0.35), ...typing(T.ask - 0.15, T.leftJoin - 0.1), kind: 'plan',
      ...opt('run', span(t, T.leftJoin, T.fromDir + 0.2, 0.15, 0.3)), ...opt('done', ease(T.fromDir, T.fromDir + 0.3, t)),
      ...opt('focus', 0.5 * span(t, T.ask - 0.35, T.so - 0.6, 0.3, 0.4)), ...(left > 0.004 ? {marks: [{text: 'left', tint: MONEY, on: left}]} : {})}, keptGone));
  }
  if (t > T.so - 0.7) cells.push(leave({code: MORE_CELLS.everyCollect.code, ...grow(T.so - 0.7), ...typing(T.so - 0.55, T.so + 0.05), kind: 'work',
    ...opt('run', span(t, T.shuffled - 0.45, keptDone, 0.2, 0.4)), ...opt('done', ease(keptDone + 0.2, keptDone + 0.6, t)),
    ...opt('focus', 0.5 * span(t, T.so - 0.7, T.add, 0.3, 0.4))}, keptGone));
  // adding up first: the totals; the left join to them; its collect
  if (t > T.add + 0.35) cells.push({code: MORE_CELLS.totals.code, ...grow(T.add + 0.35), ...typing(T.add + 0.55, T.first + 0.25), kind: 'plan',
    ...opt('run', span(t, T.first + 0.3, T.first + 0.65, 0.15, 0.3)), ...opt('done', ease(T.first + 0.6, T.first + 0.9, t)),
    ...opt('focus', 0.5 * span(t, T.add + 0.35, T.joinDir - 0.4, 0.3, 0.4))});
  if (t > T.joinDir - 0.4) cells.push({code: MORE_CELLS.everyTotals.code, ...grow(T.joinDir - 0.4), ...typing(T.joinDir - 0.2, T.those + 0.05), kind: 'plan',
    ...opt('run', span(t, T.those + 0.1, T.those + 0.4, 0.15, 0.3)), ...opt('done', ease(T.those + 0.35, T.those + 0.65, t)),
    ...opt('focus', 0.5 * span(t, T.joinDir - 0.4, T.twoThousand, 0.3, 0.4))});
  if (t > T.those + 0.05) cells.push({code: MORE_CELLS.everyTotalsCollect.code, ...grow(T.those + 0.05), ...typing(T.those + 0.2, T.twoThousand + 0.25), kind: 'work',
    ...opt('run', span(t, T.twoThousand + 0.3, firstDone, 0.2, 0.4)), ...opt('done', ease(firstDone + 0.2, firstDone + 0.6, t)),
    ...opt('focus', 0.5 * span(t, T.those + 0.05, T.end, 0.3, 0.5))});
  return cells.filter((c): c is NotebookCell => c !== null);
}
