import {boomCamera, cueTime, ease, lerp, mixHex, type CamPose, type Word} from '../../story/kit';
import type {ModelState, TextView, V3} from '../../story/model';
import {AMBER, MAGENTA, PART, STEEL, VIOLET, between, machineAt, machines, paneAt, slotAt, type ChipView, type FieldItem, type FieldView, type PartLook,
  type PartView, type PathView, type SparkState, type View} from '../../story/spark/model';
import {along, arc, task} from '../spark02/stages';
import {L, NEUTRAL_TINT, REDUCE_AT, sparkModel, viewAt} from './stage';
import {FILES, ON_EXEC, ROW, SEG, SEGMENTS, TRAY_GLOW, fileOnItsWay, lineFor, rowField, rowMid, rowZ, segMid, segW, segmentItem, traySheet, trayFiles,
  type RowLook} from './shuffle';
import {FILL, LEFT, MARK, OUTLINE, ROW_VIEW, SQUEEZED, insideState} from './inside';
import {trayEdge} from './trays';
import type {Spark04Times} from './times';

// Scene 4, Pull: the second stage pulls. It starts on Inside's last picture (the four rows, the green totals).
//   "Then the second stage reads."                                  the green totals go; the rows' lines come back to full; a
//                                                                   fifth row of 200 dashed partitions lies under the four, each
//                                                                   under its own segments
//   "Each of its tasks fetches its own segment from every file."    on "its own segment" partition 49 takes segment 49 from all
//                                                                   four rows, on four short amber lines; on "from every file" a
//                                                                   sweep fills every partition as its four segments light
//   "Here adaptive query execution made the two hundred partitions one,"   a magenta light passes over them; they fold into one
//   "so its one task fetches every segment of all four files."      the rows fold back into their files in the trays; the one
//                                                                   partition goes to core 0 of executor 0 as one task; on "all
//                                                                   four files" the four data files glow
//   "Two of those files are on its own executor's disk, and it reads them there."   executor 0's two files glow, then its tray;
//                                                                   on "reads them there" two short amber lines rise from them to
//                                                                   the task
//   "The other two are on the other executor, so their bytes cross the network."   executor 1's two files and its tray glow;
//                                                                   on "bytes cross the network" two amber arcs from them to the
//                                                                   task, bytes moving on them
//   "Here both executors share one machine, so each could read the other's files straight from the disk."   a steel outline
//                                                                   round both executors: "one machine"; on "straight from the
//                                                                   disk" a straight amber line, low, from executor 1's files to
//                                                                   the task
//   "We turned that off, so ours fetch from each other, as two machines must."   the camera draws back to the pane: the pill
//                                                                   spark.shuffle.readHostLocalDisk false; the straight line and
//                                                                   the outline go, and the executors' names (the frame would cut
//                                                                   them); the arcs stay and brighten
// The second stage's one task stands on core 0 of executor 0, as in Stream (the run's executor). With adaptive query execution
// on, the 200 partitions were one task's (Episode 3's Merge); the run's second stage read 84,759 B from its own executor's files
// and 85,045 B over the network (ui.json), so two files are local and two remote.

export type PullTimes = Record<'start' | 'reads' | 'eachOf' | 'own' | 'fromEvery' | 'here' | 'adaptive' | 'made' | 'partitionsOne' | 'soIts' | 'fetchesEvery'
  | 'allFour' | 'twoOf' | 'ownExec' | 'readsThem' | 'otherTwo' | 'otherExec' | 'bytes' | 'cross' | 'hereBoth' | 'share' | 'oneMachine' | 'straight'
  | 'turned' | 'ours' | 'twoMachines' | 'end', number>;
