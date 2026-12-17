import {boomCamera, clamp, cueTime, ease, lerp, type CamPose, type Word} from '../../story/kit';
import type {ModelState, TextView, V3} from '../../story/model';
import {PART, STEEL, VIOLET, archive, between, drawerAt, machines, packBlock, packDir, packLevel, packMark, packOutline, paneAt, planPane, slotAt,
  type PaneLine, type PartLook, type PartView, type PathView, type View} from '../../story/spark/model';
import {AIM, ALL_AIM, ALL_AT, ALL_PIECES, ALL_TASKS, COUNT_AT, COUNT_TASKS, FILES25, FILES_LIT, L, MAX_PARTITION_BYTES, MiB, NEAR_VIEW, OPEN_COST,
  ORDER25, PLAN_DIM, REST_FILES, YEAR0, YEAR_FILES, Y2025, countPlan, drawerFiles, driverTag, executorTags, guessesEndCells, notebookText,
  paneWord, piecesInSlots, planLabels, runTimes, sparkModel, viewAt} from './stage';
import {arc, along, task} from '../spark02/stages';
import {yearLabels} from '../../story/spark/model';
import type {Spark03Times} from './times';

// Scene 3, Pieces (the style test): how Spark chose four. Before it reads a receipt, the driver counts the files' bytes,
// adds an opening cost to each, shares the total among the cores, and packs the files into pieces, largest first. All of
// it happens on the pane, the driver; the pieces then go down to the cores as tasks. It starts on Guesses' last picture
// (stage.ts, guessesEnd*). Times are the narration's (public/spark03/words.json):
//   "Spark chose four from two things it knows before it reads a single receipt:"   the pieces in the slots go; the notebook
//                                                                     steps away; the camera comes to the pane and the table
//   "how many bytes, and how many cores."                             each of 2025's files lights in the drawer, and its bytes rise
//                                                                     onto the pane above it as a bar (cyan, faint: a size, not
//                                                                     receipts); on "cores" the four cores' lights pulse
//   "First, it adds up the bytes, and counts every file as four megabytes bigger than it is:"   a light runs along the bars;
//                                                                     a steel cap of 4 MB comes on the end of each, "4 MB"
//   "its guess at the cost of opening a file."                        the caps brighten
//   "So each file here counts as about eight megabytes,"              "about 8 MB" beside the first bar
//   "and the year as about sixty."                                    the eight stack into one pile, largest on top: "about 60 MB"
//   "Then it shares that out among the cores."                        dashed marks cut the pile in four; each quarter, as a dashed
//                                                                     outline, goes to stand in a row over the cores
//   "Four cores: about sixteen megabytes a piece."                    the cores pulse; "about 16 MB", "1 MB = 1,048,576 bytes"
//   "Then it fills the pieces one file at a time."                    the largest file's bytes go into the first outline; its cap follows
//   "A file goes in if its own bytes still fit,"                      the second's bytes are held beside the space left, then go in
//   "and only then do its four megabytes count."                      its cap follows; the piece is full
//   "Two files fill a piece."                                         the third's bytes are held over the full piece: they would not
//                                                                     fit, so they start the second outline; the rest follow
//   "Four pieces, one for each core."                                 a task flies from each piece to a core, as the run placed them
//                                                                     (pieces 0 and 2 on executor 0, 1 and 3 on executor 1), and runs
//   "Change the cores, and the pieces change."                        the pieces light again; four cores drawn under them, on the pane
//   "With eight cores, Spark makes eight pieces, one file each."      eight marks ("8 cores"); each piece splits in two, half as tall
//   "With sixteen, still eight."                                      sixteen marks ("16 cores"); the outlines shrink to 4 MB; eight stand
//   "Spark never aims below four megabytes a piece,"                  a steel floor across them: "4 MB"
//   "and no file here is bigger than that, so none is cut."           the files' bytes light, all under the floor
//   "Half the cores get nothing to read."                             the eight marks with a piece turn cyan; the other eight stay dark
//   "And the hundred and twenty-eight megabytes is a ceiling."        back to four cores and four pieces; the scale changes: the pieces
//                                                                     shrink as the ceiling comes down into view, "128 MB"
//   "It decides only when, counted that way, there is more than that for each core."   the four stand far below it
//   "All ten years, eighty files, make five pieces of sixteen files each."   every drawer opens; eighty bars rise; five outlines up
//                                                                     to the ceiling; the files fill them, largest first, from every year
//   "Four cores take a piece, then one takes a second turn, while three wait."   four tasks fly down and run; the fifth waits
//                                                                     on the pane, then goes to the core of executor 0 that frees first,
//                                                                     and runs alone while three cores stay dark. The picture holds.

