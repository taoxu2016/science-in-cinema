import {clamp, ease, lerp} from '../../story/kit';
import type {V3} from '../../story/model';
import {AMBER, MONEY, STEEL, VIOLET, machineAt, type FieldBlock, type FieldItem, type FieldView, type SheetView} from '../../story/spark/model';
import {EXEC, L} from '../spark03/stage';
import UI from '../../../public/spark04/ui.json';

// Episode 4's additions to the Spark kit: a shuffle's files, as they lie in the executors' trays and as they are opened on the
// table. All of them are builders on the kit's own parts (SheetView, FieldView): no renderer change. Episodes 05 and 06 can
// import them from here.
//
// The files are this run's own (demos/spark/ep04_checks.py, section 2, saved in public/spark04/ui.json files.outputs): the demo
// read the four map tasks' data, index and checksum files from the executors' disks. Every segment is drawn at its own
// compressed bytes, and every store at its own place.

// ---- the four map tasks' files
export type Segment = {bytes: number; raw: number; stores: string[]};
export type MapFile = {map: number; index: number; executor: string; dataBytes: number; indexBytes: number; checksumBytes: number;
  checksums: number; offsets: number[]; segments: Segment[]};
/** The four data files (with their indexes and checksums), by the map task's index: the order the rows lie in on the table. */
export const FILES: MapFile[] = (UI.files.outputs as unknown as MapFile[]).slice().sort((a, b) => a.index - b.index);
export const SEGMENTS = FILES[0].segments.length;                        // 200: one for each shuffle partition
/** The store the scene follows (invented example data, never said), and its segment in every file (ui.json files.storesEach). */
const EACH = UI.files.storesEach as unknown as Record<string, [number, number][]>;
export const STORE = Object.keys(EACH)[0];                               // "S-1042"
export const SEG = EACH[STORE][0][0];                                     // 49
if (EACH[STORE].some(([j]) => j !== SEG)) throw new Error(`${STORE} is not in the same segment of every file`);
/** Where that store's partial total stands in its segment, in each file (its mark: 0 the first). */
export const STORE_AT = FILES.map((f) => f.segments[SEG].stores.indexOf(STORE));

