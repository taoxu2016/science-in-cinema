import {boomCamera, cueTime, ease, type CamPose, type Word} from '../../story/kit';
import type {ModelState, NotebookCell, SparkUiLine, SparkUiQuery, SparkUiView, TextView} from '../../story/model';
import {AMBER, MAGENTA, MONEY, type SparkState} from '../../story/spark/model';
import {PANEL, PANEL_H, PANEL_W} from '../spark01/proof';
import {UI_TABS, planChain} from '../spark01/stage';
import {sparkModel, viewAt} from './stage';
import {MERGE_VIEW, mergeState} from './merge';
import UI from '../../../public/spark03/ui.json';
import type {Spark03Times} from './times';

// Scene 7, Proof: the Spark UI, close up, beside the notebook, over the dimmed model (as Episodes 1 and 2). It starts on
// Merge's last picture. Every word and figure on the pages is the run's own (public/spark03/ui.json); the close-up leaves
// columns, lines and the ends of a plan out, and never rewords one.
//   "You can see all of this in the Spark UI."                    the UI opens beside the notebook, on its Jobs tab: the four
//                                                                 jobs of reading and counting the copy, newest first
//   "In the Jobs tab, reading the store folders is a job of its own: listing two thousand paths, with two thousand tasks."
//                                                                 job 42 lights: its description's first line, "Listing leaf
//                                                                 files and directories for 2000 paths:"; then its 2000/2000
//   "And the count ran two hundred and fifty."                    job 44 lights: 250/250
//   "In the SQL tab, the count's scan says how many files it read: eight thousand."   query 33's page: its plan from the scan
//                                                                 up; the scan's "number of files read: 8,000"
//   "In the same step, the number of partitions read is two thousand: those are the folders."   "number of partitions read:
//                                                                 2,000", lit in the folders' steel
//   "Open the two writes of the totals side by side."             queries 34 and 35 side by side, each from its exchange up;
//                                                                 the two write cells light in the notebook
//   "With adaptive query execution off, the exchange made two hundred partitions, and two hundred files were written."
//                                                                 34: the Exchange, "number of partitions: 200"; the write,
//                                                                 "number of written files: 200"
//   "With it on, the same exchange is followed by a step called AQE shuffle read. AQE is short for adaptive query execution.
//    Two hundred partitions went in, one came out, and one file was written."   35: the Exchange, then AQEShuffleRead in
//                                                                 magenta; 200 in, "number of partitions: 1" out (one
//                                                                 coalesced), "number of written files: 1"
// Behind the UI, while it hides the model, Merge's plan, aim, pill and file leave, so Rule starts on a clear table.

export type ProofTimes = Record<'start' | 'see' | 'jobsTab' | 'reading' | 'ownJob' | 'listing' | 'paths' | 'withTasks' | 'tasksW' | 'count' | 'fifty'
  | 'sqlTab' | 'scan' | 'files' | 'eight' | 'sameStep' | 'partitionsW' | 'twoK' | 'folders' | 'open' | 'side' | 'off' | 'exchange1' | 'files200'
  | 'filesW' | 'on' | 'sameExchange' | 'aqeRead' | 'short' | 'wentIn' | 'cameOut' | 'oneFile' | 'end', number>;
export function proofTimes(words: Word[], start: number, end: number): ProofTimes {
  const c = (phrase: string, which = 0) => cueTime(words, phrase, start, which);
  return {start, see: c('You can see all of this'), jobsTab: c('In the Jobs tab', 2), reading: c('reading the store folders'), ownJob: c('is a job of its own', 5),
    listing: c('listing two thousand paths'), paths: c('listing two thousand paths', 3), withTasks: c('with two thousand tasks'), tasksW: c('with two thousand tasks', 3),
    count: c('And the count ran'), fifty: c('two hundred and fifty', 3), sqlTab: c('In the SQL tab', 2), scan: c("the count's scan says", 2),
    files: c('how many files it read', 2), eight: c('it read eight thousand', 2), sameStep: c('In the same step'), partitionsW: c('the number of partitions read', 3),
    twoK: c('read is two thousand', 2), folders: c('those are the folders', 3), open: c('Open the two writes'), side: c('side by side'),
    off: c('With adaptive query execution off'), exchange1: c('the exchange made two hundred', 1), files200: c('and two hundred files were written', 1),
    filesW: c('and two hundred files were written', 3), on: c('With it on the same'), sameExchange: c('the same exchange is followed', 2),
    aqeRead: c('a step called AQE shuffle read', 3), short: c('AQE is short for'), wentIn: c('Two hundred partitions went in'), cameOut: c('one came out'),
    oneFile: c('and one file was written', 2), end};
}

