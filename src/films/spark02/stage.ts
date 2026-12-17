import type {CamKey, CamPose, Word} from '../../story/kit';
import type {ModelState, NotebookCell, TextView, V3} from '../../story/model';
import {archive, machineAt, machines, paneAt, planPane, slotAt, sparkLayout, yearLabels,
  type PaneLine, type PaneNode, type SparkLayout, type SparkState, type View} from '../../story/spark/model';
import {L as L1, SESSION as SESSION1, YEAR0, Y2025, REACH, SOURCE_V, notebookText, secs, sparkModel} from '../spark01/stage';
import {nextState} from '../spark01/next';
import {spark01Times} from '../spark01/times';
import UI from '../../../public/spark02/ui.json';
import W1 from '../../../public/spark01/words.json';

// Spark series, Episode 2 ("What actually happens when Spark executes your code?"): the table, and the run it shows.
// The archive and the pane are Episode 1's exactly (spark01/stage.ts). The machine is Episode 1's until scene Driver,
// where it splits in place into two executors of two cores each: the same four cores, in two programs, as the demo ran
// them (demos/spark/ep02_checks.py, section 4: Spark's standalone cluster manager on one machine, saved in
// public/spark02/ui.json). Re-run the demo and these figures change with it.
export {L1, YEAR0, Y2025, REACH, SOURCE_V, notebookText, secs, sparkModel};

// ---- the two executors: Episode 1's table with two benches of two cores instead of one of four
const two = sparkLayout({machines: 2, cores: 2, perRow: 2, cols: L1.cols});
export const L: SparkLayout = {...L1, machines: 2, cores: 2, perRow: 2, pitch: two.pitch, bench: two.bench};
/** The executors' ids, as the Executors tab prints them: machine 0 (left) is executor 0, machine 1 executor 1. */
export const EXEC = ['0', '1'];

// ---- the run the film draws: the notebook with its count, AQE on, in a warm application on the cluster
type Ran = {code: string; seconds: number; value?: number};
type Task = {task: number; index: number; executor: string; launch: string; ms: number};
type Stage = {id: number; status: string; tasks: number; complete: number; shuffleWriteRecords: number; shuffleReadRecords: number; inputRecords: number};
type Job = {id: number; description: string; stageIds: number[]; tasks: number; tasksSkipped: number; stages: number; stagesSkipped: number; duration: string};
type Query = {id: number; description: string; jobs: number[]};
export const SESSION = UI.session as unknown as {cells: Ran[]; jobs: Job[]; stages: Stage[]; tasks: Record<string, Task[]>; sql: Query[];
  executors: {id: string; cores: number}[]};
/** The five cells of that run, as the notebook shows them: read, filter, withColumn, count, write, with their times. */
export const CODE5 = SESSION.cells.map((c) => c.code), TIMES5 = SESSION.cells.map((c) => c.seconds);
export const ROWS_2025 = SESSION.cells[3].value ?? 400000;
const COUNT_Q = SESSION.sql.find((q) => q.description.startsWith('count'))!;
/** The count's two jobs, and the stages in them: the first job's one stage (4 tasks, which write the 4 small numbers),
 *  and the second job's two (the first again, skipped, and the stage of the one task that adds them). */
export const COUNT_JOBS = SESSION.jobs.filter((j) => COUNT_Q.jobs.includes(j.id)).sort((a, b) => a.id - b.id);
const byId = new Map(SESSION.stages.map((s) => [s.id, s]));
export const MAP_STAGE = byId.get(COUNT_JOBS[0].stageIds[0])!;
export const SKIPPED_STAGE = COUNT_JOBS[1].stageIds.map((i) => byId.get(i)!).find((s) => s.status === 'SKIPPED')!;
export const ADD_STAGE = COUNT_JOBS[1].stageIds.map((i) => byId.get(i)!).find((s) => s.status === 'COMPLETE')!;
/** Where each task ran: [machine, core] for the four counting tasks (by their index, the piece they read) and the adding
 *  one. The run says which executor; which of its two cores is ours to choose (the UI does not say), in index order. */
function placed(tasks: Task[]): [number, number][] {
  const used = [0, 0];
  return tasks.map((t) => { const m = EXEC.indexOf(t.executor); return [m, used[m]++] as [number, number]; });
}
export const MAP_TASKS = SESSION.tasks[String(MAP_STAGE.id)].slice().sort((a, b) => a.index - b.index);
export const MAP_AT = placed(MAP_TASKS);
export const ADD_TASK = SESSION.tasks[String(ADD_STAGE.id)][0];
export const ADD_AT: [number, number] = [EXEC.indexOf(ADD_TASK.executor), 0];
/** How long each counting task took, as a share of the slowest (they finish at slightly different moments). */
export const MAP_MS = MAP_TASKS.map((t) => t.ms);

