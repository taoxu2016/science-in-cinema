// The Spark kit: the parts every film of the Spark series is built from (Episode 0 and the tutorials), as plain numbers.
// A scene makes one SparkState for any moment of the narration; Parts.tsx draws it. It hangs on the shared model by one
// optional field (ModelState.spark), so the earlier films never see it.
//
// Colour carries meaning, and every colour has a shape as well:
//   VIOLET  planned, not yet run      always dashed
//   CYAN    data being worked on      solid
//   AMBER   crossing the network or going to disk (the cost)
//   MONEY   kept or reused, and results (green)
//   RED     only something gone wrong  (skew is red with a hatch)
//   STEEL   the machinery itself: benches, drawers, the pane's frame. Structure never wears a meaning colour.
import type {CamKey} from '../kit';
import {AMBER, CYAN, MONEY, RED, type BeamView, type TextView, type V3} from '../model';

export {AMBER, CYAN, MONEY, RED};
export const VIOLET = '#a78bff', STEEL = '#9db4c2', PAPER = '#c9d4da';
/** Reserved by the tutorials' curriculum: magenta for adaptive query execution (AQE), yellow for Python (workers, pipes). */
export const MAGENTA = '#ff5fd0', PYTHON = '#f2e04a';

// ---- the parts
/** One core of a machine: a place where a partition lies. */
export type SlotView = {work: number};                 // 0 idle .. 1 working (its core light burns cyan)
/** A machine (an executor): a bench with a row (or rows) of core slots. */
export type MachineView = {
  key: string; at: V3;               // centre of its footprint on the table
  w: number; d: number; h: number;   // size; h is the height of its top
  perRow: number;                    // slots in a row across it (4 slots, perRow 2: two rows of two)
  slots: SlotView[];
  show: number;                      // 0..1: it rises out of the table
  dark?: number;                     // 0..1: this machine alone has gone dark (dead)
  mem?: number;                      // a memory band along its back edge, this full (0..1); leave out for no band
  tray?: number;                     // a disk tray in its front, pulled out this far (0..1); leave out for no tray
  slotX?: number[]; slotW?: number;  // its slots' x from its centre, and their width, when they are not spread evenly over it
                                     // (a machine parting in two keeps its cores where they were: see parting())
  joint?: {side: -1 | 1; open: number};   // a half of a machine parting in two, joined to the other half on this side (-1 left,
                                     // 1 right): its rim there comes as `open` goes 0..1 (0: one bench, no seam); its body reaches that edge
};
/** A partition: a pile of data. It lies in a slot, or is on its way somewhere (`at` is free). */
export type PartView = {
  key: string; at: V3;               // the middle of its foot
  w: number; d: number; h: number;   // the size of a pile of weight 1
  size?: number;                     // its weight (default 1). Its volume is in proportion: skew makes one 5 to 8 times the others
  plan: number;                      // 0..1: its dashed outline (planned, nothing in it yet)
  fill: number;                      // 0..1: how much of it is there (the pile grows inside its outline)
  tint: string;                      // the colour of the pile: CYAN worked on, MONEY kept, AMBER on its way, RED gone wrong
  glow?: number;                     // 0..1: work being done on it right now
  hatch?: number;                    // 0..1: hatched (skew). Always with RED
  dim?: number;                      // 0..1: it lies on a machine that has gone dark, or is out of the story for now
};
/** One drawer of the archive (a year). Pulled out, it shows its columns: thin strips standing side by side. */
export type ArchiveDrawerView = {
  key: string; at: V3;               // the foot of its front face when shut; it pulls out towards the viewer (+z)
  w: number; h: number; deep: number;
  pull: number;                      // how far it is pulled out (world units)
  dim: number;                       // 0..1: pruned away
  cols: number;                      // how many columns it holds (exact: it is counted)
  sweep?: number;                    // columns below this number are lit, the rest lie faint (default: all lit)
  picks?: {i: number; out: number}[];   // the columns the plan reads: out 0..1 lifts one up and forward, with a dashed violet edge
  rest?: number;                     // 0..1: the columns not picked go dark
  show?: number;
  colw?: number[];                   // the columns' widths, as shares of the drawer (a drawing counts as a claim: measured shares only).
                                     // Left out: `cols` thin strips of one width (Episode 0)
  files?: DrawerFiles;               // its files, shown while it is pulled out (Episode 3). Left out: no files are drawn
};
/** The files of an open drawer: a cut across its columns (a Parquet file holds every column for its rows), as `n` equal
 *  slabs along its depth, the first at the front. Thin steel lines divide them (show 0..1); lit[s] 0..1 lights file s
 *  (its outline brightens, its top takes a faint cyan wash: its bytes are being counted). Equal files are drawn equal. */
