import {boomCamera, clamp, cueTime, ease, lerp, mixHex, type CamPose, type Word} from '../../story/kit';
import type {ModelState, TextView, V3} from '../../story/model';
import {AMBER, MONEY, RED, STEEL, machineAt, type FieldItem, type FieldView, type PathView, type View} from '../../story/spark/model';
import {COST_TINT, L, NEUTRAL_TINT, TRAYS_VIEW, filesCount, sparkModel, streamEndSpark, streamEndTexts, viewAt} from './stage';
import {FILES, PER_BYTE, ROW, SEG, SEGMENTS, STORE, STORES, STORE_AT, TICK, TRAY, TRAY_GLOW, blockAt, combBack, combField, fileOnItsWay, halo,
  lineFor, machineOf, markAt, markIn, partsUnder, rowField, rowMid, rowZ, segMid, segW, segX, segmentItem, sumField, sumZ, totalsField, trayFiles,
  type FileKind, type FileLook, type RowLook} from './shuffle';
import type {Spark04Times} from './times';

// Scene 3, Inside (the style test): what is in the files. One data file is opened on the table as a row of its 200 segments;
// its stores, the hash that places them, the other three files, the index, the checksum, and the 8,000 partial totals that
// add up to the totals Spark wrote. It starts on Stream's last picture (stage.ts, streamEnd*). Times are the narration's
// (public/spark04/words.json):
//   "The data file holds everything the task sends,"                 "12 files" goes; the camera rises to look down on the front
//                                                                     of the table; the first data file in executor 1's tray
//                                                                     (map task 0's) lifts out, lies down and slides forward
//   "in two hundred segments,"                                        it opens into a row of 200 amber cells, each as long as
//                                                                     its compressed bytes: "200 segments"
//   "one for each shuffle partition,"                                 a dashed violet cell under each segment, in order
//   "in order."                                                       a light runs along the row from its first cell to its last
//   "Each segment holds the partial totals of about ten stores,"      close on segments 40 to 58; the dashed cells go; on "about
//                                                                     ten stores" each segment shows its stores as small marks
//                                                                     (the run's own, 3 to 21): "about 10 stores"
//   "turned into bytes and compressed."                               segment 49 lifts a little; on "bytes" its eleven marks run
//                                                                     together into a bar of their 396 bytes, longer than the cell;
//                                                                     on "compressed" it shrinks to the cell's 220 bytes and drops
//                                                                     back into it; the marks come back
//   "A hash of the store decides its segment,"                        one mark lifts, "S-1042" beside it (invented, never said); on
//                                                                     "decides its segment" a steel line runs from the name into
//                                                                     segment 49
//   "so a store lands in the same segment of every file."             the camera pulls back; the other three data files lift out
//                                                                     of the trays (two from executor 0, one from executor 1) and
//                                                                     open as rows under the first, each at its own bytes; on
//                                                                     "every file" segment 49 lights in all four
//   "This store's partial totals are in segment forty-nine of all four."   close on segment 49 of the four rows: S-1042's mark
//                                                                     lights in each, at its own place; "segment 49"
//   "The index is two hundred and one numbers:"                       back out over the row; the first file's index lifts out of
//                                                                     the tray and lies along the back of its row as a comb of 201
//                                                                     steel ticks, each at the byte it names: "201 numbers"
//   "where each segment starts, and where the last one ends."         the ticks light from the first to the 200th; on "ends" the
//                                                                     201st, at the row's end
//   "To read segment forty-nine, Spark looks up two of those numbers,"   closer, the tray in view; ticks 49 and 50 brighten and
//                                                                     stand taller
//   "and reads only the bytes between them."                          the cell between them lights and lifts; the rest dims
//   "The checksum file keeps a checksum for each segment,"            the first file's checksum lifts out of the tray and lies
//                                                                     under its row as 200 small steel marks, one for each segment
//   "so that if a segment arrives damaged,"                           the lifted segment and its checksum flicker red
//   "Spark can try to tell whether the disk or the network did it."   on "disk" executor 1's tray glows; on "network" a short amber
//                                                                     arc runs over the table; the red goes, the segment drops back
//   "We opened all four data files ourselves:"                        back out over all four rows; the index and checksum go
//   "eight thousand partial totals, one for each store from each task."   every mark lights in a sweep along the rows: "8,000
//                                                                     partial totals"; on "one for each store from each task"
//                                                                     S-1042's four marks light together
//   "Added up store by store, they give exactly the totals Spark wrote."   the marks slide out of the rows, store by store, into
//                                                                     a block of 2,000 cells in front of them; each cell fills
//                                                                     green as its store's four arrive; on "exactly the totals
//                                                                     Spark wrote" the block glows. The picture holds.
// No offsets and no byte counts are written: the narration says none. No task numbers either: a file is told by its tray.

