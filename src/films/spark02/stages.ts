import {boomCamera, cueTime, ease, lerp, type CamKey, type CamPose, type Word} from '../../story/kit';
import {AMBER, type BeamView, type ModelState, type NotebookCell, type TextView, type V3} from '../../story/model';
import {CYAN, MONEY, PART, VIOLET, archive, between, chip, machines, paneAt, planPane, slotAt,
  type ChipView, type PaneLine, type PaneNode, type PartLook, type PartView, type PathView, type SparkState, type View} from '../../story/spark/model';
import {ADD_AT, BOX_V, CODE5, CUT_HALF, CUT_V, L, MAP_AT, MAP_MS, PLAN_U, TIMES5, WIDE_VIEW, YEAR0, Y2025, countPlan, driverTag,
  executorTags, notebookText, planLabels, secs, sparkModel} from './stage';
import {yearLabels} from '../../story/spark/model';
import type {Spark02Times} from './times';

// Scene 4, Stages (the style test). The count, slowly: the driver sends its tasks to the executors' cores; each task
// leaves one small number; the numbers cross to one more task (a shuffle; in Spark's plans, an exchange); the plan is
// cut at the exchange, and each part is a stage. It starts on Driver's last picture (stage.ts, driverEnd*).
//   "Now, what the driver hands out. Take the count's plan:"          the camera comes to the pane and the table; the plan lights
//   "count the rows in each piece, then add the counts together."     count, then add, light on the pane
//   "Each piece is a partition, as in Episode 1."                     four dashed boxes on the pane, over the four cores: "partition"
//   "The work for one partition is a task."                           the word becomes "task"; the boxes brighten
//   "The driver sends the four tasks to the executors, two to each."  the boxes leave the pane and land on their cores, as the run
//                                                                     placed them (two on each executor), drawing dashed threads
//   "Each task counts the rows in its piece: one small number each." 2025's drawer opens and no column lifts; the four fill cyan;
//                                                                     each sinks into one small number
//   "Now the four numbers have to meet."                              the four small numbers brighten
//   "Each task writes its number down,"                               they turn amber (written down)
//   "and one more task fetches all four, and adds them."              a fifth box appears above the cut's place and drops to a core
//                                                                     of executor 0; three numbers cross to it in amber (the fourth
//                                                                     is already on that core); it adds them: one green number
//   "That move, ... is a shuffle, as in Episode 0."                   the amber paths light again: "shuffle"
//   "In Spark's plans, a shuffle is called an exchange."              a step comes into the plan between count and add: "exchange"
//   "Spark cuts the plan at every shuffle, and each part is a stage." a cut runs across the pane through the exchange; each part
//                                                                     lights and is named "stage"
//   "Here, a stage of four tasks, then a stage of one."               on the table, a frame round the four tasks (across both
//                                                                     executors): "4 tasks"; another round the fifth, which hovers
//                                                                     over its core: "1 task"
//   "The tasks in a stage run side by side, and the next stage waits for all of them."   the four run together and finish at
//                                                                     their own moments (the run's task times); the fifth waits,
//                                                                     comes down when the last is done, fetches and adds
//   "That is why the count has two parts."                            the two frames, and the two parts of the plan, light in turn

export type StagesTimes = Record<'start' | 'take' | 'countRows' | 'addCounts' | 'piece' | 'partition' | 'work' | 'task' | 'sends' | 'twoEach'
  | 'eachTask' | 'small' | 'meet' | 'writes' | 'down' | 'oneMore' | 'fetches' | 'adds' | 'move' | 'made' | 'needs' | 'shuffle' | 'plans'
  | 'exchange' | 'cuts' | 'part' | 'stage' | 'here' | 'four' | 'then' | 'one' | 'side' | 'waits' | 'all' | 'why' | 'twoParts' | 'end', number>;