export type DrawerFiles = {n: number; show: number; lit?: number[]};
/** A line on the pane, in the pane's own coordinates: u across from its middle, v up from its bottom edge (world units). */
export type PaneLine = {key: string; pts: [number, number][]; f: number; tint?: string; dash?: boolean; w?: number; opacity?: number; gain?: number;
  bow?: number;                      // bow: a line of two points drawn as an arc rising this far (the shuffle's traffic)
  on?: number; off?: number};        // a dashed line's dash and gap (default 0.12 and 0.085; a small outline wants finer dashes)
/** A mark on the pane. dot: a step of the plan. box: a planned partition (dashed). card: a recipe (lineage). */
export type PaneNode = {key: string; at: [number, number]; shape: 'dot' | 'box' | 'card'; show: number; tint?: string; size?: number; lit?: number};
/** The plan pane (the driver): glass standing over the back of the table. What is drawn on it has not happened. */
export type PlanPaneView = {
  at: V3;                            // the middle of its bottom edge
  w: number; h: number; tilt: number;   // tilt: degrees it leans back
  show: number;
  lit: number;                       // 0 a faint outline .. 1 awake
  lines: PaneLine[]; nodes: PaneNode[];
  draw?: number;                     // 0..1: its frame draws itself, as a line running round it; the glass and the feet come once it is round
};
/** A line through the air, in world coordinates: a thread from the plan down to the thing it means. */
export type PathView = {key: string; pts: V3[]; f: number; tint?: string; dash?: boolean; w?: number; opacity?: number; gain?: number};
/** The disk: a dark slab let into the table. Piles sink into it and climb back. */
export type DiskView = {key: string; at: V3; w: number; d: number; show: number; glow?: number};
/** A small number: a partial total (one group's sum within one partition). It lies in a slot, or is on its way across the network. */
export type ChipView = {key: string; at: V3; w: number; d: number; tint: string; show: number; lit?: number};
/** A Python worker (the tutorials' Python cameo): a small box on the table beside an executor, its rim in Python's yellow.
 *  It rises out of the table (show), and its rim glows while it runs your function (lit). It is drawn without a count: Spark
 *  starts and reuses workers as it needs them. Its pipe to the executor is a PathView; batches on it are ChipViews. */
export type WorkerView = {key: string; at: V3; w: number; d: number; h: number; show: number; lit?: number; tint?: string};
/** A sheet of paper with a list on it: the lookup card (the directory). stand 0 lying flat .. 1 upright, facing the viewer. */
export type SheetView = {key: string; at: V3; w: number; h: number; show: number; stand?: number; glow?: number; tint?: string};

/** Many small things at once (Episode 3: 2,000 folders and their 8,000 files, 250 pieces, 200 shuffle slots). The pen draws
 *  at most 9,000 boxes a frame, and one dashed outline costs dozens, so a field is drawn with its own two instanced meshes
 *  (up to FIELD_MAX boxes) and never takes lines from the rest of the picture. Each item is a small rectangle: lying on the
 *  table (`on: 'table'`: at [x, z], w across, d deep) or on the pane (`on: 'pane'`: at [u, v] in the pane's own coordinates,
 *  w across, d up its face). Its outline is a line of light (gain 0: none), dashed while it is planned; on the table it can
 *  have a dark floor; its blocks are what lies in it (a folder's files, a piece's caps, a pile), each a block of light. */
export type FieldView = {key: string; on: 'table' | 'pane'; items: FieldItem[];
  line?: number;                     // the outlines' width (default 0.006)
  dash?: [number, number];           // a dashed outline's dash and gap (default 0.02 and 0.014)
  y?: number};                       // a table field's height (default 0.012: just above the table)
export type FieldItem = {at: [number, number]; w: number; d: number;
  gain: number;                      // its outline's brightness (0: none)
  tint?: string;                     // its outline's colour (default STEEL)
  dash?: boolean;                    // dashed: planned (give it VIOLET)
  floor?: number;                    // 0..1: a dark tile under it (table only)
  blocks?: FieldBlock[]};
/** A block of light in an item: at is from the item's middle, w across, d deep (or up the pane), h high (off the glass). */
export type FieldBlock = {at: [number, number]; w: number; d: number; h: number; tint: string; gain: number};
export const FIELD_MAX = 40000;