// ---- the trays: the files each map task left on its executor's disk. The kit's tray (Parts.tsx): its floor lies at y 0.15 to
// 0.16 and reaches from z 1.11 to 1.11 + 0.5 x pull, 0.59 wide. Episode 3 stood its two data files in it, 0.2 x 0.26, leaning
// back (stand 0.55). Here each map task's three files stand side by side: its data file, its index and its checksum. By
// bytes the index and the checksum are each a twenty-sixth of the data file (1,608 and 1,600 B against about 42 KB), so they
// are drawn a fifth as wide and a fifth as high.
export const TRAY = {floor: 0.16, back: 1.11, deep: 0.5};
export const SHEET = {data: {w: 0.2, h: 0.26}, small: {w: 0.04, h: 0.052}, stand: 0.55, gap: 0.004, between: 0.02};
export type FileKind = 'data' | 'index' | 'sum';
export const KINDS: FileKind[] = ['data', 'index', 'sum'];
/** The map tasks on each executor (by index), in index order: this run put 0 and 2 on executor 1, and 1 and 3 on executor 0. */
export const ON_EXEC: number[][] = EXEC.map((id) => FILES.filter((f) => f.executor === id).map((f) => f.index));
/** The executor (machine 0 or 1) whose tray holds task i's files. */
export const machineOf = (i: number) => EXEC.indexOf(FILES[i].executor);
const GROUP = SHEET.data.w + 2 * (SHEET.gap + SHEET.small.w);
/** The x of a file's middle in its tray. */
export function trayX(i: number, kind: FileKind): number {
  const m = machineOf(i), k = ON_EXEC[m].indexOf(i);
  const left = machineAt(L, m)[0] + (k === 0 ? -(GROUP + SHEET.between / 2) : SHEET.between / 2);
  if (kind === 'data') return left + SHEET.data.w / 2;
  return left + SHEET.data.w + SHEET.gap + SHEET.small.w / 2 + (kind === 'sum' ? SHEET.gap + SHEET.small.w : 0);
}
export const sizeOf = (kind: FileKind) => (kind === 'data' ? SHEET.data : SHEET.small);
/** A file standing in its tray (pull: how far the tray is out): every file's foot on one line, as Episode 3's two stood. */
export function traySheet(i: number, kind: FileKind, pull = 1): {at: V3; stand: number} {
  const {h} = sizeOf(kind), up = Math.sin((Math.PI / 2) * SHEET.stand), back = Math.cos((Math.PI / 2) * SHEET.stand);
  const foot = TRAY.back + TRAY.deep * pull - 0.24 + (SHEET.data.h / 2) * back;
  return {at: [trayX(i, kind), TRAY.floor + 0.004 + (h / 2) * up, foot - (h / 2) * back], stand: SHEET.stand};
}
/** How lit the files stand in the trays when nothing is happening to them. */
export const TRAY_GLOW = 0.2;
/** One file's look: null when it is not drawn (it has left the tray, or is not yet there); a pose when it is on its way. */
export type FileLook = {glow?: number; show?: number; at?: V3; stand?: number; w?: number; h?: number; tint?: string} | null;
/** The twelve files: each map task's data file, index and checksum, in its executor's tray unless the look moves it. */
export function trayFiles(look: (i: number, kind: FileKind) => FileLook, pull = 1): SheetView[] {
  const out: SheetView[] = [];
  for (const f of FILES) for (const kind of KINDS) {
    const o = look(f.index, kind);
    if (!o || (o.show ?? 1) < 0.004) continue;
    const rest = traySheet(f.index, kind, pull), size = sizeOf(kind);
    out.push({key: `shuffle${kind}${f.index}`, at: o.at ?? rest.at, w: o.w ?? size.w, h: o.h ?? size.h, show: (o.show ?? 1) * Math.min(1, pull * 1.6),
      stand: o.stand ?? rest.stand, tint: o.tint ?? AMBER, glow: o.glow ?? 0});
  }
  return out;
}
/** A file on its way from its tray to a place on the table, where it lies flat (u: 0 in the tray .. 1 lying there). It rises
 *  out of the tray, lies down as it goes, and comes down onto the table. */
export function fileOnItsWay(i: number, kind: FileKind, to: V3, u: number, rise = 0.32): {at: V3; stand: number} {
  const from = traySheet(i, kind), e = ease(0, 1, u), up = Math.sin(Math.PI * clamp(u)) * rise;
  return {at: [lerp(from.at[0], to[0], e), lerp(from.at[1], to[1], e) + up, lerp(from.at[2], to[2], e)], stand: lerp(from.stand, 0, ease(0.05, 0.6, u))};
}

// ---- a data file opened: a row of its 200 segments on the table, in order, each as long as its compressed bytes. The longest
// file reaches from x -3.5 to 3.5; the others are drawn at the same scale, so they end a little short of it (under 0.6%).
// The rows lie in front of the executors, the first at z 2.2, in the order of the map tasks' indexes. A segment holds its
// stores' partial totals as a list: a short line for each store, top to bottom in the order the file holds them.
export const ROW = {x0: -3.5, len: 7, z0: 2.2, pitch: 0.3, d: 0.16, gap: 0.0034};
export const PER_BYTE = ROW.len / Math.max(...FILES.map((f) => f.dataBytes));
export const rowZ = (r: number) => ROW.z0 + r * ROW.pitch;
/** Where segment j of file r starts and ends along its row (x). */
export const segX = (r: number, j: number): [number, number] => [ROW.x0 + FILES[r].offsets[j] * PER_BYTE, ROW.x0 + FILES[r].offsets[j + 1] * PER_BYTE];
export const segMid = (r: number, j: number) => (segX(r, j)[0] + segX(r, j)[1]) / 2;
/** The middle of row r: where its file lies down before it opens. */
export const rowMid = (r: number) => ROW.x0 + (FILES[r].dataBytes * PER_BYTE) / 2;
/** A row squeezed to the width of its sheet (s 0) or opened out (s 1): how far a point lies from the row's middle. */
const SQUEEZE = SHEET.data.w / ROW.len;
const spread = (s: number) => lerp(SQUEEZE, 1, s);
/** The list in a segment w wide and d deep: store k of n as a short line (its middle from the segment's middle, its width and
 *  its depth), top to bottom in the order the file holds them. */
