import {boomCamera, cueTime, ease, lerp, mixHex, type CamPose, type Word} from '../../story/kit';
import {type ModelState, type NotebookCell, type SparkUiDetails, type SparkUiLine, type SparkUiNode, type SparkUiQuery, type SparkUiView,
  type TextView} from '../../story/model';
import {AMBER, MAGENTA, PAPER, VIOLET, type SparkState, type View} from '../../story/spark/model';
import {PANEL, PANEL_H, PANEL_W} from '../spark01/proof';
import {UI_TABS} from '../spark01/stage';
import {CELL, FROM_DB, FROM_FILE, MORE_CELLS as MORE, ranCell} from './run';
import {COST_VIEW, notebookText, sparkModel, viewAt} from './stage';
import {keptState} from './kept';
import {span} from './parts';
import type {Spark05Times} from './times';
import UI from '../../../public/spark05/ui.json';

// Scene 8, Proof: the Spark UI, close up, beside the notebook, over the dimmed model (as Episodes 1 to 4). It starts on Kept's last
// picture; under the UI the table is put back as Rule wants it (the card plain again, the trays empty, the totals gone). Every word
// and figure on the pages is the run's own (public/spark05/ui.json: the drawn joins' REST records and the saved pages' text); the
// close-up leaves nodes, lines and rows out, and never rewords one. No time is shown (decision 2): the pages' Duration is left out.
//   "You can see all of this in the Spark UI."     the table dims; the notebook keeps both joins' cells; the UI opens on its SQL
//                                                   tab: "Details for Query 29" (the join from the file), its Succeeded Jobs, and
//                                                   its graph from the join's two inputs down to its exchange, as the UI draws it;
//                                                   the file's collect cell lights
//   "In the SQL tab, the join from the file broadcasts two thousand rows, and its only shuffle writes twenty records."   on
//                                                   "broadcasts two thousand rows" BroadcastExchange lights, "number of output rows:
//                                                   2,000"; on "twenty records" the Exchange lights, "shuffle records written: 20"
//   "The join from the database has two plans in its details."   "Details for Query 30" (the join from the database), its
//                                                   Succeeded Jobs; the database's collect cell lights; on "two plans in its
//                                                   details" its Plan Details open, widening over the notebook: the plan's text,
//                                                   with gaps where lines are left out; "== Final Plan ==" and "== Initial Plan =="
//                                                   light
//   "The initial plan is a sort-merge join."        SortMergeJoin and its two Sorts light (violet: only planned)
//   "The final plan is a broadcast hash join, over four hundred thousand rows already written."   BroadcastHashJoin lights
//                                                   (magenta: adaptive query execution's); the receipts' stage lights, and on
//                                                   "already written" its "rowCount=4.00E+5", amber
//   "And beside the directory's stage is the size Spark learned as it ran: seventy-eight kilobytes."   the directory's stage
//                                                   lights, and "78.1 KiB" on "seventy-eight kilobytes"
//   "In the Jobs tab, the join from the file ran as three jobs, and the join from the database as five."   the page narrows back:
//                                                   the Jobs tab, "Completed Jobs (259)", jobs 117 down to 110 (the rows above left
//                                                   out); 110 to 112 light on "three jobs" with the file's collect cell, 113 to 117
//                                                   on "as five" with the database's

export type ProofTimes = Record<'start' | 'see' | 'ui' | 'sqlTab' | 'fromFile' | 'broadcasts' | 'twoThousand' | 'onlyShuffle' | 'twenty' | 'records'
  | 'database' | 'twoPlans' | 'details' | 'initial' | 'sortMerge' | 'final' | 'bhj' | 'over' | 'fourHundred' | 'already' | 'written' | 'beside'
  | 'stage' | 'learned' | 'kilobytes78' | 'jobsTab' | 'threeJobs' | 'dbFive' | 'five' | 'end', number>;
