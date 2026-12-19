import {boomCamera, cueTime, ease, lerp, mixHex, type CamPose, type Word} from '../../story/kit';
import {MONEY, RED, type ModelState, type TextView, type V3} from '../../story/model';
import {AMBER, PART, VIOLET, between, machines, slotAt, type ChipView, type FieldItem, type FieldView, type PartLook, type PartView,
  type PathView, type SheetView, type SparkState, type View} from '../../story/spark/model';
import {along, arc, frame, task} from '../spark02/stages';
import {COST_TINT, KEPT_TINT, L, MAP_AT, NEUTRAL_TINT, REDUCE_AT, sparkModel, viewAt} from './stage';
import {FILES, KINDS, ON_EXEC, ROW, SEGMENTS, SHEET, TRAY_GLOW, combField, fileOnItsWay, lineFor, machineOf, rowField, rowMid, rowZ, segMid,
  sumZ, combBack, TICK, type FileKind, type RowLook} from './shuffle';
import {FILL, OUTLINE, SQUEEZED} from './inside';
import {PART_ROW, PW, PX} from './pull';
import {ACROSS, BIG, BYTE, CELLS, COST_VIEW, DOWN, IN_FILE, P_FROM, RISEN, SMALL, SQUARES, STRIP} from './cost';
import {DIM_AMBER, FOUR, benchEdge, fileAt, trayEdgePts} from './dies';
import {aqePill, proofState, proofUiText} from './proof';
import type {Spark04Times} from './times';

// Scene 8, Rule: the rule, in lines where the notebook stood, each tinted by what it names and lighting its part of the model.
// It starts on Proof's last picture: the UI open beside the notebook over the dimmed model, which Dies put back as the
// collects left it (both executors lit, two tasks' files in each tray).
//   "So why does Spark shuffle data, and why is it so expensive?"   the UI and the pill close and the model comes back; the
//                                                                   notebook steps away; the trays' files go
//   "Because rows that must meet by a key are spread across executors."   the four map tasks stand in the cores where this
//                                                                   run placed them, two on each executor, and work; on
//                                                                   "spread across executors" they glow
//   "Each task of the first stage writes them to its own disk: one file, cut into a segment for each partition, with an
//    index."                                                        on "writes" each turns amber and sinks into its own
//                                                                   executor's tray as its three files; the camera moves over
//                                                                   the table in front (ROWS_VIEW); on "one file" the first
//                                                                   data file lifts out and opens into its row of 200
//                                                                   segments (Inside's); a light runs along them on "for
//                                                                   each partition"; on "with an index" its index lies along
//                                                                   the row as the comb of 201 ticks
//   "Each task of the next stage fetches its segment from every file."   the other three files open as rows under it, and
//                                                                   the 200 partitions come as a fifth row (Pull's); on
//                                                                   "fetches its segment" a sweep runs along them, each filling
//                                                                   amber as its four segments flash; on "every file" the four
//                                                                   rows glow
//   "Everything that crosses is written, read back and often sent across the network, so ask for no more than the answer
//    needs."                                                        the rows fold back into their files, which fly back to
//                                                                   the trays; the camera returns beside the notebook's place
//                                                                   (Cost's view); one row's bytes go down into executor 1's
//                                                                   first file on "written", rise on "read back" and cross on
//                                                                   an amber arc to executor 0 on "sent across the network"
//                                                                   (Cost's way); on "ask", Cost's two squares on the pane,
//                                                                   without their words; the large one dims on "no more" and
//                                                                   the small one glows on "the answer needs"
//   "And the files are the shuffle's memory."                       the squares go; the twelve files glow
//   "While they last, a stage can be skipped."                      the first stage's frame round the four cores; green on
//                                                                   "skipped" (Episode 2's)
//   "Lose an executor, and Spark reruns only the tasks whose files it lost."   executor 0 goes dark, a red flash round its
//                                                                   bench, its files dim; two tasks run on executor 1's cores
//                                                                   and write their files into its tray, which now holds four
//                                                                   tasks' files
// Everything drawn is what the earlier scenes drew from the run (its main application: the write, the files and the read
// that Stream to Cost drew), at their scales; the row's way and the squares are Cost's own.

