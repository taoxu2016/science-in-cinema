import type {NotebookCell} from '../../story/model';
import {EXEC} from '../spark04/stage';
import UI from '../../../public/spark05/ui.json';

// Spark series, Episode 5 ("Why is joining a small table to a huge table still slow?"): the run the film draws, as plain numbers.
// Everything here is read from this episode's demo (demos/spark/ep05_checks.py, its final run, saved in public/spark05/ui.json):
// Episode 4's cluster (two executors of two cores, adaptive query execution on, spark.shuffle.readHostLocalDisk off), 2025's
// receipts joined to Episode 0's directory of 2,000 stores, which exists twice: as one Parquet file and in an Apache Derby
// database read over JDBC. Re-run the demo and these figures change with it; the checks at the bottom stop the film if the run
// no longer tells the story the narration tells.

type Task = {task: number; index: number; partition: number; executor: string; launch: string; end: number; records: number;
  shuffleWriteBytes: number; shuffleWrite: number; shuffleRead: number; remoteBytes: number; localBytes: number};
type Stage = {id: number; status: string; tasks: number; shuffleWriteRecords: number; shuffleWriteBytes: number; shuffleReadRecords: number; shuffleReadBytes: number};
type Job = {id: number; submitted: number; completed: number; stageIds: number[]};
type Cell = {code: string; seconds: number; printed?: string | null};
type Run = {cells: Cell[]; stages: Stage[]; tasks: Record<string, Task[]>; jobs: Job[]};
const DRAWN = UI.drawn as unknown as Record<string, Run>;
export const FROM_FILE = DRAWN['a. the directory from its file'], FROM_DB = DRAWN['b. the directory from the database'];

/** A stage's tasks, by partition. */
export const tasksOf = (run: Run, stage: number): Task[] => run.tasks[`${stage}.0`].slice().sort((a, b) => a.partition - b.partition);
const launchOf = (x: Task) => Date.parse(x.launch.replace('GMT', 'Z')) / 1000;
/** The stage of a run that did this (the first that matches). */
const stageWhere = (run: Run, f: (s: Stage) => boolean): Stage => {
  const s = run.stages.find((x) => x.status === 'COMPLETE' && f(x));
  if (!s) throw new Error('Episode 5: a stage the film draws is missing from the run');
  return s;
};

// ---- the notebook: the cells exactly as they ran (their code split at \n), and what explain printed
export const CELL = {
  receipts: FROM_FILE.cells[0], y2025: FROM_FILE.cells[1], storesFile: FROM_FILE.cells[2], explainFile: FROM_FILE.cells[3], join: FROM_FILE.cells[4], collect: FROM_FILE.cells[5],
  storesDb: FROM_DB.cells[0], explainDb: FROM_DB.cells[1], joinDb: FROM_DB.cells[2], collectDb: FROM_DB.cells[3],
};
if (!CELL.storesDb.code.includes('jdbc') || !CELL.explainDb.code.startsWith('stores.explain') || CELL.joinDb.code !== CELL.join.code || !CELL.collectDb.code.startsWith('rows ='))
  throw new Error('Episode 5: the notebook cells of the drawn run are not the ones the film shows');
/** The first lines an explain printed, as many as `n` (a crop of its output: the optimized plan's relation, with its size). */
export const printedLines = (c: Cell, n = 2): string[] => (c.printed ?? '').split('\n').slice(0, n);
if (!printedLines(CELL.explainFile)[1].endsWith('Statistics(sizeInBytes=8.7 KiB)') || !printedLines(CELL.explainDb)[1].endsWith('Statistics(sizeInBytes=8.0 EiB)'))
  throw new Error('Episode 5: explain did not print the sizes the narration says');
/** A cell as the notebook shows it, run (done), with no time: this film shows none (decision 2). */
export const ranCell = (c: Cell, kind: 'plan' | 'work', o: Partial<NotebookCell> = {}): NotebookCell => ({code: c.code, show: 1, type: 1, kind, done: 1, ...o});