export function stagesTimes(words: Word[], start: number, end: number): StagesTimes {
  const c = (phrase: string, which = 0) => cueTime(words, phrase, start, which);
  return {
    start, take: c("Take the count's plan"), countRows: c('count the rows in each piece'), addCounts: c('then add the counts together', 1),
    piece: c('Each piece is a partition'), partition: c('Each piece is a partition', 4), work: c('The work for one partition'),
    task: c('partition is a task', 3), sends: c('The driver sends the four tasks', 2), twoEach: c('two to each'), eachTask: c('Each task counts the rows'),
    small: c('one small number each', 1), meet: c('Now the four numbers have to meet'), writes: c('Each task writes its number down', 2),
    down: c('its number down', 2), oneMore: c('and one more task fetches', 1), fetches: c('fetches all four'), adds: c('and adds them', 1),
    move: c('That move from the tasks'), made: c('the tasks that made the data', 2), needs: c('the task that needs it', 3),
    shuffle: c('is a shuffle as in', 2), plans: c("In Spark's plans"), exchange: c('is called an exchange', 3), cuts: c('Spark cuts the plan', 1),
    part: c('and each part is a stage', 2), stage: c('and each part is a stage', 5), here: c('Here a stage of four tasks'),
    four: c('a stage of four tasks', 3), then: c('then a stage of one'), one: c('then a stage of one', 4), side: c('The tasks in a stage run side by side', 5),
    waits: c('and the next stage waits', 3), all: c('for all of them', 1), why: c('That is why the count has two parts'), twoParts: c('has two parts', 1), end,
  };
}

// ---- when things happen
const span = (t: number, a: number, b: number, len = 0.35) => ease(a, a + len, t) * (1 - ease(b, b + len, t));
const flash = (t: number, a: number, up = 0.12, hold = 0.3, down = 0.5) => ease(a, a + up, t) * (1 - ease(a + up + hold, a + up + hold + down, t));
/** The counting tasks, in the order of their pieces (index 0..3): when each leaves the pane, and how long it flies. */
const sendAt = (T: StagesTimes, k: number) => T.sends + 0.05 + 0.2 * k;
const FLY = 1.15;
/** The first pass: the four count together, then each sinks into a small number. */
const runAt = (T: StagesTimes) => T.eachTask + 0.15;
const RUN_LEN = (k: number) => 1.0 + 0.3 * (MAP_MS[k] / Math.max(...MAP_MS));
const sinkAt = (T: StagesTimes) => T.small - 0.05;
const writtenAt = (T: StagesTimes) => T.down - 0.15;
/** The adding task: its box comes on "one more task" and drops; the numbers cross on "fetches"; it adds on "adds them". */
const addBoxAt = (T: StagesTimes) => T.oneMore - 0.05;
const addSendAt = (T: StagesTimes) => T.oneMore + 0.3;
const ADD_FLY = 0.9;
const fetchAt = (T: StagesTimes) => T.fetches + 0.05;
const FETCH_LEN = 1.0;
const addAt = (T: StagesTimes) => T.adds - 0.05;
/** The table clears for the replay as the cut is drawn. */
const clearAt = (T: StagesTimes) => T.cuts - 0.2;
/** The replay: the four run side by side, each for its real time in the run, scaled so the last ends on "all". */
const replayAt = (T: StagesTimes) => T.side + 0.05;
const REPLAY_SCALE = (T: StagesTimes) => (T.all + 0.05 - replayAt(T)) / Math.max(...MAP_MS);
const replayEnd = (T: StagesTimes, k: number) => replayAt(T) + MAP_MS[k] * REPLAY_SCALE(T);
const lastDone = (T: StagesTimes) => Math.max(...[0, 1, 2, 3].map((k) => replayEnd(T, k)));
/** The second stage, in the replay: it comes down when the last of the four is done, fetches, adds. */
const downAt = (T: StagesTimes) => lastDone(T) + 0.05;
const DOWN_LEN = 0.55;
const refetchAt = (T: StagesTimes) => downAt(T) + DOWN_LEN + 0.02;
const REFETCH_LEN = 0.5;
const readdAt = (T: StagesTimes) => refetchAt(T) + REFETCH_LEN - 0.05;