const span = (t: number, a: number, b: number, len = 0.35) => ease(a, a + len, t) * (1 - ease(b, b + len, t));
const flash = (t: number, a: number, up = 0.12, hold = 0.5, down = 0.6) => ease(a, a + up, t) * (1 - ease(a + up + hold, a + up + hold + down, t));
const CYAN_UI = '#7fe3ff', FOLDER = '#dfeaf0';

// ---- the run's pages, as the UI prints them
type Job = {id: number; description: string; uiDescription: string | null; tasks: number; tasksSkipped: number};
type Node = {id: number; name: string; metrics: Record<string, string>; desc: string};
type Query = {id: number; description: string; duration: string; jobs: number[]; nodes: Node[]; edges: [number, number][]};
const COPY = UI.byStoreCount as unknown as {jobs: Job[]; sql: Query[]};
/** Reading and counting the copy: its four jobs, newest first, as the Jobs tab lists them. */
const JOBS = [...COPY.jobs].sort((a, b) => b.id - a.id);
/** A job's description as the list shows it: the description the job was given, its first line only; else its call site. */
const described = (j: Job) => (j.uiDescription ? j.uiDescription.split('<br/>')[0] : j.description);
const progress = (n: number, skipped: number) => `${n}/${n}${skipped ? ` (${skipped} skipped)` : ''}`;
const LISTING = JOBS.find((j) => j.uiDescription?.startsWith('Listing'))!, COUNTING = JOBS.find((j) => j.tasks === (UI.byStoreFiles.rule.pieces as number))!;
const Q33 = COPY.sql[0];
const Q_OFF = (UI.totalsAqeOff as unknown as {sql: Query[]}).sql[0], Q_ON = (UI.totalsAqeOn as unknown as {sql: Query[]}).sql[0];
/** A plan as the UI draws it, from `from` (a node's name) to `to`, inclusive: the close-up leaves the rest of the chain out. */
function window(q: Query, from: string, to: string): {nodes: Node[]; edges: (string | null)[]} {
  const chain = planChain(q as never) as {nodes: Node[]; edges: (string | null)[]};
  const a = chain.nodes.findIndex((n) => n.name.startsWith(from)), b = chain.nodes.findIndex((n, i) => i >= a && n.name.startsWith(to));
  return {nodes: chain.nodes.slice(a, b + 1), edges: chain.edges.slice(a, b)};
}
/** A plan as the UI draws it, from the scan up, without its root (AdaptiveSparkPlan, which only wraps it). */
function belowRoot(q: Query): {nodes: Node[]; edges: (string | null)[]} {
  const chain = planChain(q as never) as {nodes: Node[]; edges: (string | null)[]}, n = chain.nodes[chain.nodes.length - 1].name === 'AdaptiveSparkPlan' ? chain.nodes.length - 1 : chain.nodes.length;
  return {nodes: chain.nodes.slice(0, n), edges: chain.edges.slice(0, n - 1)};
}
const metric = (n: Node, key: string) => { const m = n.metrics[key]; if (m === undefined) throw new Error(`${n.name} has no "${key}"`); return `${key}: ${m}`; };