export type InsideTimes = Record<'start' | 'holds' | 'twoHundred' | 'segments' | 'onePer' | 'inOrder' | 'eachSeg' | 'aboutTen' | 'turned' | 'bytes'
  | 'compressed' | 'hash' | 'decides' | 'soA' | 'every' | 'thisStore' | 'fortyNine' | 'allFour' | 'index' | 'n201' | 'numbers' | 'starts' | 'last' | 'ends'
  | 'toRead' | 'twoOf' | 'between' | 'bytesBetween' | 'checksum' | 'forEach' | 'soThat' | 'damaged' | 'disk' | 'network' | 'opened' | 'eightK'
  | 'onePerTask' | 'added' | 'exactly' | 'wrote' | 'end', number>;
export function insideTimes(words: Word[], start: number, end: number): InsideTimes {
  const c = (phrase: string, which = 0) => cueTime(words, phrase, start, which);
  return {start, holds: c('The data file holds everything', 3), twoHundred: c('in two hundred segments', 1), segments: c('in two hundred segments', 3),
    onePer: c('one for each shuffle partition'), inOrder: c('partition in order', 1), eachSeg: c('Each segment holds the partial'), aboutTen: c('about ten stores'),
    turned: c('turned into bytes'), bytes: c('turned into bytes', 2), compressed: c('and compressed', 1), hash: c('A hash of the store'),
    decides: c('decides its segment'), soA: c('so a store lands'), every: c('of every file', 1), thisStore: c("This store's partial totals"),
    fortyNine: c('segment forty-nine of all four'), allFour: c('of all four', 1), index: c('The index is'), n201: c('two hundred and one numbers'),
    numbers: c('two hundred and one numbers', 4), starts: c('where each segment starts'), last: c('where the last one ends', 2), ends: c('where the last one ends', 4),
    toRead: c('To read segment forty-nine'), twoOf: c('looks up two of those numbers', 2), between: c('reads only the bytes between them'),
    bytesBetween: c('reads only the bytes between them', 3), checksum: c('The checksum file keeps'), forEach: c('a checksum for each segment', 2),
    soThat: c('so that if a segment'), damaged: c('arrives damaged', 1), disk: c('the disk or the network', 1), network: c('or the network did it', 2),
    opened: c('We opened all four'), eightK: c('eight thousand partial totals'), onePerTask: c('one for each store from each task'),
    added: c('Added up store by store'), exactly: c('exactly the totals Spark wrote'), wrote: c('the totals Spark wrote', 2), end};
}

const flash = (t: number, a: number, up = 0.12, hold = 0.35, down = 0.55) => ease(a, a + up, t) * (1 - ease(a + up + hold, a + up + hold + down, t));
/** 0 before a, then on, then off again after b. */
const span = (t: number, a: number, b: number, inLen = 0.35, outLen = 0.4) => ease(a, a + inLen, t) * (1 - ease(b, b + outLen, t));

