import {boomCamera, cueTime, ease, lerp, type CamPose, type Word} from '../../story/kit';
import type {ModelState, NotebookCell, TextView, V3} from '../../story/model';
import {VIOLET, archive, machines, paneAt, parting, planPane, slotAt, type MachineView, type PathView, type View} from '../../story/spark/model';
import {ADD_AT, BOX_V, L, L1, MAP_AT, QUESTION_Y, TIMES5, WIDE_VIEW, countPlan, driverEndCells, driverTag, ep1Cells, executorTags, notebookText,
  planLabels, screenPoint, sparkModel, viewAt, yearTexts} from './stage';
import type {Spark02Times} from './times';

// Scene 3, Driver: who does what. It starts on Twice's last picture (stage.ts: oneTableSpark, twiceEndTexts) and ends on the
// picture Stages starts from (stage.ts: driverEndSpark, driverEndCells, driverEndTexts, WIDE_VIEW).
//   "Start with who. When you run a cell, your code goes to one program: the driver."   the count's cell flashes; a thread
//                                                                 runs from it to the pane; "driver" on the pane, which wakes
//   "The driver holds the plan."                                  the count's plan lights
//   "Every plan you saw in Episode 1 lived in the driver."        the pane glows; "driver" lights
//   "But the driver does not read receipts. It hands out the work."   (still) then threads from the pane down to the four cores
//   "The work is done by executors: programs with cores, which read, count and write."   "executor" under the machine; its
//                                                                 four cores light, a pulse for each verb
//   "In Episode 1, Spark ran in local mode, where the driver and its executor live in one program, on one machine."
//                                                                 one steel outline round the pane and the machine: "local mode";
//                                                                 "driver" and "executor" light as they are named
//   "On a real cluster, the executors run on other machines, started by a cluster manager: Spark's own, YARN, Kubernetes,
//    or, on Databricks, the platform itself."                     the outline goes; under the notebook, "cluster manager" and
//                                                                 the four names, one by one
//   "For this episode, we ran the same notebook with Spark's own manager, on our one machine: two executors, with two
//    cores each."                                                 "Spark's own" lights; the notebook steps away and the camera
//                                                                 comes to the table; the machine parts in two, in place (the
//                                                                 same four cores, now two programs): "executor 0", "executor 1"
//   "The driver runs no tasks itself."                            "driver" lights; back to the whole model, the notebook returns
//   "Same notebook, same answers. And the count is still two jobs."   the notebook runs again, in real time, with the times of
//                                                                 the run on the cluster (public/spark02/ui.json); the count
//                                                                 blinks across the four cores and then one; "two jobs" by it

export type DriverTimes = Record<'start' | 'runCell' | 'goes' | 'theDriver' | 'holds' | 'every' | 'lived' | 'hands' | 'executors' | 'cores'
  | 'readW' | 'countW' | 'writeW' | 'local' | 'driverW' | 'executorW' | 'oneProgram' | 'cluster' | 'manager' | 'sparks' | 'yarn' | 'k8s'
  | 'databricks' | 'withOwn' | 'ourMachine' | 'twoExec' | 'twoCores' | 'noTasks' | 'itself' | 'same' | 'still' | 'twoJobs' | 'end', number>;
export function driverTimes(words: Word[], start: number, end: number): DriverTimes {
  const c = (phrase: string, which = 0) => cueTime(words, phrase, start, which);
  return {
    start, runCell: c('When you run a cell', 2), goes: c('your code goes to one program', 2), theDriver: c('one program the driver', 3),
    holds: c('The driver holds the plan', 2), every: c('Every plan you saw'), lived: c('lived in the driver'), hands: c('It hands out the work', 1),
    executors: c('The work is done by executors', 5), cores: c('programs with cores', 2), readW: c('which read count and write', 1),
    countW: c('which read count and write', 2), writeW: c('which read count and write', 4), local: c('Spark ran in local mode', 3),
    driverW: c('where the driver and its executor', 2), executorW: c('where the driver and its executor', 5), oneProgram: c('live in one program', 2),
    cluster: c('On a real cluster'), manager: c('started by a cluster manager', 3), sparks: c("Spark's own YARN"), yarn: c("Spark's own YARN", 2),
    k8s: c('Kubernetes'), databricks: c('on Databricks', 1), withOwn: c("with Spark's own manager", 1), ourMachine: c('on our one machine'),
    twoExec: c('two executors with two cores each'), twoCores: c('two executors with two cores each', 3), noTasks: c('The driver runs no tasks itself', 1),
    itself: c('The driver runs no tasks itself', 5), same: c('Same notebook same answers'), still: c('And the count is still two jobs', 4),
    twoJobs: c('And the count is still two jobs', 5), end,
  };
}