// ---- the join from the database (SQL entry 30): the plan as made was a sort-merge join; the run's own order of events
const DB0 = Math.min(...FROM_DB.jobs.map((j) => j.submitted));                 // seconds are counted from the query's first job
/** The directory's map stage (one task reading the database: 2,000 rows written to a shuffle file). */
export const DIR_STAGE = stageWhere(FROM_DB, (s) => s.tasks === 1 && s.shuffleWriteRecords === 2000);
/** The receipts' map stage (four tasks, every receipt written). */
export const RECEIPTS_STAGE = stageWhere(FROM_DB, (s) => s.tasks === 4 && s.shuffleWriteRecords === 400000);
/** The broadcast's collect after the switch (one task reading the directory's shuffle file back). */
export const COLLECT_STAGE = stageWhere(FROM_DB, (s) => s.tasks === 1 && s.shuffleReadRecords === 2000);
/** The broadcast join's stage: it read every receipt back. */
export const READ_STAGE = stageWhere(FROM_DB, (s) => s.shuffleReadRecords === 400000);
export type Ran = {m: number; from: number; to: number; task: Task};
const ran = (x: Task): Ran => ({m: EXEC.indexOf(x.executor), from: launchOf(x) - DB0, to: x.end - DB0, task: x});
export const DIR_TASK = ran(tasksOf(FROM_DB, DIR_STAGE.id)[0]);
/** The receipts' four tasks, by partition (the piece of 2025 each read: Episodes 3 and 4's four pieces). */
export const RECEIPT_TASKS = tasksOf(FROM_DB, RECEIPTS_STAGE.id).map(ran);
export const COLLECT_TASK = ran(tasksOf(FROM_DB, COLLECT_STAGE.id)[0]);
export const READ_TASKS = tasksOf(FROM_DB, READ_STAGE.id).map(ran);
/** When adaptive query execution switched: its broadcast's job was submitted (the job holding the collect's stage). */
export const SWITCH_AT = FROM_DB.jobs.find((j) => j.stageIds.includes(COLLECT_STAGE.id))!.submitted - DB0;
/** The bytes of each receipts' shuffle file (its map task's output), by partition, and the directory's. */
export const RECEIPT_BYTES = RECEIPT_TASKS.map((r) => r.task.shuffleWriteBytes), DIR_BYTES = DIR_TASK.task.shuffleWriteBytes;
export const RECEIPTS_WRITTEN = RECEIPTS_STAGE.shuffleWriteBytes;
const DB_ESTIMATE_BYTES = 9223372036854775807;            // Long.MaxValue: as stage.ts's DB_ESTIMATE
/** Which map outputs each read-back task read, in order: adaptive query execution's local reader gives each task whole map
 *  outputs, in partition order. Worked out from the bytes: a task's local and remote bytes are its outputs' bytes, the local
 *  ones those written on its own executor. */
export const READS: {m: number; outputs: {p: number; local: boolean}[]}[] = (() => {
  let next = 0;
  return READ_TASKS.map((r) => {
    const outs: {p: number; local: boolean}[] = [];
    let local = 0, remote = 0;
    while (next < RECEIPT_TASKS.length && local + remote < r.task.localBytes + r.task.remoteBytes) {
      const p = next++, here = RECEIPT_TASKS[p].m === r.m;
      outs.push({p, local: here});
      if (here) local += RECEIPT_BYTES[p]; else remote += RECEIPT_BYTES[p];
    }
    if (local !== r.task.localBytes || remote !== r.task.remoteBytes) throw new Error('Episode 5: the read-back tasks\' bytes do not add up to whole map outputs');
    return {m: r.m, outputs: outs};
  });
})();

/** The directory's real size as adaptive query execution learned it (the final plan's line for its stage: its rows, uncompressed). */
export const DIR_REAL = (() => {
  const plan = (FROM_DB as unknown as {sql: {plan: string}[]}).sql.slice(-1)[0].plan;
  const m = /Statistics\(sizeInBytes=([\d.]+) KiB, rowCount=2\.00E\+3\)/.exec(plan);
  if (!m) throw new Error('Episode 5: the final plan does not give the directory\'s stage its size');
  return Number(m[1]) * 1024;
})();

