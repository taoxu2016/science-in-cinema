import type {ModelState, NotebookCell, TextView, V3} from '../../story/model';
import {PART, archive, machines, paneAt, planPane, slotAt, type DrawerFiles, type PaneLine, type PaneNode, type PartView, type SparkState, type View} from '../../story/spark/model';
import {EXEC, L, MAP_AT as EP2_MAP_AT, NEAR_VIEW, WIDE_VIEW, YEAR0, Y2025, countPlan, driverEndCells, driverTag, executorTags, notebookText,
  planLabels, secs, sparkModel, viewAt} from '../spark02/stage';
import {task} from '../spark02/stages';
import {yearLabels} from '../../story/spark/model';
import UI from '../../../public/spark03/ui.json';
import PIECES from '../../../public/spark03/pieces.json';

// Spark series, Episode 3 ("Why do partitions make or break Spark performance?"): the table, and the runs it shows.
// The table is Episode 2's exactly (spark02/stage.ts): Episode 1's archive and pane, two executors of two cores. The runs
// are this episode's demo (demos/spark/ep03_checks.py, saved in public/spark03/ui.json: a standalone cluster on one
// machine, as in Episode 2), and which file went into which piece for all ten years (demos/spark/ep03_pieces.py, saved
// in public/spark03/pieces.json). Re-run the demos and these figures change with them.
export {EXEC, L, NEAR_VIEW, WIDE_VIEW, YEAR0, Y2025, countPlan, driverTag, executorTags, notebookText, planLabels, secs, sparkModel, viewAt};

// ---- the runs
type Task = {task: number; index: number; executor: string; launch: string; ms: number; runMs: number; records: number};
type Job = {id: number; stageIds: number[]; tasks: number; stagesSkipped: number};
type Page = {jobs: Job[]; tasks: Record<string, Task[]>};
export const MiB = 1024 * 1024, OPEN_COST = 4 * MiB;
/** The settings the run read (Spark's defaults): the ceiling, and the opening cost. */
export const MAX_PARTITION_BYTES = 128 * MiB;

/** 2025's eight files in the drawer's order (by name: part-00000 at the front), each with its bytes and the piece the
 *  cluster's count read it in (ui.json count.pieces). */
export const FILES25 = (UI.count.pieces as {piece: number; file: string; bytes: number}[]).slice()
  .sort((a, b) => (a.file < b.file ? -1 : 1)).map((x) => ({file: x.file, bytes: x.bytes, piece: x.piece}));
/** The order the driver packs them in: largest first (Spark's getFilePartitions sorts them). RANK25[s] is file s's place. */
export const ORDER25 = FILES25.map((_, s) => s).sort((a, b) => FILES25[b].bytes - FILES25[a].bytes);
export const RANK25 = FILES25.map((_, s) => ORDER25.indexOf(s));
/** What the rule worked out for 2025 on four cores (ui.json rule2025): every file counted with its opening cost, shared
 *  among the cores; and the piece it aims for on 1, 2, 4, 8 and 16 cores (ui.json byCores, Spark's own pieces). */
export const RULE25 = UI.rule2025;
export const AIM = Object.fromEntries(UI.byCores.map((c) => [c.cores, c.split2025])) as Record<number, number>;
export const PIECES_BY_CORES = Object.fromEntries(UI.byCores.map((c) => [c.cores, c.pieces2025])) as Record<number, number>;

/** All ten years (pieces.json, Spark's own pieces on four cores): five pieces, each a list of files largest first. */
export type YearFile = {year: number; file: string; bytes: number};
export const ALL_PIECES: YearFile[][] = (PIECES.pieces as YearFile[][]);
export const ALL_AIM: number = PIECES.split;
/** Each drawer's files in the drawer's order (by name), for all ten years. */
export const YEAR_FILES: YearFile[][] = Array.from({length: 10}, (_, i) =>
  ALL_PIECES.flat().filter((f) => f.year === YEAR0 + i).sort((a, b) => (a.file < b.file ? -1 : 1)));

/** Where each task of a stage ran: [machine, core]. The run says which executor and when each task started; which of an
 *  executor's two cores is ours to choose (the UI does not say). Tasks that start together take the cores in index order;
 *  a task that starts later takes the core that freed first (the run's own executor times). */
