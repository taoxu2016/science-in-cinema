import type {Word} from '../../story/kit';
import type {ModelState, NotebookCell, TextView, V3} from '../../story/model';
import {PART, archive, machines, paneAt, planPane, slotAt, type DrawerFiles, type PaneLine, type PaneNode, type PartView, type SparkState, type View} from '../../story/spark/model';
import {EXEC, L, MAP_AT as EP2_MAP_AT, NEAR_VIEW, WIDE_VIEW, YEAR0, Y2025, countPlan, driverEndCells, driverTag, executorTags, notebookText,
  planLabels, secs, sparkModel, viewAt} from '../spark02/stage';
import {task} from '../spark02/stages';
import {nextState} from '../spark02/next';
import {spark02Times} from '../spark02/times';
import {yearLabels} from '../../story/spark/model';
import UI from '../../../public/spark03/ui.json';
import PIECES from '../../../public/spark03/pieces.json';
import FOLDERS from '../../../public/spark03/folders.json';
import W2 from '../../../public/spark02/words.json';

// Spark series, Episode 3 ("Why do partitions make or break Spark performance?"): the table, and the runs it shows.
// The table is Episode 2's exactly (spark02/stage.ts): Episode 1's archive and pane, two executors of two cores. The runs
// are this episode's demo (demos/spark/ep03_checks.py, saved in public/spark03/ui.json: a standalone cluster on one
// machine, as in Episode 2), and which file went into which piece for all ten years (demos/spark/ep03_pieces.py, saved
// in public/spark03/pieces.json). Re-run the demos and these figures change with them.
export {EXEC, L, NEAR_VIEW, WIDE_VIEW, YEAR0, Y2025, countPlan, driverTag, executorTags, notebookText, planLabels, secs, sparkModel, viewAt};

// ---- Episode 2's last picture (its scene Next, at its end), where this episode starts: the notebook with the count's cell lit,
// four pieces lying in the slots (Episode 2's run), the count's plan with its exchange, cut, its two jobs and its two stages'
// frames, "Who chose four?" under the notebook, the camera at NEAR_VIEW. Computed from Episode 2's own scene and timings.
const S2 = spark02Times((W2 as unknown as {words: Word[]}).words, (W2 as unknown as {duration: number}).duration);
export const EP2_END: ModelState = nextState(S2.spans.next.end, S2);
/** Episode 2's notebook as it ended: its five cells, the count's lit. */
export const EP2_CELLS = (): NotebookCell[] => driverEndCells().map((c, k) => (k === 3 ? {...c, focus: 1} : c));
/** The question Episode 2 ended on, under the notebook. */
export const whoText = (opacity: number): TextView =>
  ({key: 'who', at: [0, 0, 0], screen: [112, 948], style: 'quote', align: 'left', text: 'Who chose four?', opacity});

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

// ---- the writes (scene Few): the plain write, coalesce(1) and repartition(1), each as the run placed its tasks
type Ran = {code: string; seconds: number; files?: number; value?: number};
type WritePage = Page & {cells: Ran[]; stages: {id: number; status: string; tasks: number}[]};
const tasksOfStage = (page: Page, id: number) => page.tasks[String(id)].slice().sort((a, b) => a.index - b.index);
const W_PLAIN = UI.writePlain as unknown as WritePage, W_COALESCE = UI.writeCoalesce1 as unknown as WritePage, W_REPART = UI.writeRepartition1 as unknown as WritePage;
/** This run's notebook: read, filter, withColumn and count (the count's run), and the plain write, with their times. */
export const NOTEBOOK3: Ran[] = [...(UI.count.cells as Ran[]), ...W_PLAIN.cells];
/** The plain write: one stage of four tasks, four files. */
export const PLAIN_TASKS = tasksOfStage(W_PLAIN, W_PLAIN.jobs[0].stageIds[0]);
export const PLAIN_AT = placed(PLAIN_TASKS);
/** coalesce(1): one stage of one task, one file; the cell as it ran (its time is not shown: see the visual design). */
export const COALESCE_CELL = W_COALESCE.cells[0];
export const COALESCE_AT = placed(tasksOfStage(W_COALESCE, W_COALESCE.jobs[0].stageIds[0]))[0];
/** repartition(1): four tasks that read, clean and write every row to the shuffle; one task that reads them all and writes
 *  the file (on core 0 of its executor: the UI does not say which core). */