// ---- the join from the file (SQL entry 29): broadcast by the plan, so the collect read the directory first (its rows to the
// driver), then the receipts' four tasks added up their receipts by region (five partial totals each, written to a tiny shuffle
// file), and one task took the twenty partial totals
const FILE0 = Math.min(...FROM_FILE.jobs.map((j) => j.submitted));
const ranFile = (x: Task): Ran => ({m: EXEC.indexOf(x.executor), from: launchOf(x) - FILE0, to: x.end - FILE0, task: x});
/** The broadcast's read of the directory: one task, its 2,000 rows sent to the driver (no shuffle file). */
export const FILE_DIR_STAGE = (() => {
  const s = FROM_FILE.stages.find((x) => x.status === 'COMPLETE' && x.tasks === 1 && x.shuffleWriteRecords === 0 && x.shuffleReadRecords === 0
    && tasksOf(FROM_FILE, x.id)[0].records === 2000);
  if (!s) throw new Error('Episode 5: the broadcast\'s read of the directory is missing from the run');
  return s;
})();
/** The receipts' four tasks: each wrote its five partial totals (one for each region) to a shuffle file. */
export const FILE_MAP_STAGE = stageWhere(FROM_FILE, (s) => s.tasks === 4 && s.shuffleWriteRecords === 20);
/** The one task that took the twenty partial totals. */
export const FILE_FINAL_STAGE = stageWhere(FROM_FILE, (s) => s.tasks === 1 && s.shuffleReadRecords === 20);
export const FILE_DIR_TASK = ranFile(tasksOf(FROM_FILE, FILE_DIR_STAGE.id)[0]);
export const FILE_MAP_TASKS = tasksOf(FROM_FILE, FILE_MAP_STAGE.id).map(ranFile);
export const FILE_FINAL_TASK = ranFile(tasksOf(FROM_FILE, FILE_FINAL_STAGE.id)[0]);
/** The bytes of each partial totals' shuffle file, by partition (about 370: five rows). */
export const PARTIAL_BYTES = FILE_MAP_TASKS.map((r) => r.task.shuffleWriteBytes);
/** The directory's size as the plan estimated it from its file (Statistics(sizeInBytes=8.7 KiB)), in bytes. */
export const FILE_ESTIMATE = (FROM_FILE as unknown as {estimate: number}).estimate;
/** The five regions' totals the join gave (the same both times), in the order collected. */
export const TOTALS = (FROM_FILE as unknown as {rows: [string, string][]}).rows.map(([, v]) => Number(v));
{
  const fileCheck = (ok: boolean, what: string) => { if (!ok) throw new Error(`Episode 5, the join from the file: ${what}`); };
  fileCheck(FILE_MAP_TASKS.every((r) => r.task.shuffleWrite === 5), 'a receipts\' task did not write five partial totals');
  fileCheck(FILE_DIR_TASK.to < Math.min(...FILE_MAP_TASKS.map((r) => r.from)), 'the directory was not read before the receipts\' tasks ran');
  fileCheck(FILE_FINAL_TASK.from > Math.max(...FILE_MAP_TASKS.map((r) => r.to)), 'the partial totals were taken before every one was written');
  const mine = (m: number) => FILE_MAP_TASKS.reduce((a, r, p) => a + (r.m === m ? PARTIAL_BYTES[p] : 0), 0), f = FILE_FINAL_TASK;
  fileCheck(f.task.localBytes === mine(f.m) && f.task.remoteBytes === PARTIAL_BYTES.reduce((a, b) => a + b, 0) - mine(f.m),
    'the last task did not read its own executor\'s partial totals in place and fetch the others\'');
  fileCheck(TOTALS.length === 5 && JSON.stringify((FROM_DB as unknown as {rows: unknown}).rows) === JSON.stringify((FROM_FILE as unknown as {rows: unknown}).rows),
    'the two joins did not give the same five totals');
  fileCheck(Math.max(...TOTALS) / Math.min(...TOTALS) < 1.005, 'the five regions\' totals are not equal within half a percent');
  fileCheck((FILE_ESTIMATE / 1024).toFixed(1) === '8.7', 'the plan did not estimate the directory\'s file at 8.7 KiB');
}

