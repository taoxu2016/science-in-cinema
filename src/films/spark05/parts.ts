import {ease, lerp, mixHex} from '../../story/kit';
import type {TextView, V3} from '../../story/model';
import {AMBER, CYAN, MAGENTA, STEEL, VIOLET, drawerAt, machineAt, packBlock, packLevel, paneAt, type ChipView, type FieldItem, type FieldView, type PaneLine,
  type PaneNode, type PathView, type SheetView, type WorkerView} from '../../story/spark/model';
import {along} from '../spark02/stages';
import {L, paneWord} from '../spark04/stage';
import {FILES as FILES4, SHEET, TRAY, TRAY_GLOW, type FileKind} from '../spark04/shuffle';
import {fileAt} from '../spark04/dies';

// Episode 5's additions to the Spark kit, all builders on the kit's own parts (no renderer change):
//   - the gauge: the sizes Spark writes down before it plans, on the pane, against its 10 MB limit (Episode 3's packing parts);
//   - the plan's partitions: the sort-merge plan as 200 dashed boxes for each table, on the pane (a FieldView);
//   - the database: a steel case round the directory card (the kit's worker box, in steel);
//   - shuffle files drawn by their bytes at Episode 4's scale: one sheet is Episode 4's data file, so a file of receipts is a
//     stack of sheets.
// Episode 06 can import them from here.

// ---- the directory card and its copies, where Episode 4 left them (spark04/next.ts; stage.ts checks them against its last picture)
export const CARD_AT: V3 = [-2.2, 0.25, -0.8], CARD = {w: 0.6, h: 0.42}, COPY = {w: 0.36, h: 0.25};

// ---- the gauge, at the pane's lower left (u across from its middle, v up from its foot): a steel level for the 10 MB limit
// (spark.sql.autoBroadcastJoinThreshold, 10485760 bytes: Spark's MB are MiB) and a bar for an estimate, standing from the foot.
// Linear: one level's height is 10 MB. An estimate too small to see is drawn as a hairline (HAIR); one too large runs off the
// top of the pane, cut at TOP, out of the frame.
export const LIMIT = 10 * 1024 * 1024;
export const GAUGE = {u: -1.9, w: 0.07, v0: 0.32, lim: 0.72, level: [-2.17, -1.66] as [number, number], top: 3.6};
export const HAIR = 0.012;
/** How tall a size stands on the gauge (pane units). */
export const gaugeH = (bytes: number) => Math.min(GAUGE.top - GAUGE.v0, Math.max(HAIR, (GAUGE.lim * bytes) / LIMIT));
/** The gauge's lines: the level (f: drawn so far; lit), and a bar `h` tall (opacity; lit). Leave out a part with opacity 0. */
export function gaugeLines(o: {level?: number; levelLit?: number; h?: number; bar?: number; barLit?: number}): PaneLine[] {
  const out: PaneLine[] = [];
  if ((o.level ?? 0) > 0.004) out.push(packLevel('gaugeLevel', GAUGE.level[0], GAUGE.level[1], GAUGE.v0 + GAUGE.lim, {f: Math.min(1, o.level ?? 0), lit: o.levelLit ?? 0}));
  if ((o.bar ?? 0) > 0.004 && (o.h ?? 0) > 0) out.push(...packBlock('gaugeBar', GAUGE.u, GAUGE.v0, GAUGE.w, o.h!, 'bytes', {opacity: o.bar, lit: o.barLit ?? 0.6, gap: 0}));
  // its foot: a short steel line under the bar, so a hairline stands on something
  if ((o.level ?? 0) > 0.004) out.push({key: 'gaugeFoot', pts: [[GAUGE.u - 0.12, GAUGE.v0 - 0.006], [GAUGE.u + 0.12, GAUGE.v0 - 0.006]], f: Math.min(1, o.level ?? 0), tint: STEEL, dash: false,
    w: 0.01, gain: 0.9});
  return out;
}
/** A word of the gauge: "10 MB" left of the level; an estimate's size beside its bar's top (or by its hairline, with a leader). */
export const limitWord = (opacity: number): TextView => paneWord('gaugeLimit', GAUGE.level[0] - 0.05, GAUGE.v0 + GAUGE.lim, '10 MB', opacity);
export const topWord = (key: string, text: string, opacity: number): TextView => paneWord(key, GAUGE.u - 0.1, 1.5, text, opacity);
export const footWord = (key: string, text: string, opacity: number): TextView =>
  ({key, at: paneAt(L, GAUGE.u, GAUGE.v0 + HAIR, 0.03), style: 'count', align: 'left', text, tint: '#d7e3ea', opacity, dx: 56, dy: -44, leader: true});