export type SparkState = {
  origin?: V3; scale?: number;       // a whole table drawn somewhere else (before and after, side by side)
  dim?: number;                      // 0..1: everything dims but the plan pane
  machines: MachineView[]; parts: PartView[]; archive: ArchiveDrawerView[];
  pane?: PlanPaneView; paths?: PathView[]; disks?: DiskView[]; sheets?: SheetView[]; chips?: ChipView[]; workers?: WorkerView[];
  fields?: FieldView[];              // drawn last, with their own meshes (Episode 3). Left out: none
};

// ---- the layout: where everything stands. Every count is a parameter.
export type SparkLayout = {
  machines: number; cores: number; perRow: number;
  pitch: number; bench: {w: number; d: number; h: number}; benchZ: number;
  part: {w: number; d: number; h: number};
  drawers: number; cols: number; drawer: {w: number; h: number; deep: number; pitch: number; pull: number}; archiveZ: number;
  pane: {w: number; h: number; y: number; z: number; tilt: number};
  disk: {z: number; d: number};
  frontZ: number;                    // where results stand, in front of the machines
  colw?: number[];                   // the columns' widths as shares of a drawer, when they differ (see ArchiveDrawerView.colw)
};
/** A layout for `machines` machines of `cores` cores, the archive behind them and the pane over the archive.
 *  Episode 0: sparkLayout() (5 x 4, ten drawers of forty columns). A close-up tutorial: sparkLayout({machines: 2, drawers: 0}). */
export function sparkLayout(o: Partial<Pick<SparkLayout, 'machines' | 'cores' | 'perRow' | 'drawers' | 'cols'>> = {}): SparkLayout {
  const machines = o.machines ?? 5, cores = o.cores ?? 4, perRow = o.perRow ?? cores, rows = Math.ceil(cores / perRow);
  const w = 0.27 + perRow * 0.44, d = 0.5 + rows * 0.86, pitch = w + 0.33;
  const span = (machines - 1) * pitch + w, drawers = o.drawers ?? 10;
  const dp = drawers ? Math.min(1.4, Math.max(1.0, span / drawers)) : 1.12;
  const width = Math.max(span, drawers * dp - 0.12);
  return {
    machines, cores, perRow, pitch, bench: {w, d, h: 0.42}, benchZ: 0.5,
    part: {w: 0.3, d: 0.62, h: 0.3},
    drawers, cols: o.cols ?? 40, drawer: {w: dp - 0.12, h: 0.52, deep: 1.7, pitch: dp, pull: 1.5}, archiveZ: -2.5,
    pane: {w: width + 0.5, h: 2.5, y: 1.05, z: -3.3, tilt: 14},
    disk: {z: 3.3, d: 0.7},
    frontZ: 2.55,
  };
}
/** How wide the model is. */
export const spanOf = (L: SparkLayout) => L.pane.w - 0.5;

// ---- where things are
export const machineAt = (L: SparkLayout, m: number): V3 => [(m - (L.machines - 1) / 2) * L.pitch, 0, L.benchZ];
/** A slot's place on its machine, from the machine's centre: [x, z]. Slot 0 is at the back left. */
export function slotOffset(w: number, d: number, perRow: number, n: number, c: number): [number, number] {
  const rows = Math.ceil(n / perRow), col = c % perRow, row = Math.floor(c / perRow);
  const usable = d - 0.3;            // the back 0.3 of a machine is its memory band and core lights
  return [(col - (perRow - 1) / 2) * ((w - 0.27) / perRow + 0.02), -d / 2 + 0.3 + (row + 0.5) * (usable / rows) - 0.02];
}
/** The middle of a slot, on the bench top: where a partition's foot stands. */
export function slotAt(L: SparkLayout, m: number, c: number): V3 {
  const at = machineAt(L, m), [x, z] = slotOffset(L.bench.w, L.bench.d, L.perRow, L.cores, c);
  return [at[0] + x, L.bench.h, at[2] + z];
}
export const drawerAt = (L: SparkLayout, i: number): V3 => [(i - (L.drawers - 1) / 2) * L.drawer.pitch, 0, L.archiveZ];
/** A point on the pane, from the pane's own coordinates (u across, v up its face); n lifts it off the glass. */
export function paneAt(L: SparkLayout, u: number, v: number, n = 0): V3 {
  const a = (L.pane.tilt * Math.PI) / 180;
  return [u, L.pane.y + v * Math.cos(a) + n * Math.sin(a), L.pane.z - v * Math.sin(a) + n * Math.cos(a)];
}
/** Column i of a drawer: its x from the drawer's middle. */
export const columnX = (w: number, cols: number, i: number) => (i - (cols - 1) / 2) * ((w - 0.14) / cols);
/** Columns of different widths (colw: shares of the drawer, in order): each one's middle (x from the drawer's middle) and width.
 *  A share too thin to see is drawn `least` wide; the widest column gives up the difference. */