export type PiecesTimes = Record<'start' | 'howBytes' | 'cores' | 'adds' | 'fourMB' | 'opening' | 'so' | 'eight' | 'year' | 'sixty' | 'shares' | 'sharesW'
  | 'among' | 'fourCores' | 'sixteen' | 'fills' | 'oneAtATime' | 'aFile' | 'ownBytes' | 'stillFit' | 'onlyThen' | 'countW' | 'twoFiles' | 'fourPieces'
  | 'eachCore' | 'change' | 'piecesChange' | 'withEight' | 'makes' | 'oneEach' | 'withSixteen' | 'sixteenW' | 'stillEight' | 'never' | 'floorMB'
  | 'noFile' | 'noneCut' | 'half' | 'hundred' | 'ceiling' | 'decides' | 'countedWay' | 'forEachCore' | 'allTen' | 'eighty' | 'five' | 'sixteenEach'
  | 'fourTake' | 'secondTurn' | 'threeWait' | 'end', number>;
export function piecesTimes(words: Word[], start: number, end: number): PiecesTimes {
  const c = (phrase: string, which = 0) => cueTime(words, phrase, start, which);
  return {start, howBytes: c('how many bytes'), cores: c('and how many cores', 3), adds: c('First it adds up the bytes'), fourMB: c('as four megabytes bigger', 1),
    opening: c('the cost of opening a file', 3), so: c('So each file here counts'), eight: c('as about eight megabytes', 2), year: c('and the year as about sixty'),
    sixty: c('and the year as about sixty', 5), shares: c('Then it shares that out'), sharesW: c('Then it shares that out', 2), among: c('among the cores'),
    fourCores: c('Four cores about sixteen'), sixteen: c('about sixteen megabytes a piece', 1), fills: c('Then it fills the pieces'),
    oneAtATime: c('one file at a time'), aFile: c('A file goes in if'), ownBytes: c('its own bytes still fit', 1), stillFit: c('bytes still fit', 1),
    onlyThen: c('and only then do its', 1), countW: c('four megabytes count', 2), twoFiles: c('Two files fill a piece'), fourPieces: c('Four pieces one for each core'),
    eachCore: c('one for each core'), change: c('Change the cores'), piecesChange: c('and the pieces change'), withEight: c('With eight cores'),
    makes: c('Spark makes eight pieces'), oneEach: c('one file each'), withSixteen: c('With sixteen'), sixteenW: c('With sixteen', 1), stillEight: c('still eight'),
    never: c('Spark never aims below'), floorMB: c('aims below four megabytes', 2), noFile: c('and no file here is bigger'), noneCut: c('so none is cut'),
    half: c('Half the cores get nothing'), hundred: c('And the hundred and twenty-eight'), ceiling: c('is a ceiling', 2), decides: c('It decides only when'),
    countedWay: c('counted that way'), forEachCore: c('more than that for each core', 4), allTen: c('All ten years'), eighty: c('eighty files make'),
    five: c('make five pieces', 1), sixteenEach: c('of sixteen files each'), fourTake: c('Four cores take a piece'), secondTurn: c('takes a second turn', 2),
    threeWait: c('while three wait'), end};
}

const span = (t: number, a: number, b: number, len = 0.35) => ease(a, a + len, t) * (1 - ease(b, b + len, t));
const flash = (t: number, a: number, up = 0.12, hold = 0.35, down = 0.55) => ease(a, a + up, t) * (1 - ease(a + up + hold, a + up + hold + down, t));
/** A value eased from key to key: keys are [time, value]; before the first it is the first, after the last the last. */
function keyed(t: number, keys: [number, number][]): number {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 0; i + 1 < keys.length; i++) if (t < keys[i + 1][0]) return lerp(keys[i][1], keys[i + 1][1], ease(keys[i][0], keys[i + 1][0], t));
  return keys[keys.length - 1][1];
}