// ---- where things are
export const slot = (mc: [number, number]): V3 => slotAt(L, mc[0], mc[1]);
export const ADD_SLOT = slot(ADD_AT);
/** A box on the pane (world): a counting task's over its core, below the cut; the adding task's above it. */
export const boxWorld = (mc: [number, number], v: number): V3 => paneAt(L, slot(mc)[0], v, 0.02);
export const HOVER = 0.5;                                              // how high the waiting stage hangs over its core
/** A path from a to b, rising in an arc (for a thread drawn as a task flies). */
export function arc(a: V3, b: V3, lift: number, n = 16): V3[] {
  return Array.from({length: n + 1}, (_, i) => { const e = i / n; return [lerp(a[0], b[0], e), lerp(a[1], b[1], e) + Math.sin(Math.PI * e) * lift, lerp(a[2], b[2], e)] as V3; });
}
export const along = (pts: V3[], e: number): V3 => {
  const x = Math.min(pts.length - 1.0001, Math.max(0, e * (pts.length - 1))), i = Math.floor(x), f = x - i;
  return [lerp(pts[i][0], pts[i + 1][0], f), lerp(pts[i][1], pts[i + 1][1], f), lerp(pts[i][2], pts[i + 1][2], f)];
};
/** A task's outline: the kit's partition, at `at`, `s` times its size (small on the pane, whole on its core). */
export const task = (key: string, at: V3, look: PartLook, s = 1): PartView => ({key, at, w: L.part.w * s, d: L.part.d * s, h: L.part.h * s, ...look});
/** The frame of a stage: a closed thread lying round its tasks' slots. */
export function frame(slots: V3[], y: number, pad: [number, number] = [0.21, 0.38]): V3[] {
  const xs = slots.map((p) => p[0]), zs = slots.map((p) => p[2]);
  const x0 = Math.min(...xs) - pad[0], x1 = Math.max(...xs) + pad[0], z0 = Math.min(...zs) - pad[1], z1 = Math.max(...zs) + pad[1];
  return [[x0, y, z1], [x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]];
}
export const FRAME_Y = L.bench.h + 0.03;
export const FRAME1 = frame([0, 1, 2, 3].map((k) => slot(MAP_AT[k])), FRAME_Y);
export const frame2 = (y: number) => frame([ADD_SLOT], y, [0.16, 0.33]);
export const NEUTRAL = '#d7e3ea';

// ---- the camera: the whole model; nearer on the pane and the table for the tasks; close on the executors for the numbers;
// back to the pane and the table for the cut and the frames
/** A little nearer than WIDE_VIEW, the model still clear of the notebook (Episode 1's NEAR_VIEW). */
const NEAR: View = {target: [-2.0, 1.02, -0.72], az: 9, el: 17.5, dist: 14.7};
/** The notebook has stepped away: the pane and the table, centred. */
const PANE_TABLE: View = {target: [0.35, 1.18, -1.15], az: 5, el: 21, dist: 13.3};
/** Close on the executors, with 2025's drawer at the back on the right. */
const TABLE: View = {target: [0.55, 0.42, -0.35], az: 5, el: 34, dist: 8.9};
/** The pane, the table and the stage frames on it. */
export const FRAMES: View = {target: [0.35, 1.1, -1.05], az: 5, el: 24, dist: 13.4};
const view = (T: StagesTimes, t: number, v: View): CamKey => ({t, ...v, az: v.az - 0.22 * (t - T.start)});
export function stagesCamera(t: number, S: Spark02Times): CamPose {
  const T = S.stages;
  return boomCamera([
    {t: T.start, ...WIDE_VIEW},
    view(T, T.take - 0.3, NEAR), view(T, T.addCounts + 0.1, NEAR), view(T, T.piece - 0.15, PANE_TABLE),
    view(T, T.eachTask - 1.1, PANE_TABLE), view(T, T.eachTask + 0.1, TABLE),
    view(T, T.plans - 0.4, TABLE), view(T, T.plans + 0.9, PANE_TABLE), view(T, T.part + 0.6, PANE_TABLE),
    view(T, T.here + 0.1, FRAMES), view(T, T.end, FRAMES),
  ], t);
}