// ---- the camera: up from the trays to look down on the front of the table, close on segment 49, out over the four rows
const X49 = segMid(0, SEG);
/** The whole of a row (7 units), the trays above it and the front of the table below, where the totals will stand. */
export const ROW_VIEW: View = {target: [0, 0, 3.0], az: 2, el: 47, dist: 11.0};
/** The first row whole, the trays and the benches above it: where the first file opens. */
export const OPEN_VIEW: View = {target: [0, 0.1, 1.8], az: 2, el: 50, dist: 10.4};
/** Close on segments 40 to 58 of the first row. */
export const SEG_CLOSE: View = {target: [X49, 0, 2.21], az: 0, el: 54, dist: 1.45};
/** The left of the four rows, and the trays. */
export const FOUR_VIEW: View = {target: [-1.15, 0.05, 2.35], az: 1, el: 47, dist: 6.0};
/** Close on segment 49 of all four rows. */
export const FOUR_CLOSE: View = {target: [X49 + 0.05, 0, rowZ(1.5) - 0.04], az: 0, el: 55, dist: 2.6};
/** Close on segment 49 of the first row, its index's ticks above it. */
export const READ_CLOSE: View = {target: [X49, 0.02, 2.18], az: 0, el: 52, dist: 2.0};
/** Segment 49 of the first row and executor 1's tray: the checksum comes from the tray, and the disk and the network. */
export const CHECK_VIEW: View = {target: [-0.7, 0.05, 1.9], az: 0, el: 52, dist: 5.6};
export function insideCamera(t: number, S: Spark04Times): CamPose {
  const T = S.inside, v = (time: number, view: View) => viewAt(T.start, time, view);
  return boomCamera([
    {t: T.start, ...TRAYS_VIEW}, v(T.start + 0.3, TRAYS_VIEW), v(T.start + 2.7, OPEN_VIEW),
    v(T.eachSeg - 0.05, OPEN_VIEW), v(T.eachSeg + 1.4, SEG_CLOSE),
    v(T.soA - 0.05, SEG_CLOSE), v(T.soA + 1.35, FOUR_VIEW),
    v(T.thisStore - 0.1, FOUR_VIEW), v(T.thisStore + 1.25, FOUR_CLOSE),
    v(T.index - 0.1, FOUR_CLOSE), v(T.index + 1.35, ROW_VIEW),
    v(T.toRead - 0.05, ROW_VIEW), v(T.toRead + 1.4, READ_CLOSE),
    v(T.checksum - 0.1, READ_CLOSE), v(T.checksum + 1.3, CHECK_VIEW),
    v(T.opened - 0.05, CHECK_VIEW), v(T.opened + 1.5, ROW_VIEW), v(T.end, ROW_VIEW)], t);
}

// ---- when each file leaves its tray, lands on the table, and opens there
type Trip = {out: number; land: number; open: number; done: number};
const trip = (out: number, fly: number, open: number): Trip => ({out, land: out + fly, open: out + fly, done: out + fly + open});
function trips(T: InsideTimes): {data: Trip[]; index: Trip; sum: Trip} {
  return {
    data: FILES.map((_, r) => (r === 0 ? {out: T.start + 0.9, land: T.start + 2.6, open: T.twoHundred - 0.05, done: T.twoHundred + 1.0}
      : trip(T.soA + 0.1 + 0.22 * (r - 1), 1.0, 0.85))),
    index: trip(T.index + 0.45, 0.85, 0.95),
    sum: trip(T.checksum + 0.85, 0.85, 1.0),
  };
}
/** Where each file lies down on the table: a data file at its row's middle, the index on the comb's line, the checksum on its
 *  marks' line. */
const landAt = (r: number, kind: FileKind): V3 =>
  [rowMid(r), 0.02, kind === 'data' ? rowZ(r) : kind === 'index' ? combBack(r) - TICK.len / 2 : sumZ(r)];
/** A file's look while it lies in the tray, travels, and gives way to its opened form (which takes 0.2 s to come). */
function fileLook(t: number, tr: Trip, r: number, kind: FileKind, glow: number): FileLook {
  if (t < tr.out) return {glow};
  if (t >= tr.open + 0.2) return null;
  const u = clamp((t - tr.out) / (tr.land - tr.out)), p = fileOnItsWay(r, kind, landAt(r, kind), u);
  return {...p, glow: glow + 0.25 * Math.sin(Math.PI * u), show: 1 - ease(tr.open, tr.open + 0.2, t)};
}
/** How far an opened form has come (0 when it takes over from its sheet, 1 opened out), and how much of it is there. */
const opening = (t: number, tr: Trip) => ({s: ease(tr.open, tr.done, t), on: ease(tr.open, tr.open + 0.2, t)});

// ---- the looks at rest
/** A row's looks at rest (gains): its segments' outlines, the wash of their bytes, the stores' lines; and a row squeezed into
 *  its sheet's width (its wash then looks like the sheet). Pull starts from them. */