// ---- the packing on the pane: where things stand (pane units), and the two scales (pane units a MiB)
const S1 = 0.055;                                                   // 2025: the eight files laid end to end span the pane's middle
const S2 = 0.01156;                                                 // the ceiling: 128 MiB from the pieces' foot to near the top
const V_ROW = 0.1, V_FOOT = 0.36, V_MARK = 0.2, V_BAR = 1.6;        // bars over the drawers; the pieces' foot; cores drawn; the long bar
const BAR_W = 0.05, ROW_PITCH = 0.072, PIECE_W = 0.28, FILL_W = 0.2;
const U4 = [-1.2, -0.4, 0.4, 1.2], U8 = (j: number) => -1.4 + 0.4 * j, U16 = (j: number) => -1.4 + 0.2 * j, U5 = [-1.6, -0.8, 0, 0.8, 1.6];
const LEVEL: [number, number] = [-1.95, 1.95];                      // the floor's and the ceiling's reach
/** A file's bar in the row over its drawer. */
const rowU = (i: number, s: number) => drawerAt(L, i)[0] + (s - 3.5) * ROW_PITCH;
const CAP = OPEN_COST / MiB;                                        // 4
/** 2025's files by rank (0 the largest): their bytes in MiB. */
const BR = ORDER25.map((s) => FILES25[s].bytes / MiB);
const PILE = BR.reduce((a, b) => a + b + CAP, 0);                  // 62.5: "about sixty"
const BAR_L = -(PILE * S1) / 2;                                     // the long bar, centred over the cores
/** Where rank r starts along the long bar (largest first), in MiB. */
const barOff = (r: number) => BR.reduce((a, b, k) => a + (k < r ? b + CAP : 0), 0);
/** The pieces the run made on four cores: rank r goes to the run's piece, after the files of that piece before it. */
const PIECE4 = BR.map((_, r) => FILES25[ORDER25[r]].piece);
const off4 = (r: number) => BR.reduce((a, b, k) => a + (k < r && PIECE4[k] === PIECE4[r] ? b + CAP : 0), 0);
const AIM4 = AIM[4] / MiB, AIM8 = AIM[8] / MiB, AIM16 = AIM[16] / MiB, CEIL = MAX_PARTITION_BYTES / MiB;

/** Where a block is: its middle, which way it points (degrees, 0 standing, 90 lying), and how wide it is. */
type Pose = {u: number; v: number; a: number; w: number};
const mix = (p: Pose, q: Pose, e: number): Pose => ({u: lerp(p.u, q.u, e), v: lerp(p.v, q.v, e), a: lerp(p.a, q.a, e), w: lerp(p.w, q.w, e)});
/** A file at a place given by its foot: the poses of its bytes, its cap, and the whole (hb, hc: their lengths). */
function file(u: number, v: number, a: number, w: number, hb: number, hc: number): {bytes: Pose; cap: Pose; whole: Pose} {
  const [du, dv] = packDir(a);
  return {bytes: {u: u + (du * hb) / 2, v: v + (dv * hb) / 2, a, w}, cap: {u: u + du * (hb + hc / 2), v: v + dv * (hb + hc / 2), a, w},
    whole: {u: u + (du * (hb + hc)) / 2, v: v + (dv * (hb + hc)) / 2, a, w}};
}
/** The bytes and cap of a file whose whole is at `whole` (moving as one). */
function fromWhole(whole: Pose, hb: number, hc: number): {bytes: Pose; cap: Pose} {
  const [du, dv] = packDir(whole.a), u = whole.u - (du * (hb + hc)) / 2, v = whole.v - (dv * (hb + hc)) / 2;
  const f = file(u, v, whole.a, whole.w, hb, hc);
  return {bytes: f.bytes, cap: f.cap};
}
/** A block drawn from its middle. */
function block(key: string, p: Pose, h: number, kind: 'bytes' | 'cap', o: {opacity?: number; lit?: number} = {}): PaneLine[] {
  const [du, dv] = packDir(p.a);
  return packBlock(key, p.u - (du * h) / 2, p.v - (dv * h) / 2, p.w, h, kind, {...o, angle: p.a});
}

// ---- when things happen (film time), from the cues
const riseAt = (T: PiecesTimes, s: number) => T.howBytes + 0.1 + 0.1 * s;
const capAt = (T: PiecesTimes, s: number) => T.fourMB - 0.05 + 0.13 * s;
const joinAt = (T: PiecesTimes, r: number) => T.year - 0.1 + 0.09 * r;
const JOIN = 0.65;
const quarterAt = (T: PiecesTimes, k: number) => T.sharesW + 0.1 * k;            // a quarter's outline draws round on the long bar
const standAt = (T: PiecesTimes, k: number) => T.among - 0.15 + 0.15 * k;        // and swings down to stand in the row
const STAND = 0.8;
/** The packing: when rank r's bytes leave the long bar, when they are held beside a piece (if they are), when they go in,
 *  and when its cap follows. The first three are told slowly; the rest follow at a steady pace. */
