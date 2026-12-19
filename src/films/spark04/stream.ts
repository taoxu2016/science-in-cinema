import {boomCamera, cueTime, ease, lerp, mixHex, type CamPose, type Word} from '../../story/kit';
import type {ModelState, TextView, V3} from '../../story/model';
import {AMBER, PART, VIOLET, between, machines, slotAt, type ChipView, type FieldItem, type PartLook, type PartView, type PathView, type SheetView,
  type SparkState, type View} from '../../story/spark/model';
import {along, arc, task} from '../spark02/stages';
import {COST_TINT, EP3_END, L, MAP_AT, MAP_RUN, REDUCE_AT, TRAYS_VIEW, filesCount, sparkModel, viewAt} from './stage';
import {FILES, ON_EXEC, TRAY_GLOW, traySheet, trayFiles, type FileKind} from './shuffle';
import {TRAYS_Q_VIEW, traysState} from './trays';
import type {Spark04Times} from './times';

// Scene 2, Stream: the wrong picture of a shuffle, then the write as this run ran it, and the twelve files it left. It starts
// on Trays' last picture and ends on the contract with Inside (stage.ts, streamEnd*).
//   "It is natural to picture a shuffle as rows streaming from core to core, as they are made."   the questions go, and
//                                                                   Episode 3's files leave the trays; the camera turns to the
//                                                                   cores. The write's four map tasks stand in their cores, as
//                                                                   this run placed them, and work (cyan). On "streaming"
//                                                                   dashed amber threads run from three of them to the core where
//                                                                   the second stage will run, small numbers flowing along them
//                                                                   (dashed: only supposed)
//   "That is not what happened."                                    the threads are wiped away; the tasks work on
//   "Each task of the first stage wrote everything it would send to its own executor's disk, and finished."   as each task
//                                                                   ends (the run's times, stretched: executor 1's two first),
//                                                                   its pile turns amber and sinks into its own executor's tray
//                                                                   as a file, and its core goes dark. Its index and checksum
//                                                                   stand beside it, unlit: they are named later
//   "Only when all four had finished did the second stage start, and fetch what it needed."   on "all four" the four files
//                                                                   glow; on "start" the second stage's task stands in core 0 of
//                                                                   executor 0, as this run placed it; on "fetch" four amber
//                                                                   threads run to it from the four files. Then it goes
//   "Nor did each task leave a file for each of the two hundred partitions: that would be eight hundred files."   in front of
//                                                                   the trays, 200 dashed sheets for each task: "800 files"
//   "Each task left three files: a data file, an index and a checksum. Twelve in all."   the 800 fold into the four data
//                                                                   files; the camera comes close on the trays. Each file lights
//                                                                   as it is named, with its name beside one task's: "data
//                                                                   file", "index", "checksum"; then "12 files"
// The second stage's task is drawn on core 0 of executor 0 (the run's executor; the UI does not say which core). No task number
// is drawn.

export type StreamTimes = Record<'start' | 'natural' | 'picture' | 'shuffle' | 'rows' | 'streaming' | 'made' | 'notWhat' | 'eachTask' | 'wrote' | 'andFinished'
  | 'only' | 'allFour' | 'secondStage' | 'start2' | 'fetch' | 'nor' | 'aFile' | 'twoHundred' | 'partitions' | 'eight' | 'eachLeft' | 'three' | 'dataFile'
  | 'index' | 'checksum' | 'twelve' | 'end', number>;
export function streamTimes(words: Word[], start: number, end: number): StreamTimes {
  const c = (phrase: string, which = 0) => cueTime(words, phrase, start, which);
  return {start, natural: c('It is natural to picture'), picture: c('It is natural to picture', 4), shuffle: c('picture a shuffle as rows', 2),
    rows: c('as rows streaming', 1), streaming: c('as rows streaming', 2), made: c('as they are made', 3), notWhat: c('That is not what happened'),
    eachTask: c('Each task of the first stage'), wrote: c('first stage wrote everything', 2), andFinished: c('disk and finished', 1),
    only: c('Only when all four had finished'), allFour: c('when all four had', 1), secondStage: c('did the second stage start', 2),
    start2: c('second stage start', 2), fetch: c('and fetch what it needed', 1), nor: c('Nor did each task leave'), aFile: c('leave a file for each', 1),
    twoHundred: c('of the two hundred partitions', 2), partitions: c('of the two hundred partitions', 4), eight: c('would be eight hundred files', 2),
    eachLeft: c('Each task left three files'), three: c('Each task left three files', 3), dataFile: c('a data file an index', 1),
    index: c('an index and a checksum', 1), checksum: c('and a checksum', 2), twelve: c('Twelve in all'), end};
}