export const LIST = {top: 0.14, used: 0.72, line: 0.5, w: 0.62};
export function markIn(w: number, d: number, n: number, k: number): {x: number; z: number; w: number; d: number} {
  const pitch = (d * LIST.used) / n;
  return {x: 0, z: -d / 2 + d * LIST.top + (k + 0.5) * pitch, w: w * LIST.w, d: pitch * LIST.line};
}
/** The width of segment j of file r as drawn (its bytes, less the gap between segments). */
export const segW = (r: number, j: number) => segX(r, j)[1] - segX(r, j)[0] - ROW.gap;
/** Where store k of segment j of file r stands on the table: the middle of its line. */
export const markAt = (r: number, j: number, k: number): [number, number] =>
  [segMid(r, j), rowZ(r) + markIn(segW(r, j), ROW.d, FILES[r].segments[j].stores.length, k).z];
/** The width of a line of light that looks about 1.6 px wide from this far away. */
export const lineFor = (dist: number) => clamp(0.00064 * dist, 0.0008, 0.008);

export type RowLook = {
  s?: number;                                    // 0 squeezed into its sheet's width at its middle .. 1 opened (default 1)
  lw: number;                                    // its lines' width (lineFor)
  outline: (j: number) => number;                // each segment's outline (gain)
  fill: (j: number) => number;                   // each segment's bytes: a wash of amber (gain)
  marks?: (j: number, k: number) => number;      // each store's partial total: a small mark (gain). Left out: none
  halo?: (j: number, k: number) => number;       // a soft light round a mark: the store being followed (0..1)
  tint?: (j: number) => string;                  // the segment's colour (AMBER; RED while it is damaged)
  skip?: (j: number) => boolean;                 // segments drawn elsewhere (lifted out of the row)
  floor?: number;                                // a dark tile under each segment
  key?: string; y?: number;
};
/** A soft light round a store's line (the store being followed), as bright as `on` (0..1). */
export const halo = (p: {x: number; z: number; w: number; d: number}, lw: number, on: number): FieldBlock =>
  ({at: [p.x, p.z], w: p.w * 1.2 + 7 * lw, d: p.d * 2.5 + 7 * lw, h: 0.002, tint: '#ffd9a8', gain: 0.42 * on});