function packAt(T: PiecesTimes, r: number): {hold?: number; held?: number; go: number; land: number; cap: number; capLand: number} {
  if (r === 0) return {go: T.fills + 0.55, land: T.fills + 1.35, cap: T.fills + 1.45, capLand: T.fills + 2.15};
  if (r === 1) return {hold: T.ownBytes - 0.5, held: T.ownBytes + 0.2, go: T.stillFit + 0.3, land: T.stillFit + 0.75, cap: T.onlyThen, capLand: T.onlyThen + 0.65};
  if (r === 2) return {hold: T.twoFiles - 0.1, held: T.twoFiles + 0.45, go: T.twoFiles + 0.65, land: T.twoFiles + 1.1, cap: T.twoFiles + 1.1, capLand: T.twoFiles + 1.45};
  const a = T.twoFiles + 1.2 + 0.27 * (r - 3);
  return {go: a, land: a + 0.42, cap: a + 0.12, capLand: a + 0.54};
}
/** The 2025 count, replayed: a task flies from each piece to its core and runs for its real time, this many times slower. */
const COUNT_SCALE = 7, FLY = 0.6;
const COUNT_RUN = runTimes(COUNT_TASKS);
const dropAt = (T: PiecesTimes) => T.eachCore + 0.1;
const countRun = (T: PiecesTimes, k: number) => ({from: dropAt(T) + FLY + (COUNT_RUN[k].from / 1000) * COUNT_SCALE, to: dropAt(T) + FLY + (COUNT_RUN[k].to / 1000) * COUNT_SCALE});
/** Eight cores, sixteen, and back to four; then the ceiling's scale. */
const splitAt = (T: PiecesTimes) => T.makes + 0.05, SPLIT = 0.9;
const halveAt = (T: PiecesTimes) => T.sixteenW + 0.15, HALVE = 0.6;
const backAt = (T: PiecesTimes) => T.hundred + 0.05, BACK = 0.85;
const scaleAt = (T: PiecesTimes) => T.hundred + 0.6, SCALE_LEN = 1.4;
/** All ten years: the drawers open, the bars rise, five outlines, the files go in, largest first. */
const openAt = (T: PiecesTimes, i: number) => T.allTen + 0.05 + 0.04 * Math.abs(i - Y2025);
const barAt = (T: PiecesTimes, i: number, s: number) => T.eighty - 0.15 + 0.05 * i + 0.02 * s;
const outlineAt = (T: PiecesTimes, k: number) => T.five - 0.1 + 0.08 * k;
const fileGoAt = (T: PiecesTimes, g: number) => T.five + 0.35 + 0.029 * g, FILE_FLY = 0.42;
/** All ten years counted: four tasks fly down and run; the fifth goes when its core frees. Real times, this many times slower. */
const ALL_SCALE = 8;
const ALL_RUN = runTimes(ALL_TASKS);
const allDropAt = (T: PiecesTimes) => T.fourTake + 0.05;
const allRunFrom = (T: PiecesTimes) => allDropAt(T) + FLY;                       // the first four land and start
/** When task k flies and runs: the first four together; the fifth flies when its core frees (the run's executor times). */
function allTimes(T: PiecesTimes, k: number): {fly: number; from: number; to: number} {
  const t0 = allRunFrom(T), s = ALL_SCALE / 1000;
  if (ALL_RUN[k].from === 0) return {fly: allDropAt(T), from: t0 + ALL_RUN[k].from * s, to: t0 + ALL_RUN[k].to * s};
  const core = ALL_AT[k], before = ALL_RUN.filter((r, j) => j !== k && ALL_AT[j][0] === core[0] && ALL_AT[j][1] === core[1] && r.to <= ALL_RUN[k].from);
  const frees = t0 + Math.max(...before.map((r) => r.to)) * s, fly = 0.5;
  return {fly: frees, from: frees + fly, to: frees + fly + (ALL_RUN[k].to - ALL_RUN[k].from) * s};
}

// ---- the camera: from Guesses' NEAR_VIEW to the whole pane and the cores under it (bytes and cores); close on 2025's
// drawer and the bars for the arithmetic; then back to the whole pane, held to the end
/** The pane, whole, and the four cores under it; the notebook gone. */
export const PACK_VIEW: View = {target: [0.2, 1.3, -1.6], az: 3, el: 18, dist: 11.6};
/** Close on 2025's drawer and the bars over it. */
const BARS_VIEW: View = {target: [2.5, 0.85, -2.2], az: 0, el: 20, dist: 6.2};
export function piecesCamera(t: number, S: Spark03Times): CamPose {
  const T = S.pieces, v = (time: number, view: View) => viewAt(T.start, time, view);
  return boomCamera([{t: T.start, ...NEAR_VIEW}, v(T.start + 0.5, NEAR_VIEW), v(T.howBytes - 0.6, PACK_VIEW), v(T.cores + 0.6, PACK_VIEW),
    v(T.adds + 0.9, BARS_VIEW), v(T.year - 0.4, BARS_VIEW), v(T.year + 1.4, PACK_VIEW), v(T.end, PACK_VIEW)], t);
}

