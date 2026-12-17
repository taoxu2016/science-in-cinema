import type {ModelState, NotebookCell, SparkUiLine, SparkUiQuery, TextView, V3} from '../../story/model';
import {MONEY, archive, drawerAt, machines, paneAt, planPane, slotAt, sparkLayout, yearLabels, type PaneLine, type PaneNode, type SheetView, type SparkLayout, type SparkState} from '../../story/spark/model';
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

// ---- The run the Spark UI shows (scenes Again, Proof, Fix and Next): the notebook with its count, once, in a fresh session
// of a warm JVM, so its UI holds only this run (demos/spark/ep01_checks.py, section 6).
type Node = {id: number; name: string; metrics: Record<string, string>; desc: string};
type Query = {id: number; description: string; durationMs: number; duration: string; jobs: number[]; nodes: Node[]; edges: [number, number][]};
export const SESSION = UI.session as unknown as {app: string; version: string; tries: {count: number; write: number}[];
  cells: Ran[]; sql: Query[]; jobs: {id: number; description: string; durationMs: number; duration: string; stages: number; stagesSkipped: number; tasks: number; tasksSkipped: number}[]};
/** The five cells of that run, as the notebook shows them from scene Again on: the read, filter, withColumn, count, write. */
export const CODE5 = SESSION.cells.map((c) => c.code), TIMES5 = SESSION.cells.map((c) => c.seconds);
export const COUNT_Q = SESSION.sql.find((q) => q.description.startsWith('count'))!, WRITE_Q = SESSION.sql.find((q) => q.description.startsWith('parquet'))!;
/** The UI's tabs, in its order. */
export const UI_TABS = ['Jobs', 'Stages', 'Storage', 'Environment', 'Executors', 'SQL / DataFrame'];

/** A query's plan as the UI draws it: from the scan down to the top of the plan, each edge labelled with the rows that left
 *  the node above it (the node's "number of output rows"), as the UI prints them. */
export function planChain(q: Query): {nodes: Node[]; edges: (string | null)[]} {
  const byId = new Map(q.nodes.map((n) => [n.id, n])), next = new Map(q.edges.map(([a, b]) => [a, b]));
  let at = q.nodes.find((n) => n.name.startsWith('Scan'))!.id;
  const nodes: Node[] = [byId.get(at)!];
  while (next.has(at)) { at = next.get(at)!; nodes.push(byId.get(at)!); }
  return {nodes, edges: nodes.slice(0, -1).map((n) => n.metrics['number of output rows'] ?? null)};
}
/** A field of a node's description, as the UI prints it in the node's details: "PartitionFilters: [...]", "ReadSchema: struct<...>". */
export function descField(n: Node, field: 'PartitionFilters' | 'ReadSchema'): string {
  const m = field === 'ReadSchema' ? /ReadSchema: (struct<.*>)\s*$/.exec(n.desc) : /PartitionFilters: (\[.*?\])(?:, PushedFilters|$)/.exec(n.desc);
  if (!m) throw new Error(`no ${field} in ${n.name}`);
  return m[1];
}
/** Text broken after commas into lines of at most `max` characters (how the details are set in a narrow column). */
export function wrapAt(text: string, max: number): string[] {
  const parts = text.split(/(?<=,)/), out: string[] = [];        // pieces that each end with a comma (the last need not)
  for (const p of parts) {
    const last = out.length ? out[out.length - 1] : null, piece = last === null ? p.trimStart() : p;
    if (last !== null && (last + piece).length <= max) out[out.length - 1] = last + piece;
    else out.push(piece.trimStart());
  }
  return out;
}
/** The details card of a query's scan, as the UI shows a node's details: its rows, the size of its files, and the two
 *  fields of its description that say what it read. The metric "number of partitions read" is never shown: in the UI it
 *  counts year folders, while the narration's partitions are pieces of work. Lines are tagged by what they are. */
export function scanCard(q: Query, max: number): (SparkUiLine & {tag: 'rows' | 'size' | 'filtersHead' | 'filters' | 'schemaHead' | 'schema'})[] {
  const scan = planChain(q).nodes[0], schema = descField(scan, 'ReadSchema'), filters = descField(scan, 'PartitionFilters');
  const schemaLines = `ReadSchema: ${schema}`.length <= max ? [{text: `ReadSchema: ${schema}`, mono: true, tag: 'schema' as const}]
    : [{text: 'ReadSchema:', mono: true, tag: 'schemaHead' as const}, ...wrapAt(schema, max).map((text) => ({text, mono: true, tag: 'schema' as const}))];
  return [
    {text: `number of output rows: ${scan.metrics['number of output rows']}`, tag: 'rows'},
    {text: `size of files read: ${scan.metrics['size of files read']}`, tag: 'size'},
    {text: 'PartitionFilters:', mono: true, tag: 'filtersHead'},
    ...wrapAt(filters, max).map((text) => ({text, mono: true, tag: 'filters' as const})),
    ...schemaLines,
  ];
}