function placed(tasks: Task[]): [number, number][] {
  const at = (x: Task) => Date.parse(x.launch.replace('GMT', 'Z'));
  const free = EXEC.map(() => [0, 0]);                         // when each core frees, in ms
  const out: [number, number][] = [];
  for (const x of tasks.slice().sort((a, b) => at(a) - at(b) || a.index - b.index)) {
    const m = EXEC.indexOf(x.executor), t0 = at(x);
    const c = [0, 1].filter((k) => free[m][k] <= t0).sort((a, b) => free[m][a] - free[m][b] || a - b)[0] ?? 0;
    free[m][c] = t0 + x.runMs + 1e-3;
    out[x.index] = [m, c];
  }
  return out;
}
const mapStage = (page: Page) => {
  const job = page.jobs.find((j) => j.stagesSkipped === 0 && j.tasks > 1)!;
  return page.tasks[String(job.stageIds[0])].slice().sort((a, b) => a.index - b.index);
};
/** The count of 2025 (Pieces replays it): its four tasks, where each ran, and when (ms after the first started). */
export const COUNT_TASKS = mapStage(UI.count as unknown as Page);
export const COUNT_AT = placed(COUNT_TASKS);
/** All ten years counted: five tasks on four cores; the fifth starts when a core of executor 0 frees. */
export const ALL_TASKS = mapStage(UI.allYearsCount as unknown as Page);
export const ALL_AT = placed(ALL_TASKS);
/** When each task started and stopped running, in ms after the stage's first task started (executor run times). */
export function runTimes(tasks: Task[]): {from: number; to: number}[] {
  const t0 = Math.min(...tasks.map((x) => Date.parse(x.launch.replace('GMT', 'Z'))));
  return tasks.map((x) => { const from = Date.parse(x.launch.replace('GMT', 'Z')) - t0; return {from, to: from + x.runMs}; });
}

// ---- the files in a drawer, and the contract with scene Guesses
/** An open drawer's files: n equal slabs (the kit's DrawerFiles), lit as given. */
export const drawerFiles = (n: number, lit: number | ((s: number) => number), show = 1): DrawerFiles =>
  ({n, show, lit: Array.from({length: n}, (_, s) => (typeof lit === 'function' ? lit(s) : lit))});
/** How dark an open drawer's columns go while its files are the story (the kit's `rest`). */
export const REST_FILES = 0.7;
/** How lit 2025's files are as Guesses leaves them. */
export const FILES_LIT = 0.55;
/** How dim the count's plan stands on the pane while the guesses and the packing have it. */
export const PLAN_DIM = 0.4;

/** Guesses' last picture; Pieces, built first as the style test, starts from it, and Guesses arrives at exactly this
 *  (bench/meet.mjs checks it): 2025's drawer open, its eight files lit, the other years dim; the four pieces lying in the
 *  slots, lit (Episode 2's last look); the pane holding the count's plan, dim; no guesses' outlines; the notebook of
 *  Episode 2's five cells, the count's lit; no question; the camera at Episode 2's NEAR_VIEW. */
export function guessesEndSpark(): SparkState {
  const plan = countPlan({ex: 1});
  return {
    machines: machines(L), parts: piecesInSlots(1),
    archive: archive(L, {pull: (i) => (i === Y2025 ? L.drawer.pull : 0), dim: (i) => (i === Y2025 ? 0 : 0.55), rest: (i) => (i === Y2025 ? REST_FILES : 0),
      files: (i) => (i === Y2025 ? drawerFiles(8, FILES_LIT) : undefined)}),
    pane: planPane(L, 0.34, plan.lines.map((x) => ({...x, opacity: (x.opacity ?? 1) * PLAN_DIM})), plan.nodes.map((n) => ({...n, show: n.show * PLAN_DIM}))),
  };
}
/** The four pieces lying in the slots as Episode 2 left them (its run's placement), lit; on: 0..1. */
export const piecesInSlots = (on: number): PartView[] =>
  on < 0.004 ? [] : EP2_MAP_AT.map((mc, k) => task(`slotPiece${k}`, slotAt(L, mc[0], mc[1]), {...PART.working, fill: on, glow: 0.35 * on, plan: 0}));
export const guessesEndCells = (): NotebookCell[] => driverEndCells().map((c, k) => (k === 3 ? {...c, focus: 1} : c));
export const guessesEndTexts = (): TextView[] => [
  notebookText(guessesEndCells(), 1),
  ...yearLabels(L, YEAR0, {pull: (i) => (i === Y2025 ? L.drawer.pull : 0), opacity: (i) => (i === Y2025 ? 1 : 1 - 0.6 * 0.55)}),
  ...planLabels({ex: 1, opacity: PLAN_DIM}), driverTag(1), ...executorTags(1),
];
export const GUESSES_END_VIEW: View = NEAR_VIEW;
export const guessesEndState = (): ModelState => sparkModel(guessesEndSpark(), guessesEndTexts());

// ---- words on the model
/** A word or figure on the pane: in the plan labels' style (DM Sans 34 px), lifted off the glass. */
export const paneWord = (key: string, u: number, v: number, text: string, opacity: number, o: Partial<TextView> = {}): TextView =>
  ({key, at: paneAt(L, u, v, 0.03), style: 'count', align: 'right', text, tint: '#d7e3ea', opacity, ...o});
export type {PaneLine, PaneNode, V3};