export function pullTimes(words: Word[], start: number, end: number): PullTimes {
  const c = (phrase: string, which = 0) => cueTime(words, phrase, start, which);
  return {start, reads: c('Then the second stage reads', 4), eachOf: c('Each of its tasks fetches'), own: c('fetches its own segment', 2),
    fromEvery: c('segment from every file', 1), here: c('Here adaptive query execution'), adaptive: c('Here adaptive query execution', 1),
    made: c('execution made the two hundred', 1), partitionsOne: c('two hundred partitions one', 3), soIts: c('so its one task fetches'),
    fetchesEvery: c('fetches every segment of all four'), allFour: c('of all four files', 1), twoOf: c('Two of those files are on'),
    ownExec: c("on its own executor's disk", 3), readsThem: c('and it reads them there', 2), otherTwo: c('The other two are on'),
    otherExec: c('on the other executor', 3), bytes: c('so their bytes cross the network', 2), cross: c('so their bytes cross the network', 3),
    hereBoth: c('Here both executors share'), share: c('Here both executors share', 3), oneMachine: c('share one machine', 1),
    straight: c('straight from the disk'), turned: c('We turned that off'), ours: c('so ours fetch from each other'), twoMachines: c('as two machines must'), end};
}

const flash = (t: number, a: number, up = 0.12, hold = 0.35, down = 0.55) => ease(a, a + up, t) * (1 - ease(a + up + hold, a + up + hold + down, t));
const span = (t: number, a: number, b: number, inLen = 0.35, outLen = 0.4) => ease(a, a + inLen, t) * (1 - ease(b, b + outLen, t));
const sweepAt = (a: number, x: number, len: number) => a + ((x - ROW.x0) / ROW.len) * len;

// ---- the camera: Inside's view over the rows; to the executors as the one task goes to its core; back to the pane for the pill
/** The two executors with their trays, the task's core and the table in front. */
export const EXEC_VIEW: View = {target: [0, 0.4, 0.75], az: 4, el: 36, dist: 6.6};
/** The executors at the foot of the frame, the pane's lower band at its head (a setting stands on the pane). */
export const PILL_VIEW: View = {target: [0, 0.8, -0.35], az: 4, el: 26, dist: 9.8};
export function pullCamera(t: number, S: Spark04Times): CamPose {
  const T = S.pull, v = (time: number, view: View) => viewAt(T.start, time, view);
  return boomCamera([{t: T.start, ...ROW_VIEW}, v(T.soIts - 0.1, ROW_VIEW), v(T.soIts + 1.5, EXEC_VIEW), v(T.turned - 0.1, EXEC_VIEW),
    v(T.turned + 1.4, PILL_VIEW), v(T.end, PILL_VIEW)], t);
}

// ---- the second stage's 200 partitions: a fifth row, each under its own segments (where the four files hold them)
export const PART_ROW = {z: rowZ(FILES.length - 1) + ROW.pitch, d: 0.12};
export const PX = Array.from({length: SEGMENTS}, (_, j) => FILES.reduce((a, _f, r) => a + segMid(r, j), 0) / FILES.length);
export const PW = Array.from({length: SEGMENTS}, (_, j) => FILES.reduce((a, _f, r) => a + segW(r, j), 0) / FILES.length);
const PW_SUM = PW.reduce((a, b) => a + b, 0), PW_BEFORE = PW.map((_, j) => PW.slice(0, j).reduce((a, b) => a + b, 0));
/** Adaptive query execution's one partition: where the 200 fold into, in the middle of their row. */
const ONE = {x: 0, w: 0.7, d: 0.2};

// ---- when each row folds back into its file, and the file flies back to its tray (Inside's opening, the other way)
type Back = {fold: number; swap: number; land: number};
const backOf = (T: PullTimes, r: number): Back => {
  const fold = T.soIts + 0.12 * r;
  return {fold, swap: fold + 0.55, land: fold + 0.55 + 0.15 + 0.8};
};

/** Inside's last picture, where Pull starts (computed once for a table of times). */
let memo: {S: Spark04Times; state: ModelState} | null = null;
const insideEnd = (S: Spark04Times) => (memo && memo.S === S ? memo.state : (memo = {S, state: insideState(S.inside.end, S)}).state);

