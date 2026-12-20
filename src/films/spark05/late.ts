import {boomCamera, cueTime, ease, lerp, mixHex, type CamPose, type Word} from '../../story/kit';
import {CYAN, type ModelState, type NotebookCell, type TextView, type V3} from '../../story/model';
import {AMBER, PART, STEEL, VIOLET, between, broadcast, drawerAt, machineAt, machines, paneAt, slotAt, type ArchiveDrawerView, type ChipView, type PaneLine,
  type PaneNode, type PartLook, type PartView, type PathView, type SheetView, type SparkState, type View} from '../../story/spark/model';
import {along, arc, task} from '../spark02/stages';
import {trayEdgePts} from '../spark04/dies';
import {COST_TINT, NEUTRAL_TINT} from '../spark04/stage';
import {AQE, BLOCK, BLOCK_H, BOX, CARD_AT, CASE, COLS, COPY, GAUGE, PANE_CARD, castLines, castNode, flash, fileOutline, fileTop, footWord, gaugeH, gaugeLines,
  outputFiles, planBoxes, RECEIPTS_EDGE, span, sweepAt, topWord, trayMid, type TraySlot} from './parts';
import {COLLECT_TASK, DIR_BYTES, DIR_REAL, DIR_TASK, READS, READ_TASKS, RECEIPT_BYTES, RECEIPT_TASKS, WAITED} from './run';
import {COST_VIEW, DB_ESTIMATE, EXEC, L, notebookText, sparkModel, unknownEndCells, unknownEndSpark, unknownEndTexts, viewAt} from './stage';
import type {Spark05Times} from './times';

// Scene 5, Late (the style test): adaptive query execution switches the join, too late for the receipts' shuffle. It starts on
// Unknown's last picture (stage.ts: the case round the card, the gauge's 8 EiB bar off the pane, the sort-merge plan merged,
// the collect typed). The run is the drawn one (run.ts), its events in its own order, stretched unevenly to the words; no time
// is drawn.
//   "But adaptive query execution can change a plan while it runs."   a magenta light runs round the pane's frame; the collect runs
//   "It starts the first two stages together, and looks at the plan again as soon as one finishes."   the five tasks come where
//         the run placed them: the directory's on executor 0 (a thread from the case), three of the receipts' on the other cores
//         (threads from 2025's files), the fourth waiting over executor 0, every core taken; on "together" they work; magenta
//         runs along the plan, then waits at its edge
//   "One task reads the directory, four read the receipts, and each writes its rows to shuffle files."   the camera comes closer;
//         each glows on its words; on "each writes" a dashed outline of each task's file stands in its tray; the trays glow
//   "Here the directory's task finishes first."   it turns amber and sinks into executor 0's tray as one sheet, with its index and
//         checksum; the waiting task takes its core
//   "Now Spark knows its real size: two thousand rows, seventy-eight kilobytes uncompressed."   a steel thread from the new file up
//         to the gauge; "2,000 rows"; the 8 EiB bar falls to a hairline far under the level: "78 KB", "uncompressed"
//   "So adaptive query execution switches the join to a broadcast."   magenta wipes the sort-merge plan, box by box; Episode 0's
//         broadcast line is drawn in its place
//   "But it doesn't stop the receipts' stage."   a magenta light passes over the four piles and leaves them working
//   "Its four tasks run on, and write all four hundred thousand receipts to their shuffle files: about three point six megabytes."
//         they finish in the run's order and sink into the trays as stacks; in the core the first frees, a small task fetches the
//         directory's file from executor 0's tray and sends its rows up to the pane, where a card forms; "about 3.6 MB"
//   "Then the broadcast join reads them back."   a copy comes down from the pane to each bench; three tasks read the stacks back as
//         placed: three fetches with bytes moving, one read in place
//   "Spark's own documentation says such a switch is not as efficient as planning the broadcast in the first place."   back to
//         Cost's view; the stacks glow, then the broadcast line, then the gauge's hairline
// Files are drawn by their bytes at Episode 4's scale (parts.ts): the directory's is one sheet, each receipts' file a stack of 22
// and part of another.