// ---- Episode 0's broadcast line on the pane: from the gauge's side across to over the last executor, a drop over each
export const CAST = {u0: -1.15, v: 1.36, drop: 0.16};
export const castLines = (f: number, o: {tint?: string; gain?: number; drops?: number} = {}): PaneLine[] => {
  if (f < 0.004) return [];
  const drops = o.drops ?? f;
  return [
    {key: 'cast', pts: [[CAST.u0, CAST.v], [machineAt(L, L.machines - 1)[0], CAST.v]], f, ...(o.tint ? {tint: o.tint} : {}), ...(o.gain !== undefined ? {gain: o.gain} : {})},
    ...Array.from({length: L.machines}, (_, m): PaneLine => ({key: `cast${m}`, pts: [[machineAt(L, m)[0], CAST.v], [machineAt(L, m)[0], CAST.v - CAST.drop]],
      f: ease(0.35 + 0.25 * m, 0.7 + 0.25 * m, drops), w: 0.022, ...(o.tint ? {tint: o.tint} : {}), ...(o.gain !== undefined ? {gain: o.gain} : {})})),
  ];
};
export const castNode = (show: number): PaneNode[] => (show > 0.004 ? [{key: 'castNode', at: [CAST.u0, CAST.v], shape: 'dot', show}] : []);
/** The lookup table the driver builds: a small card standing under the line's start, just off the glass. */
export const PANE_CARD: V3 = paneAt(L, CAST.u0, CAST.v - 0.2, 0.08);

// ---- the sort-merge plan's partitions on the pane: 200 for each table, as dashed boxes in a block of 20 by 10, in partition
// order (row by row from the foot). The directory's block and the receipts' stand side by side; merged, each directory box
// lies inside its receipts' box (box into box). Planned only: nothing is in them.
export const BOXES = 200, COLS = 20, ROWS = BOXES / COLS;
export const BOX = {du: 0.08, dv: 0.068, w: 0.064, d: 0.054, inner: 0.62, v0: 0.36};
/** The left edge of each block: the directory's, the receipts', and the two merged. */
export const BLOCK = {dir: -1.0, receipts: 0.8, merged: -0.1};
export const boxAt = (u0: number, j: number): [number, number] => [u0 + (j % COLS + 0.5) * BOX.du, BOX.v0 + (Math.floor(j / COLS) + 0.5) * BOX.dv];
export const BLOCK_W = COLS * BOX.du, BLOCK_H = ROWS * BOX.dv;
export type BoxLook = (j: number) => {u0: number; gain: number; tint?: string} | null;
/** The plan's boxes: a look for each directory box and each receipts box (null: not drawn). */
export function planBoxes(dir: BoxLook, receipts: BoxLook): FieldView | null {
  const items: FieldItem[] = [];
  for (let j = 0; j < BOXES; j++) {
    const r = receipts(j), d = dir(j);
    if (r && r.gain > 0.004) items.push({at: boxAt(r.u0, j), w: BOX.w, d: BOX.d, gain: r.gain, tint: r.tint ?? VIOLET, dash: true});
    if (d && d.gain > 0.004) items.push({at: boxAt(d.u0, j), w: BOX.w * BOX.inner, d: BOX.d * BOX.inner, gain: d.gain, tint: d.tint ?? VIOLET, dash: true});
  }
  return items.length ? {key: 'planBoxes', on: 'pane', items, line: 0.006, dash: [0.012, 0.009]} : null;
}
/** The plan as Unknown leaves it: the two blocks merged, the receipts' boxes edged amber (Episode 4's cost, still only planned). */
export const RECEIPTS_EDGE = mixHex(VIOLET, AMBER, 0.75);
export const mergedPlan = (gain = 1.25): FieldView => planBoxes(() => ({u0: BLOCK.merged, gain}), () => ({u0: BLOCK.merged, gain, tint: RECEIPTS_EDGE}))!;
/** A magenta light along the plan (adaptive query execution looking at it): the box at column c is this much magenta. */
export const sweepAt = (x: number, c: number, width = 4) => Math.max(0, 1 - Math.abs(c - x) / width);
export const AQE = MAGENTA;