export const OUTLINE = 0.95, FILL = 0.06, MARK = 0.95, SQUEEZED = 0.78;
/** How far a store's line dims once its partial total has been copied into the totals: MARK * (1 - LEFT * 1). */
export const LEFT = 0.55;
/** Which of the 2,000 stores (its cell in the totals' block) each line of each segment of each file is: STORE_OF[r][j][k]. */
const STORE_OF: number[][][] = (() => {
  const g = new Map(STORES.map((x, i) => [x.name, i]));
  return FILES.map((f) => f.segments.map((sg) => sg.stores.map((name) => g.get(name)!)));
})();
/** A sweep along the rows: when it reaches x (it runs from the row's start to its end in `len` seconds). */
const sweepAt = (a: number, x: number, len: number) => a + ((x - ROW.x0) / ROW.len) * len;

export function insideState(t: number, S: Spark04Times): ModelState {
  const T = S.inside, pose = insideCamera(t, S), lw = lineFor(pose.key.dist), tr = trips(T), base = streamEndSpark();

  // -- the files in the trays, and on their way out of them. Executor 1's tray glows on "disk".
  const diskGlow = flash(t, T.disk - 0.08, 0.15, 0.55, 0.6);
  const sheets = trayFiles((i, kind) => {
    const glow = TRAY_GLOW + (machineOf(i) === 1 ? 0.6 * diskGlow : 0);
    if (kind === 'data') return fileLook(t, tr.data[i], i, kind, glow);
    if (i === 0) return fileLook(t, kind === 'index' ? tr.index : tr.sum, i, kind, glow);
    return {glow};
  });

  // -- the moments of the story, each as a level 0..1
  const lightRun = (x: number) => flash(t, sweepAt(T.inOrder + 0.02, x, 0.9), 0.08, 0.12, 0.4);   // "in order"
  const marksOn = (x: number) => ease(sweepAt(T.aboutTen - 0.05, x, 0.6), sweepAt(T.aboutTen - 0.05, x, 0.6) + 0.25, t);   // "about ten stores"
  const all49 = span(t, T.every - 0.05, T.index - 0.2, 0.3, 0.5);                                // "every file": segment 49 in all four
  const sweep8k = (x: number) => flash(t, sweepAt(T.eightK + 0.05, x, 1.1), 0.1, 0.15, 0.5);      // "eight thousand partial totals"
  const store4 = span(t, T.onePerTask - 0.05, T.added - 0.1, 0.3, 0.4);                           // "one for each store from each task"
  const restDim = 1 - 0.62 * span(t, T.bytesBetween, T.opened - 0.2, 0.6, 0.6);                   // "the bytes between them": the rest dims
  const damaged = Math.max(flash(t, T.damaged - 0.05, 0.06, 0.08, 0.12), flash(t, T.damaged + 0.27, 0.06, 0.08, 0.12),
    0.8 * span(t, T.damaged + 0.55, T.network + 0.75, 0.12, 0.45));                               // "damaged": red
  const storeLit = (r: number) => span(t, T.thisStore + 0.4 + 0.28 * r, T.index - 0.25, 0.3, 0.45);   // S-1042 in each of the four
  // the slide into the totals: each store leaves the rows in turn; its four partial totals arrive together, the nearest first
  const SWEEP = 1.55, FLY = 0.62, leave = (g: number) => T.added + 0.12 + (g / STORES.length) * SWEEP;
  const arrive = (g: number, r: number) => leave(g) + FLY * (1 + 0.1 * (3 - r));
  const gone = (g: number) => ease(leave(g), leave(g) + 0.15, t);

  // -- the four rows
  const fields: FieldView[] = [];
  FILES.forEach((_, r) => {
    const tp = tr.data[r];
    if (t < tp.open) return;
    const {s, on} = opening(t, tp);
    const dim = (j: number) => (j === SEG ? 1 : restDim) * (r === 0 ? 1 : lerp(1, restDim, 0.75));
    const look: RowLook = {
      s, lw,
      outline: (j) => {
        const x = segMid(r, j), lit = r === 0 ? lightRun(x) : 0;
        return on * ease(0.25, 0.8, s) * dim(j) * (OUTLINE + 1.3 * lit + (j === SEG ? 1.1 * all49 : 0));
      },
      fill: (j) => {
        const x = segMid(r, j), lit = r === 0 ? lightRun(x) : 0;
        return on * dim(j) * (lerp(SQUEEZED, FILL, ease(0.1, 0.7, s)) + 0.45 * lit + (j === SEG ? 0.3 * all49 : 0));
      },
      marks: (j, k) => {
        const x = segMid(r, j), shown = (r === 0 ? marksOn(x) : 1) * ease(0.6, 1, s) * on;
        if (shown < 0.004) return 0;
        const own = j === SEG && k === STORE_AT[r];
        const lit = 1.3 * sweep8k(x) + (own ? 1.6 * Math.max(storeLit(r), store4) : 0);
        return shown * dim(j) * (MARK + lit) * (1 - LEFT * gone(STORE_OF[r][j][k]));
      },
      halo: (j, k) => (j === SEG && k === STORE_AT[r] ? Math.max(storeLit(r), store4) : 0),
      skip: (j) => r === 0 && j === SEG,              // the first file's segment 49 is drawn on its own: it lifts
    };
    fields.push(rowField(r, look));
    if (r === 0) fields.push(...segment49(t, T, look, lw));
  });

  // -- the dashed shuffle partitions under the first row, in order; they go as the camera comes close
  const partsOn = (j: number) => ease(sweepAt(T.onePer - 0.05, segMid(0, j), 0.45), sweepAt(T.onePer - 0.05, segMid(0, j), 0.45) + 0.25, t) * (1 - ease(T.eachSeg + 0.1, T.eachSeg + 0.7, t));
  if (t > T.onePer - 0.1 && t < T.eachSeg + 0.8) fields.push(partsUnder(0, {lw, gain: (j) => partsOn(j) * (1.25 + 1.1 * lightRun(segMid(0, j)))}));

  // -- the first file's index: a comb of 201 steel ticks along the back of its row
  const combGone = 1 - ease(T.opened - 0.1, T.opened + 0.5, t);
  if (t >= tr.index.open && combGone > 0.004) {
    const {s, on} = opening(t, tr.index), k = on * combGone * ease(0.15, 0.5, s);
    const starts = (j: number) => flash(t, T.starts + 0.05 + (j / SEGMENTS) * 1.3, 0.08, 0.25, 0.6);
    const last = span(t, T.ends - 0.25, T.toRead, 0.3, 0.5), two = span(t, T.twoOf - 0.05, T.opened - 0.25, 0.3, 0.4);
    const looked = (j: number) => (j === SEG || j === SEG + 1 ? two : j === SEGMENTS ? last : 0);
    fields.push(combField(0, {s, lw, spine: 0.6 * k,
      gain: (j) => k * (1.25 + 1.5 * (j < SEGMENTS ? starts(j) : 0) + 1.8 * looked(j)) * (looked(j) > 0.004 || j === SEGMENTS ? 1 : restDim),
      len: (j) => lerp(TICK.len, TICK.long, looked(j)), glow: looked}));
  }
  // -- its checksum: 200 small steel marks under the row; segment 49's turns red with it
  if (t >= tr.sum.open && combGone > 0.004) {
    const {s, on} = opening(t, tr.sum), k = on * combGone * ease(0.15, 0.5, s);
    fields.push(sumField(0, {s, lw, gain: (j) => k * (j === SEG ? 1.15 + 1.2 * damaged : 1.05 * restDim), tint: (j) => (j === SEG ? mixHex(STEEL, RED, damaged) : STEEL)}));
  }

  // -- the totals Spark wrote: a block of 2,000 cells in front of the rows, filling green as each store's four arrive
  if (t > T.added - 0.2) {
    const flying: FieldItem[] = [], fills = new Float32Array(STORES.length);
    STORES.forEach((x, g) => {
      const [bx, bz] = blockAt(g);
      for (let r = 0; r < FILES.length; r++) {
        const a = leave(g), b = arrive(g, r);
        if (t >= b) { fills[g] += 0.25; continue; }
        if (t <= a) continue;
        const e = ease(a, b, t), [x0, z0] = markAt(r, x.j, x.ks[r]), w = lerp(0.016, 0.03, e), d = Math.max(2 * lw, 0.006);
        flying.push({at: [lerp(x0, bx, e), lerp(z0, bz, e)], w, d, gain: 0,
          blocks: [{at: [0, 0], w, d, h: 0.003, tint: mixHex(AMBER, MONEY, ease(0.35, 0.9, e)), gain: 1.2}]});
      }
    });
    const glow = span(t, T.exactly - 0.05, T.end + 1, 0.35, 0.5) * (1 - 0.45 * ease(T.exactly + 1.2, T.exactly + 2.4, t));
    fields.push(totalsField({lw, outline: 0.42 * ease(T.added - 0.15, T.added + 0.35, t) * (1 + 0.8 * glow), fill: (g) => fills[g], glow}));
    if (flying.length) fields.push({key: 'flying', on: 'table', items: flying, line: lw});
  }

  // -- threads: the hash's line from the store's name into its segment; executor 1's tray on "disk"; the network on "network"
  const paths: PathView[] = [];
  const nameAt = NAME_AT, hashLine = span(t, T.decides - 0.05, T.soA + 0.05, 0.05, 0.45);
  if (hashLine > 0.004) paths.push({key: 'hashLine', pts: [[nameAt[0] + 0.006, nameAt[1] - 0.008, nameAt[2] + 0.004], [X49, 0.03, rowZ(0) - ROW.d * 0.3]],
    f: ease(T.decides - 0.05, T.decides + 0.5, t), tint: STEEL, dash: false, w: 2.4 * lw, opacity: hashLine, gain: 1.5});
  if (diskGlow > 0.004) {
    const x = machineAt(L, 1)[0], y = TRAY.floor + 0.015, z0 = TRAY.back - 0.02, z1 = TRAY.back + TRAY.deep + 0.02, hw = 0.31;
    paths.push({key: 'diskEdge', pts: [[x - hw, y, z0], [x + hw, y, z0], [x + hw, y, z1], [x - hw, y, z1], [x - hw, y, z0]], f: 1, tint: AMBER, dash: false, w: 2.6 * lw, opacity: diskGlow, gain: 2.2});
  }
  const net = span(t, T.network - 0.05, T.network + 0.9, 0.1, 0.55);
  if (net > 0.004) {
    const a: V3 = [machineAt(L, 1)[0] - 0.1, 0.32, TRAY.back + 0.3], b: V3 = [machineAt(L, 0)[0] + 0.1, 0.32, TRAY.back + 0.3];
    const pts = Array.from({length: 25}, (_, i) => { const u = i / 24; return [lerp(a[0], b[0], u), lerp(a[1], b[1], u) + 4 * 0.42 * u * (1 - u), lerp(a[2], b[2], u)] as V3; });
    paths.push({key: 'network', pts, f: ease(T.network - 0.05, T.network + 0.45, t), tint: AMBER, dash: false, w: 3 * lw, opacity: net, gain: 2.0});
  }

  // -- the words
  const firstOn = ease(T.segments - 0.1, T.segments + 0.25, t) * (1 - ease(T.eachSeg - 0.05, T.eachSeg + 0.35, t));
  const label = (key: string, at: V3, text: string, opacity: number, o: Partial<TextView> = {}): TextView =>
    ({key, at, style: 'count', align: 'left', text, tint: COST_TINT, opacity, ...o});
  const nameOn = span(t, T.hash + 0.25, T.index - 0.3, 0.35, 0.45), tagsOn = 1 - span(t, T.thisStore + 0.05, T.index + 0.15, 0.35, 0.35);
  const texts: TextView[] = [
    // the executors' names stand aside while the camera is close on segment 49 of the four rows (they would be cut by the frame)
    ...streamEndTexts().filter((x) => x.key !== 'filesCount').map((x) => (x.key.startsWith('executorTag') ? {...x, opacity: x.opacity * tagsOn} : x)),
    filesCount(1 - ease(T.start + 0.05, T.start + 0.5, t)),
    label('segCount', [ROW.x0 + 0.04, 0.02, combBack(0) - 0.13], '200 segments', firstOn),
    label('storesCount', [segX(0, SEG - 8)[0], 0.02, combBack(0) - 0.045], 'about 10 stores', span(t, T.aboutTen + 0.3, T.hash - 0.35, 0.3, 0.4), {tint: NEUTRAL_TINT}),
    label('storeName', nameAt, STORE, nameOn, {tint: NEUTRAL_TINT, align: 'right'}),
    label('segName', [segX(1, SEG)[1] + 0.03, 0.02, (rowZ(1) + rowZ(2)) / 2], `segment ${SEG}`, span(t, T.fortyNine - 0.1, T.index - 0.3, 0.3, 0.45)),
    label('indexCount', [ROW.x0 + 0.04, 0.02, combBack(0) - 0.13], '201 numbers', span(t, T.n201 + 0.45, T.toRead - 0.2, 0.3, 0.45), {tint: NEUTRAL_TINT}),
    label('totalsCount', [ROW.x0 + 0.04, 0.02, combBack(0) - 0.13], '8,000 partial totals', span(t, T.eightK - 0.1, T.added + 0.4, 0.35, 0.5)),
  ];

  const spark = {...base, sheets, ...(fields.length ? {fields} : {}), ...(paths.length ? {paths} : {})};
  return sparkModel(spark, texts.filter((x) => x.opacity > 0.004 || x.key === 'notebook'));
}