export type LateTimes = Record<'start' | 'adaptive' | 'whileRuns' | 'itStarts' | 'starts' | 'together' | 'looks' | 'asSoon' | 'oneTask' | 'four' | 'eachWrites'
  | 'shuffleFiles' | 'here' | 'finishesFirst' | 'now' | 'realSize' | 'twoThousand' | 'kilobytes78' | 'uncompressed' | 'so' | 'switches' | 'toBroadcast'
  | 'but' | 'doesntStop' | 'its4' | 'runOn' | 'writeAll' | 'theirFiles' | 'about36' | 'megabytes' | 'then' | 'readsBack' | 'docs' | 'notAs' | 'planning'
  | 'firstPlace' | 'end', number>;
export function lateTimes(words: Word[], start: number, end: number): LateTimes {
  const c = (phrase: string, which = 0) => cueTime(words, phrase, start, which);
  return {start, adaptive: c('But adaptive query execution can', 1), whileRuns: c('a plan while it runs', 2), itStarts: c('It starts the first two stages'),
    starts: c('It starts the first two stages', 1), together: c('first two stages together', 3), looks: c('and looks at the plan again', 1),
    asSoon: c('as soon as one finishes'), oneTask: c('One task reads the directory'), four: c('four read the receipts'), eachWrites: c('and each writes its rows', 1),
    shuffleFiles: c('its rows to shuffle files', 3), here: c('Here the directory\'s task finishes first'), finishesFirst: c('task finishes first', 1),
    now: c('Now Spark knows its real size'), realSize: c('knows its real size', 2), twoThousand: c('size two thousand rows', 1),
    kilobytes78: c('seventy-eight kilobytes uncompressed'), uncompressed: c('kilobytes uncompressed', 1), so: c('So adaptive query execution switches'),
    switches: c('switches the join to a broadcast'), toBroadcast: c('the join to a broadcast', 2), but: c('But it doesn\'t stop'), doesntStop: c('it doesn\'t stop the', 1),
    its4: c('Its four tasks run on'), runOn: c('tasks run on and write', 1), writeAll: c('and write all four', 1), theirFiles: c('to their shuffle files', 1),
    about36: c('about three point six megabytes'), megabytes: c('three point six megabytes', 3), then: c('Then the broadcast join reads'),
    readsBack: c('join reads them back', 1), docs: c('Spark\'s own documentation'), notAs: c('not as efficient as planning'), planning: c('as planning the broadcast', 1),
    firstPlace: c('in the first place'), end};
}

// ---- the camera: Cost's view while the plan is talked about; closer on the executors, the trays and the pane's lower band
// while the stages run; back to Cost's view for the documentation's sentence
/** The executors, their trays and the pane's lower band (the gauge and the plan): the switch and the writes. */
export const LATE_VIEW: View = {target: [-0.4, 0.98, -0.05], az: 4, el: 18, dist: 9.8};
export function lateCamera(t: number, S: Spark05Times): CamPose {
  const T = S.late, v = (time: number, view: View) => viewAt(T.start, time, view);
  return boomCamera([v(T.start, COST_VIEW), v(T.oneTask - 0.25, COST_VIEW), v(T.oneTask + 1.45, LATE_VIEW), v(T.docs + 0.05, LATE_VIEW), v(T.docs + 1.75, COST_VIEW),
    v(T.end, COST_VIEW)], t);
}

// ---- where the run's tasks stood. The run says which executor; which of its two cores is ours to choose (the UI does not say):
// a task takes the first core of its executor that is free when it starts (a core frees as its task ends).
type Ev = {id: string; m: number; from: number; to: number};
const EVENTS: Ev[] = [
  {id: 'dir', m: DIR_TASK.m, from: DIR_TASK.from, to: DIR_TASK.to},
  ...RECEIPT_TASKS.map((r, p) => ({id: `r${p}`, m: r.m, from: r.from, to: r.to})),
  {id: 'collect', m: COLLECT_TASK.m, from: COLLECT_TASK.from, to: COLLECT_TASK.to},
  ...READ_TASKS.map((r, i) => ({id: `t${i}`, m: r.m, from: r.from, to: r.to})),
].sort((a, b) => a.from - b.from);
const CORE: Record<string, number> = (() => {
  const free = EXEC.map(() => [-1, -1]), out: Record<string, number> = {};
  for (const e of EVENTS) {
    const c = free[e.m].findIndex((f) => f <= e.from + 0.005);
    if (c < 0) throw new Error('Episode 5, Late: a task of the run finds no free core');
    out[e.id] = c; free[e.m][c] = e.to;
  }
  return out;
})();
const slotOf = (id: string, m: number): V3 => slotAt(L, m, CORE[id]);
/** Each map output's place in its executor's tray: the directory's first (it was written first), then the receipts' by partition. */
const OUT: Record<string, TraySlot> = (() => {
  const out: Record<string, TraySlot> = {};
  EXEC.forEach((_, m) => {
    const ids = [...(DIR_TASK.m === m ? ['dir'] : []), ...RECEIPT_TASKS.map((r, p) => (r.m === m ? `r${p}` : '')).filter(Boolean)];
    ids.forEach((id, k) => { out[id] = {m, k, n: ids.length}; });
  });
  return out;
})();
/** The share of a pile the directory's task holds: its 2,000 rows against a piece of 2025's (Episodes 3 and 4's piles). */
const THIN = DIR_TASK.task.shuffleWrite / RECEIPT_TASKS[0].task.records;
const HOVER = 0.55;