export function columnSpans(w: number, colw: number[], least = 0.022, gap = 0.014): {x: number; w: number}[] {
  const inner = w - 0.14, sum = colw.reduce((a, b) => a + b, 0), raw = colw.map((s) => (s / sum) * inner);
  const wide = raw.indexOf(Math.max(...raw)), extra = raw.reduce((a, r, i) => a + (i !== wide && r < least ? least - r : 0), 0);
  const ws = raw.map((r, i) => (i === wide ? r - extra : Math.max(r, least)));
  let x = -inner / 2;
  return ws.map((cw) => { const s = {x: x + cw / 2, w: Math.max(0.006, cw - gap)}; x += cw; return s; });
}
/** How far a picked column lifts out of its drawer (and comes forward: 0, so it never cuts through the drawer's front). */
export const PICK = {up: 0.4, fwd: 0};
/** The near top corner of a picked column: where its name is pinned. */
export function columnTip(L: SparkLayout, drawer: number, i: number, pull: number, out: number): V3 {
  const at = drawerAt(L, drawer);
  return [at[0] + columnX(L.drawer.w, L.cols, i), 0.36 + PICK.up * out, at[2] + pull - 0.06 + PICK.fwd * out];
}

// ---- state builders: the parts in their usual places
type Per<T> = T | ((i: number, j: number) => T);
const per = <T,>(x: Per<T> | undefined, i: number, j: number, otherwise: T): T => (x === undefined ? otherwise : typeof x === 'function' ? (x as (i: number, j: number) => T)(i, j) : x);

/** Every machine. work(m, c): how hard core c of machine m is working; dark(m): that machine has gone dark. */
export function machines(L: SparkLayout, o: {show?: Per<number>; work?: Per<number>; dark?: Per<number>; mem?: Per<number>; tray?: Per<number>} = {}): MachineView[] {
  return Array.from({length: L.machines}, (_, m) => ({
    key: `machine${m}`, at: machineAt(L, m), ...L.bench, perRow: L.perRow, show: per(o.show, m, 0, 1), dark: per(o.dark, m, 0, 0),
    slots: Array.from({length: L.cores}, (_, c) => ({work: per(o.work, m, c, 0)})),
    ...(o.mem !== undefined ? {mem: per(o.mem, m, 0, 0)} : {}), ...(o.tray !== undefined ? {tray: per(o.tray, m, 0, 0)} : {}),
  }));
}

/** A machine parting in two, in place: `one` (a bench of n cores) at u = 0, as two halves that cover it exactly, with its
 *  cores where they were; the machines `two` at u = 1 (cores 0 .. n/2 - 1 of `one` on the first, the rest on the second).
 *  `open` brings the seam down its middle (0: no seam); bring it to 1 before the halves move. The halves' slots and their
 *  lights are `two`'s. At u = 1 use `two` itself: it is the same picture. (Episode 2: the local machine becomes two executors.) */
export function parting(one: MachineView, two: [MachineView, MachineView], u: number, open: number): MachineView[] {
  const n = one.slots.length, k = n / 2, mix = (a: number, b: number) => a + (b - a) * u;
  const slotWidth = (m: MachineView) => (m.w - 0.27) / m.perRow - 0.08;
  return two.map((to, h): MachineView => {
    const w0 = one.w / 2, x0 = one.at[0] + (h === 0 ? -1 : 1) * (w0 / 2);
    const at: V3 = [mix(x0, to.at[0]), mix(one.at[1], to.at[1]), mix(one.at[2], to.at[2])];
    const slotX = Array.from({length: k}, (_, c) => {
      const was = one.at[0] + slotOffset(one.w, one.d, one.perRow, n, h * k + c)[0], is = to.at[0] + slotOffset(to.w, to.d, to.perRow, to.slots.length, c)[0];
      return mix(was, is) - at[0];
    });
    return {...to, at, w: mix(w0, to.w), slotX, slotW: mix(slotWidth(one), slotWidth(to)), joint: {side: h === 0 ? 1 : -1, open}};
  });
}