/** Everything on the pane and the table at time t. */
function piecesSpark(t: number, S: Spark03Times) {
  const T = S.pieces;
  const lines: PaneLine[] = [], parts: PartView[] = [], paths: PathView[] = [];
  const work = [[0, 0], [0, 0]];
  const busy = (mc: [number, number], x: number) => { work[mc[0]][mc[1]] = Math.max(work[mc[0]][mc[1]], x); };
  const scale = lerp(S1, S2, ease(scaleAt(T), scaleAt(T) + SCALE_LEN, t));
  const gone25 = ease(T.allTen + 0.05, T.allTen + 0.65, t);                    // 2025's packing goes when all ten years come

  // -- the count's plan: dim, it steps away while the pane packs
  const planOn = PLAN_DIM * (1 - ease(T.start + 0.3, T.start + 1.3, t)), plan = countPlan({ex: 1});
  if (planOn > 0.004) lines.push(...plan.lines.map((x) => ({...x, opacity: (x.opacity ?? 1) * planOn})));
  const nodes = planOn > 0.004 ? plan.nodes.map((n) => ({...n, show: n.show * planOn})) : [];

  // -- 2025's eight files: bars over the drawer; caps; the long bar; into the pieces; eight, sixteen, back to four
  const split = ease(splitAt(T), splitAt(T) + SPLIT, t), back = ease(backAt(T), backAt(T) + BACK, t);
  const eightPhase = split * (1 - back), halve = ease(halveAt(T), halveAt(T) + HALVE, t) * (1 - back);
  const aimNow = lerp(AIM4, lerp(AIM8, AIM16, halve), eightPhase);                 // how tall the outlines are, in MiB
  const bytesLit = span(t, T.noFile, T.half - 0.2, 0.3), capsDim = 1 - 0.55 * bytesLit;
  const capFlash = Math.max(flash(t, T.opening - 0.05, 0.15, 0.6, 0.6), flash(t, T.countedWay - 0.05, 0.15, 0.6, 0.6));
  if (gone25 < 0.999) for (let r = 0; r < 8; r++) {
    const s = ORDER25[r], b = BR[r] * scale, c = CAP * scale, p = packAt(T, r);
    const rise = ease(riseAt(T, s), riseAt(T, s) + 0.45, t);
    if (rise < 0.004) continue;
    const sent = span(t, dropAt(T), T.change - 0.2, 0.25), capOn = ease(capAt(T, s), capAt(T, s) + 0.3, t), op = (1 - gone25) * (1 - 0.5 * sent);
    // its places: the row over the drawer, the long bar, held beside the first piece, its piece of four, its own of eight
    const hb = b * rise, row = file(rowU(Y2025, s), V_ROW, 0, BAR_W, hb, c);     // the bytes grow up from the bar's foot
    const bar = file(BAR_L + barOff(r) * scale, V_BAR, 90, FILL_W, b, c);
    const in4 = file(U4[PIECE4[r]], V_FOOT + off4(r) * scale, 0, FILL_W, b, c);
    const in8 = file(U8(r), V_FOOT, 0, FILL_W, b, c);
    const inPiece = fromWhole(mix(in4.whole, in8.whole, eightPhase), b, c);
    const joined = ease(joinAt(T, r), joinAt(T, r) + JOIN, t);
    const placed = fromWhole(mix(row.whole, bar.whole, joined), hb, c);      // row to long bar, as one
    let bytes = placed.bytes, cap = placed.cap;
    if (p.hold !== undefined) {                                             // held beside the first piece, at the height it would take
      const hv = V_FOOT + (r === 1 ? off4(1) : BR[0] + CAP + BR[1] + CAP) * scale;
      const held = file(U4[0] + PIECE_W / 2 + 0.07 + FILL_W / 2, hv, 0, FILL_W, b, c);
      bytes = mix(bytes, held.bytes, ease(p.hold, p.held!, t));
    }
    bytes = mix(bytes, inPiece.bytes, ease(p.go, p.land, t));
    cap = mix(cap, inPiece.cap, ease(p.cap, p.capLand, t));
    lines.push(...block(`b25_${r}`, bytes, hb, 'bytes', {opacity: op, lit: Math.max(0.8 * flash(t, T.adds + 0.9 + 0.1 * s, 0.12, 0.15, 0.4), bytesLit)}));
    if (capOn > 0.004) {                                                    // the cap grows on the bar's end
      const grown = {...cap, u: cap.u - (packDir(cap.a)[0] * c * (1 - capOn)) / 2, v: cap.v - (packDir(cap.a)[1] * c * (1 - capOn)) / 2};
      lines.push(...block(`c25_${r}`, grown, c * capOn, 'cap', {opacity: op * capsDim, lit: capFlash}));
    }
  }

  // -- the long bar's shares: three dashed marks across it; four quarters, which swing down to stand in a row
  const barMarks = 1 - ease(T.fills + 0.1, T.fills + 0.6, t);
  for (let k = 1; k < 4; k++) {
    const f = ease(T.shares + 0.35 + 0.15 * k, T.shares + 0.65 + 0.15 * k, t), u = BAR_L + (PILE * k / 4) * S1;
    if (f > 0.004 && barMarks > 0.004) lines.push({key: `share${k}`, pts: [[u, V_BAR - FILL_W / 2 - 0.09], [u, V_BAR + FILL_W / 2 + 0.09]], f, tint: VIOLET, w: 0.016, on: 0.05, off: 0.036, gain: 1.8, opacity: barMarks});
  }
  // the outlines: eight of them, two to a piece of the four (the second of each pair shows when they split)
  for (let j = 0; j < 8; j++) {
    const k = j >> 1, odd = j & 1;
    const drawn = ease(quarterAt(T, k), quarterAt(T, k) + 0.4, t);
    if (drawn < 0.004 || gone25 > 0.999 || (odd && eightPhase < 0.004)) continue;
    const stand = ease(standAt(T, k), standAt(T, k) + STAND, t);
    const q = (PILE / 4) * S1, h = lerp(q, aimNow * scale, stand);
    const onBar: Pose = {u: BAR_L + (k + 0.5) * q, v: V_BAR, a: 90, w: FILL_W + 0.08};
    const standing: Pose = {u: lerp(U4[k], U8(j), eightPhase), v: V_FOOT + (aimNow * scale) / 2, a: 0, w: PIECE_W};
    const m = mix(onBar, standing, stand), [du, dv] = packDir(m.a);
    // dim while its task runs on a core; lit as it fills, when the cores change, and when talked about
    const sent = span(t, dropAt(T), T.change - 0.2, 0.25);
    const lit = Math.max(flash(t, packAt(T, 2 * k + 1).capLand - 0.05, 0.12, 0.3, 0.5), flash(t, T.fourPieces, 0.12, 0.5, 0.6),
      eightPhase * Math.max(flash(t, T.oneEach - 0.05, 0.12, 0.5, 0.6), flash(t, T.stillEight - 0.05, 0.12, 0.5, 0.6)),
      flash(t, T.forEachCore - 0.1, 0.15, 0.6, 0.6), k === 0 ? 0.6 * span(t, packAt(T, 1).hold!, packAt(T, 1).land, 0.2) : 0);
    lines.push(packOutline(`p25_${j}`, m.u - (du * h) / 2, m.v - (dv * h) / 2, m.w, h, {angle: m.a, f: drawn, lit,
      opacity: (odd ? eightPhase : 1) * (1 - 0.55 * sent) * (1 - gone25)}));
  }

  // -- the cores drawn on the pane: four, eight, sixteen; gone again for the ceiling
  const marksOn = ease(T.change + 0.35, T.change + 0.85, t) * (1 - ease(backAt(T), backAt(T) + 0.45, t));
  if (marksOn > 0.004) {
    const to8 = ease(T.withEight + 0.15, T.withEight + 0.8, t), to16 = ease(T.sixteenW - 0.1, T.sixteenW + 0.5, t);
    const half = span(t, T.half, backAt(T) - 0.3, 0.3);
    for (let j = 0; j < 16; j++) {
      let u: number, show: number;
      if (j % 2 === 0) {                                            // mark j of sixteen is mark j/2 of eight
        const k8 = j / 2, from4 = k8 % 2 === 0;                     // and the eight's even marks were the four's
        u = from4 ? lerp(U4[k8 / 2], U8(k8), to8) : U8(k8);
        show = from4 ? 1 : to8;
      } else { u = U16(j); show = to16; }
      lines.push(...packMark(`mark${j}`, u, V_MARK, {show: show * marksOn, work: j % 2 === 0 ? 0.9 * half : 0}));
    }
  }
  // -- the floor (4 MB) and the ceiling (128 MB)
  const floorF = ease(T.floorMB - 0.2, T.floorMB + 0.6, t) * (1 - ease(backAt(T), backAt(T) + 0.45, t));
  if (floorF > 0.004) lines.push(packLevel('floor', LEVEL[0], LEVEL[1], V_FOOT + AIM16 * S1, {f: Math.min(1, floorF * 1.6), opacity: Math.min(1, floorF * 2), lit: flash(t, T.floorMB, 0.15, 0.5, 0.6)}));
  const ceilV = V_FOOT + CEIL * scale, ceilOn = clamp((L.pane.h - 0.04 - ceilV) / 0.12);
  if (ceilOn > 0.004) lines.push(packLevel('ceiling', LEVEL[0], LEVEL[1], ceilV, {opacity: ceilOn, lit: Math.max(flash(t, T.ceiling - 0.05, 0.15, 0.6, 0.6), flash(t, T.forEachCore - 0.1, 0.15, 0.6, 0.6))}));

  // -- all ten years: eighty bars over their drawers, five outlines up to the ceiling, the files into them, largest first
  const allOn = t >= T.allTen;
  if (allOn) {
    const where = new Map<string, {k: number; j: number; off: number}>();
    ALL_PIECES.forEach((piece, k) => { let off = 0; piece.forEach((f, j) => { where.set(`${f.year}/${f.file}`, {k, j, off}); off += f.bytes / MiB + CAP; }); });
    YEAR_FILES.forEach((files, i) => files.forEach((f, s) => {
      const rise = ease(barAt(T, i, s), barAt(T, i, s) + 0.35, t);
      if (rise < 0.004) return;
      const at = where.get(`${f.year}/${f.file}`)!, go = ease(fileGoAt(T, 16 * at.k + at.j), fileGoAt(T, 16 * at.k + at.j) + FILE_FLY, t);
      const b = (f.bytes / MiB) * scale, c = CAP * scale, sent = ease(allTimes(T, at.k).fly, allTimes(T, at.k).fly + 0.3, t), op = 1 - 0.5 * sent;
      const row = file(rowU(i, s), V_ROW, 0, BAR_W, b * rise, c * rise), into = file(U5[at.k], V_FOOT + at.off * scale, 0, FILL_W, b, c);
      const whole = mix(row.whole, into.whole, go);
      const m = fromWhole({...whole, v: whole.v + Math.sin(Math.PI * go) * 0.25}, lerp(b * rise, b, go), lerp(c * rise, c, go));   // a small hop
      lines.push(...block(`ab${i}_${s}`, m.bytes, lerp(b * rise, b, go), 'bytes', {opacity: op}), ...block(`ac${i}_${s}`, m.cap, lerp(c * rise, c, go), 'cap', {opacity: op}));
    }));
    for (let k = 0; k < 5; k++) {
      const drawn = ease(outlineAt(T, k), outlineAt(T, k) + 0.6, t);
      if (drawn < 0.004) continue;
      const {fly} = allTimes(T, k), sent = ease(fly, fly + 0.3, t);
      const waiting = k === 4 ? span(t, allRunFrom(T), fly, 0.3) : 0;
      lines.push(packOutline(`p10_${k}`, U5[k], V_FOOT, PIECE_W, (ALL_AIM / MiB) * scale, {f: drawn, opacity: 1 - 0.55 * sent, lit: 0.6 * waiting * (0.5 + 0.5 * Math.sin((t - allRunFrom(T)) * 5.5))}));
    }
  }

  // -- tasks: 2025's count (four), then all ten years (five), each flying from its piece to the core the run gave it
  const fly = (key: string, from: V3, mc: [number, number], t0: number, run: {from: number; to: number}, dur = FLY) => {
    if (t < t0) return;
    const e = ease(t0, t0 + dur, t), path = arc(from, slotAt(L, mc[0], mc[1]), 0.7);
    const thread = e * (1 - ease(t0 + dur + 0.3, t0 + dur + 1.3, t));
    if (thread > 0.004) paths.push({key: `${key}Thread`, pts: path, f: e, tint: VIOLET, opacity: 0.85 * thread, w: 0.022});
    const fill = ease(run.from, run.to, t), sink = ease(run.to, run.to + 0.35, t);
    if (sink < 0.999) {
      const look: PartLook = fill < 0.004 ? PART.planned : {...between(PART.planned, PART.working, Math.min(1, fill * 3)), fill: fill * (1 - sink), glow: 1 - sink};
      parts.push(task(key, e < 0.999 ? along(path, e) : slotAt(L, mc[0], mc[1]), look, lerp(0.42, 1, e)));
    }
    busy(mc, span(t, run.from, run.to - 0.1, 0.15));
  };
  if (t >= dropAt(T)) for (let k = 0; k < 4; k++) fly(`count${k}`, paneAt(L, U4[k], V_FOOT + (AIM4 * S1) / 2, 0.02), COUNT_AT[k], dropAt(T), countRun(T, k));
  if (t >= allDropAt(T)) for (let k = 0; k < 5; k++) {
    const at = allTimes(T, k);
    fly(`all${k}`, paneAt(L, U5[k], V_FOOT + ((ALL_AIM / MiB) * S2) / 2, 0.02), ALL_AT[k], at.fly, {from: at.from, to: at.to}, k === 4 ? 0.5 : FLY);
  }

  // -- the cores: they pulse on "how many cores" and "Four cores"
  const pulse = Math.max(flash(t, T.cores - 0.1, 0.12, 0.4, 0.6), flash(t, T.fourCores - 0.05, 0.12, 0.45, 0.6));
  for (const m of [0, 1]) for (const c of [0, 1]) busy([m, c], 0.7 * pulse);

  // -- the drawers: 2025's open from the start, its files lit as their bars rise; all ten open for all ten years
  const opened = (i: number) => (i === Y2025 ? 1 : ease(openAt(T, i), openAt(T, i) + 0.7, t));
  const fileLit = (i: number, s: number) => {
    const rising = allOn ? 0.9 * flash(t, barAt(T, i, s) - 0.05, 0.1, 0.2, 0.4) : 0;
    if (i !== Y2025) return Math.max(0.3 * ease(openAt(T, i) + 0.3, openAt(T, i) + 0.8, t), rising);
    const base = lerp(FILES_LIT, 0.3, ease(riseAt(T, 7) + 0.5, riseAt(T, 7) + 1.2, t));
    return Math.max(base, flash(t, riseAt(T, s) - 0.05, 0.1, 0.3, 0.5), rising);
  };
  return {
    spark: {
      machines: machines(L, {work: (m, c) => work[m][c]}),
      parts: [...piecesInSlots(1 - ease(T.start + 0.1, T.start + 0.8, t)), ...parts],
      archive: archive(L, {pull: (i) => L.drawer.pull * opened(i), dim: (i) => (i === Y2025 ? 0 : 0.55 * (1 - opened(i))), rest: (i) => (opened(i) > 0.004 ? REST_FILES : 0),
        files: (i) => (opened(i) > 0.004 ? drawerFiles(8, (s) => fileLit(i, s), opened(i)) : undefined)}),
      pane: planPane(L, 0.34 + 0.12 * ease(T.start + 1, T.start + 2.5, t), lines, nodes),
      paths,
    },
    scale, planOn,
  };
}

