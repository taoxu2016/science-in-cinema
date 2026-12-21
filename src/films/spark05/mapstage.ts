import {ease, lerp, mixHex} from '../../story/kit';
import {CYAN, type V3} from '../../story/model';
import {AMBER, PART, between, chip, chipAt, type ChipView, type PartLook, type PartView, type PathView, type SheetView} from '../../story/spark/model';
import {along, arc, task} from '../spark02/stages';
import {L} from '../spark04/stage';
import {DRAWER_OUT, fileTop, flash, outputFiles, span, type TraySlot} from './parts';

// Spark series, Episode 5: the receipts' four tasks of a join, as the scenes that replay a run draw them (Twice, Known; Late
// draws its own). Each task stands where the run placed it, reads its piece of 2025 (a cyan thread from the open drawer), and
// fills; then either
//   - 'totals': it adds up its receipts by region: the pile sinks and leaves five small numbers lying in its slot (Episode 0's),
//     which turn amber and sink into its executor's tray as a file of five partial totals (a speck: 370 bytes against Episode
//     4's 42 KB sheet), with its index and checksum; or
//   - 'rows': it writes every receipt it read: the pile turns amber and sinks into the tray as a stack of sheets (parts.ts).
// No time is drawn: the beats are the narration's.

export type MapTask = {p: number; m: number; c: number; slot: V3; out: TraySlot; bytes: number};
export type MapBeats = {
  come: number;                 // the four outlines appear (planned), one after another
  work: number;                 // they start to fill
  fill?: number;                // seconds to fill (1.2)
  shrink?: number[];            // 'totals': when each pile adds up its own (sinks into five small numbers)
  done: number[];               // when each task's output leaves for the tray
  numbersLit?: number;          // 'totals': the five small numbers light one after another, from this time
  thin?: {at: number[]; fill: number};   // 'rows': each pile shrinks to this share at its time (it adds up its own: partial totals)
};
export type MapOut = {parts: PartView[]; chips: ChipView[]; paths: PathView[]; sheets: SheetView[]; work: number[][]; trayLit: number[]};
export const NUMBERS = 5;
/** How far above its slot a task waits for a core (Late's). */
export const HOVER = 0.55;

/** Where a task's output lands in its tray, and when: its pile (or its small numbers) sinks along a low arc. */
export const landOf = (done: number) => done + 0.7;