/** The states a partition can be in. Mix two with `between` while it changes. */
export type PartLook = Pick<PartView, 'plan' | 'fill' | 'tint'> & Partial<Pick<PartView, 'glow' | 'hatch' | 'size' | 'dim'>>;
export const PART = {
  none: {plan: 0, fill: 0, tint: CYAN} as PartLook,
  planned: {plan: 1, fill: 0, tint: CYAN} as PartLook,                    // a dashed violet outline, nothing in it
  working: {plan: 0, fill: 1, tint: CYAN, glow: 1} as PartLook,
  kept: {plan: 0, fill: 1, tint: MONEY} as PartLook,
  moving: {plan: 0, fill: 1, tint: AMBER} as PartLook,                    // on its way to disk or across the network
  skewed: (size: number): PartLook => ({plan: 0, fill: 1, tint: RED, hatch: 1, size}),
};
/** A partition part of the way from one look to another (t 0..1). */
export function between(a: PartLook, b: PartLook, t: number): PartLook {
  const n = (x: number | undefined, y: number | undefined, d: number) => (x ?? d) + ((y ?? d) - (x ?? d)) * t;
  return {plan: n(a.plan, b.plan, 0), fill: n(a.fill, b.fill, 0), tint: t < 0.5 ? (a.fill > 0.01 ? a.tint : b.tint) : (b.fill > 0.01 ? b.tint : a.tint),
    glow: n(a.glow, b.glow, 0), hatch: n(a.hatch, b.hatch, 0), size: n(a.size, b.size, 1), dim: n(a.dim, b.dim, 0)};
}
/** The partition of core c of machine m, lying in its slot (or at `at`, on its way somewhere). */
export const partition = (L: SparkLayout, m: number, c: number, look: PartLook, at?: V3): PartView =>
  ({key: `part${m}-${c}`, at: at ?? slotAt(L, m, c), ...L.part, ...look});
/** A partition in every slot. look(m, c) may return null for an empty slot. */
export function partitions(L: SparkLayout, look: (m: number, c: number) => PartLook | null): PartView[] {
  const out: PartView[] = [];
  for (let m = 0; m < L.machines; m++) for (let c = 0; c < L.cores; c++) {
    const k = look(m, c);
    if (k && (k.plan > 0.004 || k.fill > 0.004)) out.push(partition(L, m, c, k));
  }
  return out;
}

/** The archive: a drawer for each year. Each option may be a number for all drawers or a function of the drawer. */
export function archive(L: SparkLayout, o: {pull?: Per<number>; dim?: Per<number>; sweep?: Per<number>; rest?: Per<number>; show?: Per<number>; picks?: (i: number) => {i: number; out: number}[] | undefined;
  files?: (i: number) => DrawerFiles | undefined} = {}): ArchiveDrawerView[] {
  return Array.from({length: L.drawers}, (_, i) => ({
    key: `year${i}`, at: drawerAt(L, i), w: L.drawer.w, h: L.drawer.h, deep: L.drawer.deep, cols: L.cols,
    pull: per(o.pull, i, 0, 0), dim: per(o.dim, i, 0, 0), show: per(o.show, i, 0, 1), rest: per(o.rest, i, 0, 0),
    sweep: per(o.sweep, i, 0, L.cols), ...(o.picks?.(i) ? {picks: o.picks(i)} : {}), ...(L.colw ? {colw: L.colw} : {}),
    ...(o.files?.(i) ? {files: o.files(i)} : {}),
  }));
}
/** File s of n in drawer i, pulled out `pull`: the middle of its top (where its bytes rise from), and its depth. */
export function fileSlab(L: SparkLayout, i: number, s: number, n: number, pull: number): {at: V3; deep: number} {
  const at = drawerAt(L, i), z0 = at[2] + 0.1, z1 = at[2] + pull - 0.06, deep = (z1 - z0) / n;
  return {at: [at[0], FILE_TOP, z1 - (s + 0.5) * deep], deep};
}
/** The height of the columns' tops in an open drawer: the files' lines lie just above it. */
export const FILE_TOP = 0.366;
/** The year on the front of each drawer (invented example data). size: the height of the figures on the model. */
export function yearLabels(L: SparkLayout, first: number, o: {pull?: Per<number>; opacity?: Per<number>} = {}): TextView[] {
  return Array.from({length: L.drawers}, (_, i) => {
    const at = drawerAt(L, i);
    return {key: `yearText${i}`, at: [at[0], L.drawer.h * 0.56, at[2] + per(o.pull, i, 0, 0) + 0.04] as V3, style: 'cell' as const, text: String(first + i), tint: '#c7d6de', world: 0.17, opacity: per(o.opacity, i, 0, 1)};
  });
}