export function proofTimes(words: Word[], start: number, end: number): ProofTimes {
  const c = (phrase: string, which = 0) => cueTime(words, phrase, start, which);
  return {start, see: c('You can see all of this'), ui: c('in the Spark UI', 2), sqlTab: c('In the SQL tab'), fromFile: c('the join from the file broadcasts', 3),
    broadcasts: c('the file broadcasts two thousand', 2), twoThousand: c('broadcasts two thousand rows', 1), onlyShuffle: c('its only shuffle writes', 1),
    twenty: c('writes twenty records', 1), records: c('twenty records', 1), database: c('The join from the database has two plans'),
    twoPlans: c('has two plans in its details', 1), details: c('in its details', 2), initial: c('The initial plan is a sort-merge join'),
    sortMerge: c('is a sort-merge join', 2), final: c('The final plan is a broadcast hash join'), bhj: c('a broadcast hash join over', 1),
    over: c('join over four hundred thousand', 1), fourHundred: c('over four hundred thousand rows', 1), already: c('rows already written', 1),
    written: c('already written', 1), beside: c("And beside the directory's stage"), stage: c("the directory's stage is", 2),
    learned: c('the size Spark learned as it ran', 3), kilobytes78: c('seventy-eight kilobytes'), jobsTab: c('In the Jobs tab'),
    threeJobs: c('ran as three jobs', 2), dbFive: c('the join from the database as five', 3), five: c('database as five', 2), end};
}

// ---- the camera holds Cost's view (the model behind the UI)
export function proofCamera(t: number, S: Spark05Times): CamPose {
  const T = S.proof, v = (time: number, view: View) => viewAt(T.start, time, view);
  return boomCamera([v(T.start, COST_VIEW), v(T.end, COST_VIEW)], t);
}

// ---- Kept's last picture, computed once for a table of times
let memo: {S: Spark05Times; state: ModelState} | null = null;
export const keptEnd = (S: Spark05Times) => (memo && memo.S === S ? memo.state : (memo = {S, state: keptState(S.kept.end, S)}).state);

// ---- the run's pages, as the UI prints them
type Node = {id: number; name: string; metrics: Record<string, string>};
type Query = {id: number; description: string; jobs: number[]; nodes: Node[]; edges: [number, number][]; plan: string};
type Job = {id: number; description: string; uiDescription: string | null; stages: number; stagesSkipped: number; tasks: number; tasksSkipped: number};
/** The join's query of a drawn run: the one whose plan holds a BroadcastHashJoin (the collect's; the read cells' queries hold none). */
const joinQuery = (run: unknown): Query => {
  const q = (run as {sql: Query[]}).sql.find((x) => x.nodes.some((n) => n.name === 'BroadcastHashJoin'));
  if (!q) throw new Error('Episode 5, Proof: a drawn join has no query with a BroadcastHashJoin');
  return q;
};
const Q_FILE = joinQuery(FROM_FILE), Q_DB = joinQuery(FROM_DB);
const byName = (q: Query, name: string) => q.nodes.find((n) => n.name === name)!;
const rows = (n: Node) => n.metrics['number of output rows'] ?? null;
const metric = (n: Node, key: string) => { const m = n.metrics[key]; if (m === undefined) throw new Error(`${n.name} has no "${key}"`); return `${key}: ${m}`; };
/** Query 29's graph as the UI draws it, from the join's two inputs down to its exchange: the streamed side (the receipts') on the
 *  left, the copied side (BroadcastExchange) on the right, each edge labelled with the rows that passed along it. */