// ---- the run's events on the narration's words (the run took 0.6 s; no time is drawn). Its order is kept: the receipts' tasks
// finish one after another on "write all", "their shuffle files" and "about three point six" (this run: partition 0, then 2,
// then 1 and 3), and the collect runs in the core the first one frees, ending before the last two (run.ts checks the order).
const FINISH = [...RECEIPT_TASKS.keys()].sort((a, b) => RECEIPT_TASKS[a].to - RECEIPT_TASKS[b].to || a - b);
if (!(COLLECT_TASK.to < RECEIPT_TASKS[FINISH[2]].to && COLLECT_TASK.from > RECEIPT_TASKS[FINISH[0]].to - 0.005 && RECEIPT_TASKS[FINISH[1]].to < COLLECT_TASK.to))
  throw new Error('Episode 5, Late: the collect did not run between the first receipts\' task\'s end and the last two\'s');
function beats(T: LateTimes) {
  const slots = [T.writeAll + 0.05, T.theirFiles - 0.02, T.about36 - 0.05, T.about36 + 0.1], done: number[] = [];
  FINISH.forEach((p, k) => { done[p] = slots[k]; });
  return {
    come: T.starts - 0.05, work: T.together - 0.05,
    dirDone: T.finishesFirst - 0.15, waitIn: T.finishesFirst + 0.35,
    done,
    collectIn: T.writeAll + 0.95, fetch: T.writeAll + 1.1, up: T.theirFiles + 0.45, card: T.theirFiles + 1.05, collectOut: T.about36 - 0.35,
    copies: T.then + 0.02, read: T.readsBack - 0.15, readDone: T.docs + 0.9,
  };
}

const DRAWER25 = L.drawers - 1;
const DRAWER_OUT: V3 = [drawerAt(L, DRAWER25)[0], 0.42, drawerAt(L, DRAWER25)[2] + L.drawer.pull * 0.55];
const CASE_TOP: V3 = [CARD_AT[0], CASE.h + 0.02, CARD_AT[2]];
const PANE_TINT = VIOLET;
const MAG = (x: number) => mixHex(PANE_TINT, AQE, x);