// ---- the pages, in turn
const pages = (T: ProofTimes) => ({jobs: [T.see + 0.4, T.sqlTab - 0.15], q33: [T.sqlTab + 0.05, T.open - 0.1], both: [T.open + 0.05, T.end + 30]});
function proofUi(t: number, T: ProofTimes): SparkUiView {
  const P = pages(T), on = (p: number[]) => ease(p[0], p[0] + 0.35, t) * (1 - ease(p[1], p[1] + 0.25, t));
  const tab = t < P.q33[0] ? 'Jobs' : 'SQL / DataFrame';
  const tabLit = Math.max(flash(t, T.jobsTab - 0.1, 0.12, 0.7, 0.6), flash(t, T.sqlTab - 0.1, 0.12, 0.7, 0.6));
  let list: SparkUiView['list'], queries: SparkUiView['queries'];
  if (t < P.q33[0] + 0.3) {                                         // the Jobs tab: the copy's four jobs
    const job42 = span(t, T.reading - 0.15, T.count - 0.3, 0.3), job44 = span(t, T.count - 0.1, P.jobs[1] + 0.3, 0.3);
    list = {show: on(P.jobs), title: 'Spark Jobs', heading: '', cols: ['Job Id', 'Description', 'Tasks (for all stages): Succeeded/Total'], widths: [110, 490, 430], wrap: true,
      rows: JOBS.map((j) => ({cells: [String(j.id), described(j), progress(j.tasks, j.tasksSkipped)], tint: CYAN_UI, link: [0],
        lit: j.id === LISTING.id ? job42 : j.id === COUNTING.id ? job44 : 0,
        marks: j.id === LISTING.id ? [{col: 1, text: '2000 paths', tint: '#ffffff', on: span(t, T.listing - 0.1, T.count - 0.3, 0.3)},
          {col: 2, text: progress(j.tasks, j.tasksSkipped), tint: '#ffffff', on: span(t, T.tasksW - 0.15, T.count - 0.3, 0.3)}]
          : j.id === COUNTING.id ? [{col: 2, text: progress(j.tasks, j.tasksSkipped), tint: '#ffffff', on: span(t, T.fifty - 0.4, P.jobs[1] + 0.3, 0.3)}] : []}))};
  }
  if (t >= P.q33[0] - 0.1 && t < P.both[0] + 0.3) {               // query 33: the copy's count, from its scan up (its root left out)
    const chain = belowRoot(Q33), scan = chain.nodes[0], filesLine = ease(T.files - 0.1, T.files + 0.3, t), partsLine = ease(T.sameStep - 0.05, T.sameStep + 0.35, t);
    const q: SparkUiQuery = {title: `Details for Query ${Q33.id}`, show: on(P.q33),
      head: [{label: 'Duration', value: Q33.duration}, {label: 'Succeeded Jobs', value: Q33.jobs.join(', ')}],
      nodes: chain.nodes.map((n, i) => ({name: n.name, lit: i === 0 ? span(t, T.scan - 0.15, P.q33[1], 0.3) : 0, tint: CYAN_UI,
        ...(i === 0 ? {lines: [
          {text: metric(scan, 'number of files read'), show: filesLine, lit: span(t, T.eight - 0.15, T.sameStep - 0.1, 0.3), tint: CYAN_UI},
          {text: metric(scan, 'number of partitions read'), show: partsLine, lit: Math.max(span(t, T.twoK - 0.15, P.q33[1], 0.3), flash(t, T.folders - 0.05, 0.15, 0.8, 0.6)),
            tint: FOLDER},
        ] as SparkUiLine[]} : {})})), edges: chain.edges};
    queries = {show: 1, widths: [PANEL_W - 40], items: [q]};
  }
  if (t >= P.both[0] - 0.1) {                                       // queries 34 and 35 side by side, each from its exchange up
    const off = window(Q_OFF, 'Exchange', 'Execute'), on2 = window(Q_ON, 'Exchange', 'Execute');
    const page = (q: Query, w: {nodes: Node[]; edges: (string | null)[]}, aqe: boolean): SparkUiQuery => {
      const ex = aqe ? Math.max(span(t, T.sameExchange - 0.15, T.aqeRead - 0.2, 0.3), span(t, T.wentIn - 0.15, T.cameOut - 0.2, 0.3))
        : span(t, T.exchange1 - 0.15, T.files200 - 0.2, 0.3);
      const read = aqe ? Math.max(span(t, T.aqeRead - 0.15, T.short + 1.5, 0.3), span(t, T.cameOut - 0.15, T.oneFile - 0.2, 0.3)) : 0;
      const wrote = aqe ? span(t, T.oneFile - 0.15, T.end + 30, 0.3) : span(t, T.files200 - 0.1, T.on - 0.3, 0.3);
      return {title: `Details for Query ${q.id}`, show: on(P.both) * ease(P.both[0] + (aqe ? 0.25 : 0), P.both[0] + (aqe ? 0.65 : 0.4), t), compact: true,
        head: [{label: 'Duration', value: q.duration}, {label: 'Succeeded Jobs', value: q.jobs.join(', ')}],
        nodes: w.nodes.map((n) => {
          if (n.name === 'Exchange') return {name: n.name, lit: ex, tint: AMBER, lines: [{text: metric(n, 'number of partitions'), lit: ex, tint: AMBER}] as SparkUiLine[]};
          if (n.name === 'AQEShuffleRead') return {name: n.name, lit: read, tint: MAGENTA, lines: [
            {text: metric(n, 'number of partitions'), lit: span(t, T.cameOut - 0.15, T.oneFile - 0.2, 0.3), tint: MAGENTA},
            {text: metric(n, 'number of coalesced partitions'), lit: 0.6 * span(t, T.cameOut + 0.2, T.oneFile - 0.2, 0.3), tint: MAGENTA},
            {text: metric(n, 'partition data size'), tint: MAGENTA}] as SparkUiLine[]};
          if (n.name.startsWith('Execute')) return {name: n.name, lit: wrote, tint: MONEY, lines: [{text: metric(n, 'number of written files'), lit: wrote, tint: MONEY}] as SparkUiLine[]};
          return {name: n.name};
        }), edges: w.edges};
    };
    queries = {show: 1, widths: [(PANEL_W - 60) / 2, (PANEL_W - 60) / 2], items: [page(Q_OFF, off, false), page(Q_ON, on2, true)]};
  }
  return {tabs: UI_TABS, tab, tabOn: 1, tabLit, width: PANEL_W, height: PANEL_H, ...(list ? {list} : {}), ...(queries ? {queries} : {})};
}
/** The UI as a text pinned to the screen beside the notebook (Rule closes it). */
export function proofUiText(t: number, S: Spark03Times): TextView {
  const T = S.proof;
  return {key: 'ui', at: [0, 0, 0], screen: PANEL, style: 'sparkui', text: '', ui: proofUi(t, T), opacity: ease(T.see - 0.05, T.see + 0.5, t)};
}