export type RuleTimes = Record<'start' | 'so' | 'expensive' | 'because' | 'rows' | 'meet' | 'spread' | 'executors' | 'eachTask' | 'writes' | 'disk'
  | 'oneFile' | 'cut' | 'partition' | 'index' | 'nextTask' | 'fetches' | 'every' | 'fileW' | 'everything' | 'crosses' | 'written' | 'readBack'
  | 'often' | 'sent' | 'network' | 'ask' | 'noMore' | 'answer' | 'andFiles' | 'files' | 'memory' | 'whileLast' | 'stage' | 'skipped' | 'lose'
  | 'reruns' | 'only' | 'tasksW' | 'whose' | 'lost' | 'end', number>;
export function ruleTimes(words: Word[], start: number, end: number): RuleTimes {
  const c = (phrase: string, which = 0) => cueTime(words, phrase, start, which);
  return {start, so: c('So why does Spark shuffle'), expensive: c('why is it so expensive', 4), because: c('Because rows that must'),
    rows: c('Because rows that must', 1), meet: c('that must meet by a key', 2), spread: c('are spread across executors', 1),
    executors: c('spread across executors', 2), eachTask: c('Each task of the first stage'), writes: c('first stage writes them', 2),
    disk: c('to its own disk', 3), oneFile: c('one file cut into'), cut: c('file cut into a segment', 1), partition: c('for each partition with an', 2),
    index: c('with an index', 2), nextTask: c('Each task of the next stage'), fetches: c('next stage fetches its segment', 2),
    every: c('from every file', 1), fileW: c('from every file', 2), everything: c('Everything that crosses'), crosses: c('Everything that crosses', 2),
    written: c('is written read back', 1), readBack: c('written read back', 1), often: c('and often sent across', 1),
    sent: c('often sent across the network', 1), network: c('across the network so', 2), ask: c('so ask for no more', 1), noMore: c('for no more than', 1),
    answer: c('than the answer needs', 2), andFiles: c("And the files are the shuffle's memory"), files: c('And the files are', 2),
    memory: c("the shuffle's memory", 2), whileLast: c('While they last'), stage: c('a stage can be skipped', 1), skipped: c('can be skipped', 2),
    lose: c('Lose an executor'), reruns: c('Spark reruns only', 1), only: c('reruns only the tasks', 1), tasksW: c('only the tasks whose', 2),
    whose: c('tasks whose files it lost', 1), lost: c('files it lost', 2), end};
}

const span = (t: number, a: number, b: number, inLen = 0.35, outLen = 0.4) => ease(a, a + inLen, t) * (1 - ease(b, b + outLen, t));
const flash = (t: number, a: number, up = 0.12, hold = 0.45, down = 0.6) => ease(a, a + up, t) * (1 - ease(a + up + hold, a + up + hold + down, t));
const slot = (mc: [number, number]): V3 => slotAt(L, mc[0], mc[1]);

// ---- the rule's lines, where the notebook stood, and the tint of what each names. Sentences are set apart by a small gap.
export const RULE = [
  {text: 'Because rows that must meet by a key', tint: '#c9f3ff', s: 0},
  {text: 'are spread across executors.', tint: '#c9f3ff', s: 0},
  {text: 'Each task of the first stage writes them', tint: COST_TINT, s: 1},
  {text: 'to its own disk: one file, cut into a segment', tint: COST_TINT, s: 1},
  {text: 'for each partition, with an index.', tint: COST_TINT, s: 1},
  {text: 'Each task of the next stage fetches its segment', tint: COST_TINT, s: 2},
  {text: 'from every file.', tint: COST_TINT, s: 2},
  {text: 'Everything that crosses is written, read back', tint: COST_TINT, s: 3},
  {text: 'and often sent across the network,', tint: COST_TINT, s: 3},
  {text: 'so ask for no more than the answer needs.', tint: COST_TINT, s: 3},
  {text: "And the files are the shuffle's memory.", tint: COST_TINT, s: 4},
  {text: 'While they last, a stage can be skipped.', tint: KEPT_TINT, s: 5},
  {text: 'Lose an executor, and Spark reruns only', tint: NEUTRAL_TINT, s: 6},
  {text: 'the tasks whose files it lost.', tint: NEUTRAL_TINT, s: 6},
];
const LINE_Y0 = 228, LINE_H = 46, GAP = 16;
export const ruleLine = (k: number, opacity: number, lit = 0): TextView =>
  ({key: `rule${k}`, at: [0, 0, 0], screen: [112, LINE_Y0 + LINE_H * k + GAP * RULE[k].s], style: 'line', align: 'left', text: RULE[k].text,
    tint: lit > 0.02 ? `rgba(255,255,255,${(0.75 + 0.25 * lit).toFixed(3)})` : RULE[k].tint, opacity});
