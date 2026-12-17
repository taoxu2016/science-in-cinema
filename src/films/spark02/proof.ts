import {boomCamera, cueTime, ease, type CamPose, type Word} from '../../story/kit';
import type {ModelState, NotebookCell, SparkUiJob, SparkUiLine, SparkUiQuery, SparkUiView, TextView} from '../../story/model';
import {AMBER, MONEY, PYTHON, archive, machines, planPane, type SparkState} from '../../story/spark/model';
import {PANEL, PANEL_H, PANEL_W} from '../spark01/proof';
import {UI_TABS, planChain} from '../spark01/stage';
import {L, MAP_STAGE, SESSION, WIDE_VIEW, driverEndCells, driverTag, executorTags, notebookText, planLabels, sparkModel, viewAt, writeLabels,
  writePlan, yearTexts} from './stage';
import {countJobsTable, countJobsWords} from './countjobs';
import UI from '../../../public/spark02/ui.json';
import type {Spark02Times} from './times';

// Scene 7, Proof: the Spark UI, close up, beside the notebook, over the dimmed model (as Episode 1's Proof). It starts on
// Python's last picture. Every word and figure on the pages is the run's own (public/spark02/ui.json); the close-up leaves
// columns and lines out and never rewords one. Left out on purpose: every Input size (wrong in these runs), the pages' totals
// of jobs and stages (they count the warm-up runs), the addresses.
//   "You can check all of this in the Spark UI."                  the UI opens beside the notebook, on its Executors tab
//   "Its Executors tab lists the driver, with no cores, and two executors, with two cores each."   the driver's row, its 0;
//                                                                 executors 0 and 1, their 2s
//   "In the Jobs tab, open the count's second job."               the Jobs tab: the run's four jobs, with their stages and
//                                                                 tasks; job 26 lights, and opens
//   "Its picture shows two stages, joined at the exchange, and the first is marked skipped."   job 26's page: its DAG, the
//                                                                 two stages; the two Exchange clusters and the edge between
//                                                                 them, in amber; "(skipped)"
//   "Skipped is good news. It is work that was already done."     the skipped stage lights green
//   "So when one action shows up as two jobs, do not read it as two runs. Look for the exchange between the stages."
//                                                                 the count's cell; the exchange and its edge again
//   "Open the first job's stage, and it lists each executor's share: two tasks each, and four records written between them."
//                                                                 stage 31's page: its shuffle write, 236.0 B / 4; its table
//                                                                 by executor: 2 tasks each, 118 B / 2 each
//   "And the UDF's entry, in the SQL tab, shows its extra step, with how much went out to Python, and how much came back."
//                                                                 query 60's page: its plan; ArrowEvalPython lights yellow; its
//                                                                 details: data sent to Python workers 32.8 MiB, returned 6.1 MiB
// Behind the UI, while it hides the model, the table is made ready for Rule: the count's plan, cut, its two stages and jobs.

export type ProofTimes = Record<'start' | 'check' | 'execTab' | 'driverW' | 'noCores' | 'twoExec' | 'twoCores' | 'jobsTab' | 'second' | 'picture'
  | 'twoStages' | 'joined' | 'skipped' | 'good' | 'done' | 'actionTwo' | 'look' | 'exchange' | 'stagePage' | 'share' | 'twoTasks' | 'four'
  | 'udfEntry' | 'sqlTab' | 'extra' | 'out' | 'back' | 'end', number>;
export function proofTimes(words: Word[], start: number, end: number): ProofTimes {
  const c = (phrase: string, which = 0) => cueTime(words, phrase, start, which);
  return {
    start, check: c('You can check all of this'), execTab: c('Its Executors tab', 1), driverW: c('lists the driver', 2), noCores: c('with no cores', 1),
    twoExec: c('and two executors', 1), twoCores: c('with two cores each', 1), jobsTab: c('In the Jobs tab', 2), second: c("open the count's second job", 3),
    picture: c('Its picture shows two stages', 1), twoStages: c('Its picture shows two stages', 3), joined: c('joined at the exchange'),
    skipped: c('the first is marked skipped', 4), good: c('Skipped is good news', 2), done: c('work that was already done', 4),
    actionTwo: c('So when one action shows up as two jobs'), look: c('Look for the exchange between the stages'), exchange: c('Look for the exchange', 3),
    stagePage: c("Open the first job's stage"), share: c("each executor's share", 2), twoTasks: c('two tasks each'), four: c('and four records written', 1),
    udfEntry: c("And the UDF's entry"), sqlTab: c('in the SQL tab', 2), extra: c('shows its extra step', 2), out: c('how much went out to Python', 2),
    back: c('and how much came back', 3), end,
  };
}