// ---- the database: a steel case round the card, hiding it (it rises out of the table)
export const CASE = {w: 0.76, d: 0.34, h: 0.52};
export const dbCase = (show: number, lit = 0): WorkerView[] => (show > 0.004 ? [{key: 'database', at: [CARD_AT[0], 0, CARD_AT[2]], ...CASE, show, lit, tint: STEEL}] : []);
export const caseWord = (opacity: number): TextView =>
  ({key: 'databaseTag', at: [CARD_AT[0], 0.02, CARD_AT[2] + CASE.d / 2 + 0.22], style: 'tag', text: 'database', tint: '#d7e3ea', opacity});

// ---- shuffle files in the trays, by their bytes at Episode 4's scale. A data file of Episode 4's (about 42 KB) is one sheet;
// a larger file is a stack of sheets, one for each 42,451 bytes (the mean of Episode 4's four data files), the last cut to its
// share. The stack fills the tray from the front, each sheet standing behind the one before, as sheets packed in a drawer do:
// seen from above, the band of their top edges is its size. Each map output's three files stand side by side as Episode 4
// stood them (data, index, checksum: the index and the checksum are 1,608 and 1,600 bytes whatever the data). Every group in
// this film is drawn at one scale, so that three fit a tray (Late: executor 0 holds the directory's output and two of the
// receipts').
export const SHEET_BYTES = FILES4.reduce((a, f) => a + f.dataBytes, 0) / FILES4.length;
export const GROUP_SCALE = (0.59 - 2 * SHEET.between) / (3 * (SHEET.data.w + 2 * (SHEET.gap + SHEET.small.w)));
/** How far each sheet of a stack stands behind the one before it, along the tray's floor (22.6 sheets take 0.2 of the tray's
 *  0.34 behind a file's foot). */
export const LAYER = 0.009;
const STAND = SHEET.stand, NRM: V3 = [0, Math.sin((Math.PI / 2) * (1 - STAND)), Math.cos((Math.PI / 2) * (1 - STAND))];
const UPV: V3 = [0, Math.cos((Math.PI / 2) * (1 - STAND)), -Math.sin((Math.PI / 2) * (1 - STAND))];
/** A slot in a tray: the k-th of n groups in machine m's tray. */
export type TraySlot = {m: number; k: number; n: number};
export const slotFile = (s: TraySlot, kind: FileKind) => fileAt(s.m, s.k, s.n, GROUP_SCALE, kind);
/** The sheets behind a stack's first are a shade darker, so that their top edges read as the top of a block, not as the
 *  first sheet grown taller. */
const BEHIND = (tint: string) => mixHex(tint, '#120a02', 0.42);
/** The middle of a file holding `bytes` (half way back through its stack, a little above its sheets' middle): where a read
 *  leaves it and a task sinks into it. */
export function fileTop(s: TraySlot, bytes: number): V3 {
  const f = slotFile(s, 'data'), n = Math.max(0, Math.ceil(bytes / SHEET_BYTES) - 1);
  return [f.at[0], f.at[1] + 0.02, f.at[2] - (LAYER * n) / 2];
}
/** A map output's three files: its data file as a stack for `bytes` (grown as far as `grow`, 0..1: the sheets come one after
 *  another as it is written), its index and its checksum. */