/** The plan pane, empty. Add lines and nodes to it. */
export const planPane = (L: SparkLayout, lit: number, lines: PaneLine[] = [], nodes: PaneNode[] = [], show = 1): PlanPaneView =>
  ({at: [0, L.pane.y, L.pane.z], w: L.pane.w, h: L.pane.h, tilt: L.pane.tilt, show, lit, lines, nodes});
/** Where on the pane the mark for a slot stands: straight above the slot, on the pane's bottom band. */
export const NODE_V = 0.3;
export const slotOnPane = (L: SparkLayout, m: number, c: number): [number, number] => [slotAt(L, m, c)[0], NODE_V];
/** A mark on the pane for every slot: recipe cards (lineage), or the boxes of planned partitions. show(m, c): 0..1. */
export function slotNodes(L: SparkLayout, shape: 'card' | 'box', show: (m: number, c: number) => number, lit?: (m: number, c: number) => number): PaneNode[] {
  const out: PaneNode[] = [];
  for (let m = 0; m < L.machines; m++) for (let c = 0; c < L.cores; c++) {
    const s = show(m, c);
    if (s > 0.004) out.push({key: `${shape}${m}-${c}`, at: slotOnPane(L, m, c), shape, show: s, ...(lit ? {lit: lit(m, c)} : {})});
  }
  return out;
}
/** The plain shuffle as the plan sees it: an arc on the pane from every machine to every other. Give it RED once it is shown to be the costly way: it never happens on the table.
 *  bow: how high the shortest arc rises, and how much more for each machine further (keep them clear of what else is on the pane). */
export function paneShuffle(L: SparkLayout, f: number, tint: string, v = 0.75, bow: [number, number] = [0.25, 0.3], opacity = 1): PaneLine[] {
  const out: PaneLine[] = [];
  for (let a = 0; a < L.machines; a++) for (let b = a + 1; b < L.machines; b++)
    out.push({key: `sim${a}-${b}`, pts: [[machineAt(L, a)[0], v], [machineAt(L, b)[0], v]], f, tint, dash: true, bow: bow[0] + bow[1] * (b - a), opacity});
  return out;
}
/** A shuffle on the table: an arc from every machine to every other, as beams (give them AMBER). */
export function shuffleArcs(L: SparkLayout, f: Per<number>, tint: string = AMBER, opacity = 1): BeamView[] {
  const out: BeamView[] = [], y = L.bench.h + 0.25;
  for (let a = 0; a < L.machines; a++) for (let b = 0; b < L.machines; b++) if (a !== b) {
    const p = machineAt(L, a), q = machineAt(L, b);
    out.push({key: `shuffle${a}-${b}`, from: [p[0], y, p[2] - 0.1], to: [q[0], y, q[2] + 0.1], f: per(f, a, b, 1), opacity, tint, lift: 0.35 + 0.22 * Math.abs(a - b), gain: 1.7});
  }
  return out;
}
/** Broadcast: a copy of a sheet on its way from `from` to each machine (f(m): 0 at the start, 1 lying on the machine). */
export function broadcast(L: SparkLayout, from: V3, f: (m: number) => number, size: {w: number; h: number} = {w: 0.5, h: 0.34}): SheetView[] {
  return Array.from({length: L.machines}, (_, m) => {
    const to = machineAt(L, m), u = f(m), e = u * u * (3 - 2 * u);
    return {key: `copy${m}`, at: [from[0] + (to[0] - from[0]) * e, from[1] + (L.bench.h + 0.02 - from[1]) * e + Math.sin(Math.PI * u) * 0.9, from[2] + (to[2] - L.bench.d / 2 + 0.16 - from[2]) * e] as V3,
      ...size, show: u > 0.001 ? 1 : 0, stand: 1 - e};
  });
}
/** The disk slab, across the front of the table. */
export const disk = (L: SparkLayout, show: number, glow = 0): DiskView => ({key: 'disk', at: [0, 0, L.disk.z], w: spanOf(L) - 1.4, d: L.disk.d, show, glow});
/** Where the five small numbers of a partition lie (one for each of n groups): [x, z] on the table plane of its slot. */
export function tileSpots(L: SparkLayout, m: number, c: number, n: number): [number, number][] {
  const at = slotAt(L, m, c);
  return Array.from({length: n}, (_, k) => [at[0], at[2] + (k - (n - 1) / 2) * (L.part.d / n)] as [number, number]);
}
/** Where small number k of n lies in a slot: they lie one behind another, in the order of the totals they will join. */
export function chipAt(L: SparkLayout, m: number, c: number, k: number, n: number): V3 {
  const at = slotAt(L, m, c);
  return [at[0], at[1] + 0.012, at[2] + (k - (n - 1) / 2) * (L.part.d / n)];
}
/** A small number in its slot. Move it by giving `at`. */
export const chip = (L: SparkLayout, m: number, c: number, k: number, n: number, o: {show: number; tint?: string; lit?: number; at?: V3}): ChipView =>
  ({key: `chip${m}-${c}-${k}`, at: o.at ?? chipAt(L, m, c, k, n), w: L.part.w - 0.04, d: (L.part.d / n) * 0.7, tint: o.tint ?? CYAN, show: o.show, lit: o.lit ?? 0});