/** Where the store's name stands: above the first file's segment 49 and to its left, off the table, so that the hash's line
 *  runs from it down into the segment. */
const NAME_AT: V3 = [segX(0, SEG)[0] - 0.018, 0.1, rowZ(0) - ROW.d / 2 - 0.05];

// ---- the first file's segment 49, drawn on its own so that it can lift out of the row: to show its bytes ("turned into bytes
// and compressed"), to give up one store's line ("A hash of the store"), and to be read ("the bytes between them")
function segment49(t: number, T: InsideTimes, look: RowLook, lw: number): FieldView[] {
  const j = SEG, n = FILES[0].segments[j].stores.length, w = segW(0, j), d = ROW.d;
  // its bytes: the list's lines line up end to end into a bar of their raw bytes (36 a row), longer than the segment; the bar
  // shrinks to the segment's compressed bytes and drops back into it; then it is a list again
  const raw = FILES[0].segments[j].raw * PER_BYTE, packed = w - 2 * lw;
  const lift = Math.max(span(t, T.turned - 0.05, T.compressed + 0.5, 0.35, 0.4), span(t, T.bytesBetween - 0.1, T.network + 0.85, 0.45, 0.5));
  const merge = ease(T.bytes - 0.1, T.bytes + 0.4, t) * (1 - ease(T.compressed + 0.95, T.compressed + 1.5, t));
  const shrink = ease(T.compressed - 0.02, T.compressed + 0.45, t), barSpan = lerp(raw, packed, shrink);
  const reading = span(t, T.bytesBetween - 0.1, T.network + 0.85, 0.45, 0.5);
  const red = Math.max(flash(t, T.damaged - 0.05, 0.06, 0.08, 0.12), flash(t, T.damaged + 0.27, 0.06, 0.08, 0.12),
    0.8 * span(t, T.damaged + 0.55, T.network + 0.75, 0.12, 0.45));
  // the store the hash places lifts out of the list
  const k0 = STORE_AT[0], up = span(t, T.hash + 0.05, T.soA + 0.05, 0.4, 0.4);
  const tint = mixHex(AMBER, RED, red);
  const o: RowLook = {...look, tint: () => tint,
    outline: (jj) => look.outline(jj) + 1.1 * reading,
    fill: (jj) => look.fill(jj) * (1 - merge) + 0.35 * reading + 0.4 * red,
    marks: (jj, k) => (merge > 0.004 || (k === k0 && up > 0.01) ? 0 : look.marks!(jj, k)),
  };
  const item = segmentItem(0, j, o);
  if (merge > 0.004) {
    const gain = lerp(look.marks!(j, 0), 1.0, merge);
    for (let k = 0; k < n; k++) {
      const line = markIn(w, d, n, k), each = barSpan / n;
      item.blocks!.push({at: [lerp(line.x, -barSpan / 2 + (k + 0.5) * each, merge), lerp(line.z, 0, merge)], w: lerp(line.w, each * 1.02, merge),
        d: lerp(line.d, d * 0.5, merge), h: 0.003, tint, gain});
    }
  }
  const out: FieldView[] = [{key: 'seg49', on: 'table', items: [item], line: lw, y: 0.012 + 0.055 * lift}];
  if (up > 0.004) {
    const p = markIn(w, d, n, k0);
    out.push({key: 'storeMark', on: 'table', line: lw, y: 0.012 + 0.06 * up,
      items: [{at: [segMid(0, j), rowZ(0)], w: p.w, d: p.d, gain: 0, blocks: [halo(p, lw, up), {at: [p.x, p.z], w: p.w, d: p.d, h: 0.003, tint: AMBER, gain: 1.7}]}]});
  }
  return out;
}