export function pullState(t: number, S: Spark04Times): ModelState {
  const T = S.pull, before = insideEnd(S), base = before.spark![0], lw = lineFor(pullCamera(t, S).key.dist);
  const fields: FieldView[] = [], paths: PathView[] = [], chips: ChipView[] = [], parts: PartView[] = [];
  const work = [[0, 0], [0, 0]];

  // -- the green totals go
  const totalsGone = ease(T.start + 0.05, T.start + 0.8, t), totals = (base.fields ?? []).find((f) => f.key === 'totals');
  if (totals && totalsGone < 0.999) fields.push({...totals, items: totals.items.map((it) => ({...it, gain: it.gain * (1 - totalsGone),
    ...(it.blocks ? {blocks: it.blocks.map((b) => ({...b, gain: b.gain * (1 - totalsGone)}))} : {})}))});

  // -- the four rows: their lines back to full; segment 49 lit with its partition; each segment lit as its partition fills;
  // then each row folds back into its file
  const back = ease(T.start + 0.1, T.reads, t), line = MARK * (1 - LEFT * (1 - back));
  const fills = (j: number) => (j === SEG ? T.own + 0.35 : sweepAt(T.fromEvery + 0.35, PX[j], 1.3));      // when partition j has its four segments
  const segLit = (j: number) => (j === SEG ? span(t, T.own - 0.05, T.fromEvery + 0.3, 0.3, 0.5) : 0) + flash(t, fills(j) - 0.1, 0.08, 0.15, 0.45);
  FILES.forEach((_, r) => {
    const b = backOf(T, r), s = 1 - ease(b.fold, b.swap, t), on = 1 - ease(b.swap, b.swap + 0.15, t);
    if (on < 0.004) return;
    const look: RowLook = {s, lw,
      outline: (j) => on * ease(0.25, 0.8, s) * (OUTLINE + 1.3 * segLit(j)),
      fill: (j) => on * (lerp(SQUEEZED, FILL, ease(0.1, 0.7, s)) + 0.45 * segLit(j)),
      marks: (j) => on * ease(0.6, 1, s) * line * (1 + 0.8 * segLit(j)),
      skip: (j) => r === 0 && j === SEG,
    };
    fields.push(rowField(r, look));
    // the first file's segment 49 stands on its own, as Inside left it (it lifted there); level with its row
    if (r === 0) fields.push({key: 'seg49', on: 'table', items: [segmentItem(0, SEG, {...look, tint: () => AMBER})], line: lw, y: 0.012});
  });

  // -- partition 49 takes segment 49 from all four rows, on four short amber lines
  const fetch49 = ease(T.own - 0.05, T.own + 0.45, t) * (1 - ease(T.here - 0.3, T.here + 0.2, t));
  if (fetch49 > 0.004) FILES.forEach((_, r) => {
    const a: V3 = [segMid(r, SEG), 0.03, rowZ(r) + ROW.d / 2], z = PART_ROW.z - PART_ROW.d / 2;
    paths.push({key: `take49-${r}`, pts: [a, [lerp(a[0], PX[SEG], 0.5), 0.05, lerp(a[2], z, 0.5)], [PX[SEG], 0.03, z]], f: fetch49, tint: AMBER, dash: false, w: 2.4 * lw, gain: 1.6});
  });

  // -- the 200 partitions: they come on "reads", fill as their segments are taken, are checked in magenta and fold into one
  const fold = (j: number) => ease(T.made + 0.1 + 0.25 * (1 - Math.abs(PX[j]) / 3.5), T.partitionsOne + 0.05, t);
  const oneOn = ease(T.partitionsOne - 0.25, T.partitionsOne + 0.1, t), oneGone = ease(T.soIts + 0.25, T.soIts + 0.55, t);
  if (t > T.start + 0.3 && oneOn < 0.999) {
    const items: FieldItem[] = [];
    for (let j = 0; j < SEGMENTS; j++) {
      const show = ease(sweepAt(T.start + 0.6, PX[j], 1.0), sweepAt(T.start + 0.6, PX[j], 1.0) + 0.25, t), got = ease(fills(j), fills(j) + 0.2, t);
      if (show < 0.004) continue;
      const chk = flash(t, sweepAt(T.adaptive + 0.1, PX[j], 0.9), 0.06, 0.12, 0.35), e = fold(j), k = ONE.w / PW_SUM;
      const x = lerp(PX[j], ONE.x - ONE.w / 2 + (PW_BEFORE[j] + PW[j] / 2) * k, e), w = lerp(PW[j] - ROW.gap * 2, PW[j] * k, e), d = lerp(PART_ROW.d, ONE.d, e);
      items.push({at: [x, PART_ROW.z], w, d, gain: show * (1 - oneOn) * (1.25 + 1.6 * chk) * lerp(1, 0.35, e), tint: mixHex(VIOLET, MAGENTA, chk), dash: true,
        blocks: got > 0.004 ? [{at: [0, 0], w: Math.max(w * 0.8, w - 2 * lw), d: d * 0.7, h: 0.002, tint: AMBER, gain: got * (0.55 + 0.6 * flash(t, fills(j), 0.08, 0.15, 0.4)) * (1 - oneOn)}] : []});
    }
    fields.push({key: 'partitions200', on: 'table', items, line: lw, dash: [0.011, 0.008]});
  }
  if (oneOn > 0.004 && oneGone < 0.999) fields.push({key: 'onePartition', on: 'table', line: lw, dash: [0.03, 0.02], items: [{at: [ONE.x, PART_ROW.z], w: ONE.w, d: ONE.d,
    gain: oneOn * (1 - oneGone) * (1.3 + 0.8 * flash(t, T.partitionsOne, 0.12, 0.3, 0.5)), tint: VIOLET, dash: true,
    blocks: [{at: [0, 0], w: ONE.w * 0.92, d: ONE.d * 0.7, h: 0.002, tint: AMBER, gain: 0.6 * oneOn * (1 - oneGone)}]}]});

  // -- the one task: from the one partition to core 0 of executor 0, where it fetches
  const fly = ease(T.soIts + 0.25, T.soIts + 1.15, t);
  if (fly > 0.004) {
    const path = arc([ONE.x, 0.02, PART_ROW.z], slotAt(L, REDUCE_AT[0], REDUCE_AT[1]), 0.7), fill = ease(T.fetchesEvery, T.fetchesEvery + 2.0, t);
    const look: PartLook = fill < 0.004 ? {...PART.planned, plan: 1} : {...between(PART.planned, PART.working, Math.min(1, fill * 3)), fill: Math.max(0.15, fill), glow: 1};
    parts.push(task('pullTask', fly < 0.999 ? along(path, fly) : path[path.length - 1], look, lerp(0.6, 1, fly)));
    if (fly > 0.999) work[REDUCE_AT[0]][REDUCE_AT[1]] = 0.3 + 0.7 * Math.min(1, fill * 2);
  }

  // -- the files: back into their trays as the rows fold; the four glow on "all four files"; each executor's pair on its words
  const allFour = flash(t, T.allFour - 0.05, 0.12, 0.45, 0.55);
  const pair = (m: number) => (m === REDUCE_AT[0] ? flash(t, T.twoOf + 0.3, 0.15, 0.6, 0.6) : flash(t, T.otherTwo + 0.2, 0.15, 0.6, 0.6));
  const sheets = trayFiles((i, kind) => {
    const r = i, b = backOf(T, r), m = ON_EXEC.findIndex((x) => x.includes(i));
    if (kind === 'data') {
      if (t < b.swap) return null;
      const u = 1 - ease(b.swap + 0.15, b.land, t), p = fileOnItsWay(i, 'data', [rowMid(r), 0.02, rowZ(r)], u);
      return {...p, show: ease(b.swap, b.swap + 0.15, t), glow: TRAY_GLOW + 0.25 * Math.sin(Math.PI * u) + 0.5 * allFour + 0.6 * pair(m)};
    }
    // the first file's index and checksum were opened on the table in Inside; they come back with it
    if (i === 0 && t < b.land - 0.1) return null;
    return {glow: TRAY_GLOW, ...(i === 0 ? {show: ease(b.land - 0.1, b.land + 0.2, t)} : {})};
  });

  // -- the reads: two short amber lines from its own executor's files; two arcs from the other's, bytes moving on them
  const ownTray = flash(t, T.ownExec - 0.05, 0.15, 0.6, 0.6), otherTray = flash(t, T.otherExec - 0.05, 0.15, 0.6, 0.6);
  if (ownTray > 0.004) paths.push(trayEdge(REDUCE_AT[0], ownTray));
  if (otherTray > 0.004) paths.push(trayEdge(1 - REDUCE_AT[0], otherTray));
  const to = slotAt(L, REDUCE_AT[0], REDUCE_AT[1]), ours = flash(t, T.ours - 0.05, 0.15, 0.8, 0.7);
  FILES.forEach((f, k) => {
    const local = ON_EXEC[REDUCE_AT[0]].includes(f.index), from = traySheet(f.index, 'data').at;
    const start = local ? T.readsThem - 0.05 : T.bytes - 0.1, go = ease(start, start + 0.5, t);
    if (go < 0.004) return;
    const pts = arc([from[0], from[1] + 0.12, from[2]], [to[0], to[1] + 0.06, to[2]], local ? 0.3 : 0.6);
    paths.push({key: `pull${k}`, pts, f: go, tint: AMBER, dash: false, w: 0.02, gain: 1.7 + (local ? 0 : 1.2 * ours)});
    if (!local) {
      const flow = ease(T.cross, T.cross + 0.4, t);
      if (flow > 0.004) for (let n = 0; n < 3; n++) {
        const u = (((t - T.cross) * 0.45 + n / 3 + 0.17 * k) % 1 + 1) % 1;
        chips.push({key: `bytes${k}-${n}`, at: along(pts, u), w: 0.1, d: 0.045, tint: AMBER, show: flow * Math.min(1, u * 8, (1 - u) * 8), lit: 0.6});
      }
    }
  });

  // -- one machine: a steel outline round both executors; the straight read from the disk; both go when that is turned off
  const outline = ease(T.share - 0.05, T.oneMachine + 0.6, t), off = ease(T.turned + 0.35, T.turned + 0.85, t);
  if (outline > 0.004 && off < 0.999) {
    const x = machineAt(L, 1)[0] + L.bench.w / 2 + 0.22, z0 = L.benchZ - L.bench.d / 2 - 0.22, z1 = 2.05, y = 0.015;
    paths.push({key: 'oneMachine', pts: [[-x, y, z1], [-x, y, z0], [x, y, z0], [x, y, z1], [-x, y, z1]], f: outline, tint: STEEL, dash: false, w: 0.02, opacity: 1 - off, gain: 1.5});
  }
  const straight = ease(T.straight - 0.05, T.straight + 0.45, t) * (1 - off);
  if (straight > 0.004) {
    const a = traySheet(ON_EXEC[1 - REDUCE_AT[0]][0], 'data').at, b = traySheet(ON_EXEC[1 - REDUCE_AT[0]][1], 'data').at;
    paths.push({key: 'fromDisk', pts: [[(a[0] + b[0]) / 2, 0.2, a[2]], [to[0], to[1] + 0.03, to[2] + 0.35]], f: straight, tint: AMBER, dash: false, w: 0.022, gain: 1.9});
  }

  // -- the words
  const pill = ease(T.turned - 0.05, T.turned + 0.35, t);
  // the executors' names step aside as the camera draws back to the pane (the frame's foot would cut them)
  const names = 1 - ease(T.turned - 0.1, T.turned + 0.4, t);
  const texts: TextView[] = [
    ...before.texts.map((x) => (x.key.startsWith('executorTag') ? {...x, opacity: x.opacity * names} : x)),
    {key: 'oneMachineName', at: [-(machineAt(L, 1)[0] + L.bench.w / 2 + 0.3), 0.02, 0.85] as V3, style: 'count', align: 'right', text: 'one machine', tint: NEUTRAL_TINT,
      opacity: ease(T.oneMachine - 0.05, T.oneMachine + 0.35, t) * (1 - off)},
    {key: 'hostLocalPill', at: paneAt(L, 0, 0.55, 0.03), style: 'pill', text: 'spark.shuffle.readHostLocalDisk', sub: 'false', tint: AMBER, opacity: pill},
  ];

  const spark: SparkState = {...base, machines: machines(L, {tray: () => 1, work: (m, c) => work[m][c]}), parts, sheets,
    ...(fields.length ? {fields} : {}), ...(paths.length ? {paths} : {}), ...(chips.length ? {chips} : {})};
  if (!fields.length) delete spark.fields;
  if (!paths.length) delete spark.paths;
  if (!chips.length) delete spark.chips;
  return sparkModel(spark, texts.filter((x) => x.opacity > 0.004 || x.key === 'notebook'));
}