const GRAPH = (() => {
  const q = Q_FILE, join = byName(q, 'BroadcastHashJoin'), next = new Map(q.edges.map(([a, b]) => [a, b]));
  const inputs = q.edges.filter(([, b]) => b === join.id).map(([a]) => q.nodes.find((n) => n.id === a)!);
  const copied = inputs.find((n) => n.name === 'BroadcastExchange'), streamed = inputs.find((n) => n.name !== 'BroadcastExchange');
  if (inputs.length !== 2 || !copied || !streamed) throw new Error('Episode 5, Proof: query 29\'s join does not have a BroadcastExchange and one other input');
  const chain: Node[] = [streamed, join];
  for (let at = join.id; next.has(at) && chain[chain.length - 1].name !== 'Exchange';) { at = next.get(at)!; chain.push(q.nodes.find((n) => n.id === at)!); }
  const exchanges = q.nodes.filter((n) => n.name === 'Exchange');
  if (chain[chain.length - 1].name !== 'Exchange' || exchanges.length !== 1) throw new Error('Episode 5, Proof: query 29 does not have one shuffle, below its join');
  if (rows(copied) !== '2,000' || exchanges[0].metrics['shuffle records written'] !== '20') throw new Error('Episode 5, Proof: query 29 does not broadcast 2,000 rows and shuffle 20');
  return {chain, copied, exchange: exchanges[0]};
})();
/** Query 30's Plan Details: the lines of its plan's tree the close-up shows, by what they say; everything else is a gap. */
const PLAN = Q_DB.plan.split('\n');
const TREE_END = PLAN.findIndex((l, i) => i > 2 && l.trim() === '');
const lineWith = (s: string, from = 0) => { const i = PLAN.findIndex((l, k) => k >= from && k < TREE_END && l.includes(s)); if (i < 0) throw new Error(`Episode 5, Proof: query 30's plan has no "${s}"`); return i; };
const L_FINAL = lineWith('== Final Plan =='), L_INITIAL = lineWith('== Initial Plan =='), L_BHJ = lineWith('BroadcastHashJoin Inner BuildRight');
const L_RECEIPTS = lineWith('rowCount=4.00E+5'), L_COPY = lineWith('BroadcastExchange ('), L_DIR = lineWith('KiB, rowCount=2.00E+3)');
const L_SMJ = lineWith('SortMergeJoin Inner'), L_SORT1 = lineWith('Sort (', L_SMJ + 1), L_SORT2 = lineWith('Sort (', L_SORT1 + 1);
const DIR_KIB = /sizeInBytes=([\d.]+ KiB)/.exec(PLAN[L_DIR])![1];
{
  const bq = lineWith('BroadcastQueryStage');
  if (L_SMJ < L_INITIAL || L_BHJ > L_INITIAL || L_RECEIPTS !== L_BHJ + 2 || DIR_KIB !== '78.1 KiB' || bq > L_COPY || bq < L_RECEIPTS)
    throw new Error('Episode 5, Proof: query 30\'s plan is not laid out as the close-up shows it');
}
/** The lines shown: the head of the plan, the final plan's join and the receipts' stage, the directory's branch from its copy to its
 *  stage (the BroadcastQueryStage line above it, with its 8.1 MiB of reserved memory, falls in a gap), the initial plan's join and
 *  its two sorts. */
const SHOWN = [0, 1, L_FINAL, L_BHJ, L_BHJ + 1, L_RECEIPTS, L_COPY, L_COPY + 1, L_DIR, L_INITIAL, L_SMJ, L_SORT1, L_SORT2].sort((a, b) => a - b);
/** The Jobs tab: the two joins' collects, newest first. The tab lists every job of the application (the heading counts them as the
 *  saved page did); the rows above these are left out. */
const JOBS_HEADING = (UI.uiText as unknown as {jobsTab: {completedJobsHeading: string}}).jobsTab.completedJobsHeading;
const collects = (run: unknown) => (run as {jobs: Job[]}).jobs.filter((j) => j.description.startsWith('collect'));
const FILE_JOBS = collects(FROM_FILE), DB_JOBS = collects(FROM_DB), JOBS = [...FILE_JOBS, ...DB_JOBS].sort((a, b) => b.id - a.id);
if (FILE_JOBS.length !== 3 || DB_JOBS.length !== 5 || JOBS.some((j, k) => k > 0 && JOBS[k - 1].id - j.id !== 1) || Q_FILE.jobs.length !== 3 || Q_DB.jobs.length !== 5)
  throw new Error('Episode 5, Proof: the joins did not run as three jobs and five');
const progress = (n: number, skipped: number) => `${n}/${n}${skipped ? ` (${skipped} skipped)` : ''}`;
const CYAN_UI = '#7fe3ff', WHITE = '#ffffff';