/** One segment of file r as a field item, at the row's own place or given as {x, z} (lifted out). */
export function segmentItem(r: number, j: number, o: RowLook, at?: {x: number; z: number}, k = spread(o.s ?? 1)): FieldItem {
  const [a, b] = segX(r, j), mid = rowMid(r), s = o.s ?? 1;
  const w = Math.max(0.0004, (b - a - ROW.gap) * k), d = lerp(SHEET.data.h, ROW.d, s);
  const x = at ? at.x : mid + ((a + b) / 2 - mid) * k, z = at ? at.z : rowZ(r), tint = o.tint?.(j) ?? AMBER;
  const blocks: FieldBlock[] = [];
  const fill = o.fill(j);
  // the wash stays inside the outline; squeezed (narrower than its lines), it fills the segment, so the row comes out of its
  // sheet as one amber piece
  if (fill > 0.004) blocks.push({at: [0, 0], w: Math.max(w * 0.8, w - 2 * o.lw), d: Math.max(d * 0.8, d - 2 * o.lw), h: 0.002, tint, gain: fill});
  if (o.marks) {
    const n = FILES[r].segments[j].stores.length;
    for (let m = 0; m < n; m++) {
      const g = o.marks(j, m);
      if (g < 0.004) continue;
      const p = markIn(w, d, n, m), hg = o.halo?.(j, m) ?? 0;
      if (hg > 0.004) blocks.push(halo(p, o.lw, hg));
      blocks.push({at: [p.x, p.z], w: p.w, d: p.d, h: 0.003, tint, gain: g});
    }
  }
  return {at: [x, z], w, d, gain: o.outline(j), tint, floor: o.floor ?? 0.55, blocks};
}
/** A data file opened on the table: its row of segments. */
export function rowField(r: number, o: RowLook): FieldView {
  const k = spread(o.s ?? 1), items: FieldItem[] = [];
  for (let j = 0; j < SEGMENTS; j++) if (!o.skip?.(j)) items.push(segmentItem(r, j, o, undefined, k));
  return {key: o.key ?? `row${r}`, on: 'table', items, line: o.lw, ...(o.y !== undefined ? {y: o.y} : {})};
}

// ---- its index: 201 numbers, where each segment starts and where the last one ends, as a comb of steel ticks along the
// row's back edge (the index is machinery: steel), each at the byte it names
export const TICK = {len: 0.07, long: 0.12, w: 1.3};           // a tick's length; a looked-up tick's; its width, in lines
export const combBack = (r: number) => rowZ(r) - ROW.d / 2 - 0.014;
/** Tick j's x (the start of segment j; tick 200 the end of the file), on a row stretched out as far as s. */
export const tickX = (r: number, j: number, s = 1) => { const mid = rowMid(r), x = ROW.x0 + FILES[r].offsets[j] * PER_BYTE; return mid + (x - mid) * lerp(SHEET.small.w / ROW.len, 1, s); };
export function combField(r: number, o: {s?: number; lw: number; gain: (j: number) => number; len?: (j: number) => number; glow?: (j: number) => number;
  spine: number; key?: string}): FieldView {
  const s = o.s ?? 1, tw = o.lw * TICK.w, items: FieldItem[] = [], back = combBack(r);
  for (let j = 0; j <= SEGMENTS; j++) {
    const g = o.gain(j), len = o.len?.(j) ?? TICK.len;
    if (g < 0.004) continue;
    const blocks: FieldBlock[] = [{at: [0, 0], w: tw, d: len, h: 0.003, tint: STEEL, gain: g}], hg = o.glow?.(j) ?? 0;
    if (hg > 0.004) blocks.unshift({at: [0, 0], w: tw + 8 * o.lw, d: len + 6 * o.lw, h: 0.002, tint: '#dcecf7', gain: 0.25 * hg});   // a soft light round it
    items.push({at: [tickX(r, j, s), back - len / 2], w: tw, d: len, gain: 0, blocks});
  }
  if (o.spine > 0.004) {
    const a = tickX(r, 0, s), b = tickX(r, SEGMENTS, s);
    items.push({at: [(a + b) / 2, back - TICK.len], w: b - a, d: tw, gain: 0, blocks: [{at: [0, 0], w: b - a, d: tw, h: 0.003, tint: STEEL, gain: o.spine}]});
  }
  return {key: o.key ?? `comb${r}`, on: 'table', items, line: o.lw};
}