const span = (t: number, a: number, b: number, len = 0.35) => ease(a, a + len, t) * (1 - ease(b, b + len, t));
const flash = (t: number, a: number, up = 0.12, hold = 0.4, down = 0.6) => ease(a, a + up, t) * (1 - ease(a + up + hold, a + up + hold + down, t));
const hex = (a: string, b: string, k: number) => '#' + [1, 3, 5].map((i) => {
  const x = parseInt(a.slice(i, i + 2), 16), y = parseInt(b.slice(i, i + 2), 16);
  return Math.round(x + (y - x) * Math.max(0, Math.min(1, k))).toString(16).padStart(2, '0');
}).join('');
const NEUTRAL = '#d7e3ea';

// ---- when things happen
/** The machine parts on "two executors": the seam comes down its middle, then the halves move apart. */
const seamAt = (T: DriverTimes) => T.twoExec - 0.12;
const partAt = (T: DriverTimes) => T.twoExec + 0.3, PART_LEN = 1.3;
/** The notebook steps away while the table is close, and is back for "Same notebook". */
const awayAt = (T: DriverTimes) => T.ourMachine - 0.1, backAt = (T: DriverTimes) => T.same - 0.45;
/** The notebook runs again in real time, from the top: each cell for its time on the cluster (shown at least 0.16 s). */
const SHOWN = TIMES5.map((s) => Math.max(0.16, s));
const rerunAt = (T: DriverTimes, k: number) => T.same + 0.3 + SHOWN.slice(0, k).reduce((a, s) => a + s + 0.06, 0);

// ---- the camera: the whole model, with the notebook; the table, close, while the machine parts; the whole model again
/** The pane and both executors, the notebook away (as in Stages). */
const TABLE_VIEW: View = {target: [0.35, 1.18, -1.15], az: 5, el: 21, dist: 13.3};
/** A little further back than WIDE_VIEW, with room above the pane and below the machine for the outline of one program. */
const LOCAL_VIEW: View = {target: [-2.45, 1.3, -0.95], az: 10, el: 18, dist: 17.2};
export function driverCamera(t: number, S: Spark02Times): CamPose {
  const T = S.driver, v = (time: number, view: View) => viewAt(T.start, time, view);
  return boomCamera([
    {t: T.start, ...WIDE_VIEW}, v(T.writeW + 0.3, WIDE_VIEW), v(T.local - 0.15, LOCAL_VIEW), v(T.cluster + 0.2, LOCAL_VIEW), v(T.manager - 0.3, WIDE_VIEW), v(awayAt(T) + 0.1, WIDE_VIEW), v(T.twoExec - 0.25, TABLE_VIEW), v(T.itself, TABLE_VIEW), v(backAt(T) + 0.25, WIDE_VIEW), v(T.end, WIDE_VIEW),
  ], t);
}

// ---- the outline of one program, round the pane and the machine (local mode): a loop leaning back with the pane
const PROGRAM: V3[] = [[-1.75, 0.02, 1.95], [-3.45, 3.62, -4.0], [3.45, 3.62, -4.0], [1.75, 0.02, 1.95], [-1.75, 0.02, 1.95]];

// ---- the notebook: the count's cell flashes on "When you run a cell"; later the notebook runs again, in real time
function driverCells(t: number, T: DriverTimes): NotebookCell[] {
  const old = ep1Cells(), clear = ease(T.same - 0.05, T.same + 0.22, t);
  return driverEndCells().map((c, k): NotebookCell => {
    const r0 = rerunAt(T, k), r1 = r0 + SHOWN[k], again = t >= r1;
    const run = Math.max(span(t, r0 - 0.02, r1 - 0.05, 0.05), k === 3 ? flash(t, T.runCell - 0.1, 0.1, 0.35, 0.5) : 0);
    const focus = k === 3 ? Math.max(span(t, T.runCell - 0.1, T.goes + 0.6, 0.3), span(t, T.still - 0.25, T.end - 0.8, 0.3)) : 0;
    const note = k === 3 ? span(t, T.twoJobs - 0.1, T.end - 0.75, 0.3) : 0;
    return {...c, out: again ? c.out : old[k].out, done: again ? ease(r1, r1 + 0.15, t) : 1 - clear,
      ...(run > 0.004 ? {run: 0.9 * run} : {}), ...(focus > 0.004 ? {focus} : {}), ...(note > 0.004 ? {note: {text: 'two jobs', tint: NEUTRAL, on: note}} : {})};
  });
}