// ---- the count's plan on the pane: read (tied to 2025's drawer alone), count (each piece), add; the exchange comes
// between count and add in scene Stages. It hangs right of the tasks' boxes, which stand over the cores they go to.
export const PLAN_U = 1.72;
export const PLAN_V = {read: 0.46, count: 0.9, exchange: 1.34, add: 1.78};
/** The cut: across the whole pane, through the exchange. */
export const CUT_V = PLAN_V.exchange, CUT_HALF = L.pane.w / 2 - 0.12;
/** Where a task's box stands on the pane: over its core, the counting tasks below the cut and the adding one above it. */
export const BOX_V = {map: 0.72, add: 1.72};
export const boxAt = (m: number, c: number, v: number): [number, number] => [slotAt(L, m, c)[0], v];
export const stepAt = (v: number): V3 => paneAt(L, PLAN_U, v, 0.02);
const PLAN_TINT = '#e9e2ff';
/** The count's plan: its lines and dots (f: drawn so far; lit: brightened while talked about; ex: the exchange is in it). */
export function countPlan(o: {f?: number; lit?: (step: 'read' | 'count' | 'exchange' | 'add') => number; ex?: number; tie?: number} = {}): {lines: PaneLine[]; nodes: PaneNode[]} {
  const f = o.f ?? 1, lit = o.lit ?? (() => 0), ex = o.ex ?? 0, gain = (k: number) => 1.7 + 0.9 * k;
  const u = PLAN_U, V = PLAN_V, tie = o.tie ?? lit('read');
  const lines: PaneLine[] = [
    {key: 'countFoot', pts: [[REACH[0], SOURCE_V], [u, V.read - 0.08]], f, gain: gain(tie)},
    {key: 'countReach', pts: [[REACH[0], SOURCE_V], [REACH[1], SOURCE_V]], f, w: 0.024, gain: gain(tie)},
    {key: 'countStem1', pts: [[u, V.read + 0.08], [u, V.count - 0.08]], f, gain: gain(Math.max(lit('read'), lit('count')))},
    // count to add: one stem until the exchange comes into it, then two
    ...(ex < 0.999 ? [{key: 'countStem2', pts: [[u, V.count + 0.08], [u, V.add - 0.08]] as [number, number][], f, gain: gain(Math.max(lit('count'), lit('add'))), opacity: 1 - ex}] : []),
    ...(ex > 0.001 ? [
      {key: 'countStem2a', pts: [[u, V.count + 0.08], [u, V.exchange - 0.08]] as [number, number][], f, gain: gain(Math.max(lit('count'), lit('exchange'))), opacity: ex},
      {key: 'countStem2b', pts: [[u, V.exchange + 0.08], [u, V.add - 0.08]] as [number, number][], f, gain: gain(Math.max(lit('exchange'), lit('add'))), opacity: ex}] : []),
  ];
  const nodes: PaneNode[] = [
    {key: 'stepRead', at: [u, V.read], shape: 'dot', show: f, lit: lit('read')},
    {key: 'stepCount', at: [u, V.count], shape: 'dot', show: f, lit: lit('count')},
    ...(ex > 0.001 ? [{key: 'stepExchange', at: [u, V.exchange] as [number, number], shape: 'dot' as const, show: ex * f, lit: lit('exchange')}] : []),
    {key: 'stepAdd', at: [u, V.add], shape: 'dot', show: f, lit: lit('add')},
  ];
  return {lines, nodes};
}
/** The names of the plan's steps, beside their dots (the narration's words: read, count, exchange, add). The exchange is
 *  data on its way, so its name takes the pale amber of a cost. */
export function planLabels(o: {opacity?: number; ex?: number} = {}): TextView[] {
  const op = o.opacity ?? 1, ex = o.ex ?? 0;
  const label = (step: 'read' | 'count' | 'exchange' | 'add', opacity: number): TextView =>
    ({key: `step_${step}`, at: paneAt(L, PLAN_U + 0.2, PLAN_V[step], 0.03), style: 'count', align: 'left', text: step,
      tint: step === 'exchange' ? '#ffe0b8' : PLAN_TINT, opacity});
  return [label('read', op), label('count', op), ...(ex > 0.004 ? [label('exchange', op * ex)] : []), label('add', op)];
}

// ---- the words on the model that stay from scene Driver on: the pane is the driver; each machine is an executor
export const driverTag = (opacity: number): TextView =>
  ({key: 'driverTag', at: paneAt(L, -L.pane.w / 2 + 0.22, L.pane.h - 0.2, 0.03), style: 'tag', align: 'left', text: 'driver', tint: '#d7e3ea', opacity});
