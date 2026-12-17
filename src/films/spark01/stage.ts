import type {ModelState, NotebookCell, TextView, V3} from '../../story/model';
import {paneAt, sparkLayout, type SparkLayout, type SparkState} from '../../story/spark/model';
import UI from '../../../public/spark01/ui.json';

// Spark series, Episode 1 ("Why is my Spark notebook fast until the last cell?"): the table, and the run it shows.
// Everything here comes from demos/spark/ep01_checks.py: the archive's shape, the code of the notebook's cells, and the
// times they took (its last warm run, saved in public/spark01/ui.json). Re-run the demo and these change with it.

// ---- the archive: Episode 0's, in small. Ten year folders (drawers), four columns in each. One machine, four cores
// (local[4]): 2025's 8 files are read as 4 partitions, one a core.
/** The columns of every drawer, in the files' order, and their measured shares of 2025's bytes (MiB, compressed):
 *  the note is 27.1 of 30.4, nearly nine tenths. Drawn in proportion; the three thin ones at least a visible width. */
export const COLUMNS = ['id', 'store', 'amount', 'note'] as const;
export const COLW = [1.9, 0.4, 1.0, 27.1];
const PITCH = 0.6;                                        // narrower drawers than Episode 0's: ten of them behind one machine
const base = sparkLayout({machines: 1, cores: 4, cols: COLUMNS.length});
export const L: SparkLayout = {...base, drawer: {...base.drawer, w: PITCH - 0.08, pitch: PITCH, pull: 1.1}, pane: {...base.pane, w: 10 * PITCH - 0.12 + 0.5, h: 2.2}, colw: COLW};
export const YEAR0 = 2016, Y2025 = 9;                     // the drawers are 2016 to 2025; the notebook keeps the tenth

// ---- the run (public/spark01/ui.json)
type Ran = {code: string; seconds: number};
const NOTEBOOK = UI.notebook as Ran[], DEBUG = UI.debug as Ran[];
export const CODE = NOTEBOOK.map((c) => c.code);         // the four cells, exactly as they ran
export const COUNT_CODE = DEBUG[3].code;                  // the debugging count() added above the write in scene Again
/** A cell's time as a notebook prints it: two decimals. */
export const secs = (s: number) => `${s.toFixed(2)} s`;
export const TIMES = NOTEBOOK.map((c) => c.seconds);
export const ROWS = UI.rows, ROWS_2025 = UI.rows2025;    // 4,000,000 and 400,000
/** What each cell does to the plan: the step it adds, named as its code names it. The write is an action: it runs the plan. */
export const STEPS = ['read', 'filter', 'withColumn', 'write'] as const;

// ---- the notebook: pinned to the screen, on the left (your side of it)
export const NOTEBOOK_AT: [number, number] = [88, 200];
/** The notebook as a text: its title and cells (screen-pinned). */
export const notebookText = (cells: NotebookCell[], opacity: number, title = 'notebook', titleOn = 1): TextView =>
  ({key: 'notebook', at: [0, 0, 0] as V3, screen: NOTEBOOK_AT, style: 'notebook', text: titleOn > 0.01 ? title : '', tint: `rgba(215,227,234,${(0.85 * titleOn).toFixed(3)})`, cells, opacity});

// ---- the plan on the pane: a chain of steps that hangs over the archive, the read at the bottom (just above the drawers)
// and the action at the top, the way Spark draws a plan (and reads it: from the top down).
export const STEP_U = 0.55;                                // across the pane
export const STEP_V = [0.46, 0.9, 1.34, 1.78];             // up the pane: read, filter, withColumn, write
export const stepAt = (k: number): V3 => paneAt(L, STEP_U, STEP_V[k], 0.02);
/** The read's reach along the bottom of the pane: as wide as the archive (all ten drawers). */
export const SOURCE_V = 0.14, SOURCE_HALF = 5 * PITCH - 0.16;

/** A ModelState with nothing in it but one Spark table. */
export const sparkModel = (spark: SparkState, texts: ModelState['texts'] = []): ModelState =>
  ({rooms: [], records: [], strips: [], walkers: [], marks: [], stands: [], tables: [], beams: [], texts, rim: 0, spark: [spark]});