export function mapStage(key: string, t: number, tasks: MapTask[], kind: 'totals' | 'rows', B: MapBeats,
  o: {lit?: (p: number) => number; fileGlow?: (p: number) => number; show?: number; wait?: {p: number; in: number}} = {}): MapOut {
  const out: MapOut = {parts: [], chips: [], paths: [], sheets: [], work: [[0, 0], [0, 0]], trayLit: [0, 0]};
  const show = o.show ?? 1, fillLen = B.fill ?? 1.2;
  if (show < 0.004) return out;
  tasks.forEach((x, k) => {
    // a task that waits: it stands over its executor (every core taken) until a core frees, drops into it, and only then reads
    const waitIn = o.wait && o.wait.p === x.p ? o.wait.in : null, startWork = waitIn === null ? B.work : waitIn + 0.45;
    const come = ease(B.come + 0.1 * k, B.come + 0.4 + 0.1 * k, t), full = ease(startWork, startWork + fillLen, t), lit = o.lit?.(x.p) ?? 0;
    const done = B.done[x.p], to = fileTop(x.out, x.bytes), land = landOf(done);
    // the thread from 2025's files, while the task reads its piece
    const readEnd = kind === 'totals' ? B.shrink![x.p] : B.thin ? B.thin.at[x.p] : done;
    const thread = (waitIn === null ? come : ease(waitIn + 0.1, waitIn + 0.6, t)) * (1 - ease(readEnd - 0.3, readEnd + 0.2, t)) * show;
    if (thread > 0.004) out.paths.push({key: `${key}Read${x.p}`, pts: arc(DRAWER_OUT, [x.slot[0], x.slot[1] + 0.12, x.slot[2]], 0.5), f: thread, tint: CYAN, dash: true,
      w: 0.012, gain: 1.0 + 1.2 * lit});
    if (kind === 'rows') {
      // every receipt it read: the pile turns amber and sinks into the tray, where its file grows into a stack
      const path = arc(x.slot, [to[0], to[1] - 0.04, to[2]], 0.28), go = ease(done + 0.2, done + 0.75, t), amber = ease(done - 0.15, done + 0.15, t);
      const thin = B.thin ? lerp(1, B.thin.fill, ease(B.thin.at[x.p], B.thin.at[x.p] + 0.45, t)) : 1;
      const drop = waitIn === null ? 1 : ease(waitIn, waitIn + 0.55, t);
      const at: V3 = go > 0.001 ? along(path, go) : drop < 0.999 ? [x.slot[0], x.slot[1] + HOVER * (1 - drop), x.slot[2]] : x.slot;
      if (come > 0.004 && go < 0.999) {
        const look: PartLook = amber > 0.004 ? {...between(PART.working, PART.moving, amber), fill: thin, glow: 0.5 * (1 - amber)}
          : full < 0.004 ? {...PART.planned, plan: come} : {...between(PART.planned, PART.working, Math.min(1, full * 3)), fill: full * thin, glow: 0.8 + lit};
        out.parts.push(task(`${key}Task${x.p}`, at, look, lerp(1, 0.4, go)));
      }
      out.work[x.m][x.c] += span(t, startWork, done, 0.3, 0.3) * (1 + lit);
    } else {
      // its five small numbers: the pile sinks as they appear; they light one after another; then they turn amber and sink
      // into the tray, where they become one small file
      const shrink = B.shrink![x.p], sunk = ease(shrink, shrink + 0.6, t);
      if (come > 0.004 && sunk < 0.999) {
        const look: PartLook = full < 0.004 ? {...PART.planned, plan: come}
          : {...between(PART.planned, PART.working, Math.min(1, full * 3)), fill: Math.max(0.004, full * (1 - sunk)), glow: (0.8 + lit) * (1 - sunk)};
        out.parts.push(task(`${key}Task${x.p}`, x.slot, look, 1));
      }
      out.work[x.m][x.c] += span(t, B.work, done, 0.3, 0.3) * (1 + lit);
      for (let r = 0; r < NUMBERS; r++) {
        const born = shrink + 0.1 + 0.06 * r, leave = done + 0.05 * r, u = ease(leave, leave + 0.6, t);
        const home = chipAt(L, x.m, x.c, r, NUMBERS), path = arc(home, [to[0], to[1] - 0.03, to[2]], 0.22);
        const vis = ease(born, born + 0.3, t) * (1 - ease(0.8, 1, u));
        if (vis < 0.004) continue;
        const counted = B.numbersLit !== undefined ? flash(t, B.numbersLit + 0.12 * r, 0.1, 0.25, 0.4) : 0;
        out.chips.push(chip(L, x.m, x.c, r, NUMBERS, {show: vis * show, tint: mixHex(CYAN, AMBER, ease(0, 0.2, u)), lit: Math.max(counted, 1 - ease(born + 0.2, born + 0.9, t), 0.35 * Math.sin(Math.PI * u)),
          ...(u > 0.001 ? {at: along(path, u)} : {})}));
      }
    }
    // its file, grown as it lands (a stack of sheets, or a speck), with its index and checksum
    const grow = ease(land - 0.2, land + (kind === 'rows' ? 0.65 : 0.35), t);
    if (grow > 0.004) out.sheets.push(...outputFiles(`${key}Out${x.p}`, x.out, x.bytes, {grow, show, glow: 0.2 + 0.8 * flash(t, land, 0.1, 0.4, 0.6) + (o.fileGlow?.(x.p) ?? 0)}));
    out.trayLit[x.m] = Math.max(out.trayLit[x.m], flash(t, land - 0.1, 0.1, 0.35, 0.6));
  });
  return out;
}