// ---- the pages, in turn; Query 30's Plan Details widen the panel over the notebook
const pages = (T: ProofTimes) => ({q29: [T.see + 0.4, T.database - 0.15], q30: [T.database - 0.05, T.jobsTab - 0.15], jobs: [T.jobsTab + 0.05, T.end + 30]});
export const WIDE = {x: 40, w: 1856};
/** How far the panel has widened over the notebook (Query 30's Plan Details), 0..1. */
const wideOf = (t: number, T: ProofTimes) => ease(T.twoPlans - 0.25, T.twoPlans + 0.45, t) * (1 - ease(T.jobsTab - 0.3, T.jobsTab + 0.3, t));

function proofUi(t: number, T: ProofTimes): SparkUiView {
  const P = pages(T), on = (p: number[]) => ease(p[0], p[0] + 0.35, t) * (1 - ease(p[1], p[1] + 0.25, t));
  const tab = t < P.jobs[0] ? 'SQL / DataFrame' : 'Jobs';
  const tabLit = Math.max(span(t, T.sqlTab - 0.1, T.sqlTab + 0.8, 0.15, 0.5), span(t, T.jobsTab - 0.1, T.jobsTab + 0.8, 0.15, 0.5));
  const w = wideOf(t, T), view: SparkUiView = {tabs: UI_TABS, tab, tabOn: 1, tabLit, width: Math.round(lerp(PANEL_W, WIDE.w, w)), height: PANEL_H};

  if (t < P.q30[0] + 0.3) {                                          // Query 29: the join from the file, its graph
    const copyLit = span(t, T.broadcasts - 0.15, T.database - 0.4, 0.3, 0.4), shuffleLit = span(t, T.twenty - 0.15, T.database - 0.4, 0.3, 0.4);
    const node = (n: Node): SparkUiNode => (n === GRAPH.exchange ? {name: n.name, lit: shuffleLit, tint: AMBER, lines: [
      {text: metric(n, 'shuffle records written'), show: ease(T.twenty - 0.25, T.twenty + 0.15, t), lit: shuffleLit, tint: AMBER}]} : {name: n.name});
    const q: SparkUiQuery = {title: `Details for Query ${Q_FILE.id}`, show: on(P.q29),
      head: [{label: 'Succeeded Jobs', value: Q_FILE.jobs.join(', ')}],
      nodes: GRAPH.chain.map(node), edges: GRAPH.chain.slice(0, -1).map(rows),
      branch: {at: 1, nodes: [{name: GRAPH.copied.name, lit: copyLit, tint: CYAN_UI, lines: [
        {text: metric(GRAPH.copied, 'number of output rows'), show: ease(T.twoThousand - 0.25, T.twoThousand + 0.15, t), lit: copyLit, tint: CYAN_UI}]}],
      edges: [rows(GRAPH.copied)], edgeLit: [copyLit]},
      edgeLit: GRAPH.chain.slice(0, -1).map((n) => (n === GRAPH.chain[GRAPH.chain.length - 2] ? shuffleLit * 0.6 : 0))};
    view.queries = {show: 1, widths: [PANEL_W - 40], items: [q]};
  }
  if (t >= P.q30[0] - 0.1 && t < P.jobs[0] + 0.3) {                  // Query 30: the join from the database, its Plan Details
    const lineOn = (k: number) => ease(T.twoPlans + 0.1 + 0.03 * k, T.twoPlans + 0.45 + 0.03 * k, t);
    const plans = span(t, T.details - 0.15, T.initial - 0.2, 0.25, 0.5);
    const smj = span(t, T.sortMerge - 0.15, T.final - 0.25, 0.25, 0.5), sorts = span(t, T.sortMerge + 0.2, T.final - 0.25, 0.25, 0.5);
    const bhj = span(t, T.bhj - 0.15, T.beside - 0.3, 0.25, 0.5), receipts = span(t, T.fourHundred - 0.15, T.beside - 0.3, 0.25, 0.5);
    const already = span(t, T.already - 0.1, T.beside - 0.3, 0.2, 0.5), dir = span(t, T.beside - 0.1, T.end + 30, 0.25, 0.5);
    const learned = span(t, T.kilobytes78 - 0.1, T.end + 30, 0.2, 0.5);
    const look = (i: number): SparkUiLine => {
      const text = PLAN[i];
      if (i === L_FINAL) return {text, lit: plans, tint: MAGENTA, marks: [{text: '== Final Plan ==', tint: MAGENTA, on: plans}]};
      if (i === L_INITIAL) return {text, lit: plans, tint: VIOLET, marks: [{text: '== Initial Plan ==', tint: VIOLET, on: plans}]};
      if (i === L_SMJ) return {text, lit: smj, tint: VIOLET};
      if (i === L_SORT1 || i === L_SORT2) return {text, lit: sorts, tint: VIOLET};
      if (i === L_BHJ) return {text, lit: bhj, tint: MAGENTA};
      if (i === L_RECEIPTS) return {text, lit: receipts, tint: AMBER, marks: [{text: 'rowCount=4.00E+5', tint: AMBER, on: already}]};
      if (i === L_DIR) return {text, lit: dir, tint: CYAN_UI, marks: [{text: DIR_KIB, tint: WHITE, on: learned}]};
      return {text};
    };
    const lines: SparkUiDetails['lines'] = [];
    SHOWN.forEach((i, k) => {
      if (k > 0 && i > SHOWN[k - 1] + 1) lines.push({gap: true, show: lineOn(k)});
      lines.push({...look(i), show: lineOn(k)});
    });
    if (SHOWN[SHOWN.length - 1] < TREE_END - 1) lines.push({gap: true, show: lineOn(SHOWN.length)});
    view.details = {show: on(P.q30), title: `Details for Query ${Q_DB.id}`, head: [{label: 'Succeeded Jobs', value: Q_DB.jobs.join(', ')}], heading: 'Plan Details',
      lines};
  }
  if (t >= P.jobs[0] - 0.1) {                                        // the Jobs tab: the two joins' collects
    const three = span(t, T.threeJobs - 0.1, T.end + 30, 0.3, 0.4), five = span(t, T.five - 0.1, T.end + 30, 0.3, 0.4);
    view.list = {show: on(P.jobs), title: 'Spark Jobs', heading: JOBS_HEADING, cols: ['Job Id', 'Description', 'Tasks (for all stages): Succeeded/Total'],
      widths: [110, 400, 520],
      rows: JOBS.map((j, k) => ({cells: [String(j.id), j.description, progress(j.tasks, j.tasksSkipped)], link: [1], tint: CYAN_UI,
        lit: FILE_JOBS.includes(j) ? three * (1 - 0.4 * five) : five, ...(k === 0 ? {gap: true} : {})}))};
  }
  return view;
}
/** The UI as a text pinned to the screen beside the notebook (it widens over the notebook for Query 30's Plan Details). */
export function proofUiText(t: number, S: Spark05Times): TextView {
  const T = S.proof, w = wideOf(t, T);
  return {key: 'ui', at: [0, 0, 0], screen: [Math.round(lerp(PANEL[0], WIDE.x, w)), PANEL[1]], style: 'sparkui', text: '', ui: proofUi(t, T),
    opacity: ease(T.see - 0.05, T.see + 0.5, t)};
}

