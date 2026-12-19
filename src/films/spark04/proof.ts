import {boomCamera, cueTime, ease, type CamPose, type Word} from '../../story/kit';
import {RED, type ModelState, type NotebookCell, type SparkUiLine, type SparkUiQuery, type SparkUiView, type TextView} from '../../story/model';
import {AMBER, MAGENTA, type SparkState} from '../../story/spark/model';
import {PANEL, PANEL_H, PANEL_W} from '../spark01/proof';
import {UI_TABS, planChain} from '../spark01/stage';
import {sparkModel, viewAt} from './stage';
import {COST_VIEW} from './cost';
import {diesState} from './dies';
import type {Spark04Times} from './times';
import UI from '../../../public/spark04/ui.json';

// Scene 7, Proof: the Spark UI, close up, beside the notebook, over the dimmed model (as Episodes 1 to 3). It continues Dies'
// state, which under the UI puts the table back as the collects left it. Every word and figure on the pages is the run's own
// (public/spark04/ui.json); the close-up leaves columns, lines and the ends of a plan out, and never rewords one.
//   "You can see all of this in the Spark UI."                    the UI opens beside the notebook, on its SQL tab: query 17,
//                                                                 the totals' write, from its exchange up
//   "In the SQL tab, the totals' exchange step shows eight thousand records written."   the Exchange lights; "shuffle records
//                                                                 written: 8,000"
//   "It also shows what the second stage read: half of it remote, the two files that crossed."   "local bytes read: 82.8
//                                                                 KiB", then "remote bytes read: 83.1 KiB", amber
//   "In the Executors tab, the executor we killed is marked dead."   the Executors tab of the run in which executor 0 was
//                                                                 killed: the driver, 0, 1 and 2; 0's Status, "Dead", glowing red
//   "Its loss reason, one of the additional metrics, is exit code one thirty-seven: a process killed from outside."   the
//                                                                 column "Exec Loss Reason" comes in (an additional metric);
//                                                                 "Command exited with code 137" lights
//   "And the third collect's first stage ran two tasks, not four."   job 50's page: its completed stages, 74 and 73; 73's
//                                                                 "2/2" lights; the third collect's cell is lit in the notebook
//   "With adaptive query execution off, so the second stage has two hundred tasks, kill an executor while it reads, and that
//    stage fails on a fetch."                                     the setting as a pill under the notebook, false; job 63's
//                                                                 page: "Failed Stages (1)", stage 97, "64/200 (8 failed)", and
//                                                                 the first line of its failure reason, glowing red on "fails"
//   "Then both stages run again, each marked retry one: the first with only its lost tasks, the second with only the tasks it
//    had not finished."                                           the same page's completed stages: "97 (retry 1)" 136/136,
//                                                                 "96 (retry 1)" 2/2 and 96 4/4; the two "(retry 1)" light,
//                                                                 then 2/2, then 136/136
// The pages are built from the run's REST records in the UI's own words, as the earlier episodes' were; the Stages rows were
// checked against the live Stages page the demo saved (out/ep04-ui/stages.html, not in git): the same ids, retries, tasks,
// durations and failure reason. A job's page lists its own stages, so job 63 shows one failed stage (the Stages tab shows
// every job's: four, one for each trial). Job 63's pages leave its stages' long description out (the write's call site).
// A lit word keeps its line's colour and glows in its own: SparkUi.tsx's colour mixer cannot read the rgb() it is handed (as in
// every Spark film so far; the design doc's open choice 21).

export type ProofTimes = Record<'start' | 'see' | 'sqlIn' | 'exchange' | 'eight' | 'also' | 'half' | 'remote' | 'crossed' | 'execTab' | 'dead'
  | 'lossReason' | 'additional' | 'exitCode' | 'third' | 'twoTasks' | 'aqeOff' | 'twoHundred' | 'fails' | 'thenBoth' | 'retry' | 'lostTasks'
  | 'notFinished' | 'end', number>;
export function proofTimes(words: Word[], start: number, end: number): ProofTimes {
  const c = (phrase: string, which = 0) => cueTime(words, phrase, start, which);
  return {start, see: c('You can see all of this'), sqlIn: c('In the SQL tab'), exchange: c("the totals' exchange step", 2),
    eight: c('shows eight thousand records written', 1), also: c('It also shows what the second'), half: c('half of it remote'),
    remote: c('half of it remote', 3), crossed: c('the two files that crossed', 4), execTab: c('In the Executors tab'), dead: c('is marked dead', 2),
    lossReason: c('Its loss reason'), additional: c('one of the additional metrics', 3), exitCode: c('is exit code one thirty-seven', 1),
    third: c("And the third collect's first stage"), twoTasks: c('ran two tasks not four', 1), aqeOff: c('With adaptive query execution off'),
    twoHundred: c('the second stage has two hundred tasks', 4), fails: c('and that stage fails on a fetch', 3), thenBoth: c('Then both stages run again'),
    retry: c('each marked retry one', 2), lostTasks: c('the first with only its lost tasks', 5), notFinished: c('it had not finished', 3), end};
}