/** When each line comes: with the words it says. */
const lineAt = (T: RuleTimes) => [T.because, T.spread - 0.3, T.eachTask, T.disk - 0.55, T.partition - 0.45, T.nextTask, T.every - 0.3, T.everything,
  T.often - 0.2, T.ask - 0.25, T.andFiles, T.whileLast, T.lose, T.tasksW - 0.3];

// ---- the camera: Cost's view (where Proof stood); over the table in front for the files opened; back for the rest
export const ROWS_VIEW: View = {target: [-1.75, 0, 1.15], az: 2, el: 44, dist: 12.5};
const moves = (T: RuleTimes) => ({out: [T.eachTask + 0.3, T.disk + 0.25], back: [T.everything - 0.35, T.written + 0.05]});
export function ruleCamera(t: number, S: Spark04Times): CamPose {
  const T = S.rule, v = (time: number, view: View) => viewAt(T.start, time, view), m = moves(T);
  return boomCamera([{t: T.start, ...COST_VIEW}, v(m.out[0], COST_VIEW), v(m.out[1], ROWS_VIEW), v(m.back[0], ROWS_VIEW), v(m.back[1], COST_VIEW),
    v(T.end, COST_VIEW)], t);
}

// ---- the four map tasks, as this run placed them (MAP_AT, by the files' map index), and where their files stand
const MAPS = FILES.map((f) => f.index);
const LOST_M = 0, LIVE_M = 1;                                       // "Lose an executor": executor 0 goes, executor 1 reruns
const LOST = ON_EXEC[LOST_M];                                       // the map outputs on executor 0 (this run: two of them)
const RERUN_CORES: [number, number][] = LOST.map((_, k) => [LIVE_M, k]);
/** Where file `kind` of map task i stands in its tray; on executor 1 with four tasks' files, drawn smaller (Dies' layout). */
function fileHome(i: number, kind: FileKind, four: number): {at: V3; w: number; h: number} {
  const m = machineOf(i), k = ON_EXEC[m].indexOf(i), two = fileAt(m, k, 2, 1, kind);
  if (m !== LIVE_M || four < 0.001) return two;
  const f4 = fileAt(m, k, 4, FOUR, kind);
  return {at: [lerp(two.at[0], f4.at[0], four), lerp(two.at[1], f4.at[1], four), lerp(two.at[2], f4.at[2], four)] as V3, w: lerp(two.w, f4.w, four), h: lerp(two.h, f4.h, four)};
}

// ---- the opened files: the first lifts out on "one file", the other three on "Each task of the next stage"; each folds back
// after "every file" (Pull's way back). A trip: when it leaves its tray, lands on the table, opens there; when it folds back.
type Trip = {out: number; land: number; open: number; done: number; fold: number; swap: number; home: number};
function trips(T: RuleTimes): Trip[] {
  const back = T.fileW + 0.2;
  return FILES.map((_, r) => {
    const out = r === 0 ? T.oneFile - 0.1 : T.nextTask - 0.15 + 0.2 * (r - 1), fly = r === 0 ? 0.95 : 0.85;
    const land = out + fly, open = r === 0 ? Math.max(land, T.cut - 0.05) : land, done = open + (r === 0 ? 0.95 : 0.8);
    const fold = back + 0.1 * r, swap = fold + 0.5;
    return {out, land, open, done, fold, swap, home: swap + 0.15 + 0.8};
  });
}
const INDEX_TRIP = (T: RuleTimes) => ({out: T.index - 0.25, land: T.index + 0.5, open: T.index + 0.5, done: T.index + 1.35});
/** The opened files are drawn as Inside drew them, at 0.6 of its size, in front of the trays: a table of their own (a second
 *  SparkState with origin and scale), so that the whole of the four rows fits beside the rule's lines with the trays in view. */