export function driverState(t: number, S: Spark02Times): ModelState {
  const T = S.driver, pose = driverCamera(t, S);
  const paths: PathView[] = [];

  // the code goes from the notebook to the driver: a thread from the count's cell to the pane, drawn as it is said
  const sent = ease(T.goes - 0.1, T.goes + 0.9, t), thread = sent * (1 - ease(T.holds + 0.2, T.holds + 1.0, t));
  if (thread > 0.004) {
    const end = paneAt(L, -2.5, 1.2, 0.03), P = pose.position, Q = pose.lookAt, f = [Q[0] - P[0], Q[1] - P[1], Q[2] - P[2]], fl = Math.hypot(...f);
    // as deep as the pane's end of it, unless that is under the table (which hides what is below it): then where the ray is
    // still 0.3 above the table
    const ray = screenPoint(pose, 796, 706, 1), dy = ray[1] - P[1];
    const depth = Math.min(((end[0] - P[0]) * f[0] + (end[1] - P[1]) * f[1] + (end[2] - P[2]) * f[2]) / fl, dy < 0 ? (0.3 - P[1]) / dy : Infinity);
    const a = screenPoint(pose, 796, 706, depth), pts = Array.from({length: 17}, (_, i) => {
      const e = i / 16; return [lerp(a[0], end[0], e), lerp(a[1], end[1], e) + Math.sin(Math.PI * e) * 0.35, lerp(a[2], end[2], e)] as V3;
    });
    paths.push({key: 'code', pts, f: sent, tint: VIOLET, dash: true, w: 0.024, opacity: thread / Math.max(sent, 0.001) * Math.min(1, sent), gain: 1.4});
  }
  // the driver hands out the work: threads from the pane, over each core, down to it
  const handed = 1 - ease(T.executors - 0.2, T.executors + 0.5, t);
  [0, 1, 2, 3].forEach((c) => {
    const f = ease(T.hands - 0.05 + 0.1 * c, T.hands + 0.75 + 0.1 * c, t), to = slotAt(L1, 0, c), from = paneAt(L1, to[0], BOX_V.map, 0.02);
    if (f > 0.004 && handed > 0.004) paths.push({key: `hand${c}`, pts: Array.from({length: 17}, (_, i) => {
      const e = i / 16; return [lerp(from[0], to[0], e), lerp(from[1], to[1] + 0.05, e) + Math.sin(Math.PI * e) * 0.5, lerp(from[2], to[2], e)] as V3;
    }), f, tint: VIOLET, dash: true, w: 0.022, opacity: 0.85 * handed});
  });
  // local mode: one program, round the pane and the machine
  const outline = ease(T.local - 0.1, T.local + 1.1, t) * (1 - ease(T.cluster - 0.1, T.cluster + 0.7, t));
  if (outline > 0.004) paths.push({key: 'program', pts: PROGRAM, f: ease(T.local - 0.1, T.local + 1.1, t), tint: NEUTRAL, dash: false, w: 0.02,
    opacity: 1 - ease(T.cluster - 0.1, T.cluster + 0.7, t), gain: 1.1 + 0.8 * flash(t, T.oneProgram - 0.1, 0.15, 0.6, 0.6)});

  // the cores: lit as "programs with cores", a pulse for each verb; "two cores each" after the split; the run again, in real time
  const verbs = flash(t, T.readW - 0.05, 0.08, 0.15, 0.3) + flash(t, T.countW - 0.05, 0.08, 0.15, 0.3) + flash(t, T.writeW - 0.05, 0.08, 0.15, 0.3);
  const coresLit = Math.min(1, 0.5 * span(t, T.cores - 0.1, T.writeW + 0.6, 0.3) + 0.4 * verbs);
  const count = rerunAt(T, 3), write = rerunAt(T, 4);
  const work = (m: number, c: number) => {
    const k = MAP_AT.findIndex(([mm, cc]) => mm === m && cc === c);
    return Math.max(0.6 * flash(t, T.twoCores - 0.1, 0.12, 0.5, 0.6), 0.9 * flash(t, count + 0.02 * k, 0.03, 0.07, 0.35),
      m === ADD_AT[0] && c === ADD_AT[1] ? 0.9 * flash(t, count + 0.13, 0.03, 0.03, 0.35) : 0, 0.75 * span(t, write, write + SHOWN[4] - 0.1, 0.06));
  };
  // the machine: Episode 1's one, until it parts in two, in place; then the two executors
  const open = ease(seamAt(T), seamAt(T) + 0.35, t), u = ease(partAt(T), partAt(T) + PART_LEN, t);
  const one = machines(L1, {work: () => coresLit})[0], two = machines(L, {work}) as [MachineView, MachineView];
  const ms = t < seamAt(T) ? [one] : u < 0.999 ? parting(one, two, u, open) : two;

  // the pane: it wakes on "the driver"; the plan lights on "holds the plan"; it glows while every plan "lived in the driver"
  const planLit = Math.max(span(t, T.holds - 0.1, T.every - 0.2, 0.3), 0.5 * span(t, T.every, T.lived + 0.6, 0.4));
  const plan = countPlan({lit: () => planLit});
  const paneLit = 0.34 + 0.3 * flash(t, T.theDriver - 0.1, 0.2, 0.5, 0.9) + 0.22 * span(t, T.every, T.lived + 0.8, 0.5);
  const spark = {machines: ms, parts: [], archive: archive(L), pane: planPane(L, paneLit, plan.lines, plan.nodes), paths};

  // the words
  const level = 1 - ease(awayAt(T), awayAt(T) + 0.6, t) * (1 - ease(backAt(T), backAt(T) + 0.55, t));
  const driverLit = Math.max(flash(t, T.lived + 0.1, 0.15, 0.6, 0.7), flash(t, T.driverW - 0.08, 0.12, 0.5, 0.6), flash(t, T.noTasks - 0.25, 0.15, 0.7, 0.7));
  const single = ease(T.executors - 0.1, T.executors + 0.4, t) * (1 - ease(seamAt(T), seamAt(T) + 0.45, t));
  const names = 1 - ease(awayAt(T), awayAt(T) + 0.6, t);           // the managers go with the notebook, and do not come back
  const chosen = ease(T.withOwn - 0.1, T.withOwn + 0.5, t);
  const MANAGERS = [['sparks', "Spark's own", 112], ['yarn', 'YARN', 322], ['k8s', 'Kubernetes', 438], ['databricks', 'Databricks', 642]] as const;
  const texts: TextView[] = [
    notebookText(driverCells(t, T), level),
    ...yearTexts(),
    ...planLabels(),
    {...driverTag(ease(T.theDriver - 0.1, T.theDriver + 0.4, t)), tint: hex(NEUTRAL, '#ffffff', driverLit)},
    {key: 'executorTag', at: [0, 0.02, L1.benchZ + L1.bench.d / 2 + 0.3], style: 'tag', text: 'executor', tint: hex(NEUTRAL, '#ffffff', flash(t, T.executorW - 0.08, 0.12, 0.5, 0.6)), opacity: single},
    ...executorTags(ease(partAt(T) + 0.7, partAt(T) + 1.3, t)),
    {key: 'localMode', at: [0, 0.02, 2.4], style: 'tag', text: 'local mode', tint: NEUTRAL, opacity: ease(T.local - 0.05, T.local + 0.45, t) * (1 - ease(T.cluster - 0.1, T.cluster + 0.6, t))},
    {key: 'manager', at: [0, 0, 0], screen: [112, QUESTION_Y], style: 'tag', align: 'left', text: 'cluster manager', tint: NEUTRAL, opacity: ease(T.manager - 0.08, T.manager + 0.4, t) * names},
    ...MANAGERS.map(([cue, text, x]): TextView => ({key: `manager_${cue}`, at: [0, 0, 0], screen: [x, QUESTION_Y + 62], style: 'line', align: 'left', text,
      tint: hex(NEUTRAL, '#ffffff', cue === 'sparks' ? chosen : flash(t, T[cue] - 0.08, 0.12, 0.4, 0.6)),
      opacity: ease(T[cue] - 0.08, T[cue] + 0.35, t) * names * (cue === 'sparks' ? 1 : 1 - 0.7 * chosen)})),
  ];
  return sparkModel(spark, texts.filter((x) => x.opacity > 0.004 || x.key === 'notebook'));
}