// ---- the plan on the pane, the tasks' boxes, the cut
function stagesPane(t: number, T: StagesTimes): {lines: PaneLine[]; nodes: PaneNode[]; lit: number} {
  const take = span(t, T.take - 0.1, T.piece - 0.4, 0.4);
  const ex = ease(T.exchange - 0.15, T.exchange + 0.45, t);
  // the two parts of the plan, below and above the cut: lit as each is named a stage, and again at the end
  const lower = Math.max(flash(t, T.part - 0.05, 0.15, 0.55, 0.5), span(t, T.here - 0.05, T.then - 0.3), flash(t, T.why + 0.1, 0.15, 0.6, 0.6));
  const upper = Math.max(flash(t, T.stage - 0.05, 0.15, 0.55, 0.5), span(t, T.then - 0.05, T.side - 0.3), flash(t, T.twoParts - 0.05, 0.15, 0.6, 0.6));
  const lit = (s: 'read' | 'count' | 'exchange' | 'add') => Math.max(
    take * 0.55,
    s === 'count' ? span(t, T.countRows - 0.1, T.piece - 0.3) : 0,
    s === 'add' ? span(t, T.addCounts + 0.2, T.piece - 0.3) : 0,
    s === 'read' ? span(t, T.eachTask - 0.1, T.small + 0.6) : 0,
    s === 'exchange' ? Math.max(flash(t, T.exchange - 0.05, 0.15, 0.7, 0.6), flash(t, T.cuts + 0.3, 0.15, 0.5, 0.6)) : 0,
    s === 'read' || s === 'count' ? lower : 0, s === 'add' ? upper : 0);
  const plan = countPlan({lit, ex});
  // the tasks' boxes: four come on "Each piece", over their cores below the cut; each leaves as it is sent. The fifth comes
  // on "one more task", above the cut, and leaves at once.
  const boxes: PaneNode[] = [];
  const isTask = ease(T.task - 0.05, T.task + 0.4, t);
  [0, 1, 2, 3].forEach((k) => {
    const on = ease(T.piece - 0.1 + 0.08 * k, T.piece + 0.35 + 0.08 * k, t), gone = ease(sendAt(T, k) - 0.02, sendAt(T, k) + 0.12, t);
    const show = on * (1 - gone);
    if (show > 0.004) boxes.push({key: `box${k}`, at: [slot(MAP_AT[k])[0], BOX_V.map], shape: 'box', show, lit: 0.6 * isTask, size: 0.3});
  });
  const addShow = ease(addBoxAt(T), addBoxAt(T) + 0.25, t) * (1 - ease(addSendAt(T) - 0.02, addSendAt(T) + 0.12, t));
  if (addShow > 0.004) boxes.push({key: 'boxAdd', at: [ADD_SLOT[0], BOX_V.add], shape: 'box', show: addShow, lit: 0.6, size: 0.3});
  // the cut: across the whole pane through the exchange, drawn left to right
  const cut = ease(T.cuts - 0.05, T.cuts + 1.1, t);
  // (it ends at the exchange's dot: the plan hangs at the pane's right edge, so the exchange's name stays clear)
  const cutGain = 1.25 + 0.7 * flash(t, T.cuts + 0.9, 0.2, 0.4, 0.6);
  const lines: PaneLine[] = [...plan.lines,
    ...(cut > 0.004 ? [{key: 'cut', pts: [[-CUT_HALF, CUT_V], [PLAN_U - 0.1, CUT_V]] as [number, number][], f: cut, tint: NEUTRAL, dash: false, w: 0.02, gain: cutGain}] : [])];
  const paneLit = 0.34 + 0.18 * take + 0.12 * span(t, T.cuts - 0.1, T.stage + 0.8);
  return {lines, nodes: [...plan.nodes, ...boxes], lit: paneLit};
}