/** Where the bar of result r of n stands, in front of the machines. pitch: how far apart the bars stand. */
export const totalAt = (L: SparkLayout, r: number, n: number, pitch = 1.1): V3 => [(r - (n - 1) / 2) * pitch, 0, L.frontZ];
/** The final totals: bars in front of the machines. heights in world units. look(r): PART.planned while it is only planned, then
 *  {...PART.kept, fill} as it grows (green: a result). */
export const totals = (L: SparkLayout, heights: number[], look: (r: number) => PartLook, pitch = 1.1): PartView[] =>
  heights.map((h, r) => ({key: `total${r}`, at: totalAt(L, r, heights.length, pitch), w: 0.56, d: 0.3, h, ...look(r)}));
/** Code in the dark margin beside the model (tutorials): real text, left of the table. Use with the `withCode` camera. */
export const codeMargin = (L: SparkLayout, text: string, o: {full?: string; opacity?: number; cursor?: boolean; sub?: string} = {}): TextView =>
  ({key: 'code', at: [-spanOf(L) / 2 - 0.9, 1.0, 0.6], style: 'code', align: 'left', dx: -620, text, opacity: o.opacity ?? 1, ...(o.full ? {full: o.full} : {}), ...(o.cursor ? {cursor: true} : {}), ...(o.sub ? {sub: o.sub} : {})});

// ---- packing on the pane (Episode 3): how the driver cuts files into pieces before a row is read. All in the pane's own
// coordinates (u across from its middle, v up from its bottom edge), at whatever scale the scene chooses (pane units a MB).
// A file, as the driver counts it, is a bar of its bytes (cyan, faint: a size, not receipts) with its opening cost on its
// end (a steel cap: not data). A piece is a dashed violet outline: planned, empty until files go in. Levels (the 4 MB floor,
// the 128 MB ceiling) are steel lines across. Only pane lines: the pane draws them, and episodes 04 to 06 can reuse them.
/** Which way a block or an outline points on the pane: angle in degrees, 0 standing up, 90 lying, pointing right. */
export const packDir = (angle: number): [number, number] => [Math.sin((angle * Math.PI) / 180), Math.cos((angle * Math.PI) / 180)];
/** A block h long from its foot (u, v, the middle of its foot), w wide, pointing at `angle` (0: standing from v to v + h):
 *  a file's bytes (cyan), or its opening cost (a steel cap). A gap of `gap` is left at each end, so blocks laid end to end
 *  still read as separate. */
export function packBlock(key: string, u: number, v: number, w: number, h: number, kind: 'bytes' | 'cap', o: {opacity?: number; lit?: number; gap?: number; angle?: number} = {}): PaneLine[] {
  const gap = Math.min(o.gap ?? 0.003, h / 4), op = o.opacity ?? 1, lit = o.lit ?? 0, [du, dv] = packDir(o.angle ?? 0);
  if (h < 0.002 || op < 0.01) return [];
  return [{key, pts: [[u + du * gap, v + dv * gap], [u + du * (h - gap), v + dv * (h - gap)]], f: 1, tint: kind === 'bytes' ? CYAN : STEEL, dash: false, w,
    gain: kind === 'bytes' ? 0.5 + 0.9 * lit : 0.85 + 0.9 * lit, ...(op < 0.999 ? {opacity: op} : {})}];
}
/** A piece's outline, w wide and h long from its foot (u, v, the middle of its foot), pointing at `angle` (0: standing);
 *  dashed (planned), drawn round from its foot as far as f. */