const span = (t: number, a: number, b: number, len = 0.35) => ease(a, a + len, t) * (1 - ease(b, b + len, t));
const flash = (t: number, a: number, up = 0.12, hold = 0.5, down = 0.6) => ease(a, a + up, t) * (1 - ease(a + up + hold, a + up + hold + down, t));
const CYAN_UI = '#7fe3ff', WHITE = '#ffffff';

// ---- the run's pages, as the UI prints them
type Node = {id: number; name: string; metrics: Record<string, string>; desc: string};
type Query = {id: number; description: string; duration: string; jobs: number[]; nodes: Node[]; edges: [number, number][]};
type Stage = {id: number; attempt: number; status: string; description: string; tasks: number; complete: number; failed: number; duration: string;
  failureReason: string | null};
type Job = {id: number; stageIds: number[]};
/** Query 17: the totals' write (adaptive query execution on), whose exchange the whole episode opened. */
const Q17 = (UI.totals.sql as unknown as Query[]).find((q) => q.nodes.some((n) => n.name.startsWith('Execute')) && q.nodes.some((n) => n.name === 'Exchange'))!;
/** The run in which executor 0 was killed between two collects (deathBetween[0]): its executors, and the third collect's job. */
const TRIAL = UI.deathBetween[0] as unknown as {executors: {id: string; active: boolean; removeReason: string | null}[]; after: {jobs: Job[]; stages: Stage[]}};
/** The Executors table's order: Spark's executorspage.js sorts the ids ascending, a name ("driver") before numbers. */
const EXECUTORS = [...TRIAL.executors].sort((a, b) => (isNaN(+a.id) !== isNaN(+b.id) ? (isNaN(+a.id) ? -1 : 1) : isNaN(+a.id) ? a.id.localeCompare(b.id) : +a.id - +b.id));
const JOB50 = TRIAL.after.jobs[0], JOB50_STAGES = [...TRIAL.after.stages].sort((a, b) => b.id - a.id);
/** The write killed while its second stage read (deathDuring[0]), adaptive query execution off: job 63 and its stage attempts. */
const DURING = (UI.deathDuring[0] as unknown as {page: {jobs: Job[]; stages: Stage[]}}).page;
const JOB63 = DURING.jobs[0];
const FAILED = DURING.stages.filter((s) => s.status === 'FAILED'), DONE = DURING.stages.filter((s) => s.status === 'COMPLETE')
  .sort((a, b) => b.id - a.id || b.attempt - a.attempt);
if (!JOB50 || JOB50_STAGES.find((s) => s.tasks === 2) === undefined || FAILED.length !== 1 || DONE.filter((s) => s.attempt === 1).length !== 2)
  throw new Error('Proof: the run\'s jobs 50 and 63 are not as the narration tells them');
/** A stage's id as the Stages tables print it (a retry is marked with its attempt), its tasks as "Succeeded/Total". */
const stageId = (s: Stage) => (s.attempt > 0 ? `${s.id} (retry ${s.attempt})` : String(s.id));
const tasks = (s: Stage) => `${s.complete}/${s.tasks}${s.failed ? ` (${s.failed} failed)` : ''}`;
const firstLine = (r: string | null) => (r ?? '').split('\n')[0];
/** A plan as the UI draws it, from `from` (a node's name) to `to`, inclusive: the close-up leaves the rest of the chain out. */
function window(q: Query, from: string, to: string): {nodes: Node[]; edges: (string | null)[]} {
  const chain = planChain(q as never) as {nodes: Node[]; edges: (string | null)[]};
  const a = chain.nodes.findIndex((n) => n.name.startsWith(from)), b = chain.nodes.findIndex((n, i) => i >= a && n.name.startsWith(to));
  return {nodes: chain.nodes.slice(a, b + 1), edges: chain.edges.slice(a, b)};
}
const metric = (n: Node, key: string) => { const m = n.metrics[key]; if (m === undefined) throw new Error(`${n.name} has no "${key}"`); return `${key}: ${m}`; };

// ---- the pages, in turn
const pages = (T: ProofTimes) => ({sql: [T.see + 0.4, T.execTab - 0.15], execs: [T.execTab + 0.05, T.third - 0.15], job50: [T.third + 0.05, T.aqeOff - 0.15],
  failed: [T.aqeOff + 0.05, T.thenBoth - 0.15], retried: [T.thenBoth + 0.05, T.end + 30]});