// ---- the table
export function stagesSpark(t: number, S: Spark02Times): {spark: SparkState; beams: BeamView[]} {
  const T = S.stages, pane = stagesPane(t, T);
  const parts: PartView[] = [], chips: ChipView[] = [], paths: PathView[] = [], beams: BeamView[] = [];
  const work = [[0, 0], [0, 0]];                                  // how hard each core works now
  const busy = (mc: [number, number], x: number) => { work[mc[0]][mc[1]] = Math.max(work[mc[0]][mc[1]], x); };
  const cleared = ease(clearAt(T), clearAt(T) + 0.7, t);
  const replay = t >= clearAt(T) + 0.7;

  // the first pass: the four tasks fly from the pane to their cores, count their pieces, and sink into small numbers
  if (!replay) [0, 1, 2, 3].forEach((k) => {
    const s0 = sendAt(T, k), e = ease(s0, s0 + FLY, t);
    if (t < s0) return;
    const from = boxWorld(MAP_AT[k], BOX_V.map), to = slot(MAP_AT[k]), path = arc(from, to, 0.7);
    // the thread it draws on its way, which fades once it has landed
    const thread = ease(s0, s0 + FLY, t) * (1 - ease(s0 + FLY + 0.3, s0 + FLY + 1.4, t));
    if (thread > 0.004) paths.push({key: `send${k}`, pts: path, f: e, tint: VIOLET, opacity: 0.85 * thread / Math.max(e, 0.001) * Math.min(1, e), w: 0.022});
    const r0 = runAt(T) + 0.06 * k, fill = ease(r0, r0 + RUN_LEN(k), t), sink = ease(sinkAt(T) + 0.05 * k, sinkAt(T) + 0.65 + 0.05 * k, t);
    if (sink < 0.999) {
      const look: PartLook = fill < 0.004 ? PART.planned : {...between(PART.planned, PART.working, Math.min(1, fill * 3)), fill: fill * (1 - sink), glow: (1 - sink) * (fill < 0.999 ? 1 : 0.5)};
      parts.push(task(`task${k}`, e < 0.999 ? along(path, e) : to, look, lerp(0.42, 1, e)));
    }
    busy(MAP_AT[k], span(t, r0, r0 + RUN_LEN(k) - 0.15, 0.2));
    // its small number: cyan as it is made; brighter while the four "have to meet"; amber once written down; then it crosses
    const made = ease(sinkAt(T) + 0.25 + 0.05 * k, sinkAt(T) + 0.75 + 0.05 * k, t);
    if (made > 0.004 && t < addAt(T) + 0.5) {
      const written = ease(writtenAt(T) + 0.04 * k, writtenAt(T) + 0.45 + 0.04 * k, t);
      const local = MAP_AT[k][0] === ADD_AT[0] && MAP_AT[k][1] === ADD_AT[1];
      const go = local ? 0 : ease(fetchAt(T) + 0.08 * k, fetchAt(T) + FETCH_LEN + 0.08 * k, t);
      const merge = ease(addAt(T) + 0.05, addAt(T) + 0.45, t);
      const at = go > 0.001 ? along(arc(slot(MAP_AT[k]), ADD_SLOT, 0.42), go) : undefined;
      chips.push(chip(L, MAP_AT[k][0], MAP_AT[k][1], 1, 3, {show: made * (1 - merge), tint: written > 0.5 ? AMBER : CYAN,
        lit: 0.5 * span(t, T.meet - 0.1, T.writes - 0.3) + 0.6 * flash(t, writtenAt(T) + 0.04 * k, 0.1, 0.25, 0.5) + 0.4 * go * (1 - go) * 4,
        ...(at ? {at: [at[0], at[1] + 0.012, at[2]] as V3} : {})}));
    }
  });
  // the paths the numbers take across: amber, drawn as they go; lit again while the shuffle is named
  if (!replay) [0, 1, 2, 3].forEach((k) => {
    const local = MAP_AT[k][0] === ADD_AT[0] && MAP_AT[k][1] === ADD_AT[1];
    if (!local) {
      const f = ease(fetchAt(T) + 0.08 * k, fetchAt(T) + FETCH_LEN + 0.08 * k, t);
      const again = Math.max(span(t, T.move - 0.1, clearAt(T) - 0.1, 0.4), flash(t, T.made - 0.05, 0.12, 0.6, 0.6));
      const stay = Math.max(0.35 * (1 - ease(addAt(T) + 0.3, addAt(T) + 1.2, t)), again);
      if (f > 0.004) beams.push({key: `shuffle${k}`, from: [slot(MAP_AT[k])[0], L.bench.h + 0.03, slot(MAP_AT[k])[2]], to: [ADD_SLOT[0], L.bench.h + 0.03, ADD_SLOT[2]],
        f, opacity: Math.max(0.9 * (1 - ease(fetchAt(T) + FETCH_LEN + 0.2, fetchAt(T) + FETCH_LEN + 1.2, t)), stay) * (1 - cleared), lift: 0.42, gain: 1.7, tint: AMBER});
    }
  });
  // the adding task: its box drops to its core on "one more task"; it fills as the numbers arrive; it leaves one green number
  if (!replay && t >= addSendAt(T)) {
    const e = ease(addSendAt(T), addSendAt(T) + ADD_FLY, t), from = boxWorld(ADD_AT, BOX_V.add), path = arc(from, ADD_SLOT, 0.6);
    const thread = e * (1 - ease(addSendAt(T) + ADD_FLY + 0.3, addSendAt(T) + ADD_FLY + 1.4, t));
    if (thread > 0.004) paths.push({key: 'sendAdd', pts: path, f: e, tint: VIOLET, opacity: 0.85 * thread / Math.max(e, 0.001) * Math.min(1, e), w: 0.022});
    const fill = ease(addAt(T), addAt(T) + 0.45, t), done = ease(addAt(T) + 0.55, addAt(T) + 1.0, t);
    const needs = flash(t, T.needs - 0.05, 0.12, 0.6, 0.6);
    if (done < 0.999) {
      const look: PartLook = fill < 0.004 ? {...PART.planned, plan: 1} : {...PART.working, fill: fill * (1 - done), glow: 1 - done};
      parts.push(task('taskAdd', e < 0.999 ? along(path, e) : ADD_SLOT, look, lerp(0.42, 1, e)));
    }
    busy(ADD_AT, span(t, addAt(T), addAt(T) + 0.8, 0.2));
    const result = ease(addAt(T) + 0.6, addAt(T) + 1.0, t) * (1 - cleared);
    if (result > 0.004) chips.push({...chip(L, ADD_AT[0], ADD_AT[1], 1, 3, {show: result, tint: MONEY, lit: 0.5 * needs + 0.6 * flash(t, addAt(T) + 0.6, 0.15, 0.4, 0.8)}), key: 'total'});
    // "from the tasks that made the data": their cores flash; "to the task that needs it": its core
    [0, 1, 2, 3].forEach((k) => busy(MAP_AT[k], 0.6 * flash(t, T.made - 0.05, 0.12, 0.7, 0.6)));
    busy(ADD_AT, 0.8 * needs);
  }

  // the replay: four planned outlines and a frame round them ("a stage of four tasks"); the fifth hovers over its core in a
  // frame of its own ("a stage of one"); the four run side by side for their real times; the fifth comes down, fetches, adds
  const frames: PathView[] = [];
  if (replay || t >= T.here - 0.1) {
    const back = ease(T.here - 0.05, T.here + 0.6, t);
    const ones = ease(T.one - 0.1, T.one + 0.5, t);
    [0, 1, 2, 3].forEach((k) => {
      const r0 = replayAt(T), r1 = replayEnd(T, k), fill = ease(r0, r1, t), sink = ease(r1, r1 + 0.35, t);
      if (sink < 0.999 && back > 0.004) {
        const look: PartLook = fill < 0.004 ? {...PART.planned, plan: 0.7 * back} : {...between(PART.planned, PART.working, Math.min(1, fill * 3)), fill: fill * (1 - sink), glow: 1 - sink};
        parts.push(task(`replay${k}`, slot(MAP_AT[k]), look));
      }
      busy(MAP_AT[k], span(t, r0, r1 - 0.1, 0.15));
      const made = ease(r1 + 0.1, r1 + 0.4, t), local = MAP_AT[k][0] === ADD_AT[0] && MAP_AT[k][1] === ADD_AT[1];
      const go = local ? 0 : ease(refetchAt(T), refetchAt(T) + REFETCH_LEN, t), merge = ease(readdAt(T), readdAt(T) + 0.3, t);
      if (made > 0.004 && merge < 0.999) {
        const at = go > 0.001 ? along(arc(slot(MAP_AT[k]), ADD_SLOT, 0.42), go) : undefined;
        chips.push({...chip(L, MAP_AT[k][0], MAP_AT[k][1], 1, 3, {show: made * (1 - merge), tint: AMBER, lit: 0.4, ...(at ? {at: [at[0], at[1] + 0.012, at[2]] as V3} : {})}), key: `again${k}`});
      }
    });
    // the second stage: hovering, dashed, while it waits; down when the last of the four is done; it runs, and leaves its number
    const down = ease(downAt(T), downAt(T) + DOWN_LEN, t), y = lerp(L.bench.h + HOVER, L.bench.h, down);
    const fill = ease(readdAt(T), readdAt(T) + 0.35, t), done = ease(readdAt(T) + 0.45, readdAt(T) + 0.85, t);
    const waiting = span(t, replayAt(T), downAt(T), 0.3);
    if (ones > 0.004 && done < 0.999) {
      const look: PartLook = fill < 0.004 ? {...PART.planned, plan: ones * (0.75 + 0.25 * waiting * (0.5 + 0.5 * Math.sin((t - replayAt(T)) * 5.5)))} : {...PART.working, fill: fill * (1 - done), glow: 1 - done};
      parts.push(task('waiting', [ADD_SLOT[0], y, ADD_SLOT[2]], look));
    }
    busy(ADD_AT, span(t, readdAt(T), readdAt(T) + 0.7, 0.15));
    const result = ease(readdAt(T) + 0.5, readdAt(T) + 0.9, t);
    if (result > 0.004) chips.push({...chip(L, ADD_AT[0], ADD_AT[1], 1, 3, {show: result, tint: MONEY, lit: 0.5 * flash(t, T.twoParts - 0.05, 0.15, 0.6, 0.6)}), key: 'total2'});
    // the frames: the first round the four (cyan while they run); the second round the fifth, dashed while it waits
    const f1 = ease(T.four - 0.15, T.four + 0.75, t), running1 = span(t, replayAt(T), lastDone(T), 0.15);
    const lit1 = Math.max(flash(t, T.why + 0.1, 0.15, 0.7, 0.6), 0.5 * running1);
    if (f1 > 0.004) frames.push({key: 'frame1', pts: FRAME1, f: f1, tint: running1 > 0.5 ? CYAN : NEUTRAL, dash: false, w: 0.018, gain: 1.05 + 0.9 * lit1});
    const f2 = ease(T.one - 0.15, T.one + 0.6, t), running2 = span(t, readdAt(T), readdAt(T) + 0.6, 0.15);
    const lit2 = Math.max(flash(t, T.twoParts - 0.05, 0.15, 0.7, 0.6), 0.5 * running2), dashed = t < downAt(T) + DOWN_LEN;
    if (f2 > 0.004) frames.push({key: 'frame2', pts: frame2(y + 0.06), f: f2, tint: dashed ? VIOLET : running2 > 0.5 ? CYAN : NEUTRAL, dash: dashed, w: 0.018,
      gain: (dashed ? 1.3 : 1.05) + 0.9 * lit2});
  }

  // 2025's drawer: open while the four read their pieces (the count lifts no column); the other nine dim meanwhile
  const open = ease(T.eachTask - 0.35, T.eachTask + 0.45, t) * (1 - ease(T.small + 0.4, T.small + 1.3, t));
  const reopen = ease(replayAt(T) - 0.3, replayAt(T) + 0.2, t) * (1 - ease(lastDone(T) + 0.1, lastDone(T) + 0.9, t));
  const pull = Math.max(open, 0.6 * reopen);
  return {
    spark: {
      machines: machines(L, {work: (m, c) => work[m][c]}),
      parts,
      archive: archive(L, {pull: (i) => (i === Y2025 ? L.drawer.pull * pull : 0), dim: (i) => (i === Y2025 ? 0 : 0.55 * pull), rest: (i) => (i === Y2025 && pull > 0.004 ? 1 : 0)}),
      pane: planPane(L, pane.lit, pane.lines, pane.nodes),
      chips, paths: [...paths, ...frames],
    },
    beams,
  };
}