export function packOutline(key: string, u: number, v: number, w: number, h: number, o: {f?: number; opacity?: number; lit?: number; tint?: string; dash?: boolean; angle?: number} = {}): PaneLine {
  const [du, dv] = packDir(o.angle ?? 0), nu = dv * (w / 2), nv = -du * (w / 2), op = o.opacity ?? 1;
  const pts: [number, number][] = [[u - nu, v - nv], [u + nu, v + nv], [u + nu + du * h, v + nv + dv * h], [u - nu + du * h, v - nv + dv * h], [u - nu, v - nv]];
  return {key, pts, f: o.f ?? 1, tint: o.tint ?? VIOLET, dash: o.dash ?? true, w: 0.016,
    gain: 1.45 + 0.9 * (o.lit ?? 0), on: 0.05, off: 0.036, ...(op < 0.999 ? {opacity: op} : {})};
}
/** A level across the pane at v, from u0 to u1, drawn from u0 as far as f: the 4 MB floor, the 128 MB ceiling. */
export function packLevel(key: string, u0: number, u1: number, v: number, o: {f?: number; opacity?: number; lit?: number; tint?: string} = {}): PaneLine {
  const op = o.opacity ?? 1;
  return {key, pts: [[u0, v], [u1, v]], f: o.f ?? 1, tint: o.tint ?? STEEL, dash: false, w: 0.014, gain: 1.1 + 0.9 * (o.lit ?? 0), ...(op < 0.999 ? {opacity: op} : {})};
}
/** A core drawn on the pane, as a diagram (more cores than the table has): a small square, steel when idle, cyan when
 *  it has work (work 0..1). */
export function packMark(key: string, u: number, v: number, o: {show?: number; work?: number; size?: number} = {}): PaneLine[] {
  const s = o.size ?? 0.07, show = o.show ?? 1, work = o.work ?? 0;
  if (show < 0.01) return [];
  return [{key, pts: [[u - s / 2, v], [u + s / 2, v]], f: 1, tint: mixHex(STEEL, CYAN, Math.min(1, work * 2)), dash: false, w: s, gain: (0.55 + 1.3 * work) * show}];
}
/** a + (b - a) t, for two colours written #rrggbb. */
export function mixHex(a: string, b: string, t: number): string {
  const c = (h: string, i: number) => parseInt(h.slice(1 + 2 * i, 3 + 2 * i), 16);
  return '#' + [0, 1, 2].map((i) => Math.round(c(a, i) + (c(b, i) - c(a, i)) * Math.min(1, Math.max(0, t))).toString(16).padStart(2, '0')).join('');
}

// ---- camera presets: boom-camera keys without a time. Add `t`, and subtract the drift as the scenes of episode 3 do.
export type View = Omit<CamKey, 't'>;
const fit = (L: SparkLayout, extra = 0) => 7.2 + (spanOf(L) + extra) * 1.2;      // far enough to hold the width with a 120 px margin
export const CAM = {
  /** The whole table: archive, machines, pane, and the front where results stand. */
  whole: (L: SparkLayout): View => ({target: [0, 0.9, -0.9], az: 6, el: 26, dist: fit(L)}),
  /** Close on the plan pane, square to it. */
  pane: (L: SparkLayout): View => ({target: [0, 1.3, -1.4], az: 4, el: 21, dist: fit(L) * 0.96}),
  /** Close on one machine (and its neighbours' edges). */
  machine: (L: SparkLayout, m: number): View => ({target: [machineAt(L, m)[0], 0.55, L.benchZ - 0.15], az: 16, el: 34, dist: 7.2}),
  /** Close on one drawer of the archive, pulled out. */
  drawer: (L: SparkLayout, i: number): View => ({target: [drawerAt(L, i)[0] - 0.55, 0.62, L.archiveZ + 0.75], az: 17, el: 36, dist: 6.6}),
  /** The model on the right, the left third dark for the code margin. */
  withCode: (L: SparkLayout): View => ({target: [-spanOf(L) * 0.24, 0.95, -1.15], az: 7, el: 26, dist: fit(L, spanOf(L) * 0.42)}),
  /** Two tables side by side (before and after): the second SparkState has origin [sideBySide.offset(L), 0, 0], and the first minus that. */
  sideBySide: (L: SparkLayout): View => ({target: [0, 0.95, -1.15], az: 0, el: 30, dist: fit(L, spanOf(L) + 1.6)}),
  /** Half the distance between the two tables of sideBySide. */
  offset: (L: SparkLayout) => spanOf(L) / 2 + 0.8,
};