/** How much the table dims under the UI (as Episodes 1 to 4). */
export const PROOF_DIM = 0.86;

export function proofState(t: number, S: Spark05Times): ModelState {
  const T = S.proof, before = keptEnd(S), base = before.spark![0];
  const dim = PROOF_DIM * ease(T.see - 0.05, T.see + 0.6, t), away = 1 - dim;
  // under the UI, the table is put back for Rule: the card plain, Kept's files and totals gone
  const tidy = ease(T.see + 0.7, T.see + 1.5, t);
  const sheets = (base.sheets ?? []).flatMap((s) => {
    if (s.key === 'card') {
      if (tidy < 0.0005) return [s];
      const {tint: _tint, glow: _glow, ...plain} = s;
      void _tint; void _glow;
      return [tidy > 0.999 ? plain : {...s, tint: mixHex(s.tint ?? PAPER, PAPER, tidy)}];
    }
    if (s.key === 'dirFile') return [s];
    return tidy < 0.999 ? [tidy > 0 ? {...s, show: s.show * (1 - tidy)} : s] : [];
  });
  const fields = tidy < 0.999 ? (base.fields ?? []).map((f) => (tidy > 0 ? {...f, items: f.items.map((it) => ({...it, gain: it.gain * (1 - tidy),
    ...(it.blocks ? {blocks: it.blocks.map((b) => ({...b, gain: b.gain * (1 - tidy)}))} : {})}))} : f)) : [];
  const spark: SparkState = {...base, sheets, ...(fields.length ? {fields} : {}),
    ...(dim > 0.001 ? {dim, pane: {...base.pane!, show: (base.pane!.show ?? 1) * (1 - dim)}} : {}),
    ...(base.paths ? {paths: base.paths.map((p) => (dim > 0.001 ? {...p, opacity: (p.opacity ?? 1) * away} : p))} : {})};
  if (!fields.length) delete spark.fields;

  // the notebook: Kept's last cells give way to both joins' (from the file, then from the database; the explains left out), each
  // collect lit with its pages
  const nb = notebookText(proofCells(t, T), 1);
  const texts: TextView[] = [
    nb,
    ...before.texts.filter((x) => x.key !== 'notebook').map((x) => ({...x, opacity: x.opacity * (x.key === 'totalsRows' ? 1 - tidy : 1) * (dim > 0.001 ? away : 1)})),
    proofUiText(t, S),
  ];
  return sparkModel(spark, texts.filter((x) => x.opacity > 0.004 || x.key === 'notebook'));
}