export const REPART_CELL = W_REPART.cells[0];
export const REPART_MAP = tasksOfStage(W_REPART, W_REPART.jobs[0].stageIds[0]);
export const REPART_MAP_AT = placed(REPART_MAP);
const repartWriteStage = W_REPART.jobs[1].stageIds.find((id) => W_REPART.stages.find((x) => x.id === id)?.status === 'COMPLETE')!;
export const REPART_WRITE = tasksOfStage(W_REPART, repartWriteStage)[0];
export const REPART_WRITE_AT: [number, number] = [EXEC.indexOf(REPART_WRITE.executor), 0];

// ---- the by-store copy (scene Files): written with partitionBy("store"), read back, counted
const W_STORE = UI.byStoreWrite as unknown as WritePage, R_STORE = UI.byStoreCount as unknown as WritePage;
/** The write: one stage of four tasks, each writing a file into every folder. */
export const STORE_WRITE_CELL = W_STORE.cells[0];
export const STORE_WRITE_TASKS = tasksOfStage(W_STORE, W_STORE.jobs[0].stageIds[0]);
export const STORE_WRITE_AT = placed(STORE_WRITE_TASKS);
/** Reading it back: the read cell (its time includes the listing job) and the count cell. */
export const STORE_READ_CELL = R_STORE.cells[0], STORE_COUNT_CELL = R_STORE.cells[1];
/** The listing job (the run's job 42): one task for each folder, in the order the file system listed them. */
const listJob = R_STORE.jobs.find((j) => j.tasks === (UI.byStoreFiles.folders as number))!;
export const LIST_TASKS = tasksOfStage(R_STORE, listJob.stageIds[0]);
export const LIST_AT = placed(LIST_TASKS);
/** The count of the copy: 250 tasks, one for each piece. */
const countJob = R_STORE.jobs.find((j) => j.tasks === (UI.byStoreFiles.rule.pieces as number))!;
export const STORE_COUNT_TASKS = tasksOfStage(R_STORE, countJob.stageIds[0]);
export const STORE_COUNT_AT = placed(STORE_COUNT_TASKS);
/** The pieces of the count: how many files each read, and their receipts' bytes (ui.json byStoreFiles.rule). */
export const STORE_PIECE_FILES: number[] = UI.byStoreFiles.rule.piecesFiles, STORE_PIECE_BYTES: number[] = UI.byStoreFiles.rule.piecesBytes;
/** The copy as it lies on disk (public/spark03/folders.json, read from the copy by demos/spark/ep03_folders.py): each folder's
 *  four files in bytes, by the task that wrote it, the folders in the order the tasks wrote them (by name, as strings); and
 *  for each task of the listing job, the folder it listed. */
export const FOLDER_SIZES: number[][] = FOLDERS.sizes, LISTED: number[] = FOLDERS.listed;
/** The folders lie in a grid in front of the executors, in the order they were written: row after row from the back left.
 *  Fifty across and forty deep: wide enough to stay clear of the notebook, deep enough to look down on. */
export const GRID = {cols: 50, rows: 40, pitch: [0.064, 0.05] as [number, number], z0: 1.78};
export const folderAt = (g: number): [number, number] => {
  const r = Math.floor(g / GRID.cols), c = g % GRID.cols;
  return [(c - (GRID.cols - 1) / 2) * GRID.pitch[0], GRID.z0 + (r + 0.5) * GRID.pitch[1]];
};

// ---- the totals by store (scene Merge): written with adaptive query execution off, then on (its default)
const T_OFF = UI.totalsAqeOff as unknown as WritePage, T_ON = UI.totalsAqeOn as unknown as WritePage;
type Shuffled = {id: number; shuffleWriteBytes: number; shuffleWriteRecords: number};
/** The cells: the totals (only planned), and the write, which ran once with AQE off and once with it on. */
export const TOTALS_CELL = T_OFF.cells[0], TOTALS_WRITE_OFF = T_OFF.cells[1], TOTALS_WRITE_ON = T_ON.cells[1];
const stageOf = (page: WritePage, n: number) => page.stages.filter((s) => s.status === 'COMPLETE')[n].id;
/** AQE off: one job of two stages. Four tasks read 2025 and write partial totals to the shuffle; two hundred tasks, one for
 *  each shuffle partition, add them up and write a file each. */