const flash = (t: number, a: number, up = 0.12, hold = 0.35, down = 0.55) => ease(a, a + up, t) * (1 - ease(a + up + hold, a + up + hold + down, t));
const span = (t: number, a: number, b: number, inLen = 0.35, outLen = 0.4) => ease(a, a + inLen, t) * (1 - ease(b, b + outLen, t));

// ---- the camera: from Trays' view to the cores, then the front of the trays, then close on the trays (Inside's first view)
/** The two executors' cores, their trays below them. */
export const CORES_VIEW: View = {target: [0, 0.35, 0.85], az: 4, el: 38, dist: 6.2};
/** The trays and the table in front of them, where the 800 sheets that are not there lie. */
export const SHEETS_VIEW: View = {target: [0, 0.2, 1.65], az: 3, el: 44, dist: 6.4};
export function streamCamera(t: number, S: Spark04Times): CamPose {
  const T = S.stream, v = (time: number, view: View) => viewAt(T.start, time, view);
  return boomCamera([{t: T.start, ...TRAYS_Q_VIEW}, v(T.start + 0.15, TRAYS_Q_VIEW), v(T.picture + 0.6, CORES_VIEW),
    v(T.nor - 0.1, CORES_VIEW), v(T.aFile + 0.6, SHEETS_VIEW), v(T.eachLeft + 0.1, SHEETS_VIEW), v(T.eachLeft + 1.6, TRAYS_VIEW), v(T.end, TRAYS_VIEW)], t);
}

// ---- the write, as the run ran it: its four tasks' times stretched so that the last ends on "and finished"
const slot = (mc: [number, number]): V3 => slotAt(L, mc[0], mc[1]);
const LAST = Math.max(...MAP_RUN.map((r) => r.to));
function runs(T: StreamTimes): {from: number; to: number}[] {
  const a = T.shuffle, k = (T.andFinished + 0.15 - a) / LAST;
  return MAP_RUN.map((r) => ({from: a + r.from * k, to: a + r.to * k}));
}
const AMBERING = 0.25, SINK = 0.6;
/** When task i's file lands in its tray. */
const landed = (T: StreamTimes, i: number) => runs(T)[i].to + AMBERING + SINK;

// ---- the 800 files that are not there: 200 dashed sheets for each task, in front of the trays, each task's in front of its
// own executor, in the trays' order (left to right)
const GROUP = {cols: 20, rows: 10, pitch: [0.034, 0.03] as [number, number], sheet: [0.024, 0.021] as [number, number], z0: 2.02, gap: 0.72};
const GROUPS = ON_EXEC.flat();                                  // task indexes, left to right: executor 0's two, then executor 1's
const groupX = (g: number) => (g - (GROUPS.length - 1) / 2) * GROUP.gap;
const unfiledAt = (g: number, j: number): [number, number] => {
  const c = j % GROUP.cols, r = Math.floor(j / GROUP.cols);
  return [groupX(g) + (c - (GROUP.cols - 1) / 2) * GROUP.pitch[0], GROUP.z0 + (r + 0.5) * GROUP.pitch[1]];
};

/** Trays' last picture, where Stream starts (computed once for a table of times). */
let memo: {S: Spark04Times; state: ModelState} | null = null;
const traysEnd = (S: Spark04Times) => (memo && memo.S === S ? memo.state : (memo = {S, state: traysState(S.trays.end, S)}).state);

const UNLIT = '#4a3520';                                         // an index or checksum not yet named: there, but unlit