const span = (t: number, a: number, b: number, len = 0.35) => ease(a, a + len, t) * (1 - ease(b, b + len, t));
const flash = (t: number, a: number, up = 0.12, hold = 0.5, down = 0.6) => ease(a, a + up, t) * (1 - ease(a + up + hold, a + up + hold + down, t));
const CYAN_UI = '#7fe3ff', GREY = '#d7e3ea';

// ---- the run's figures, as the pages print them
type Exec = {id: string; cores: number};
type ByExec = Record<string, {tasks: number; shuffleWriteBytes: number; shuffleWriteRecords: number}>;
type Dag = {job: number; stages: {id: number; skipped: boolean; clusters: {name: string; rdds: number}[]}[]};
type Node = {id: number; name: string; metrics: Record<string, string>; desc: string};
type Query = {id: number; description: string; durationMs: number; duration: string; jobs: number[]; nodes: Node[]; edges: [number, number][]};
const S2 = UI.session as unknown as {executors: Exec[]; byExecutor: Record<string, ByExec>; dag: Dag;
  stages: {id: number; shuffleWriteBytes: number; shuffleWriteRecords: number}[]};
/** The Executors table's order: Spark's executorspage.js sorts the ids ascending, a name ("driver") before numbers. */
const EXECUTORS = [...S2.executors].sort((a, b) => (isNaN(+a.id) !== isNaN(+b.id) ? (isNaN(+a.id) ? -1 : 1) : isNaN(+a.id) ? a.id.localeCompare(b.id) : +a.id - +b.id));
const JOBS = [...SESSION.jobs].sort((a, b) => b.id - a.id);
const COUNT_JOB2 = S2.dag.job;
const progress = (n: number, skipped: number) => `${n}/${n}${skipped ? ` (${skipped} skipped)` : ''}`;
/** Sizes as the page's script prints them (utils.js formatBytes: one decimal, a trailing .0 dropped). */
const jsBytes = (b: number) => { if (b <= 0) return '0.0 B'; const i = Math.floor(Math.log(b) / Math.log(1024)); return `${parseFloat((b / 1024 ** i).toFixed(1))} ${['B', 'KiB', 'MiB', 'GiB'][i]}`; };
/** Sizes as the server writes them on a page (Utils.bytesToString: one decimal). */
const scalaBytes = (b: number) => { const i = b < 1024 ? 0 : Math.floor(Math.log(b) / Math.log(1024)); return `${(b / 1024 ** i).toFixed(1)} ${['B', 'KiB', 'MiB', 'GiB'][i]}`; };
const MAP = S2.stages.find((s) => s.id === MAP_STAGE.id)!;
const BY_EXEC = Object.entries(S2.byExecutor[String(MAP_STAGE.id)]).sort(([a], [b]) => +a - +b);
const UDF_Q = (UI.sessionUdf as unknown as {sql: Query[]}).sql[0];
/** A metric's total, as the page prints it on the line under "total (min, med, max ...)". */
const total = (m: string) => (m.includes('\n') ? m.split('\n')[1].split(' (')[0] : m);

// ---- the pages, in turn
const pages = (T: ProofTimes) => ({execs: [T.check + 0.5, T.jobsTab - 0.15], jobs: [T.jobsTab + 0.05, T.picture - 0.45], job: [T.picture - 0.3, T.stagePage - 0.15],
  stage: [T.stagePage + 0.05, T.sqlTab - 0.15], query: [T.sqlTab + 0.05, T.end + 30]});