export const OFF_MAP = tasksOfStage(T_OFF, stageOf(T_OFF, 0)), OFF_MAP_AT = placed(OFF_MAP);
export const OFF_REDUCE = tasksOfStage(T_OFF, stageOf(T_OFF, 1)), OFF_REDUCE_AT = placed(OFF_REDUCE);
/** AQE on: the same four tasks as a job of their own; then one task reads all two hundred partitions and writes one file. */
export const ON_MAP = tasksOfStage(T_ON, stageOf(T_ON, 0)), ON_MAP_AT = placed(ON_MAP);
export const ON_REDUCE = tasksOfStage(T_ON, stageOf(T_ON, 1))[0];
export const ON_REDUCE_AT: [number, number] = [EXEC.indexOf(ON_REDUCE.executor), 0];
/** What the first stage wrote to the shuffle (the same in both runs): its bytes, and its records (one partial total for each
 *  store in each of the four tasks). */
const MAP_STAGE = (T_OFF.stages as unknown as Shuffled[]).find((s) => s.id === stageOf(T_OFF, 0))!;
export const SHUFFLE_BYTES = MAP_STAGE.shuffleWriteBytes, SHUFFLE_RECORDS = MAP_STAGE.shuffleWriteRecords;
/** AQE's aim for a merged partition (Spark 4.3, parallelismFirst on): the shuffle's bytes shared among the cores, at most
 *  the advisory size, never below the minimum (spark.sql.adaptive.coalescePartitions.minPartitionSize). */
const bytesOf = (s: string | null) => Number(String(s).replace('b', ''));
export const MIN_PARTITION = bytesOf(UI.settings['spark.sql.adaptive.coalescePartitions.minPartitionSize']);
export const AQE_AIM = Math.max(MIN_PARTITION, Math.min(bytesOf(UI.settings['spark.sql.adaptive.advisoryPartitionSizeInBytes']), SHUFFLE_BYTES / (UI.defaultParallelism as number)));
export const SHUFFLE_PARTITIONS = Number(UI.settings['spark.sql.shuffle.partitions']);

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
 *  slots, lit (Episode 2's last look); the pane holding the count's plan, dim; no guesses' outlines; no notebook (Guesses
 *  steps it away for the drawer and the pane); no question; the camera at PACK_VIEW. (Until Guesses was built the notebook
 *  stayed and the camera was NEAR_VIEW; Pieces then stepped the notebook away in its first second.) */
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
export const piecesInSlots = (on: number, glow = 0.35): PartView[] =>
  on < 0.004 ? [] : EP2_MAP_AT.map((mc, k) => task(`next${k}`, slotAt(L, mc[0], mc[1]), {...PART.working, fill: on, glow: glow * on, plan: 0}));
export const guessesEndTexts = (): TextView[] => [
  ...yearLabels(L, YEAR0, {pull: (i) => (i === Y2025 ? L.drawer.pull : 0), opacity: (i) => (i === Y2025 ? 1 : 1 - 0.6 * 0.55)}),
  ...planLabels({ex: 1, opacity: PLAN_DIM}), driverTag(1), ...executorTags(1),
];
/** The pane, whole, and the four cores under it; the notebook gone (Guesses' end, and most of Pieces). */
export const PACK_VIEW: View = {target: [0.2, 1.3, -1.6], az: 3, el: 18, dist: 11.6};
/** Close on 2025's drawer and the pane over it (Guesses' eight files, Pieces' arithmetic). */
export const BARS_VIEW: View = {target: [2.5, 0.85, -2.2], az: 0, el: 20, dist: 6.2};
export const GUESSES_END_VIEW: View = PACK_VIEW;
export const guessesEndState = (): ModelState => sparkModel(guessesEndSpark(), guessesEndTexts());

// ---- words on the model
/** A word or figure on the pane: in the plan labels' style (DM Sans 34 px), lifted off the glass. */
export const paneWord = (key: string, u: number, v: number, text: string, opacity: number, o: Partial<TextView> = {}): TextView =>
  ({key, at: paneAt(L, u, v, 0.03), style: 'count', align: 'right', text, tint: '#d7e3ea', opacity, ...o});
export type {PaneLine, PaneNode, V3};