export const executorTags = (opacity: number): TextView[] => EXEC.map((id, m) =>
  ({key: `executorTag${m}`, at: [machineAt(L, m)[0], 0.02, L.benchZ + L.bench.d / 2 + 0.3] as V3, style: 'tag', text: `executor ${id}`, tint: '#d7e3ea', opacity}));
export const yearTexts = (): TextView[] => yearLabels(L, YEAR0);

// ---- Driver's last picture. Stages, built first as the style test, starts from it, and Driver arrives at exactly
// this (bench/meet.mjs checks it): the two executors at rest; the pane, named "driver", holding the count's plan
// (read, count, add); the archive shut; the notebook's five cells, run on the cluster with their times; the camera on
// the whole model (WIDE_VIEW).
export const WIDE_VIEW: View = {target: [-2.23, 1.07, -0.8], az: 10, el: 18, dist: 15.64};   // Episode 1's: the model framed into x 860..1868
export function driverEndSpark(): SparkState {
  const plan = countPlan();
  return {machines: machines(L), parts: [], archive: archive(L), pane: planPane(L, 0.34, plan.lines, plan.nodes)};
}
export const driverEndCells = (): NotebookCell[] => CODE5.map((code, k) => ({code, show: 1, type: 1, kind: k < 3 ? 'plan' as const : 'work' as const, done: 1, out: secs(TIMES5[k])}));
export const driverEndTexts = (): TextView[] => [notebookText(driverEndCells(), 1), ...yearTexts(), ...planLabels(), driverTag(1), ...executorTags(1)];

// ---- Episode 1's last picture (its scene Next, at its end), where this episode starts: the Jobs tab beside the notebook,
// the model dim behind it, "Why?" under the notebook. Computed from Episode 1's own scenes and timings, so it is that picture.
const S1 = spark01Times((W1 as unknown as {words: Word[]}).words, (W1 as unknown as {duration: number}).duration);
export const EP1_END: ModelState = nextState(S1.next.end, S1);
/** Episode 1's run (local mode): its four jobs as the Jobs tab lists them, newest first, with their stages and tasks. */
export const EP1_JOBS = [...SESSION1.jobs].sort((a, b) => b.id - a.id);
/** Episode 1's notebook at its end: the five cells of the run (the CSV cell of its scene Fix left out), the count's taken out. */
export const EP1_CELLS: NotebookCell[] = EP1_END.texts.find((x) => x.key === 'notebook')!.cells!.slice(0, 5);
/** The same five cells with the count back in. */
export const ep1Cells = (): NotebookCell[] => EP1_CELLS.map((c, k) => {
  if (k !== 3) return c;
  const {grow: _, ...rest} = c;                                // whole again: no `grow`
  return {...rest, show: 1, focus: 0};
});

// ---- under the notebook (the viewer's side): the question this episode starts from, and the five words it needs.
// The notebook of five cells ends at y 836; the question hangs under it, the five words under that.
export const QUESTION_Y = 902, WORDS_Y = 984;
export const questionText = (opacity: number): TextView =>
  ({key: 'question', at: [0, 0, 0], screen: [112, QUESTION_Y], style: 'serif', align: 'left', text: 'Did Spark count twice?', opacity});

// ---- the one machine of Episode 1 (local mode), with the count's plan on the pane: Two ends on this, Twice starts from it
export function oneTableSpark(): SparkState {
  const plan = countPlan();
  return {machines: machines(L1), parts: [], archive: archive(L1), pane: planPane(L1, 0.34, plan.lines, plan.nodes)};
}
export const twoEndTexts = (): TextView[] => [notebookText(ep1Cells(), 1), ...yearTexts(), ...planLabels(), questionText(1)];
/** Twice ends here, and Driver starts from it: the same table, cleared; the notebook; no question. */
export const twiceEndTexts = (): TextView[] => [notebookText(ep1Cells(), 1), ...yearTexts(), ...planLabels()];
/** A little nearer than WIDE_VIEW, the model still clear of the notebook (Episode 1's NEAR_VIEW). */
export const NEAR_VIEW: View = {target: [-2.0, 1.02, -0.72], az: 9, el: 17.5, dist: 14.7};

// ---- the camera
/** A camera key at time t that holds view v, the boom's drift taken off (the drift runs from the scene's first key, at `start`). */
export const viewAt = (start: number, t: number, v: View): CamKey => ({t, ...v, az: v.az - 0.22 * (t - start)});
/** The point `depth` in front of the camera, along its ray through a point of the 1920 x 1080 frame: where a thread can start
 *  so that, seen from this camera, it starts at that point of the screen (beside the notebook). */