function proofUi(t: number, T: ProofTimes): SparkUiView {
  const P = pages(T), on = (p: number[]) => ease(p[0], p[0] + 0.35, t) * (1 - ease(p[1], p[1] + 0.25, t));
  const tab = t < P.jobs[0] ? 'Executors' : t < P.stage[0] ? 'Jobs' : t < P.query[0] ? 'Stages' : 'SQL / DataFrame';
  const tabLit = Math.max(flash(t, T.execTab - 0.1, 0.12, 0.7, 0.6), flash(t, T.jobsTab - 0.1, 0.12, 0.7, 0.6), flash(t, T.stagePage, 0.12, 0.5, 0.6), flash(t, T.sqlTab - 0.1, 0.12, 0.7, 0.6));
  let list: SparkUiView['list'];
  if (t < P.jobs[0]) {                                              // the Executors tab
    const driver = span(t, T.driverW - 0.1, T.twoExec - 0.3), two = span(t, T.twoExec - 0.1, T.jobsTab - 0.4);
    list = {show: on(P.execs), title: 'Executors', heading: '', cols: ['Executor ID', 'Cores'], widths: [320, 200],
      rows: EXECUTORS.map((e) => ({cells: [e.id, String(e.cores)], tint: CYAN_UI, lit: e.id === 'driver' ? driver : two,
        marks: [{col: 1, text: String(e.cores), tint: '#ffffff', on: e.id === 'driver' ? span(t, T.noCores - 0.1, T.twoExec - 0.3) : span(t, T.twoCores - 0.1, T.jobsTab - 0.4)}]}))};
  } else if (t < P.job[0] + 0.3) {                                  // the Jobs tab: the run's four jobs (the warm-ups left out)
    list = {show: on(P.jobs), title: 'Spark Jobs', heading: '', cols: ['Job Id', 'Duration', 'Stages: Succeeded/Total', 'Tasks (for all stages): Succeeded/Total'],
      widths: [110, 130, 330, 460],
      rows: JOBS.map((j) => ({cells: [String(j.id), j.duration, progress(j.stages, j.stagesSkipped), progress(j.tasks, j.tasksSkipped)], tint: CYAN_UI,
        lit: j.id === COUNT_JOB2 ? span(t, T.second - 0.15, P.jobs[1] + 0.3, 0.2) : 0, link: [0]}))};
  } else if (t >= P.stage[0] - 0.3 && t < P.query[0] + 0.3) {         // stage 31's page
    const share = span(t, T.share - 0.1, T.sqlTab - 0.4), four = span(t, T.four - 0.1, T.sqlTab - 0.4);
    list = {show: on(P.stage), title: `Details for Stage ${MAP_STAGE.id} (Attempt 0)`,
      lines: [{text: `Shuffle Write Size / Records: ${scalaBytes(MAP.shuffleWriteBytes)} / ${MAP.shuffleWriteRecords}`, lit: four, tint: AMBER}],
      heading: 'Aggregated Metrics by Executor', cols: ['Executor ID', 'Total Tasks', 'Shuffle Write Size / Records'], widths: [230, 220, 420],
      rows: BY_EXEC.map(([id, x]) => ({cells: [id, String(x.tasks), `${jsBytes(x.shuffleWriteBytes)} / ${x.shuffleWriteRecords}`], tint: CYAN_UI, lit: 0.6 * share,
        marks: [{col: 1, text: String(x.tasks), tint: '#ffffff', on: span(t, T.twoTasks - 0.1, T.sqlTab - 0.4)}, {col: 2, text: `/ ${x.shuffleWriteRecords}`, tint: '#ffd9a8', on: four}]}))};
  }
  // job 26's page
  let job: SparkUiJob | undefined;
  if (t >= P.job[0] - 0.1 && t < P.stage[0] + 0.3) {
    const both = flash(t, T.twoStages - 0.1, 0.15, 0.6, 0.6), ex = Math.max(span(t, T.joined - 0.1, T.skipped - 0.2, 0.3), span(t, T.exchange - 0.1, T.stagePage - 0.4, 0.3));
    const skipped = span(t, T.skipped - 0.1, T.stagePage - 0.4, 0.3), good = span(t, T.good - 0.1, T.actionTwo + 0.4, 0.4);
    job = {show: on(P.job), title: `Details for Job ${COUNT_JOB2}`, label: 'DAG Visualization',
      lines: [{text: 'Status: SUCCEEDED'}, {text: 'Completed Stages: 1'}, {text: 'Skipped Stages: 1', lit: skipped, tint: GREY}],
      stages: S2.dag.stages.map((st) => ({title: `Stage ${st.id}${st.skipped ? ' (skipped)' : ''}`, skipped: st.skipped,
        lit: Math.max(both, st.skipped ? good : 0), tint: st.skipped && good > both ? MONEY : CYAN_UI, titleLit: st.skipped ? skipped : 0,
        clusters: st.clusters.map((c) => ({name: c.name.trim(), rdds: c.rdds, lit: c.name.trim() === 'Exchange' ? ex : 0, tint: AMBER}))})),
      joinLit: ex, joinTint: AMBER};
  }
  // query 60's page: the UDF's write
  let queries: SparkUiView['queries'];
  if (t >= P.query[0] - 0.1) {
    const chain = planChain(UDF_Q as never) as {nodes: Node[]; edges: (string | null)[]}, py = chain.nodes.findIndex((n) => n.name.includes('EvalPython'));
    const node = chain.nodes[py], extra = span(t, T.extra - 0.1, T.end + 30, 0.3), card = ease(T.extra + 0.35, T.extra + 0.9, t);
    const q: SparkUiQuery = {title: `Details for Query ${UDF_Q.id}`, show: on(P.query),
      head: [{label: 'Duration', value: UDF_Q.duration}, {label: 'Succeeded Jobs', value: UDF_Q.jobs.join(', ')}],
      nodes: chain.nodes.map((n, i) => ({name: n.name, lit: i === py ? extra : 0, tint: PYTHON})), edges: chain.edges,
      card: {show: card, under: py, lines: [
        {text: `data sent to Python workers: ${total(node.metrics['data sent to Python workers'])}`, lit: span(t, T.out - 0.1, T.end + 30, 0.3), tint: AMBER},
        {text: `data returned from Python workers: ${total(node.metrics['data returned from Python workers'])}`, lit: span(t, T.back - 0.1, T.end + 30, 0.3), tint: AMBER},
      ] as SparkUiLine[]}};
    queries = {show: 1, widths: [PANEL_W - 40], items: [q]};
  }
  return {tabs: UI_TABS, tab, tabOn: 1, tabLit, width: PANEL_W, height: PANEL_H, ...(list ? {list} : {}), ...(job ? {job} : {}), ...(queries ? {queries} : {})};
}
/** The UI as a text pinned to the screen beside the notebook (Rule closes it). */
export function proofUiText(t: number, S: Spark02Times): TextView {
  const T = S.proof;
  return {key: 'ui', at: [0, 0, 0], screen: PANEL, style: 'sparkui', text: '', ui: proofUi(t, T), opacity: ease(T.check - 0.05, T.check + 0.5, t)};
}