export function outputFiles(key: string, s: TraySlot, bytes: number, o: {grow?: number; show?: number; glow?: number; tint?: string} = {}): SheetView[] {
  const show = o.show ?? 1, glow = o.glow ?? TRAY_GLOW, tint = o.tint ?? AMBER, grow = o.grow ?? 1;
  if (show < 0.004) return [];
  const out: SheetView[] = [], f = slotFile(s, 'data'), layers = bytes / SHEET_BYTES, whole = Math.floor(layers), part = layers - whole;
  const sheets = Math.ceil(layers);
  for (let i = 0; i < sheets; i++) {
    const on = ease(i / sheets, (i + 1) / sheets, grow * 1.0001);
    if (on < 0.004) break;
    // the last sheet of a stack is cut to its share, keeping its foot; a file smaller than one sheet is a small sheet, by area
    const frac = i < whole ? 1 : part, small = whole === 0, h = small ? f.h * Math.sqrt(frac) : f.h * frac, w = small ? f.w * Math.sqrt(frac) : f.w, lift = (f.h - h) / 2;
    out.push({key: `${key}Sheet${i}`, at: [f.at[0], f.at[1] - UPV[1] * lift, f.at[2] - LAYER * i - UPV[2] * lift], w, h, show: show * on,
      stand: STAND, tint: i === 0 ? tint : BEHIND(tint), glow});
  }
  for (const kind of ['index', 'sum'] as FileKind[]) {
    const g = slotFile(s, kind);
    out.push({key: `${key}${kind}`, at: g.at, w: g.w, h: g.h, show: show * ease(0, 0.25, grow), stand: STAND, tint, glow});
  }
  return out;
}
/** Where a file will land: a dashed violet outline of its sheet, standing in its tray (planned). */
export function fileOutline(key: string, s: TraySlot, f: number, opacity = 1): PathView {
  const d = slotFile(s, 'data'), hw = d.w / 2, hh = d.h / 2, c = d.at;
  const p = (x: number, y: number): V3 => [c[0] + x, c[1] + UPV[1] * y + NRM[1] * 0.004, c[2] + UPV[2] * y + NRM[2] * 0.004];
  return {key, pts: [p(-hw, -hh), p(hw, -hh), p(hw, hh), p(-hw, hh), p(-hw, -hh)], f, tint: VIOLET, dash: true, w: 0.008, opacity, gain: 1.6};
}
/** The middle of a tray's floor (where its edge light runs, and words about its files stand). */
export const trayMid = (m: number): V3 => [machineAt(L, m)[0], TRAY.floor + 0.02, TRAY.back + TRAY.deep * 0.5];

// ---- the directory's own file (Known, Hint): a flat sheet lying under the card, drawn to no scale (the narration gives its size)
export const DIR_FILE_AT: V3 = [CARD_AT[0], 0.006, CARD_AT[2] + 0.06];
export const dirFile = (show: number, glow = 0): SheetView[] =>
  (show > 0.004 ? [{key: 'dirFile', at: DIR_FILE_AT, w: 0.5, h: 0.34, show, stand: 0, ...(glow > 0.0005 ? {glow} : {})}] : []);
/** Where a read leaves the file: its front half, clear of the card standing on it. */
export const DIR_FILE_OUT: V3 = [CARD_AT[0], 0.03, CARD_AT[2] + 0.18];

/** 2025's open drawer lit: a line round its top (the receipts, all of them). */
export function drawerEdge(opacity: number, tint: string = CYAN): PathView {
  const d = drawerAt(L, L.drawers - 1), hw = L.drawer.w / 2 + 0.03, y = 0.375, z0 = d[2] + 0.07, z1 = d[2] + L.drawer.pull - 0.03;
  return {key: 'drawerEdge', pts: [[d[0] - hw, y, z0], [d[0] + hw, y, z0], [d[0] + hw, y, z1], [d[0] - hw, y, z1], [d[0] - hw, y, z0]], f: 1, tint, dash: false, w: 0.016,
    gain: 1.8, opacity};
}

// ---- where a read leaves a table: 2025's open drawer (its receipts), the database's case (the directory read through it)
export const DRAWER_OUT: V3 = [drawerAt(L, L.drawers - 1)[0], 0.42, drawerAt(L, L.drawers - 1)[2] + L.drawer.pull * 0.55];
export const CASE_TOP: V3 = [CARD_AT[0], CASE.h + 0.02, CARD_AT[2]];

/** Bytes moving along an arc: three small amber pieces, each fading in and out at the ends. */
export function bytesOn(chips: ChipView[], key: string, pts: V3[], t: number, from: number, opacity: number, phase: number) {
  const flow = ease(from, from + 0.3, t) * opacity;
  if (flow < 0.004) return;
  for (let n = 0; n < 3; n++) {
    const u = (((t - from) * 0.55 + n / 3 + phase) % 1 + 1) % 1;
    chips.push({key: `${key}-${n}`, at: along(pts, u), w: 0.08, d: 0.04, tint: AMBER, show: flow * Math.min(1, u * 8, (1 - u) * 8), lit: 0.6});
  }
}

// ---- small helpers
export const span = (t: number, a: number, b: number, inLen = 0.35, outLen = 0.4) => ease(a, a + inLen, t) * (1 - ease(b, b + outLen, t));
export const flash = (t: number, a: number, up = 0.12, hold = 0.35, down = 0.55) => ease(a, a + up, t) * (1 - ease(a + up + hold, a + up + hold + down, t));
export {CYAN, lerp};