export function streamState(t: number, S: Spark04Times): ModelState {
  const T = S.stream, before = traysEnd(S), base = before.spark![0], R = runs(T);
  const work = [[0, 0], [0, 0]];
  const busy = (mc: [number, number], x: number) => { work[mc[0]][mc[1]] = Math.max(work[mc[0]][mc[1]], x); };
  const parts: PartView[] = [], paths: PathView[] = [], chips: ChipView[] = [], sheets: SheetView[] = [];

  // -- Episode 3's files leave the trays as the wrong picture begins
  const old = 1 - ease(T.natural + 0.5, T.natural + 1.1, t);
  if (old > 0.004) for (const s of base.sheets ?? []) sheets.push({...s, show: s.show * old});

  // -- the four map tasks: outlined in their cores, then at work; each ends, turns amber and sinks into its tray as its file
  MAP_AT.forEach((mc, i) => {
    const r = R[i], born = ease(T.picture - 0.1 + 0.06 * i, T.picture + 0.25 + 0.06 * i, t);
    if (born < 0.004) return;
    const fill = ease(r.from, r.to, t), amber = ease(r.to, r.to + AMBERING, t), sink = ease(r.to + AMBERING, r.to + AMBERING + SINK, t);
    if (sink < 0.999) {
      const look: PartLook = amber > 0.004 ? {...between(PART.working, PART.moving, amber), fill: 1, glow: 0.6 * (1 - amber)}
        : fill < 0.004 ? {...PART.planned, plan: born} : {...between(PART.planned, PART.working, Math.min(1, fill * 3)), fill, glow: 1};
      const to = traySheet(i, 'data').at, at = sink > 0.001 ? along(arc(slot(mc), [to[0], to[1] - 0.05, to[2]], 0.25), sink) : slot(mc);
      parts.push(task(`write${i}`, at, look, lerp(1, 0.4, sink)));
    }
    busy(mc, span(t, r.from, r.to - 0.05, 0.2, 0.25));
  });

  // -- the wrong picture: dashed amber threads from three cores to the core where the second stage will run, numbers flowing
  const wipe = ease(T.notWhat + 0.1, T.notWhat + 0.8, t);
  if (t > T.rows - 0.1 && wipe < 0.999) MAP_AT.forEach((mc, i) => {
    if (mc[0] === REDUCE_AT[0] && mc[1] === REDUCE_AT[1]) return;
    const a = slot(mc), b = slot(REDUCE_AT), lift = mc[0] === REDUCE_AT[0] ? 0.22 : 0.42;
    const pts = arc([a[0], a[1] + 0.05, a[2]], [b[0], b[1] + 0.05, b[2]], lift), f = ease(T.rows - 0.05 + 0.15 * i, T.streaming + 0.45 + 0.15 * i, t);
    paths.push({key: `stream${i}`, pts, f, tint: AMBER, dash: true, w: 0.02, opacity: 0.95 * (1 - wipe), gain: 1.5});
    const flow = ease(T.streaming, T.streaming + 0.4, t) * (1 - wipe);
    if (flow > 0.004) for (let k = 0; k < 3; k++) {
      const u = (((t - T.streaming) * 0.55 + k / 3) % 1 + 1) % 1;
      if (u > f) continue;
      chips.push({key: `streamNum${i}-${k}`, at: along(pts, u), w: 0.11, d: 0.045, tint: AMBER, show: flow * Math.min(1, u * 8, (1 - u) * 8), lit: 0.6});
    }
  });

  // -- the twelve files, as each task's land: the data file lit, its index and checksum beside it unlit until they are named
  const lit = (kind: FileKind) => (kind === 'data' ? 1 : ease(kind === 'index' ? T.index - 0.05 : T.checksum - 0.05, (kind === 'index' ? T.index : T.checksum) + 0.3, t));
  const allFour = flash(t, T.allFour - 0.05, 0.15, 0.5, 0.6), fold = (i: number) => flash(t, T.eachLeft + 0.75 + 0.1 * GROUPS.indexOf(i), 0.12, 0.25, 0.5);
  const named = (kind: FileKind) => flash(t, (kind === 'data' ? T.dataFile : kind === 'index' ? T.index : T.checksum) - 0.05, 0.12, 0.5, 0.6);
  const twelve = flash(t, T.twelve - 0.05, 0.15, 0.6, 0.7);
  sheets.push(...trayFiles((i, kind) => {
    const land = landed(T, i), show = ease(land - 0.3, land, t);
    if (show < 0.004) return null;
    const on = lit(kind);
    return {show, glow: TRAY_GLOW + 0.5 * (kind === 'data' ? Math.max(allFour, fold(i), flash(t, land - 0.1, 0.1, 0.25, 0.5)) : 0) + 0.6 * named(kind) + 0.5 * twelve,
      ...(on < 0.999 ? {tint: mixHex(UNLIT, AMBER, on)} : {})};
  }));

  // -- the second stage: one task on core 0 of executor 0, only when all four have finished; it fetches from the four files
  const born2 = ease(T.start2 - 0.12, T.start2 + 0.2, t), gone2 = ease(T.nor - 0.7, T.nor - 0.15, t);
  if (born2 > 0.004 && gone2 < 0.999) {
    const fill = ease(T.fetch + 0.2, T.fetch + 1.2, t);
    parts.push(task('secondStage', slot(REDUCE_AT), {...between(PART.planned, PART.working, Math.min(1, fill * 3)), plan: born2 * (fill < 0.004 ? 1 : 0),
      fill: fill * (1 - gone2), glow: 1 - gone2}));
    busy(REDUCE_AT, born2 * (1 - gone2) * (fill > 0.004 ? 1 : 0.3));
    FILES.forEach((f, k) => {
      const from = traySheet(f.index, 'data').at, to = slot(REDUCE_AT), local = ON_EXEC[REDUCE_AT[0]].includes(f.index);
      const pts = arc([from[0], from[1] + 0.12, from[2]], [to[0], to[1] + 0.06, to[2]], local ? 0.3 : 0.55);
      const go = ease(T.fetch - 0.05 + 0.1 * k, T.fetch + 0.45 + 0.1 * k, t);
      if (go > 0.004) paths.push({key: `fetch${k}`, pts, f: go, tint: AMBER, dash: false, w: 0.02, opacity: 1 - gone2, gain: 1.8});
    });
  }

  // -- the 800 files that are not there: they come on "a file for each of the two hundred partitions", and fold into the four
  // data files on "Each task left three files"
  const items: FieldItem[] = [];
  if (t > T.aFile - 0.1) GROUPS.forEach((i, g) => {
    const to = traySheet(i, 'data').at;
    for (let j = 0; j < GROUP.cols * GROUP.rows; j++) {
      const a = T.aFile + 0.15 * g + (j / (GROUP.cols * GROUP.rows)) * 0.9, on = ease(a, a + 0.2, t);
      const e = ease(T.eachLeft + 0.05 + 0.0015 * j + 0.08 * g, T.eachLeft + 0.6 + 0.0015 * j + 0.08 * g, t);
      if (on < 0.004 || e > 0.999) continue;
      const [x, z] = unfiledAt(g, j), sh = 1 - 0.8 * e;
      items.push({at: [lerp(x, to[0], e), lerp(z, to[2], e)], w: GROUP.sheet[0] * sh, d: GROUP.sheet[1] * sh, gain: on * (1 - e) * 1.35, tint: VIOLET, dash: true});
    }
  });

  // -- the words
  const word = (key: string, text: string, opacity: number, at: V3, o: Partial<TextView> = {}): TextView => ({key, at, style: 'count', align: 'center', text, tint: COST_TINT, opacity, ...o});
  const one = ON_EXEC[1][1], gone = (a: number) => span(t, a - 0.1, T.twelve + 0.15, 0.3, 0.45);
  const top = (kind: FileKind): V3 => { const s = traySheet(one, kind).at; return [s[0], s[1] + 0.06, s[2] - 0.03]; };
  const questionsOut = 1 - ease(T.start + 0.03, T.start + 0.55, t);
  const texts: TextView[] = [
    ...before.texts.filter((x) => !x.key.startsWith('yearText')).map((x) => (x.key.startsWith('question') ? {...x, opacity: x.opacity * questionsOut} : x)),
    // the years' labels come back once the camera is close on the trays, out of the frame (Inside's picture has them)
    ...EP3_END.texts.filter((x) => x.key.startsWith('yearText')).map((x) => ({...x, opacity: x.opacity * ease(T.eachLeft + 2.0, T.eachLeft + 2.6, t)})),
    word('unfiled', '800 files', span(t, T.eight - 0.1, T.eachLeft + 0.1, 0.3, 0.4), [0, 0.02, GROUP.z0 + GROUP.rows * GROUP.pitch[1] + 0.17]),
    word('nameData', 'data file', gone(T.dataFile), top('data'), {align: 'left', dx: 240, dy: -120, leader: true}),
    word('nameIndex', 'index', gone(T.index), top('index'), {align: 'left', dx: 210, dy: -40, leader: true}),
    word('nameSum', 'checksum', gone(T.checksum), top('sum'), {align: 'left', dx: 190, dy: 40, leader: true}),
    filesCount(ease(T.twelve - 0.05, T.twelve + 0.3, t)),
  ];

  const spark: SparkState = {...base, dim: 0, machines: machines(L, {tray: () => 1, work: (m, c) => work[m][c]}), parts, sheets,
    ...(paths.length ? {paths} : {}), ...(chips.length ? {chips} : {}), ...(items.length ? {fields: [{key: 'unfiled', on: 'table', items, line: 0.004, dash: [0.009, 0.006]}]} : {})};
  if (!paths.length) delete spark.paths;
  if (!chips.length) delete spark.chips;
  if (!items.length) delete spark.fields;
  return sparkModel(spark, texts.filter((x) => x.opacity > 0.004 || x.key === 'notebook'));
}