// ---- the camera holds the whole model (behind the UI)
export const proofCamera = (t: number, S: Spark02Times): CamPose => boomCamera([{t: S.proof.start, ...WIDE_VIEW}, viewAt(S.proof.start, S.proof.end, WIDE_VIEW)], t);

export function proofState(t: number, S: Spark02Times): ModelState {
  const T = S.proof, dim = 0.86 * ease(T.check - 0.05, T.check + 0.6, t), away = 1 - dim;
  // behind the UI, once it hides the model: Python's write gives way to the count as Rule will show it
  const swap = ease(T.jobsTab, T.jobsTab + 0.8, t);
  const wp = writePlan(), cj = countJobsTable({plan: 0, cut: 0, exchange: 0, frames: 0, jobs: 0}, swap);
  const fadeW = (k: number) => (k < 0.999 ? {opacity: k} : {});
  const lines = swap >= 0.999 ? cj.lines : [...wp.lines.map((l) => ({...l, ...fadeW(1 - swap)})), ...(swap > 0.001 ? cj.lines : [])];
  const nodes = swap >= 0.999 ? cj.nodes : [...wp.nodes.map((n) => ({...n, show: n.show * (1 - swap)})), ...(swap > 0.001 ? cj.nodes : [])];
  const spark: SparkState = {machines: machines(L), parts: [], archive: archive(L), pane: planPane(L, 0.34, lines, nodes), ...(swap > 0.001 ? {paths: cj.paths} : {}), ...(dim > 0.001 ? {dim} : {})};
  const countCell = Math.max(span(t, T.jobsTab - 0.1, T.stagePage + 1.0, 0.4), flash(t, T.actionTwo - 0.1, 0.15, 0.8, 0.6));
  const cells: NotebookCell[] = driverEndCells().map((c, k) => (k === 3 && countCell > 0.004 ? {...c, focus: countCell} : c));
  const texts: TextView[] = [
    notebookText(cells, 1),
    ...yearTexts().map((x) => ({...x, opacity: away})),
    ...writeLabels(away * (1 - swap)),
    ...planLabels({ex: 1, opacity: away * swap}),
    driverTag(away), ...executorTags(away),
    ...countJobsWords(away * swap),
    proofUiText(t, S),
  ];
  return sparkModel(spark, texts.filter((x) => x.opacity > 0.004 || x.key === 'notebook'));
}