export function screenPoint(pose: CamPose, sx: number, sy: number, depth: number): V3 {
  const P = pose.position, Q = pose.lookAt, n = (v: V3): V3 => { const l = Math.hypot(...v); return [v[0] / l, v[1] / l, v[2] / l]; };
  const f = n([Q[0] - P[0], Q[1] - P[1], Q[2] - P[2]]), r = n([-f[2], 0, f[0]]), u: V3 = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  const th = Math.tan((pose.fov * Math.PI) / 360), x = ((sx / 1920) * 2 - 1) * th * (16 / 9), y = (1 - (sy / 1080) * 2) * th;
  return [0, 1, 2].map((i) => P[i] + depth * (f[i] + x * r[i] + y * u[i])) as V3;
}

// ---- the write (scene Jobs, then Python): one job, one stage, four tasks, four files. Its plan stands where the count's stood.
const WRITE_Q = SESSION.sql.find((q) => q.description.startsWith('parquet'))!;
export const WRITE_JOB = SESSION.jobs.find((j) => WRITE_Q.jobs.includes(j.id))!;
export const WRITE_TASKS = SESSION.tasks[String(WRITE_JOB.stageIds[0])].slice().sort((a, b) => a.index - b.index);
/** Where each of the write's four tasks ran: [machine, core], as the run placed them (cores in index order). */
export const WRITE_AT = placed(WRITE_TASKS);
export const WRITE_V = {read: 0.46, withColumn: 0.9, write: 1.34};
/** Left of the count's place, so that "withColumn" stays clear of the pane's edge. */
export const WRITE_U = 1.5;
/** The write's plan: read (tied to 2025's drawer alone), withColumn, write; drawn as far as f. */
export function writePlan(o: {f?: number; lit?: (step: 'read' | 'withColumn' | 'write') => number; opacity?: number} = {}): {lines: PaneLine[]; nodes: PaneNode[]} {
  const f = o.f ?? 1, lit = o.lit ?? (() => 0), u = WRITE_U, V = WRITE_V, gain = (k: number) => 1.7 + 0.9 * k, op = o.opacity ?? 1;
  const lines: PaneLine[] = [
    {key: 'writeFoot', pts: [[REACH[0], SOURCE_V], [u, V.read - 0.08]], f, gain: gain(lit('read')), ...(op < 1 ? {opacity: op} : {})},
    {key: 'writeReach', pts: [[REACH[0], SOURCE_V], [REACH[1], SOURCE_V]], f, w: 0.024, gain: gain(lit('read')), ...(op < 1 ? {opacity: op} : {})},
    {key: 'writeStem1', pts: [[u, V.read + 0.08], [u, V.withColumn - 0.08]], f, gain: gain(Math.max(lit('read'), lit('withColumn'))), ...(op < 1 ? {opacity: op} : {})},
    {key: 'writeStem2', pts: [[u, V.withColumn + 0.08], [u, V.write - 0.08]], f, gain: gain(Math.max(lit('withColumn'), lit('write'))), ...(op < 1 ? {opacity: op} : {})},
  ];
  const nodes: PaneNode[] = (['read', 'withColumn', 'write'] as const).map((s) => ({key: `wstep_${s}`, at: [u, V[s]] as [number, number], shape: 'dot' as const, show: f * op, lit: lit(s)}));
  return {lines, nodes};
}
export const writeLabels = (opacity = 1): TextView[] => (['read', 'withColumn', 'write'] as const).map((s) =>
  ({key: `wstep_${s}_text`, at: paneAt(L, WRITE_U + 0.2, WRITE_V[s], 0.03), style: 'count', align: 'left', text: s, tint: PLAN_TINT, opacity}));
/** Where the write's files lie: in front of the core that wrote each, clear of the executors' names. */
export const fileAt = (mc: [number, number]): V3 => [slotAt(L, mc[0], mc[1])[0], 0.02, 2.12];

// ---- the Python cameo (scene Python): the same notebook with cell 3 written as a Python UDF, run in the same application as
// the plain notebook, back to back (demos/spark/ep02_checks.py: sessionUdf and sessionNative)
type Session = {cells: Ran[]};
const UDF_SESSION = UI.sessionUdf as unknown as Session, NATIVE_SESSION = UI.sessionNative as unknown as Session;
/** The UDF cell, exactly as it ran, and the times of that run's four cells (read, filter, UDF cell, write). */
export const UDF_CODE = UDF_SESSION.cells[2].code, UDF_TIMES = UDF_SESSION.cells.map((c) => c.seconds);
/** The write's time in each: the plain notebook's, and the UDF's. */
export const NATIVE_WRITE = NATIVE_SESSION.cells[3].seconds, UDF_WRITE = UDF_SESSION.cells[3].seconds;