// ---- The last picture of scene Again (not built yet). Again must ARRIVE AT EXACTLY THIS: the notebook's five cells, run, with
// their times; on the pane, the count's plan (read, count) beside the write's (read, withColumn, write), whose filter Action
// moved down into the read; both reads reaching 2025's drawer alone; four new files in front of the machine; the camera
// on the whole model (WIDE_VIEW in cells.ts). Scene Proof starts from it. A read's reach runs along the pane's foot over
// 2025's drawer only, and a diagonal ties it up to its read step: no line runs along the foot over another year.
export const PLAN_U = {count: STEP_U - 1.95, write: STEP_U};          // the count's left of the write's, far enough for a third step's name (Again)
export const AGAIN_STEPS = {count: ['read', 'count'], write: ['read', 'withColumn', 'write']} as const;
export const PLAN_V = [0.46, 0.9, 1.34];
/** Where 2025's drawer is under the pane: the reads reach this stretch of the pane's foot. */
export const REACH: [number, number] = [drawerAt(L, Y2025)[0] - L.drawer.w / 2 + 0.04, drawerAt(L, Y2025)[0] + L.drawer.w / 2 - 0.04];
export const fileAt = (c: number): V3 => [slotAt(L, 0, c)[0], 0.02, 1.72];
export const newFiles = (show = 1): SheetView[] => [0, 1, 2, 3].map((c) => ({key: `file${c}`, at: fileAt(c), w: 0.36, h: 0.46, show, stand: 0.22, tint: MONEY, glow: 0}));
/** A plan on the pane: its steps up from the read, and the read's reach over 2025's drawer, tied up to the read by a
 *  diagonal (drawn from the reach up, the way Action draws it as the reach narrows). */
export function planOnPane(key: 'count' | 'write', f = 1, gain = 1.7): {lines: PaneLine[]; nodes: PaneNode[]} {
  const u = PLAN_U[key], steps = AGAIN_STEPS[key];
  const lines: PaneLine[] = [
    {key: `${key}Foot`, pts: [[REACH[0], SOURCE_V], [u, PLAN_V[0] - 0.08]], f, gain},            // a stem's width: it was the read's stem
    {key: `${key}Reach`, pts: [[REACH[0], SOURCE_V], [REACH[1], SOURCE_V]], f, w: 0.024, gain},
    ...steps.slice(1).map((_, k) => ({key: `${key}Stem${k + 1}`, pts: [[u, PLAN_V[k] + 0.08], [u, PLAN_V[k + 1] - 0.08]] as [number, number][], f, gain})),
  ];
  const nodes: PaneNode[] = steps.map((_, k) => ({key: `${key}Step${k}`, at: [u, PLAN_V[k]] as [number, number], shape: 'dot' as const, show: f}));
  return {lines, nodes};
}
export const planLabels = (key: 'count' | 'write', opacity = 1): TextView[] =>
  AGAIN_STEPS[key].map((name, k) => ({key: `${key}StepText${k}`, at: paneAt(L, PLAN_U[key] + 0.2, PLAN_V[k], 0.03), style: 'count' as const, align: 'left' as const, text: name, tint: '#e9e2ff', opacity}));
export function againEndSpark(): SparkState {
  const c = planOnPane('count'), w = planOnPane('write');
  return {machines: machines(L), parts: [], archive: archive(L), pane: planPane(L, 0.34, [...c.lines, ...w.lines], [...c.nodes, ...w.nodes]), sheets: newFiles()};
}
/** The notebook at the end of Again: the five cells, all run, with the times of that run. */
export const againEndCells = (): NotebookCell[] => CODE5.map((code, k) => ({code, show: 1, type: 1, kind: k < 3 ? 'plan' as const : 'work' as const, done: 1, out: secs(TIMES5[k])}));
export const againEndTexts = (): TextView[] => [notebookText(againEndCells(), 1), ...yearTexts(), ...planLabels('count'), ...planLabels('write')];
/** The years on the drawers, all lit (from scene Cells on). */
export const yearTexts = (): TextView[] => yearLabels(L, YEAR0);