// ---- the notebook: the count's cell is the one talked about, and it burns while its tasks run
function stagesCells(t: number, T: StagesTimes): NotebookCell[] {
  const focus = Math.max(span(t, T.take - 0.1, T.piece - 0.3), span(t, T.why - 0.1, T.end - 0.6));
  const run1 = span(t, runAt(T) - 0.05, addAt(T) + 0.9, 0.25), run2 = span(t, replayAt(T) - 0.05, readdAt(T) + 0.8, 0.2);
  return CODE5.map((code, k): NotebookCell => ({code, show: 1, type: 1, kind: k < 3 ? 'plan' : 'work', done: 1, out: secs(TIMES5[k]),
    ...(k === 3 ? {focus, run: 0.85 * Math.max(run1, run2)} : {})}));
}

export function stagesState(t: number, S: Spark02Times): ModelState {
  const T = S.stages, {spark, beams} = stagesSpark(t, S);
  // the notebook is there while the count's plan is introduced, then steps away: the pane and the table need the frame
  const level = 1 - ease(T.addCounts + 0.6, T.piece - 0.1, t);
  const ex = ease(T.exchange - 0.15, T.exchange + 0.45, t);
  const word = (key: string, at: V3, text: string, tint: string, opacity: number, o: Partial<TextView> = {}): TextView =>
    ({key, at, style: 'tag', align: 'left', text, tint, opacity, ...o});
  // the two words share one place, so one goes before the other comes (a crossfade shows both, run together)
  const partitionOn = ease(T.partition - 0.1, T.partition + 0.4, t) * (1 - ease(T.task - 0.25, T.task + 0.02, t));
  const taskOn = ease(T.task + 0.02, T.task + 0.32, t) * (1 - ease(T.twoEach + 0.6, T.twoEach + 1.4, t));
  const shuffleOn = ease(T.shuffle - 0.1, T.shuffle + 0.4, t) * (1 - ease(T.exchange + 0.6, T.exchange + 1.4, t));
  const stageOn = (a: number) => ease(a - 0.1, a + 0.4, t);
  const texts: TextView[] = [
    notebookText(stagesCells(t, T), level),
    ...yearLabels(L, YEAR0, {pull: (i) => spark.archive[i].pull, opacity: (i) => 1 - 0.6 * spark.archive[i].dim}),
    ...planLabels({ex}),
    driverTag(1),
    ...executorTags(1),
    // the words of this scene, each beside its thing, each as it is said
    word('partition', paneAt(L, -2.3, BOX_V.map - 0.06, 0.03), 'partition', '#e9e2ff', partitionOn),
    word('task', paneAt(L, -2.3, BOX_V.map - 0.06, 0.03), 'task', '#e9e2ff', taskOn),
    word('shuffle', [0.0, 1.02, ADD_SLOT[2] - 0.1], 'shuffle', '#ffe0b8', shuffleOn, {align: 'center'}),
    word('stageLower', paneAt(L, -2.3, BOX_V.map - 0.06, 0.03), 'stage', '#d7e3ea', stageOn(T.part)),
    word('stageUpper', paneAt(L, -2.3, BOX_V.add - 0.06, 0.03), 'stage', '#d7e3ea', stageOn(T.stage)),
    word('fourTasks', [FRAME1[2][0] + 0.24, FRAME_Y + 0.02, slot(MAP_AT[0])[2]], '4 tasks', '#d7e3ea', ease(T.four - 0.05, T.four + 0.45, t)),
    word('oneTask', [ADD_SLOT[0] - 0.95, L.bench.h + HOVER + 0.02, ADD_SLOT[2]], '1 task', '#d7e3ea', ease(T.one - 0.05, T.one + 0.45, t) * (1 - ease(downAt(T) - 0.3, downAt(T) + 0.2, t))),
  ];
  return {...sparkModel(spark, texts.filter((x) => x.opacity > 0.004 || x.key === 'notebook')), beams};
}