// ---- the camera holds Merge's view (the model behind the UI)
export const proofCamera = (t: number, S: Spark03Times): CamPose => boomCamera([{t: S.proof.start, ...MERGE_VIEW}, viewAt(S.proof.start, S.proof.end, MERGE_VIEW)], t);

/** Merge's last picture, where Proof starts (computed once for a table of times). */
let memo: {S: Spark03Times; state: ModelState} | null = null;
const mergeEnd = (S: Spark03Times) => (memo && memo.S === S ? memo.state : (memo = {S, state: mergeState(S.merge.end, S)}).state);

export function proofState(t: number, S: Spark03Times): ModelState {
  const T = S.proof, before = mergeEnd(S), base = before.spark![0];
  const dim = 0.86 * ease(T.see - 0.05, T.see + 0.6, t), away = 1 - dim;
  // behind the UI, once it hides the model: Merge's plan, aim, pill and file leave
  const clear = ease(T.jobsTab, T.jobsTab + 1.0, t);
  const kept = 1 - clear;
  const lines = kept > 0.004 ? base.pane!.lines.map((x) => (kept < 0.999 ? {...x, opacity: (x.opacity ?? 1) * kept} : x)) : [];
  const nodes = kept > 0.004 ? base.pane!.nodes.map((n) => ({...n, show: n.show * kept})) : [];
  const cleared: SparkState = {
    ...base,
    pane: {...base.pane!, lines, nodes, ...(dim > 0.001 ? {show: (base.pane!.show ?? 1) * (1 - dim)} : {})},     // the pane dims too: it would show above the UI
    sheets: kept > 0.004 ? (base.sheets ?? []).map((x) => ({...x, show: x.show * kept})) : [],
    ...(dim > 0.001 ? {dim} : {}),
  };
  // the notebook: Merge's cells; the two writes light when their pages open
  const nb = before.texts.find((x) => x.key === 'notebook')!;
  const writes = span(t, T.open - 0.1, T.end + 2, 0.35), was = 1 - ease(T.see - 0.05, T.see + 0.5, t);
  const cells: NotebookCell[] = nb.cells!.map((c, k, all) => {
    const isWrite = k >= all.length - 2, o: NotebookCell = {...c};
    if (c.outLit !== undefined || isWrite) { const v = (c.outLit ?? 0) * was + (isWrite ? writes : 0); if (v > 0.004 || c.outLit !== undefined) o.outLit = Math.min(1, v); }
    if (c.focus !== undefined || isWrite) { const v = (c.focus ?? 0) * was + (isWrite ? 0.8 * writes : 0); if (v > 0.004 || c.focus !== undefined) o.focus = Math.min(1, v); }
    return o;
  });
  const texts: TextView[] = [
    {...nb, cells},
    ...before.texts.filter((x) => x.key !== 'notebook').map((x) => {
      const mergeOwn = x.key.startsWith('merge') || x.key.startsWith('aim') || x.key === 'aqePill';
      return {...x, opacity: x.opacity * away * (mergeOwn ? kept : 1)};
    }),
    proofUiText(t, S),
  ];
  return {...sparkModel(cleared, texts.filter((x) => x.opacity > 0.004 || x.key === 'notebook')), beams: []};
}