function proofUi(t: number, T: ProofTimes): SparkUiView {
  const P = pages(T), on = (p: number[]) => ease(p[0], p[0] + 0.35, t) * (1 - ease(p[1], p[1] + 0.25, t));
  const tab = t < P.execs[0] ? 'SQL / DataFrame' : t < P.job50[0] ? 'Executors' : 'Jobs';
  const tabLit = Math.max(flash(t, T.sqlIn - 0.1, 0.12, 0.7, 0.6), flash(t, T.execTab - 0.1, 0.12, 0.7, 0.6));
  let list: SparkUiView['list'], queries: SparkUiView['queries'];
  if (t < P.execs[0] + 0.3) {                                        // query 17, from its exchange up
    const w = window(Q17, 'Exchange', 'Execute');
    const ex = span(t, T.exchange - 0.15, P.sql[1], 0.3), wrote = span(t, T.eight - 0.15, T.also - 0.1, 0.3);
    const q: SparkUiQuery = {title: `Details for Query ${Q17.id}`, show: on(P.sql),
      head: [{label: 'Duration', value: Q17.duration}, {label: 'Succeeded Jobs', value: Q17.jobs.join(', ')}],
      nodes: w.nodes.map((n) => (n.name !== 'Exchange' ? {name: n.name} : {name: n.name, lit: ex, tint: AMBER, lines: [
        {text: metric(n, 'shuffle records written'), lit: wrote, tint: AMBER},
        {text: metric(n, 'local bytes read'), show: ease(T.half - 0.15, T.half + 0.25, t), lit: 0.6 * span(t, T.half - 0.1, T.remote - 0.15, 0.3), tint: CYAN_UI},
        {text: metric(n, 'remote bytes read'), show: ease(T.remote - 0.2, T.remote + 0.2, t), lit: span(t, T.remote - 0.1, P.sql[1], 0.3), tint: AMBER},
      ] as SparkUiLine[]})), edges: w.edges};
    queries = {show: 1, widths: [PANEL_W - 40], items: [q]};
  }
  if (t >= P.execs[0] - 0.1 && t < P.job50[0] + 0.3) {               // the Executors tab of the run that killed executor 0
    const added = ease(T.additional - 0.25, T.additional + 0.35, t), killed = (id: string) => !TRIAL.executors.find((e) => e.id === id)!.active;
    list = {show: on(P.execs), title: 'Executors', heading: '', cols: ['Executor ID', 'Status', 'Exec Loss Reason'], widths: [230, 180, 470], colShow: [1, 1, added],
      headLit: [0, 0, flash(t, T.additional - 0.1, 0.15, 0.7, 0.6)],
      rows: EXECUTORS.map((e) => ({cells: [e.id, e.active ? 'Active' : 'Dead', e.removeReason ?? ''], tint: CYAN_UI,
        lit: killed(e.id) ? span(t, T.dead - 0.5, P.execs[1], 0.3) : 0,
        marks: killed(e.id) ? [{col: 1, text: 'Dead', tint: RED, on: span(t, T.dead - 0.15, P.execs[1], 0.3)},
          {col: 2, text: e.removeReason ?? '', tint: WHITE, on: span(t, T.exitCode - 0.15, P.execs[1], 0.3)}] : []}))};
  } else if (t >= P.job50[0] - 0.1 && t < P.failed[0] + 0.3) {      // job 50: the third collect
    list = {show: on(P.job50), title: `Details for Job ${JOB50.id}`, heading: `Completed Stages (${JOB50_STAGES.length})`,
      cols: ['Stage Id', 'Description', 'Duration', 'Tasks: Succeeded/Total'], widths: [150, 380, 140, 330],
      rows: JOB50_STAGES.map((s) => ({cells: [stageId(s), s.description, s.duration, tasks(s)], tint: CYAN_UI, link: [1],
        lit: s.tasks === 2 ? span(t, T.third + 0.6, P.job50[1], 0.3) : 0,
        marks: s.tasks === 2 ? [{col: 3, text: tasks(s), tint: WHITE, on: span(t, T.twoTasks - 0.15, P.job50[1], 0.3)}] : []}))};
  } else if (t >= P.failed[0] - 0.1 && t < P.retried[0] + 0.3) {    // job 63: its failed stage
    const f = FAILED[0];
    list = {show: on(P.failed), title: `Details for Job ${JOB63.id}`, heading: `Failed Stages (${FAILED.length})`, wrap: true,
      cols: ['Stage Id', 'Tasks: Succeeded/Total', 'Failure Reason'], widths: [130, 290, 600],
      rows: [{cells: [stageId(f), tasks(f), firstLine(f.failureReason)], tint: CYAN_UI, lit: span(t, T.twoHundred - 0.3, P.failed[1], 0.3),
        marks: [{col: 1, text: tasks(f), tint: WHITE, on: span(t, T.twoHundred - 0.15, T.fails - 0.2, 0.3)},
          {col: 2, text: firstLine(f.failureReason), tint: RED, on: span(t, T.fails - 0.15, P.failed[1], 0.3)}]}]};
  } else if (t >= P.retried[0] - 0.1) {                             // job 63: its completed stages, two of them retries
    const retryOn = span(t, T.retry - 0.15, T.end + 30, 0.3);
    list = {show: on(P.retried), title: `Details for Job ${JOB63.id}`, heading: `Completed Stages (${DONE.length})`,
      cols: ['Stage Id', 'Duration', 'Tasks: Succeeded/Total'], widths: [260, 170, 360],
      rows: DONE.map((s) => ({cells: [stageId(s), s.duration, tasks(s)], tint: CYAN_UI, lit: s.attempt > 0 ? 0.6 * retryOn : 0,
        marks: s.attempt > 0 ? [{col: 0, text: `(retry ${s.attempt})`, tint: WHITE, on: retryOn},
          {col: 2, text: tasks(s), tint: WHITE, on: s.tasks < 4 ? span(t, T.lostTasks - 0.3, T.end + 30, 0.3) : span(t, T.notFinished - 0.6, T.end + 30, 0.3)}] : []}))};
  }
  return {tabs: UI_TABS, tab, tabOn: 1, tabLit, width: PANEL_W, height: PANEL_H, ...(list ? {list} : {}), ...(queries ? {queries} : {})};
}
/** The UI as a text pinned to the screen beside the notebook (Rule closes it). */
export function proofUiText(t: number, S: Spark04Times): TextView {
  const T = S.proof;
  return {key: 'ui', at: [0, 0, 0], screen: PANEL, style: 'sparkui', text: '', ui: proofUi(t, T), opacity: ease(T.see - 0.05, T.see + 0.5, t)};
}
/** The setting the write ran with, as a pill under the notebook. */
export const AQE_PILL_AT: [number, number] = [112, 812];
export const aqePill = (opacity: number): TextView =>
  ({key: 'aqePill', at: [0, 0, 0], screen: AQE_PILL_AT, style: 'pill', align: 'left', text: 'spark.sql.adaptive.enabled', sub: 'false', tint: MAGENTA, opacity});