// ---- the other drawn joins (Hint, Kept): each read from the run as the two above are, its tasks by stage
/** A run's tasks with their executor and times, counted from the run's first job. */
const ranIn = (run: Run) => { const t0 = Math.min(...run.jobs.map((j) => j.submitted)); return (x: Task): Ran => ({m: EXEC.indexOf(x.executor), from: launchOf(x) - t0, to: x.end - t0, task: x}); };
/** The directory's own read in a join (one task): its rows to the driver (a broadcast's read), or to a shuffle file. */
const dirStage = (run: Run, written: number) => stageWhere(run, (s) => s.tasks === 1 && s.shuffleWriteRecords === written && s.shuffleReadRecords === 0
  && tasksOf(run, s.id)[0].records === 2000);
export type DrawnRun = {dir: Ran | null; map: Ran[]; written: number[]};
const drawnRun = (run: Run, dirWritten: number | null, mapWritten: number): DrawnRun => {
  const at = ranIn(run), map = stageWhere(run, (s) => s.tasks === 4 && s.shuffleWriteRecords === mapWritten);
  return {dir: dirWritten === null ? null : at(tasksOf(run, dirStage(run, dirWritten).id)[0]), map: tasksOf(run, map.id).map(at),
    written: tasksOf(run, map.id).map((x) => x.shuffleWriteBytes)};
};
const HINTED = DRAWN['c. the database with a hint'], KEPT_RUN = DRAWN['d. every store, kept'], FIRST_RUN = DRAWN['e. every store, added up first'];
type Back = Run & {estimate: number; totalsRows: number};
const BACK_RUN = UI.back as unknown as Back;
/** The hint (SQL entry 31): the directory read through the case and sent to the driver before anything else; the receipts' four
 *  tasks wrote five partial totals each. */
export const HINT = drawnRun(HINTED, 0, 20);
/** Every store kept (SQL entry 32, a left join from the directory): the directory's 2,000 rows written to a shuffle file, and every
 *  receipt. */
export const KEPT = drawnRun(KEPT_RUN, 2000, 400000);
/** Every store from the totals added up first (SQL entry 33): the directory's rows written, and each receipts' task's 2,000 partial
 *  totals (one for each store). */
export const FIRST = drawnRun(FIRST_RUN, 2000, 8000);
/** Episode 4's totals joined back to the receipts (SQL entry 66): every receipt written again (its first map stage). */
export const BACK = drawnRun(BACK_RUN, null, 400000);
/** The cells as they ran: the hint, Episode 4's totals and their join back, every store kept, and the totals added up first. */
export const MORE_CELLS = {hint: HINTED.cells[0], hintCollect: HINTED.cells[1], keptStores: KEPT_RUN.cells[0], every: KEPT_RUN.cells[1], everyCollect: KEPT_RUN.cells[2],
  totals: FIRST_RUN.cells[1], everyTotals: FIRST_RUN.cells[2], everyTotalsCollect: FIRST_RUN.cells[3],
  backTotals: BACK_RUN.cells[0], shares: BACK_RUN.cells[1], sharesCollect: BACK_RUN.cells[2]};
/** Spark's estimate for Episode 4's totals: all ten years' files, scaled by the row widths (spark.sql's sizeInBytes for the
 *  aggregate), in bytes. */