// ---- the words: the arithmetic beside its parts, each as it is said
export function piecesState(t: number, S: Spark03Times): ModelState {
  const T = S.pieces, {spark, scale, planOn} = piecesSpark(t, S);
  const level = 1 - ease(T.start + 0.4, T.start + 1.6, t);
  const b0 = FILES25[0].bytes / MiB, rowLeft = rowU(Y2025, 0) - BAR_W / 2 - 0.05;       // the first bar in the row: the drawer's first file
  const capOn = ease(capAt(T, 0), capAt(T, 0) + 0.3, t);
  const texts: TextView[] = [
    notebookText(guessesEndCells(), level),
    ...yearLabels(L, YEAR0, {pull: (i) => spark.archive[i].pull, opacity: (i) => 1 - 0.6 * spark.archive[i].dim}),
    ...planLabels({ex: 1, opacity: planOn}), driverTag(1), ...executorTags(1),
    paneWord('capMB', rowLeft, V_ROW + (b0 + CAP / 2) * S1, '4 MB', capOn * (1 - ease(T.so - 0.1, T.so + 0.3, t))),
    paneWord('fileMB', rowLeft, V_ROW + ((b0 + CAP) / 2) * S1, 'about 8 MB', ease(T.eight - 0.15, T.eight + 0.3, t) * (1 - ease(T.year - 0.15, T.year + 0.2, t))),
    paneWord('barMB', BAR_L - 0.07, V_BAR, 'about 60 MB', ease(T.sixty - 0.15, T.sixty + 0.3, t) * (1 - ease(T.fills, T.fills + 0.5, t))),
    paneWord('pieceMB', U4[0] - PIECE_W / 2 - 0.07, V_FOOT + (AIM4 / 2) * S1, 'about 16 MB', ease(T.sixteen - 0.1, T.sixteen + 0.35, t) * (1 - ease(T.change - 0.1, T.change + 0.3, t))),
    paneWord('mib', 0, 0.17, '1 MB = 1,048,576 bytes', ease(T.sixteen + 0.4, T.sixteen + 0.9, t) * (1 - ease(T.change - 0.1, T.change + 0.3, t)), {align: 'center', tint: STEEL, world: 0.37}),
    paneWord('cores8', U8(0) - 0.09, V_MARK, '8 cores', ease(T.withEight + 0.3, T.withEight + 0.7, t) * (1 - ease(T.sixteenW - 0.1, T.sixteenW + 0.15, t))),
    paneWord('cores16', U16(0) - 0.09, V_MARK, '16 cores', ease(T.sixteenW + 0.15, T.sixteenW + 0.45, t) * (1 - ease(backAt(T), backAt(T) + 0.4, t))),
    paneWord('floorMB', LEVEL[0] - 0.05, V_FOOT + AIM16 * S1, '4 MB', ease(T.floorMB + 0.2, T.floorMB + 0.6, t) * (1 - ease(backAt(T), backAt(T) + 0.4, t))),
    paneWord('ceilMB', LEVEL[1] + 0.06, V_FOOT + CEIL * scale, '128 MB', ease(T.ceiling - 0.1, T.ceiling + 0.35, t), {align: 'left'}),
  ];
  return sparkModel(spark, texts.filter((x) => x.opacity > 0.004 || x.key === 'notebook'));
}