export function lateState(t: number, S: Spark05Times): ModelState {
  const T = S.late, B = beats(T), base = unknownEndSpark();
  const parts: PartView[] = [], paths: PathView[] = [], chips: ChipView[] = [], sheets: SheetView[] = [...(base.sheets ?? [])];
  const paneLines: PaneLine[] = [], paneNodes: PaneNode[] = [];
  const work = [[0, 0], [0, 0]];
  const trayLit = [0, 0];

  // -- adaptive query execution wakes: a magenta light round the pane's frame
  const frame = ease(T.adaptive - 0.05, T.adaptive + 1.4, t), frameOff = ease(T.whileRuns + 0.6, T.whileRuns + 1.5, t);
  if (frame > 0.004 && frameOff < 0.999) {
    const hw = L.pane.w / 2 - 0.05, top = L.pane.h - 0.05;
    paneLines.push({key: 'aqeFrame', pts: [[-hw, 0.05], [hw, 0.05], [hw, top], [-hw, top], [-hw, 0.05]], f: frame, tint: AQE, dash: false, w: 0.02, gain: 1.8, opacity: 1 - frameOff});
  }

  // -- the plan: the merged boxes; magenta looks along them, waits at their edge, and on the switch wipes them column by column
  const look = (t - T.looks) / 1.1 * (COLS + 8) - 4;                  // where the light is along the columns
  const wipeAt = (c: number) => T.switches - 0.05 + 0.045 * c;
  const glowUp = 0.35 * span(t, T.adaptive, T.whileRuns + 0.8, 0.5, 0.6);
  const boxGain = (c: number) => 1.25 + glowUp + (t > T.looks - 0.2 && t < T.looks + 1.5 ? 0.9 * sweepAt(look, c) : 0);
  const boxTint = (c: number, tint: string) => {
    const lookLit = t > T.looks - 0.2 && t < T.looks + 1.5 ? sweepAt(look, c) : 0, w = wipeAt(c), wipeLit = span(t, w - 0.15, w + 0.12, 0.1, 0.2);
    return mixHex(tint, AQE, Math.min(1, lookLit + wipeLit));
  };
  const gone = (c: number) => ease(wipeAt(c) + 0.05, wipeAt(c) + 0.3, t);
  const boxes = planBoxes(
    (j) => { const c = j % COLS, g = 1 - gone(c); return g < 0.004 ? null : {u0: BLOCK.merged, gain: boxGain(c) * g, tint: boxTint(c, VIOLET)}; },
    (j) => { const c = j % COLS, g = 1 - gone(c); return g < 0.004 ? null : {u0: BLOCK.merged, gain: boxGain(c) * g, tint: boxTint(c, RECEIPTS_EDGE)}; });
  const wait = ease(T.asSoon - 0.1, T.asSoon + 0.4, t) * (1 - ease(T.switches - 0.1, T.switches + 0.3, t));
  if (wait > 0.004) {
    const u = BLOCK.merged - 0.06, pulse = 0.15 * Math.sin((t - T.asSoon) * 4.2);
    paneLines.push({key: 'aqeWait', pts: [[u, BOX.v0 - 0.02], [u, BOX.v0 + BLOCK_H + 0.02]], f: 1, tint: AQE, dash: false, w: 0.024, gain: (1.4 + pulse) * wait});
  }

  // -- the gauge: the database's estimate, until the directory's real size falls onto it
  const fall = ease(T.kilobytes78 - 0.15, T.kilobytes78 + 0.75, t);
  const H = fall < 1e-9 ? gaugeH(DB_ESTIMATE) : fall > 1 - 1e-9 ? gaugeH(DIR_REAL) : Math.exp(lerp(Math.log(gaugeH(DB_ESTIMATE)), Math.log(gaugeH(DIR_REAL)), fall));
  const hairLit = 1.0 * flash(t, T.firstPlace - 0.05, 0.15, 0.6, 0.6) + 0.6 * flash(t, T.kilobytes78 + 0.6, 0.15, 0.5, 0.5);
  paneLines.push(...gaugeLines({level: 1, h: H, bar: 1, barLit: 0.6 + hairLit}));

  // -- the broadcast line: drawn in magenta on "to a broadcast", settling into the plan's violet
  const cast = ease(T.toBroadcast - 0.1, T.toBroadcast + 1.2, t), settle = ease(T.toBroadcast + 0.9, T.toBroadcast + 2.2, t);
  const castLit = 0.9 * flash(t, T.planning - 0.05, 0.15, 0.7, 0.6);
  if (cast > 0.004) paneLines.push(...castLines(cast, {...(settle < 0.999 ? {tint: MAG(1 - settle)} : {}), ...(castLit > 0.004 ? {gain: 1.7 + castLit} : {})}));
  paneNodes.push(...castNode(ease(T.toBroadcast - 0.2, T.toBroadcast + 0.3, t)));

  // -- the tasks of the first two stages
  const come = (k: number) => ease(B.come + 0.12 * k, B.come + 0.42 + 0.12 * k, t);
  const fillUp = (from: number) => ease(from, from + 1.4, t);
  const sinkTo = (id: string, at: number, bytes: number) => {
    const s = OUT[id], to = fileTop(s, bytes);
    return {path: arc(slotOf(id, s.m), [to[0], to[1] - 0.04, to[2]], 0.28), go: ease(at + 0.2, at + 0.75, t), land: at + 0.7};
  };
  // the directory's task: a thin pile (2,000 rows), reading the database through the case
  {
    const id = 'dir', m = DIR_TASK.m, slot = slotOf(id, m), sink = sinkTo(id, B.dirDone, DIR_BYTES);
    const amber = ease(B.dirDone - 0.15, B.dirDone + 0.15, t), full = fillUp(B.work), lit = 0.6 * flash(t, T.oneTask - 0.05, 0.15, 1.0, 0.6);
    if (come(0) > 0.004 && sink.go < 0.999) {
      const look: PartLook = amber > 0.004 ? {...between(PART.working, PART.moving, amber), fill: THIN, glow: 0.5 * (1 - amber)}
        : full < 0.004 ? {...PART.planned, plan: come(0)} : {...between(PART.planned, PART.working, Math.min(1, full * 3)), fill: Math.max(0.004, THIN * full), glow: 0.8 + lit};
      parts.push(task('lateDir', sink.go > 0.001 ? along(sink.path, sink.go) : slot, look, lerp(1, 0.4, sink.go)));
    }
    work[m][CORE[id]] += span(t, B.work, B.dirDone, 0.3, 0.3) * (1 + lit);
    const thread = come(0) * (1 - ease(B.dirDone - 0.2, B.dirDone + 0.3, t));
    if (thread > 0.004) paths.push({key: 'readDb', pts: arc(CASE_TOP, [slot[0], slot[1] + 0.12, slot[2]], 0.45), f: thread, tint: CYAN, dash: true, w: 0.012, gain: 1.1 + 1.2 * lit});
    trayLit[m] = Math.max(trayLit[m], flash(t, sink.land - 0.1, 0.1, 0.35, 0.6));
  }
  // the receipts' four tasks: the fourth waits over its executor until the directory's task frees a core
  const receiptsLit = 0.6 * flash(t, T.four - 0.05, 0.15, 1.1, 0.6), pass = (k: number) => flash(t, T.doesntStop - 0.1 + 0.18 * k, 0.12, 0.25, 0.4);
  RECEIPT_TASKS.forEach((r, p) => {
    const id = `r${p}`, m = r.m, slot = slotOf(id, m), waited = p === WAITED, k = 1 + p;
    const sink = sinkTo(id, B.done[p], RECEIPT_BYTES[p]);
    const startWork = waited ? B.waitIn + 0.45 : B.work;
    const drop = waited ? ease(B.waitIn, B.waitIn + 0.55, t) : 1;
    const hover: V3 = [slot[0], slot[1] + HOVER, slot[2]];
    const at = sink.go > 0.001 ? along(sink.path, sink.go) : drop < 0.999 ? [lerp(hover[0], slot[0], drop), lerp(hover[1], slot[1], drop), lerp(hover[2], slot[2], drop)] as V3 : slot;
    const amber = ease(B.done[p] - 0.15, B.done[p] + 0.15, t), full = fillUp(startWork);
    const order = [...RECEIPT_TASKS.keys()].sort((a, b) => RECEIPT_TASKS[a].m - RECEIPT_TASKS[b].m || CORE[`r${a}`] - CORE[`r${b}`]).indexOf(p);
    const lit = receiptsLit + 0.8 * pass(order);
    // "doesn't stop": a magenta light passes over each pile in turn, round its top, and leaves it working
    const ring = pass(order);
    if (ring > 0.004 && sink.go < 0.001) {
      const y = slot[1] + L.part.h + 0.03, hw = L.part.w / 2 + 0.05, hd = L.part.d / 2 + 0.05;
      paths.push({key: `aqePass${p}`, pts: [[slot[0] - hw, y, slot[2] - hd], [slot[0] + hw, y, slot[2] - hd], [slot[0] + hw, y, slot[2] + hd], [slot[0] - hw, y, slot[2] + hd],
        [slot[0] - hw, y, slot[2] - hd]], f: 1, tint: AQE, dash: false, w: 0.016, gain: 2.0, opacity: ring});
    }
    if (come(k) > 0.004 && sink.go < 0.999) {
      const look: PartLook = amber > 0.004 ? {...between(PART.working, PART.moving, amber), fill: 1, glow: 0.5 * (1 - amber)}
        : full < 0.004 ? {...PART.planned, plan: come(k)} : {...between(PART.planned, PART.working, Math.min(1, full * 3)), fill: full, glow: 0.8 + lit};
      parts.push(task(`lateReceipts${p}`, at, look, lerp(1, 0.4, sink.go)));
    }
    work[m][CORE[id]] += span(t, startWork, B.done[p], 0.3, 0.3) * (1 + lit);
    // its thread from 2025's files (its piece's), while it reads: the waiting task's only once it has a core
    const thread = (waited ? ease(B.waitIn + 0.1, B.waitIn + 0.6, t) : come(k)) * (1 - ease(B.done[p] - 0.3, B.done[p] + 0.2, t));
    if (thread > 0.004) paths.push({key: `readPiece${p}`, pts: arc(DRAWER_OUT, [at[0], at[1] + 0.12, at[2]], 0.5), f: thread, tint: CYAN, dash: true, w: 0.012,
      gain: 1.0 + 1.2 * receiptsLit});
    // its file: a stack, grown sheet by sheet as it lands
    const grow = ease(sink.land - 0.2, sink.land + 0.65, t);
    if (grow > 0.004) sheets.push(...outputFiles(`out${p}`, OUT[id], RECEIPT_BYTES[p], {grow, glow: 0.2 + 0.8 * flash(t, sink.land, 0.1, 0.4, 0.6) + stacksLit(t, T)}));
    trayLit[m] = Math.max(trayLit[m], flash(t, sink.land - 0.1, 0.1, 0.35, 0.6));
  });
  // the directory's file in executor 0's tray: one sheet (and a sliver), with its index and checksum
  {
    const sink = sinkTo('dir', B.dirDone, DIR_BYTES), grow = ease(sink.land - 0.2, sink.land + 0.35, t);
    const lit = 0.9 * flash(t, T.realSize - 0.1, 0.15, 1.6, 0.6);
    if (grow > 0.004) sheets.push(...outputFiles('outDir', OUT.dir, DIR_BYTES, {grow, glow: 0.2 + lit + 0.8 * flash(t, sink.land, 0.1, 0.4, 0.6)}));
  }
  // where each file will land, on "each writes": dashed outlines in the trays, each gone as its file comes
  const planned = ease(T.eachWrites - 0.05, T.eachWrites + 0.5, t);
  if (planned > 0.004) for (const id of Object.keys(OUT)) {
    const landAt = id === 'dir' ? sinkTo('dir', B.dirDone, DIR_BYTES).land : sinkTo(id, B.done[Number(id.slice(1))], RECEIPT_BYTES[Number(id.slice(1))]).land;
    const op = 1 - ease(landAt - 0.3, landAt, t);
    if (op > 0.004) paths.push(fileOutline(`plannedFile${id}`, OUT[id], planned, op));
  }
  const filesGlow = flash(t, T.shuffleFiles - 0.05, 0.15, 0.6, 0.6);
  trayLit[0] = Math.max(trayLit[0], filesGlow); trayLit[1] = Math.max(trayLit[1], filesGlow);

  // -- "real size": a steel thread from the directory's new file up to the gauge
  const real = ease(T.realSize - 0.1, T.realSize + 0.6, t) * (1 - ease(T.switches - 0.6, T.switches, t));
  if (real > 0.004) {
    const a = fileTop(OUT.dir, DIR_BYTES), b = paneAt(L, GAUGE.u, GAUGE.v0, 0.03);
    paths.push({key: 'realSize', pts: [a, [lerp(a[0], b[0], 0.4), Math.max(a[1], b[1]) * 0.9 + 0.3, lerp(a[2], b[2], 0.55)], b], f: real, tint: STEEL, dash: false, w: 0.012, gain: 1.4});
  }

  // -- "doesn't stop": the light passes over the piles (pass, above) and they work on

  // -- the broadcast's collect, after the switch: a small task in the core the first receipts' task freed; it fetches the
  // directory's file from executor 0's tray (bytes on an amber arc), and its rows go up to the pane, where the lookup table forms
  {
    const id = 'collect', m = COLLECT_TASK.m, slot = slotOf(id, m);
    const on = ease(B.collectIn, B.collectIn + 0.3, t) * (1 - ease(B.collectOut, B.collectOut + 0.4, t)), full = ease(B.fetch + 0.3, B.up, t);
    if (on > 0.004) parts.push(task('lateCollect', slot, full < 0.004 ? {...PART.planned, plan: on} : {...between(PART.planned, PART.working, Math.min(1, full * 3)),
      fill: Math.max(0.004, THIN * full), glow: 0.9}, lerp(0.8, 1, on)));
    work[m][CORE[id]] += 0.9 * span(t, B.fetch, B.collectOut, 0.25, 0.3);
    const fetchOn = span(t, B.fetch, B.up + 0.3, 0.35, 0.4);
    if (fetchOn > 0.004) {
      const a = fileTop(OUT.dir, DIR_BYTES), pts = arc([a[0], a[1] + 0.04, a[2]], [slot[0], slot[1] + 0.08, slot[2]], 0.6);
      paths.push({key: 'collectFetch', pts, f: Math.min(1, ease(B.fetch, B.fetch + 0.4, t)), tint: AMBER, dash: false, w: 0.015, gain: 1.6, opacity: fetchOn});
      bytesOn(chips, 'collectBytes', pts, t, B.fetch + 0.25, fetchOn, 0);
    }
    const upOn = span(t, B.up, B.card + 0.5, 0.35, 0.45);
    if (upOn > 0.004) {
      const pts = arc([slot[0], slot[1] + 0.1, slot[2]], [PANE_CARD[0], PANE_CARD[1] - 0.12, PANE_CARD[2] + 0.04], 0.5);
      paths.push({key: 'collectUp', pts, f: Math.min(1, ease(B.up, B.up + 0.45, t)), tint: AMBER, dash: false, w: 0.014, gain: 1.5, opacity: upOn});
      bytesOn(chips, 'collectRows', pts, t, B.up + 0.2, upOn, 0.4);
    }
  }
  // the lookup table on the pane, and the copies it sends down: one to each bench
  const cardOn = ease(B.card - 0.1, B.card + 0.35, t);
  if (cardOn > 0.004) sheets.push({key: 'paneCard', at: PANE_CARD, ...COPY, show: cardOn, stand: 1, glow: 0.4 * flash(t, B.card, 0.15, 0.6, 0.6)});
  const flown = (m: number) => ease(B.copies + 0.22 * m, B.copies + 1.25 + 0.22 * m, t);
  if (flown(0) > 0.001) sheets.push(...broadcast(L, PANE_CARD, flown, COPY).map((c) => ({...c, glow: 0.5 * flash(t, B.copies + 1.1, 0.1, 0.4, 0.5)})));

  // -- the broadcast join reads every receipt back: three tasks as placed, each taking whole files (three fetches, one in place)
  READS.forEach((r, i) => {
    const id = `t${i}`, slot = slotOf(id, r.m);
    const on = ease(B.read, B.read + 0.3, t) * (1 - ease(B.readDone, B.readDone + 0.5, t)), full = ease(B.read + 0.4, B.read + 1.4, t);
    if (on > 0.004) parts.push(task(`lateRead${i}`, slot, full < 0.004 ? {...PART.planned, plan: on} : {...between(PART.planned, PART.working, Math.min(1, full * 3)),
      fill: full * on, glow: 0.9}, 1));
    work[r.m][CORE[id]] += span(t, B.read + 0.3, B.readDone, 0.3, 0.4);
    r.outputs.forEach((o, n) => {
      const top = fileTop(OUT[`r${o.p}`], RECEIPT_BYTES[o.p]), pts = arc([top[0], top[1] + 0.04, top[2]], [slot[0], slot[1] + 0.08, slot[2]], o.local ? 0.28 : 0.62);
      const shown = span(t, B.read + 0.05 * (i + n), B.readDone - 0.4, 0.45, 0.5);
      if (shown < 0.004) return;
      paths.push({key: `readBack${i}-${n}`, pts, f: Math.min(1, ease(B.read + 0.05 * (i + n), B.read + 0.55 + 0.05 * (i + n), t)), tint: AMBER, dash: false,
        w: 0.015, gain: o.local ? 1.2 : 1.6, opacity: shown});
      if (!o.local) bytesOn(chips, `readBytes${i}-${n}`, pts, t, B.read + 0.4, shown, 0.13 * (i + n));
    });
  });

  // -- the trays' edges, lit as files are planned, land, and are talked about
  const costLit = flash(t, T.notAs - 0.05, 0.15, 0.8, 0.6);
  trayLit.forEach((o, m) => { const x = Math.max(o, costLit); if (x > 0.004) paths.push({key: `trayEdge${m}`, ...trayEdgePts(m), opacity: x}); });

  // -- the archive: as Unknown left it, 2025's drawer open with its eight files lit (the receipts' four pieces are read)
  const archive: ArchiveDrawerView[] = base.archive;

  // -- the notebook: the collect runs from "while it runs" until the broadcast join is done; it steps away while the camera is
  // close, and comes back as the camera settles in Cost's view
  const nbOn = 1 - ease(T.oneTask - 0.75, T.oneTask - 0.3, t) + ease(T.docs + 1.3, T.docs + 1.9, t);
  const run = span(t, T.whileRuns - 0.1, B.readDone, 0.3, 0.4), done = ease(B.readDone, B.readDone + 0.4, t), focus = span(t, T.whileRuns - 0.2, T.its4, 0.3, 0.5) * 0.5;
  const cells: NotebookCell[] = unknownEndCells().map((c, k, all) => (k < all.length - 1 ? c
    : {...c, ...(run > 0 ? {run} : {}), ...(done > 0 ? {done} : {}), ...(focus > 0 ? {focus} : {})}));

  // -- the words
  const before = unknownEndTexts().filter((x) => x.key !== 'notebook' && x.key !== 'estimateTag');
  const rowsTag: TextView = {key: 'dirRows', at: fileTop(OUT.dir, DIR_BYTES), style: 'count', align: 'right', text: '2,000 rows', tint: NEUTRAL_TINT, dx: -96, dy: -74, leader: true,
    opacity: span(t, T.twoThousand - 0.1, T.switches - 0.4, 0.3, 0.4)};
  const texts: TextView[] = [
    notebookText(cells, Math.min(1, nbOn)),
    ...before,
    topWord('estimateTag', '8 EiB', 1 - ease(T.kilobytes78 - 0.2, T.kilobytes78 + 0.25, t)),
    footWord('realTag', '78 KB', ease(T.kilobytes78 + 0.25, T.kilobytes78 + 0.6, t)),
    {...footWord('realSub', 'uncompressed', ease(T.uncompressed - 0.05, T.uncompressed + 0.3, t)), leader: false, dy: -6},
    rowsTag,
    {key: 'receiptsBytes', at: [0, 0.27, trayMid(0)[2] + 0.12], style: 'count', align: 'center', text: 'about 3.6 MB', tint: COST_TINT,
      opacity: ease(T.megabytes - 0.05, T.megabytes + 0.3, t) * (1 - ease(T.docs - 0.1, T.docs + 0.5, t))},
  ];

  const spark: SparkState = {
    ...base,
    machines: machines(L, {tray: () => 1, work: (m, c) => Math.min(1, work[m][c])}),
    parts, archive, sheets,
    pane: {...base.pane!, lines: paneLines, nodes: paneNodes},
    ...(boxes ? {fields: [boxes]} : {}),
    ...(paths.length ? {paths} : {}), ...(chips.length ? {chips} : {}),
  };
  if (!boxes) delete spark.fields;
  if (!paths.length) delete spark.paths;
  if (!chips.length) delete spark.chips;
  return sparkModel(spark, texts.filter((x) => x.opacity > 0.004 || x.key === 'notebook'));
}

/** How lit the stacks are on "not as efficient": the receipts written and read back. */
function stacksLit(t: number, T: LateTimes): number { return 0.9 * flash(t, T.notAs - 0.05, 0.15, 0.8, 0.6); }

/** Bytes moving along an arc: three small amber pieces, each fading in and out at the ends. */
function bytesOn(chips: ChipView[], key: string, pts: V3[], t: number, from: number, opacity: number, phase: number) {
  const flow = ease(from, from + 0.3, t) * opacity;
  if (flow < 0.004) return;
  for (let n = 0; n < 3; n++) {
    const u = (((t - from) * 0.55 + n / 3 + phase) % 1 + 1) % 1;
    chips.push({key: `${key}-${n}`, at: along(pts, u), w: 0.08, d: 0.04, tint: AMBER, show: flow * Math.min(1, u * 8, (1 - u) * 8), lit: 0.6});
  }
}