export const TOTALS_ESTIMATE = BACK_RUN.estimate;
{
  const more = (ok: boolean, what: string) => { if (!ok) throw new Error(`Episode 5, the other joins: ${what}`); };
  const est = UI.estimates as unknown as Record<string, number>, arch = UI.archive as unknown as {bytes: number}, widths = UI.rowWidths as unknown as Record<string, number>;
  more(MORE_CELLS.hint.code.includes('broadcast(stores)') && MORE_CELLS.hintCollect.code === CELL.collect.code, 'the hint\'s cells are not the ones the film shows');
  more(MORE_CELLS.keptStores.code === CELL.storesFile.code && MORE_CELLS.every.code.includes('"left"') && MORE_CELLS.everyCollect.code.startsWith('rows ='),
    'the left join\'s cells are not the ones the film shows');
  more(MORE_CELLS.totals.code === MORE_CELLS.backTotals.code && MORE_CELLS.everyTotals.code.includes('"left"') && MORE_CELLS.sharesCollect.code.startsWith('rows ='),
    'the totals\' cells are not the ones the film shows');
  more(HINT.dir!.to < Math.min(...HINT.map.map((r) => r.from)) && HINT.map.every((r) => r.task.shuffleWrite === 5) && (HINTED as unknown as {estimate: number}).estimate === DB_ESTIMATE_BYTES,
    'the hint did not copy the directory first, with the database still estimated at 8 EiB, and write only partial totals');
  more(KEPT.written.reduce((a, b) => a + b, 0) === RECEIPTS_WRITTEN && KEPT.dir!.task.shuffleWriteBytes === DIR_BYTES, 'the kept join did not write every receipt and the directory');
  more(FIRST.map.every((r) => r.task.shuffleWrite === 2000) && FIRST.dir!.task.shuffleWrite === 2000, 'the totals added up first were not 2,000 a task');
  more(BACK.written.reduce((a, b) => a + b, 0) === RECEIPTS_WRITTEN && BACK_RUN.totalsRows === 2000, 'Episode 4\'s totals joined back did not write every receipt again');
  more(Math.round(TOTALS_ESTIMATE / 1048576 / 10) === 16 && TOTALS_ESTIMATE === est.totalsByStore
    && TOTALS_ESTIMATE === Math.floor((arch.bytes * widths.totals) / widths.receipts), 'Spark did not estimate the totals at about 160 MB, from all ten years\' files');
  const kept = UI.keptSide as unknown as Record<string, string>;
  more(kept['stores left join receipts'] === 'SortMergeJoin' && kept['broadcast(stores) left join receipts'] === 'SortMergeJoin', 'the kept side was copied');
}

// ---- what the drawing claims, checked against the run (the narration's order of events, and the figures it says)
const order = (ok: boolean, what: string) => { if (!ok) throw new Error(`Episode 5, the late switch: ${what}`); };
order(Math.round(DIR_REAL / 1024) === 78, 'the size adaptive query execution learned is not seventy-eight kilobytes');
order(RECEIPTS_STAGE.shuffleWriteRecords === 400000 && DIR_STAGE.shuffleWriteRecords === 2000, 'every receipt and the directory\'s 2,000 rows were not written');
order(DIR_TASK.to < Math.min(...RECEIPT_TASKS.map((r) => r.to)), 'the directory\'s task did not finish first');
order(SWITCH_AT > DIR_TASK.to && SWITCH_AT < Math.min(...RECEIPT_TASKS.map((r) => r.to)), 'adaptive query execution did not switch while every receipts\' task still ran');
/** The receipts' task that waited: every core was taken, so it started as the directory's task ended, on its executor. */
export const WAITED = RECEIPT_TASKS.reduce((a, r) => (r.from > a.from ? r : a)).task.partition;
{
  const starts = RECEIPT_TASKS.map((r) => r.from).sort((a, b) => a - b), w = RECEIPT_TASKS[WAITED];
  order(starts[3] - starts[2] > 0.02 && Math.abs(w.from - DIR_TASK.to) < 0.005 && w.m === DIR_TASK.m, 'the receipts\' fourth task did not wait for the directory\'s core');
}
order(COLLECT_TASK.from >= Math.min(...RECEIPT_TASKS.map((r) => r.to)) - 0.002 && COLLECT_TASK.m === RECEIPT_TASKS.reduce((a, r) => (r.to < a.to ? r : a)).m,
  'the broadcast\'s collect did not take the core the first receipts\' task freed');
order(DIR_TASK.m !== COLLECT_TASK.m && COLLECT_TASK.task.remoteBytes === DIR_BYTES, 'the collect did not fetch the directory\'s file from the other executor');
order(READ_TASKS.every((r) => r.from > Math.max(...RECEIPT_TASKS.map((x) => x.to))), 'the broadcast join read before every receipt was written');
order(Math.abs(RECEIPTS_WRITTEN / 1048576 - 3.6) < 0.05, 'the receipts\' shuffle files are not about 3.6 MB');