// ---- its checksum file: a checksum for each segment, as 200 small steel marks under the row, one under each segment. Each
// checksum is the same size (8 bytes), so the marks are equal.
export const SUM = {w: 0.013, d: 0.02, gapZ: 0.034};
export const sumZ = (r: number) => rowZ(r) + ROW.d / 2 + SUM.gapZ;
export function sumField(r: number, o: {s?: number; lw: number; gain: (j: number) => number; tint?: (j: number) => string; key?: string}): FieldView {
  const s = o.s ?? 1, mid = rowMid(r), k = lerp(SHEET.small.w / ROW.len, 1, s), items: FieldItem[] = [];
  for (let j = 0; j < SEGMENTS; j++) {
    const g = o.gain(j);
    if (g < 0.004) continue;
    items.push({at: [mid + (segMid(r, j) - mid) * k, sumZ(r)], w: SUM.w, d: SUM.d, gain: 0,
      blocks: [{at: [0, 0], w: SUM.w * Math.max(0.25, s), d: SUM.d, h: 0.003, tint: o.tint?.(j) ?? STEEL, gain: g}]});
  }
  return {key: o.key ?? `sum${r}`, on: 'table', items, line: o.lw};
}

// ---- the shuffle partitions the segments are for: a dashed violet cell under each segment (planned: nothing in them yet)
export const PARTS_Z = (r: number) => rowZ(r) + ROW.d / 2 + 0.075;
export function partsUnder(r: number, o: {lw: number; gain: (j: number) => number; key?: string}): FieldView {
  const items: FieldItem[] = [];
  for (let j = 0; j < SEGMENTS; j++) {
    const g = o.gain(j);
    if (g < 0.004) continue;
    const [a, b] = segX(r, j);
    items.push({at: [(a + b) / 2, PARTS_Z(r)], w: b - a - ROW.gap * 2, d: 0.07, gain: g, tint: VIOLET, dash: true});
  }
  return {key: o.key ?? `parts${r}`, on: 'table', items, line: o.lw, dash: [0.011, 0.008]};
}

// ---- the totals Spark wrote: a block of 2,000 cells in front of the rows, one for each store, in the order of the segments
// (and in each segment, of the first file), column by column, so that each store's cell stands nearly in front of its segment.
// It is a little narrower than the rows, so that the camera holds it whole.
export const STORES: {name: string; j: number; ks: number[]}[] = FILES[0].segments.flatMap((sg, j) =>
  sg.stores.map((name) => ({name, j, ks: FILES.map((f) => f.segments[j].stores.indexOf(name))})));
if (STORES.some((x) => x.ks.some((k) => k < 0)) || FILES.some((f) => f.segments.reduce((a, sg) => a + sg.stores.length, 0) !== STORES.length))
  throw new Error('The four files do not hold the same stores in the same segments');
export const BLOCK = {cols: 100, rows: Math.ceil(STORES.length / 100), pitch: [0.064, 0.05] as [number, number], z0: 3.42, fill: [0.051, 0.036] as [number, number]};
export const blockAt = (g: number): [number, number] =>
  [(Math.floor(g / BLOCK.rows) + 0.5 - BLOCK.cols / 2) * BLOCK.pitch[0], BLOCK.z0 + ((g % BLOCK.rows) + 0.5) * BLOCK.pitch[1]];
/** The block: each cell's outline (gain) and its green (fill 0..1: how many of its store's four partial totals have come). */
export function totalsField(o: {lw: number; outline: number; fill: (g: number) => number; glow: number; key?: string}): FieldView {
  const items: FieldItem[] = [];
  for (let g = 0; g < STORES.length; g++) {
    const [x, z] = blockAt(g), f = o.fill(g);
    if (o.outline < 0.004 && f < 0.004) continue;
    items.push({at: [x, z], w: BLOCK.fill[0], d: BLOCK.fill[1], gain: o.outline * (1 - 0.5 * f), tint: MONEY,
      blocks: f > 0.004 ? [{at: [0, 0], w: BLOCK.fill[0] - 2 * o.lw, d: BLOCK.fill[1] - 2 * o.lw, h: 0.002, tint: MONEY, gain: f * (0.7 + 0.6 * o.glow)}] : []});
  }
  return {key: o.key ?? 'totals', on: 'table', items, line: o.lw};
}