export const RK = 0.6, RO: V3 = [0, 0, 0.83];
const world = (p: V3): V3 => [RO[0] + RK * p[0], RO[1] + RK * p[1], RO[2] + RK * p[2]];
/** A row's place on the table, and the index's and checksum's (Inside's), in the rows' own table. */
const landAt = (r: number, kind: FileKind): V3 => [rowMid(r), 0.02, kind === 'data' ? rowZ(r) : kind === 'index' ? combBack(r) - TICK.len / 2 : sumZ(r)];
/** A sweep along the rows: when it reaches x (from the row's start to its end in `len` seconds). */
const sweepAt = (a: number, x: number, len: number) => a + ((x - ROW.x0) / ROW.len) * len;

// ---- the rest of Proof: its last picture, computed once for a table of times
let memo: {S: Spark04Times; state: ModelState} | null = null;
const proofEnd = (S: Spark04Times) => (memo && memo.S === S ? memo.state : (memo = {S, state: proofState(S.proof.end, S)}).state);
const PROOF_DIM = 0.86;

export function ruleState(t: number, S: Spark04Times): ModelState {
  const T = S.rule, before = proofEnd(S), base = before.spark![0], lw = lineFor(ruleCamera(t, S).key.dist);
  const parts: PartView[] = [], paths: PathView[] = [], chips: ChipView[] = [], fields: FieldView[] = [], sheets: SheetView[] = [], opened: FieldView[] = [];
  const rlw = lw / RK;                                                // the rows' lines, in their own table's units
  const work = [[0, 0], [0, 0]];
  const busy = (mc: [number, number], x: number) => { work[mc[0]][mc[1]] = Math.max(work[mc[0]][mc[1]], x); };

  // -- the question: the UI and the pill close, the model comes back to full light, the notebook steps away, the old files go
  const close = ease(T.so + 0.35, T.so + 1.0, t), away = ease(T.so + 1.0, T.so + 1.6, t), lift = 1 - PROOF_DIM * (1 - close);
  const oldGone = ease(T.so + 1.3, T.so + 2.1, t);
  if (oldGone < 0.999) for (const s of base.sheets ?? []) sheets.push(oldGone > 0.001 ? {...s, show: s.show * (1 - oldGone), w: s.w * lerp(1, 0.6, oldGone), h: s.h * lerp(1, 0.6, oldGone)} : s);

  // -- the four map tasks: they stand in the cores and work; glow on "spread across executors"; on "writes" each turns amber
  // and sinks into its own tray, where its three files stand
  const sinkAt = (i: number) => T.writes + 0.08 + 0.12 * MAPS.indexOf(i);
  const landed = (i: number) => ease(sinkAt(i) + 0.4, sinkAt(i) + 0.6, t);
  const spreadGlow = span(t, T.spread - 0.1, T.eachTask - 0.2, 0.3, 0.4);
  MAPS.forEach((i, n) => {
    const mc = MAP_AT[i], born = ease(T.because - 0.1 + 0.05 * n, T.because + 0.2 + 0.05 * n, t), sinkU = ease(sinkAt(i), sinkAt(i) + 0.55, t);
    if (born < 0.004 || sinkU > 0.999) return;
    const fill = ease(T.rows - 0.05, T.meet + 0.4, t), amber = ease(T.writes - 0.12, T.writes + 0.05, t);
    const look: PartLook = amber > 0.004 ? {...between(PART.working, PART.moving, amber), fill: 1, glow: 0.5 * (1 - amber)}
      : fill < 0.004 ? {...PART.planned, plan: born} : {...between(PART.planned, PART.working, Math.min(1, fill * 3)), fill: 0.2 + 0.8 * fill, glow: 1 + 0.8 * spreadGlow};
    const home = fileHome(i, 'data', 0).at, at = sinkU > 0.001 ? along(arc(slot(mc), [home[0], home[1] - 0.05, home[2]], 0.25), sinkU) : slot(mc);
    parts.push(task(`ruleMap${i}`, at, look, lerp(1, 0.4, sinkU)));
    busy(mc, span(t, T.because, T.writes, 0.3, 0.2) * (0.6 + 0.4 * spreadGlow));
  });

  // -- the trays' files: they land as their tasks sink; the first file and its index leave for the table and come back;
  // all glow on "files"; executor 0's dim when it is lost; executor 1's draw smaller when it holds four tasks' files
  const tr = trips(T), it = INDEX_TRIP(T);
  const filesGlow = span(t, T.files - 0.1, T.whileLast + 1.6, 0.3, 0.6) * (1 - 0.5 * ease(T.memory + 0.3, T.whileLast, t));
  const lostDim = ease(T.lose - 0.05, T.lose + 0.3, t);
  const reLand = (k: number) => T.lost + 0.05 + 0.1 * k;
  const four = ease(reLand(0) - 0.45, reLand(0) + 0.05, t);
  const homeGlow = (i: number) => TRAY_GLOW + 0.7 * flash(t, sinkAt(i) + 0.45, 0.08, 0.3, 0.5) + 0.6 * filesGlow * (machineOf(i) === LOST_M ? 1 - lostDim : 1);
  for (const i of MAPS) for (const kind of KINDS) {
    const on = landed(i);
    if (on < 0.004) continue;
    const r = MAPS.indexOf(i), home = fileHome(i, kind, four), lost = machineOf(i) === LOST_M ? lostDim : 0;
    let at = home.at, stand = SHEET.stand, show = on, w = home.w, h = home.h, glow = homeGlow(i) * (1 - lost);
    const trip = kind === 'data' ? tr[r] : r === 0 && kind === 'index' ? {...it, fold: tr[0].fold, swap: tr[0].swap, home: tr[0].home} : null;
    if (trip && t >= trip.out && t < trip.home) {
      // on its way it shrinks to the rows' scale, so that it is the size of its row squeezed when it lands
      const shrink = (u: number) => { const k = lerp(1, RK, ease(0.45, 1, u)); w = home.w * k; h = home.h * k; };
      if (t < trip.open + 0.2) {                                    // leaving: out of the tray, onto the table
        const u = ease(trip.out, trip.land, t), p = fileOnItsWay(i, kind, world(landAt(r, kind)), u);
        at = p.at; stand = p.stand; show = 1 - ease(trip.open, trip.open + 0.2, t); glow += 0.25 * Math.sin(Math.PI * u); shrink(u);
      } else if (t >= trip.swap) {                                  // coming back: from the table into the tray
        const u = 1 - ease(trip.swap + 0.15, trip.home, t), p = fileOnItsWay(i, kind, world(landAt(r, kind)), u);
        at = p.at; stand = p.stand; show = ease(trip.swap, trip.swap + 0.15, t); glow += 0.25 * Math.sin(Math.PI * u); shrink(u);
      } else continue;                                              // opened on the table
    }
    sheets.push({key: `rulefile${kind}${i}`, at, w, h, show, stand, tint: lost > 0.001 ? mixHex(AMBER, DIM_AMBER, lost) : AMBER, glow});
  }

  // -- the rows: each opens out of its file, as in Inside; the first lit along on "for each partition"; all four glow on
  // "every file"; each segment flashes as its partition takes it; then each folds back into its file (Pull's way back)
  const along1 = (x: number) => flash(t, sweepAt(T.partition - 0.1, x, 0.9), 0.08, 0.12, 0.4);
  const fills = (j: number) => sweepAt(T.fetches + 0.15, PX[j], 1.3);
  const segLit = (j: number) => flash(t, fills(j) - 0.1, 0.08, 0.15, 0.45);
  const everyGlow = flash(t, T.every - 0.05, 0.12, 0.5, 0.5);
  FILES.forEach((_, r) => {
    const p = tr[r];
    if (t < p.open || t >= p.swap + 0.15) return;
    const out = ease(p.open, p.done, t), on = ease(p.open, p.open + 0.2, t), s = out * (1 - ease(p.fold, p.swap, t)), gone = 1 - ease(p.swap, p.swap + 0.15, t);
    const look: RowLook = {s, lw: rlw,
      outline: (j) => on * gone * ease(0.25, 0.8, s) * (OUTLINE + 1.3 * (r === 0 ? along1(segMid(0, j)) : 0) + 1.2 * segLit(j) + 0.9 * everyGlow),
      fill: (j) => on * gone * (lerp(SQUEEZED, FILL, ease(0.1, 0.7, s)) + 0.45 * (r === 0 ? along1(segMid(0, j)) : 0) + 0.45 * segLit(j) + 0.25 * everyGlow),
    };
    opened.push(rowField(r, {...look, key: `ruleRow${r}`}));
  });
  // its index: the comb along the first row, from "with an index" until the rows fold
  if (t >= it.open && t < tr[0].fold + 0.4) {
    const s = ease(it.open, it.done, t), k = ease(it.open, it.open + 0.2, t) * ease(0.15, 0.5, s) * (1 - ease(tr[0].fold - 0.1, tr[0].fold + 0.3, t));
    if (k > 0.004) opened.push(combField(0, {s, lw: rlw, spine: 0.6 * k, gain: (j) => k * (1.25 + 0.9 * flash(t, it.done + (j / SEGMENTS) * 0.9, 0.08, 0.2, 0.5)), key: 'ruleComb'}));
  }
  // the next stage's 200 partitions: a fifth row, each under its own segments (Pull's); each fills as it takes them
  const partsIn = (j: number) => ease(sweepAt(T.nextTask + 0.5, PX[j], 1.0), sweepAt(T.nextTask + 0.5, PX[j], 1.0) + 0.25, t);
  const partsGone = ease(tr[0].fold - 0.1, tr[0].fold + 0.4, t);
  if (t > T.nextTask + 0.4 && partsGone < 0.999) {
    const items: FieldItem[] = [];
    for (let j = 0; j < SEGMENTS; j++) {
      const show = partsIn(j) * (1 - partsGone), got = ease(fills(j), fills(j) + 0.2, t);
      if (show < 0.004) continue;
      const w = PW[j] - ROW.gap * 2;
      items.push({at: [PX[j], PART_ROW.z], w, d: PART_ROW.d, gain: show * (1.25 + 0.9 * segLit(j)), tint: VIOLET, dash: true,
        blocks: got > 0.004 ? [{at: [0, 0], w: Math.max(w * 0.8, w - 2 * rlw), d: PART_ROW.d * 0.7, h: 0.002, tint: AMBER, gain: show * got * (0.55 + 0.6 * segLit(j))}] : []});
    }
    opened.push({key: 'ruleParts', on: 'table', items, line: rlw, dash: [0.011, 0.008]});
  }

  // -- one row's way across (Cost's): into executor 1's first file on "written", out on "read back", over to executor 0's
  // core on "sent across the network"; then it goes
  const rowOn = span(t, T.crosses - 0.1, T.network + 0.6, 0.3, 0.4);
  if (rowOn > 0.004) {
    const down = ease(T.written - 0.15, T.written + 0.35, t), up = ease(T.readBack - 0.1, T.readBack + 0.35, t), cross = ease(T.sent - 0.1, T.network + 0.25, t);
    const at: V3 = cross > 0.001 ? along(ACROSS, cross) : up > 0.001 ? [lerp(IN_FILE[0], RISEN[0], up), lerp(IN_FILE[1], RISEN[1], up), lerp(IN_FILE[2], RISEN[2], up)]
      : down > 0.001 ? along(DOWN, down) : P_FROM;
    const len = STRIP * 0.56 * lerp(0.6, 1, ease(T.crosses - 0.1, T.crosses + 0.2, t));
    const inFile = ease(0.6, 1, down) * (1 - ease(0, 0.4, up));         // half hidden while it lies in the file
    chips.push({key: 'ruleRow', at, w: len, d: BYTE.d, tint: AMBER, show: rowOn * (1 - 0.35 * inFile), lit: 0.4 + 0.6 * flash(t, T.network - 0.1, 0.1, 0.3, 0.4)});
    if (cross > 0.004) paths.push({key: 'ruleAcross', pts: ACROSS, f: Math.min(1, cross * 1.15), tint: AMBER, dash: false, w: 0.016, gain: 1.6, opacity: rowOn});
    busy(MAP_AT[FILES[0].index], span(t, T.crosses - 0.1, T.written, 0.2, 0.2) * 0.5);
    busy(REDUCE_AT, span(t, T.network - 0.2, T.network + 0.6, 0.15, 0.3) * 0.5);
  }

  // -- the squares on the pane (Cost's, without their words): on "ask"; the large one dims on "no more"; the small one glows
  const sq = span(t, T.ask - 0.1, T.andFiles, 0.5, 0.5), dimBig = lerp(1, 0.45, ease(T.noMore - 0.05, T.noMore + 0.5, t)), smallGlow = ease(T.answer - 0.1, T.answer + 0.4, t);
  if (sq > 0.004) {
    const items: FieldItem[] = [{at: [SQUARES.small + SMALL / 2, SQUARES.v0 + SMALL / 2], w: SMALL, d: SMALL, gain: sq * (1.6 + 1.6 * smallGlow), tint: AMBER,
      blocks: [{at: [0, 0], w: SMALL * 0.86, d: SMALL * 0.86, h: 0.002, tint: AMBER, gain: sq * (0.8 + 1.2 * smallGlow)}]}];
    const plw = 0.008;
    for (const c of CELLS) items.push({at: [c.u, c.v], w: c.w, d: c.d, gain: sq * 0.42 * dimBig, tint: AMBER,
      blocks: [{at: [0, 0], w: Math.max(c.w * 0.82, c.w - 2 * plw), d: Math.max(c.d * 0.82, c.d - 2 * plw), h: 0.002, tint: AMBER, gain: sq * 0.42 * dimBig}]});
    items.push({at: [SQUARES.big + BIG / 2, SQUARES.v0 + BIG / 2], w: BIG, d: BIG, gain: sq * 1.5 * dimBig, tint: AMBER});
    fields.push({key: 'ruleSquares', on: 'pane', items, line: plw});
  }

  // -- the first stage's frame round the four cores: on "a stage"; green on "skipped" (Episode 2's); it goes on "Lose"
  const FR1 = frame([slot([0, 0]), slot([0, 1]), slot([1, 0]), slot([1, 1])], L.bench.h + 0.03);
  const frameOn = span(t, T.stage - 0.15, T.lose - 0.1, 0.35, 0.4), green = ease(T.skipped - 0.1, T.skipped + 0.2, t);
  if (frameOn > 0.004) paths.push({key: 'ruleFrame', pts: FR1, f: 1, tint: green > 0.5 ? MONEY : NEUTRAL_TINT, dash: false, w: 0.018,
    gain: 1.05 + 0.5 * green + 0.4 * flash(t, T.skipped - 0.05, 0.12, 0.5, 0.6), opacity: frameOn});

  // -- lose an executor: executor 0 goes dark with a red flash; two tasks run on executor 1 and write their files there
  const dark0 = ease(T.lose, T.lose + 0.15, t), redFlash = flash(t, T.lose, 0.06, 0.25, 0.6);
  if (redFlash > 0.004) paths.push({key: 'ruleLost', pts: benchEdge(LOST_M), f: 1, tint: RED, dash: false, w: 0.022, opacity: redFlash, gain: 1.8});
  RERUN_CORES.forEach((mc, k) => {
    const born = ease(T.reruns - 0.1 + 0.08 * k, T.reruns + 0.25 + 0.08 * k, t), run = ease(T.only - 0.1, T.whose, t), amber = ease(T.whose + 0.2, T.whose + 0.35, t);
    const sinkU = ease(reLand(k) - 0.55, reLand(k), t);
    if (born < 0.004 || sinkU > 0.999) return;
    const look: PartLook = amber > 0.004 ? {...between(PART.working, PART.moving, amber), fill: 1, glow: 0.5 * (1 - amber)}
      : run < 0.004 ? {...PART.planned, plan: born} : {...between(PART.planned, PART.working, Math.min(1, run * 3)), fill: Math.max(0.15, run), glow: 1};
    const home = fileAt(LIVE_M, 2 + k, 4, FOUR, 'data').at, at = sinkU > 0.001 ? along(arc(slot(mc), [home[0], home[1] - 0.05, home[2]], 0.25), sinkU) : slot(mc);
    parts.push(task(`ruleRerun${k}`, at, look, lerp(1, 0.4, sinkU)));
    busy(mc, span(t, T.only - 0.1, T.whose + 0.35, 0.2, 0.2));
  });
  LOST.forEach((_, k) => {
    const on = ease(reLand(k), reLand(k) + 0.2, t);
    if (on < 0.004) return;
    for (const kind of KINDS) {
      const f = fileAt(LIVE_M, 2 + k, 4, FOUR, kind);
      sheets.push({key: `rulenew${kind}${k}`, at: f.at, w: f.w, h: f.h, show: on, stand: SHEET.stand, tint: AMBER, glow: TRAY_GLOW + 0.7 * flash(t, reLand(k), 0.08, 0.3, 0.5)});
    }
  });
  // the trays' edges: both on "files" (the files are the memory: on the disks), executor 1's as the rerun's files land
  for (const m of [0, 1]) {
    const o = Math.max(filesGlow * (m === LOST_M ? 1 - lostDim : 1), m === LIVE_M ? flash(t, reLand(0) + 0.05, 0.08, 0.35, 0.5) : 0);
    if (o > 0.004) paths.push({key: `ruleTray${m}`, ...trayEdgePts(m), opacity: o});
  }

  // -- the whole picture
  const spark: SparkState = {
    ...base,
    machines: machines(L, {tray: () => 1, work: (m, c) => Math.min(1, work[m][c]), dark: (m) => (m === LOST_M ? 0.85 * dark0 : 0)}),
    parts, sheets,
    pane: {...base.pane!, show: lift},
    ...(close < 0.999 ? {dim: PROOF_DIM * (1 - close)} : {}),
    ...(fields.length ? {fields} : {}), ...(paths.length ? {paths} : {}), ...(chips.length ? {chips} : {}),
  };
  if (close >= 0.999) delete spark.dim;
  if (!fields.length) delete spark.fields;
  if (!paths.length) delete spark.paths;
  if (!chips.length) delete spark.chips;

  const at = lineAt(T), on = at.map((a) => ease(a - 0.1, a + 0.45, t));
  const lit = (k: number) => {
    const s = RULE[k].s;
    return s === 0 ? flash(t, T.spread - 0.1, 0.15, 0.6, 0.6) : s === 3 ? flash(t, T.noMore - 0.1, 0.15, 0.7, 0.6) : s === 5 ? flash(t, T.skipped - 0.1, 0.15, 0.6, 0.6)
      : s === 6 ? flash(t, T.only - 0.1, 0.15, 0.7, 0.7) : 0;
  };
  const nb = before.texts.find((x) => x.key === 'notebook')!;
  const modelWords = before.texts.filter((x) => x.key.startsWith('yearText') || x.key === 'driverTag' || x.key.startsWith('executorTag'));
  const texts: TextView[] = [
    {...nb, opacity: 1 - away},
    // the model's words come back with it (Proof left them at its dim); executor 0's dims when it is lost
    ...modelWords.map((x) => ({...x, opacity: (x.opacity / (1 - PROOF_DIM)) * lift * (x.key === `executorTag${LOST_M}` ? 1 - 0.6 * dark0 : 1)})),
    ...RULE.map((_, k) => ruleLine(k, on[k] * away, lit(k))),
    {...proofUiText(S.proof.end, S), opacity: 1 - close},
    aqePill(1 - close),
  ];
  const model = sparkModel(spark, texts.filter((x) => x.opacity > 0.004 || x.key === 'notebook'));
  if (opened.length) model.spark!.push({origin: RO, scale: RK, machines: [], parts: [], archive: [], fields: opened});
  return model;
}

// The figures behind the pictures, checked where they are made: the rows, comb and partitions are Inside's and Pull's
// (shuffle.ts, from the files the demo read off the executors' disks); the squares are Cost's (its checks stop the film if
// the bytes disagree); the lost executor's map outputs are this run's executor 0's (ON_EXEC), two of the four.
if (LOST.length !== 2 || ON_EXEC[LIVE_M].length !== 2) throw new Error('Rule: the run did not put two map tasks on each executor');