/** The notebook in Proof: both joins' cells, run, the file's then the database's, each collect lit with its pages. The directory's read
 *  from its file stays; the receipts' read and filter (both joins') and Kept's totals, join and collect close up, so that the six fit. */
export function proofCells(t: number, T: ProofTimes): NotebookCell[] {
  const leave = (c: NotebookCell, at: number): NotebookCell | null => {
    const fade = ease(at, at + 0.35, t), close = ease(at + 0.3, at + 0.75, t);
    return close > 0.999 ? null : fade > 0 ? {...c, show: c.show * (1 - fade), ...(close > 0 ? {grow: 1 - close} : {})} : c;
  };
  const come = (c: NotebookCell, at: number): NotebookCell | null => {
    const g = ease(at, at + 0.4, t);
    return g < 0.0005 ? null : {...c, show: g, ...(g < 0.999 ? {grow: g} : {})};
  };
  const P = pages(T), fileLit = Math.max(span(t, P.q29[0], P.q29[1], 0.3, 0.4), span(t, T.threeJobs - 0.1, T.end + 30, 0.3, 0.4));
  const dbLit = Math.max(span(t, P.q30[0], P.q30[1], 0.3, 0.4), span(t, T.five - 0.1, T.end + 30, 0.3, 0.4));
  const lit = (c: NotebookCell, x: number): NotebookCell => (x > 0.0005 ? {...c, focus: x} : c);
  const gone = T.start + 0.05, back = T.start + 0.85;
  const cells: (NotebookCell | null)[] = [leave(ranCell(CELL.receipts, 'plan'), gone), leave(ranCell(CELL.y2025, 'plan'), gone), ranCell(CELL.storesFile, 'plan')];
  const kept = keptEndCells();
  cells.push(...kept.map((c, k) => leave(k === kept.length - 1 ? {...c, focus: 0.5 * (1 - ease(T.start, T.start + 0.4, t))} : c, gone)));
  cells.push(come(ranCell(CELL.join, 'plan'), back), come(lit(ranCell(CELL.collect, 'work'), fileLit), back + 0.1), come(ranCell(CELL.storesDb, 'plan'), back + 0.2),
    come(ranCell(CELL.joinDb, 'plan'), back + 0.3), come(lit(ranCell(CELL.collectDb, 'work'), dbLit), back + 0.4));
  return cells.filter((c): c is NotebookCell => c !== null);
}
/** Kept's last three cells as they ended: the totals added up first, the left join to them, and its collect (run). */
function keptEndCells(): NotebookCell[] {
  return [ranCell(MORE.totals, 'plan'), ranCell(MORE.everyTotals, 'plan'), ranCell(MORE.everyTotalsCollect, 'work')];
}