// ---- the camera holds Cost's and Dies' view (the model behind the UI)
export const proofCamera = (t: number, S: Spark04Times): CamPose => boomCamera([viewAt(S.proof.start, S.proof.start, COST_VIEW), viewAt(S.proof.start, S.proof.end, COST_VIEW)], t);

export function proofState(t: number, S: Spark04Times): ModelState {
  const T = S.proof, before = diesState(t, S), base = before.spark![0];
  const dim = 0.86 * ease(T.see - 0.05, T.see + 0.6, t), away = 1 - dim;
  const gone = 1 - ease(T.see - 0.05, T.see + 0.4, t);   // the shuffle service's name goes before the UI comes: the UI's edge would cut it
  // the pane dims too (it would show above the UI), and so do the machines' outlines: the kit's dim leaves lines alone
  const spark: SparkState = {...base, ...(dim > 0.001 ? {dim, pane: {...base.pane!, show: (base.pane!.show ?? 1) * (1 - dim)},
    paths: base.paths?.map((p) => ({...p, opacity: (p.opacity ?? 1) * away}))} : {})};
  // the notebook: the third collect's cell lights with job 50's page
  const nb = before.texts.find((x) => x.key === 'notebook')!, third = span(t, T.third - 0.1, T.aqeOff - 0.2, 0.35);
  const cells: NotebookCell[] = third > 0.004 ? nb.cells!.map((c, k, all) => (k === all.length - 1 ? {...c, focus: Math.max(c.focus ?? 0, third)} : c)) : nb.cells!;
  const texts: TextView[] = [
    {...nb, cells},
    ...before.texts.filter((x) => x.key !== 'notebook').map((x) => (dim > 0.001 ? {...x, opacity: x.opacity * (x.key === 'serviceName' ? gone : away)} : x)),
    proofUiText(t, S),
    aqePill(ease(T.aqeOff - 0.05, T.aqeOff + 0.35, t)),
  ];
  return sparkModel(spark, texts.filter((x) => x.opacity > 0.004 || x.key === 'notebook'));
}
