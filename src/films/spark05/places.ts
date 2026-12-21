import type {V3} from '../../story/model';
import {slotAt} from '../../story/spark/model';
import {EXEC, L} from '../spark04/stage';
import type {TraySlot} from './parts';
import {BACK, COLLECT_TASK, DIR_TASK, FILE_DIR_TASK, FILE_FINAL_TASK, FILE_MAP_TASKS, FIRST, HINT, KEPT, READ_TASKS, RECEIPT_TASKS, type DrawnRun, type Ran} from './run';

// Spark series, Episode 5: where the drawn runs' tasks stood, and where their shuffle files lie. Every scene that shows a run
// takes its places from here, so the same run always stands the same way.
//   - The run says which executor ran a task; which of its two cores is ours to choose (the UI does not say). A task takes the
//     first core of its executor that is free when it starts (a core frees as its task ends), in the order the tasks started.
//   - Each executor's tray holds its map outputs side by side, in the order they were written: a directory's first, then the
//     receipts' by partition.

type Ev = {id: string; m: number; from: number; to: number};
const ev = (id: string, r: Ran): Ev => ({id, m: r.m, from: r.from, to: r.to});
function coresOf(events: Ev[], what: string): Record<string, number> {
  const free = EXEC.map(() => [-1, -1]), out: Record<string, number> = {};
  for (const e of events.slice().sort((a, b) => a.from - b.from)) {
    const c = free[e.m].findIndex((f) => f <= e.from + 0.005);
    if (c < 0) throw new Error(`Episode 5, ${what}: a task of the run finds no free core`);
    out[e.id] = c; free[e.m][c] = e.to;
  }
  return out;
}
function traysOf(dirM: number | null, tasks: Ran[]): Record<string, TraySlot> {
  const out: Record<string, TraySlot> = {};
  EXEC.forEach((_, m) => {
    const ids = [...(dirM === m ? ['dir'] : []), ...tasks.map((r, p) => (r.m === m ? `r${p}` : '')).filter(Boolean)];
    ids.forEach((id, k) => { out[id] = {m, k, n: ids.length}; });
  });
  return out;
}

// ---- the join from the database (Late; Twice's second time): the directory's task, the receipts' four (r0..r3), the
// broadcast's collect after the switch, the three read-back tasks (t0..t2)
export const DB_CORE = coresOf([ev('dir', DIR_TASK), ...RECEIPT_TASKS.map((r, p) => ev(`r${p}`, r)), ev('collect', COLLECT_TASK),
  ...READ_TASKS.map((r, i) => ev(`t${i}`, r))], 'Late');
/** The database's join: each map output's place in its executor's tray (the directory's 2,000 rows, the receipts' pieces). */
export const DB_OUT = traysOf(DIR_TASK.m, RECEIPT_TASKS);

// ---- the join from the file (Known; Twice's first time): the broadcast's read of the directory (no shuffle file), the
// receipts' four (r0..r3), each writing its five partial totals, and the one task that took them all
export const FILE_CORE = coresOf([ev('dir', FILE_DIR_TASK), ...FILE_MAP_TASKS.map((r, p) => ev(`r${p}`, r)), ev('final', FILE_FINAL_TASK)], 'the join from the file');
/** The file's join: each partial totals' file in its executor's tray (the directory's read wrote none). */
export const FILE_OUT = traysOf(null, FILE_MAP_TASKS);

/** A task's slot on its bench. */
export const coreSlot = (cores: Record<string, number>, id: string, m: number): V3 => slotAt(L, m, cores[id]);

// ---- the other drawn joins (Hint, Kept): the directory's task (if any) and the receipts' four, each run's own
const placesOf = (r: DrawnRun, what: string, dirFile: boolean) => ({
  core: coresOf([...(r.dir ? [ev('dir', r.dir)] : []), ...r.map.map((x, p) => ev(`r${p}`, x))], what),
  out: traysOf(r.dir && dirFile ? r.dir.m : null, r.map),
});
/** The hint: the directory's read (no shuffle file) and the four tasks' partial totals. */
export const HINT_AT = placesOf(HINT, 'the hint', false);
/** Every store kept: the directory's shuffle file first in its executor's tray, then the receipts'. */
export const KEPT_AT = placesOf(KEPT, 'every store kept', true);
/** The totals added up first: the directory's shuffle file, then each task's 2,000 partial totals. */
export const FIRST_AT = placesOf(FIRST, 'the totals added up first', true);
/** Episode 4's totals joined back: the receipts' four (their first map stage). */
export const BACK_AT = placesOf(BACK, 'the totals joined back', false);
/** The receipts' task of a run that waited for the directory's core (it started as the directory's task ended, on its executor),
 *  or none. */
export const waitedOf = (r: DrawnRun): number | null => {
  if (!r.dir) return null;
  const p = r.map.findIndex((x) => x.m === r.dir!.m && Math.abs(x.from - r.dir!.to) < 0.005);
  return p < 0 ? null : p;
};
