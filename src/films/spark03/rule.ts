import {boomCamera, cueTime, ease, lerp, type CamPose, type Word} from '../../story/kit';
import type {ModelState, TextView} from '../../story/model';
import {AMBER, CYAN, MAGENTA, MONEY, PART, STEEL, VIOLET, between, machines, packBlock, packLevel, packMark, packOutline, planPane, slotAt,
  type FieldBlock, type FieldItem, type FieldView, type PaneLine, type PartView, type SparkState, type View} from '../../story/spark/model';
import {AQE_AIM, FOLDER_SIZES, GRID, L, LISTED, OFF_REDUCE, SHUFFLE_BYTES, SHUFFLE_PARTITIONS, STORE_PIECE_BYTES, folderAt, paneWord, sparkModel, viewAt} from './stage';
import {BIGGEST, BLOCK, CEIL_V, FOLDER, FOLDER_TASK, FOLDER_TINT, S2, TILE, V_FOOT, cellAt} from './files';
import {AIM4, BR, CAP, PIECE4, U4, off4} from './pieces';
import {MERGE_VIEW, ONE_BOX} from './merge';
import {proofState, proofUiText} from './proof';
import type {Spark03Times} from './times';

// Scene 8, Rule: the rule, in lines where the notebook stood, each tinted by what it names and lighting its part of the model.
// It starts on Proof's last picture: the UI open beside the notebook over the dimmed model, cleared behind it.
//   "So why do partitions make or break Spark performance?"         the UI closes and the model comes back; the notebook steps
//                                                                   away; the camera eases back to take in the front of the table
//   "Because every partition is a task."                            a task in each of the four slots; they run
//   "Too few, and cores wait."                                      three go: one task runs; three cores wait
//   "Far too many, and listing files, opening them and starting tasks cost more than the work."   the copy's 2,000 folders,
//                                                                   listed; on the pane its 250 pieces, nearly all opening cost;
//                                                                   their tasks start one after another
//   "Spark sizes what it reads: the bytes, plus four megabytes for every file, shared among the cores, between four and a
//    hundred and twenty-eight megabytes a piece."                   2025's four pieces over four cores: each file's bytes, then
//                                                                   its 4 MB cap; the floor (4 MB) and the ceiling (128 MB)
//   "And adaptive query execution merges what a shuffle leaves too small."   two hundred partitions in front of the executors,
//                                                                   checked in magenta, fold into one
//   "But tiny files must still be listed and opened, every one."    the folders again, listed one by one; their files flash
//   "So do not write a folder for each value of a column, if that leaves the files tiny."   the folders light; then their files
// Everything drawn is what the earlier scenes drew from the runs, at their scales.

export type RuleTimes = Record<'start' | 'so' | 'because' | 'taskW' | 'tooFew' | 'wait' | 'farTooMany' | 'listing' | 'opening' | 'starting' | 'cost'
  | 'sizes' | 'bytes' | 'fourMB' | 'everyFile' | 'shared' | 'between' | 'piece' | 'aqe' | 'merges' | 'tooSmall' | 'shuffleW' | 'tiny' | 'listed'
  | 'opened' | 'everyOne' | 'doNot' | 'folderW' | 'column' | 'leaves' | 'tinyW' | 'end', number>;
export function ruleTimes(words: Word[], start: number, end: number): RuleTimes {
  const c = (phrase: string, which = 0) => cueTime(words, phrase, start, which);
  return {start, so: c('So why do partitions'), because: c('Because every partition is a task'), taskW: c('Because every partition is a task', 5),
    tooFew: c('Too few and cores wait'), wait: c('Too few and cores wait', 4), farTooMany: c('Far too many and listing'), listing: c('and listing files opening', 1),
    opening: c('files opening them and', 1), starting: c('and starting tasks cost', 1), cost: c('tasks cost more than the work', 1),
    sizes: c('Spark sizes what it reads'), bytes: c('it reads the bytes', 3), fourMB: c('plus four megabytes for every file', 1),
    everyFile: c('plus four megabytes for every file', 3), shared: c('shared among the cores'), between: c('between four and a hundred'),
    piece: c('twentyeight megabytes a piece', 3), aqe: c('And adaptive query execution merges'), merges: c('execution merges what a shuffle', 1),
    shuffleW: c('what a shuffle leaves too small', 2), tooSmall: c('leaves too small', 1), tiny: c('But tiny files must still'), listed: c('still be listed and opened', 2),
    opened: c('listed and opened every one', 2), everyOne: c('opened every one', 1), doNot: c('So do not write a folder'), folderW: c('So do not write a folder', 5),
    column: c('for each value of a column', 5), leaves: c('if that leaves the files tiny', 2), tinyW: c('if that leaves the files tiny', 5), end};
}

const span = (t: number, a: number, b: number, len = 0.35) => ease(a, a + len, t) * (1 - ease(b, b + len, t));
const flash = (t: number, a: number, up = 0.12, hold = 0.45, down = 0.6) => ease(a, a + up, t) * (1 - ease(a + up + hold, a + up + hold + down, t));
const CORES: [number, number][] = [[0, 0], [0, 1], [1, 0], [1, 1]];
const slot = (mc: [number, number]): ReturnType<typeof slotAt> => slotAt(L, mc[0], mc[1]);

// ---- the rule's lines, where the notebook stood, and the tint of what each names. Sentences are set apart by a small gap.
export const RULE = [
  {text: 'Because every partition is a task.', tint: '#c9f3ff', s: 0},
  {text: 'Too few, and cores wait.', tint: '#d7e3ea', s: 1},
  {text: 'Far too many, and listing files, opening them', tint: '#dfeaf0', s: 2},
  {text: 'and starting tasks cost more than the work.', tint: '#dfeaf0', s: 2},
  {text: 'Spark sizes what it reads: the bytes, plus 4 MB', tint: '#c9f3ff', s: 3},
  {text: 'for every file, shared among the cores,', tint: '#c9f3ff', s: 3},
  {text: 'between 4 and 128 MB a piece.', tint: '#c9f3ff', s: 3},
  {text: 'And adaptive query execution merges', tint: '#ffc9ef', s: 4},
  {text: 'what a shuffle leaves too small.', tint: '#ffc9ef', s: 4},
  {text: 'But tiny files must still be listed and opened,', tint: '#dfeaf0', s: 5},
  {text: 'every one.', tint: '#dfeaf0', s: 5},
  {text: 'So do not write a folder for each value', tint: '#dfeaf0', s: 6},
  {text: 'of a column, if that leaves the files tiny.', tint: '#dfeaf0', s: 6},
];
const LINE_Y0 = 228, LINE_H = 46, GAP = 16;
export const ruleLine = (k: number, opacity: number, lit = 0): TextView =>
  ({key: `rule${k}`, at: [0, 0, 0], screen: [112, LINE_Y0 + LINE_H * k + GAP * RULE[k].s], style: 'line', align: 'left', text: RULE[k].text,
    tint: lit > 0.02 ? `rgba(255,255,255,${(0.75 + 0.25 * lit).toFixed(3)})` : RULE[k].tint, opacity});
/** When each line comes: with the words it says. */
const lineAt = (T: RuleTimes) => [T.because, T.tooFew, T.farTooMany, T.starting - 0.15, T.sizes, T.fourMB + 0.6, T.between, T.aqe, T.merges + 0.5, T.tiny,
  T.everyOne - 0.1, T.doNot, T.column - 0.3];

// ---- the camera: Proof's view, eased back a little so the copy's folders are all in view
export const RULE_VIEW: View = {target: [-2.2, 0.8, 0.0], az: 8, el: 20, dist: 15};
export function ruleCamera(t: number, S: Spark03Times): CamPose {
  const T = S.rule, v = (time: number, view: View) => viewAt(T.start, time, view);
  return boomCamera([{t: T.start, ...MERGE_VIEW}, v(T.so + 0.6, MERGE_VIEW), v(T.so + 3.2, RULE_VIEW), v(T.end, RULE_VIEW)], t);
}

// ---- the copy's folders, whole (Files' look): `lit` lights them all; `listed` 0..1 runs the listing over them in the run's order
export function copyField(lit: number, listed: number, files: number, show = 1): FieldView | null {
  if (show < 0.004) return null;
  const items: FieldItem[] = [];
  for (let g = 0; g < FOLDER_SIZES.length; g++) {
    const [x, z] = folderAt(g), at = FOLDER_TASK[g] / LISTED.length, flick = listed > 0.001 && listed < 0.999 ? Math.max(0, 1 - Math.abs(listed - at) * 18) : 0;
    const blocks: FieldBlock[] = FOLDER_SIZES[g].map((b, k): FieldBlock => {
      const d = (FOLDER.d - 0.006) * (b / BIGGEST);
      return {at: [(k - 1.5) * TILE.pitch, (FOLDER.d - 0.006) / 2 - d / 2], w: TILE.w, d, h: TILE.h, tint: MONEY, gain: show * (0.55 + 1.3 * files)};
    });
    items.push({at: [x, z], w: FOLDER.w, d: FOLDER.d, tint: FOLDER_TINT, floor: show, gain: show * (0.3 + 0.9 * lit + 1.2 * flick), blocks});
  }
  return {key: 'ruleFolders', on: 'table', items, line: 0.0035};
}

// ---- the copy's 250 pieces on the pane (Files' block): nearly all opening cost; `run` 0..1 starts their tasks in turn
function pieceBlock(show: number, caps: number, run: number): FieldView | null {
  if (show < 0.004) return null;
  const items: FieldItem[] = [];
  for (let i = 0; i < STORE_PIECE_BYTES.length; i++) {
    const [u, v] = cellAt(i), at = i / STORE_PIECE_BYTES.length, on = run > 0.001 && run < 0.999 ? Math.max(0, 1 - Math.abs(run - at) * 25) : 0;
    const inner = BLOCK.h - 0.012, w = BLOCK.w - 0.04;
    items.push({at: [u, v], w: BLOCK.w, d: BLOCK.h, tint: on > 0.05 ? CYAN : VIOLET, dash: on < 0.5, gain: show * (1.35 + 1.2 * on), blocks: [
      {at: [0, 0.003], w, d: inner - 0.006, h: 0.002, tint: STEEL, gain: show * (0.55 + 0.7 * caps)},
      {at: [0, -inner / 2 + 0.003], w, d: 0.006, h: 0.003, tint: CYAN, gain: show * (0.9 + 1.2 * on) * (1 - 0.5 * caps)}]});
  }
  return {key: 'rulePieces', on: 'pane', items, dash: [0.02, 0.013], line: 0.006};
}

// ---- 2025's four pieces over four cores, at the ceiling's scale (Pieces' S2), with the floor and the ceiling
const PIECE_W = 0.28, FILL_W = 0.2;                                  // as in Pieces
function sizing(t: number, T: RuleTimes, show: number): {lines: PaneLine[]; texts: TextView[]} {
  const lines: PaneLine[] = [], texts: TextView[] = [];
  if (show < 0.004) return {lines, texts};
  const outline = ease(T.sizes - 0.05, T.sizes + 0.6, t), bytes = ease(T.bytes - 0.1, T.bytes + 0.5, t), caps = ease(T.fourMB - 0.05, T.fourMB + 0.6, t);
  const shared = flash(t, T.shared - 0.05, 0.12, 0.5, 0.5), floor = ease(T.between + 0.3, T.between + 0.9, t), ceil = ease(T.between + 1.0, T.between + 1.8, t);
  for (let k = 0; k < 4; k++) {
    lines.push(packOutline(`ruleOutline${k}`, U4[k], V_FOOT, PIECE_W, AIM4 * S2, {f: outline, opacity: show, lit: shared}));
    lines.push(...packMark(`ruleCore${k}`, U4[k], V_FOOT - 0.16, {show: outline * show, size: 0.07, work: 0.7 * shared}));
  }
  BR.forEach((b, r) => {
    const u = U4[PIECE4[r]], v = V_FOOT + off4(r) * S2;
    lines.push(...packBlock(`ruleBytes${r}`, u, v, FILL_W, b * S2 * bytes, 'bytes', {opacity: show, lit: 0.4 * flash(t, T.bytes, 0.12, 0.5, 0.6)}));
    lines.push(...packBlock(`ruleCap${r}`, u, v + b * S2, FILL_W, CAP * S2 * caps, 'cap', {opacity: show, lit: 0.6 * flash(t, T.everyFile - 0.05, 0.12, 0.5, 0.6)}));
  });
  if (floor > 0.004) lines.push(packLevel('ruleFloor', -1.75, 1.75, V_FOOT + CAP * S2, {f: floor, opacity: show, lit: flash(t, T.between + 0.3, 0.12, 0.5, 0.6)}));
  if (ceil > 0.004) lines.push(packLevel('ruleCeil', -1.75, 1.75, CEIL_V, {f: ceil, opacity: show, lit: flash(t, T.between + 1.0, 0.12, 0.5, 0.6)}));
  texts.push(paneWord('ruleFloorMB', 1.82, V_FOOT + CAP * S2, '4 MB', floor * show, {align: 'left'}), paneWord('ruleCeilMB', 1.82, CEIL_V, '128 MB', ceil * show, {align: 'left'}));
  return {lines, texts};
}

// ---- AQE: two hundred partitions in front of the executors (Merge's), checked in magenta, fold into one
// Merge's block, a little further forward: from this lower camera its back row would touch the executors' names.
const PGRID = {cols: 25, rows: 8, pitch: [0.16, 0.11] as [number, number], z0: 2.1}, PSIZE = {w: 0.13, d: 0.085};
const partAt = (i: number): [number, number] => [((i % PGRID.cols) - (PGRID.cols - 1) / 2) * PGRID.pitch[0], PGRID.z0 + (Math.floor(i / PGRID.cols) + 0.5) * PGRID.pitch[1]];
/** Where the one partition stands: in front of the block, its outline clear of the executors' names. */
export const ONE_AT: [number, number, number] = [0, 0, 3.35];
const readOf = (i: number) => (OFF_REDUCE[i] as unknown as {shuffleRead: number}).shuffleRead, MOST_READ = Math.max(...OFF_REDUCE.map((_, i) => readOf(i)));
/** The two hundred partitions: show; check 0..1 runs the magenta light over them; fold 0..1 brings them to the middle. */
export function partitionsField(show: number, check: number, fold: number, key = 'ruleParts'): FieldView | null {
  if (show < 0.004) return null;
  const items: FieldItem[] = [];
  for (let i = 0; i < SHUFFLE_PARTITIONS; i++) {
    const [x0, z0] = partAt(i), at = 0.75 * ((i % PGRID.cols) / PGRID.cols) + 0.25 * (Math.floor(i / PGRID.cols) / PGRID.rows);
    const chk = check > 0.001 && check < 0.999 ? Math.max(0, 1 - Math.abs(check - at) * 10) : 0, sh = 1 - 0.8 * fold;
    items.push({at: [lerp(x0, ONE_AT[0], fold), lerp(z0, ONE_AT[2], fold)], w: PSIZE.w * sh, d: PSIZE.d * sh, tint: chk > 0.02 ? MAGENTA : VIOLET, dash: chk < 0.3,
      gain: show * (1.25 + 1.6 * chk), blocks: [{at: [0, 0], w: (PSIZE.w - 0.03) * sh, d: (PSIZE.d - 0.03) * Math.max(0.25, readOf(i) / MOST_READ) * sh, h: 0.006, tint: AMBER, gain: show * 0.9}]});
  }
  return {key, on: 'table', items, line: 0.006, dash: [0.03, 0.02]};
}
/** The one partition the two hundred fold into: Merge's, 1 MB tall, as full as their bytes make it. */
export const onePartition = (key: string, show: number, glow = 0): PartView =>
  ({key, at: ONE_AT, ...ONE_BOX, plan: show, fill: (SHUFFLE_BYTES / AQE_AIM) * show, tint: AMBER, glow});

// ---- the whole picture
let memo: {S: Spark03Times; state: ModelState} | null = null;
const proofEnd = (S: Spark03Times) => (memo && memo.S === S ? memo.state : (memo = {S, state: proofState(S.proof.end, S)}).state);

export function ruleState(t: number, S: Spark03Times): ModelState {
  const T = S.rule, before = proofEnd(S), base = before.spark![0];
  const close = ease(T.so + 0.35, T.so + 1.0, t), away = ease(T.so + 1.0, T.so + 1.6, t);
  const at = lineAt(T), on = at.map((a) => ease(a - 0.1, a + 0.45, t));
  const work = [[0, 0], [0, 0]];
  const busy = (mc: [number, number], x: number) => { work[mc[0]][mc[1]] = Math.max(work[mc[0]][mc[1]], x); };
  const parts: PartView[] = [];
  // every partition is a task: a task in each slot, which runs; too few: one runs, three cores wait
  const tasks = ease(T.because - 0.1, T.because + 0.45, t) * (1 - ease(T.farTooMany - 0.2, T.farTooMany + 0.4, t));
  const runs = ease(T.taskW - 0.1, T.taskW + 0.5, t), three = ease(T.tooFew + 0.1, T.tooFew + 0.7, t);
  if (tasks > 0.004) CORES.forEach((mc, k) => {
    const left = k === 0 ? 1 : 1 - three;
    if (left < 0.004) return;
    parts.push({key: `ruleTask${k}`, at: slot(mc), ...L.part, ...between(PART.planned, PART.working, runs), plan: (1 - runs) * tasks * left,
      fill: 0.85 * runs * tasks * left, glow: runs * left});
    busy(mc, 0.85 * runs * tasks * left);
  });
  // far too many: the copy's folders, listed; its 250 pieces on the pane, their tasks starting one after another
  const many = span(t, T.farTooMany - 0.05, T.sizes - 0.25, 0.6), listed = ease(T.listing - 0.1, T.listing + 1.1, t);
  const block = span(t, T.opening - 0.15, T.sizes - 0.25, 0.5), started = ease(T.starting - 0.05, T.cost + 0.4, t), caps = flash(t, T.cost - 0.1, 0.15, 0.8, 0.6);
  if (started > 0.001 && started < 0.999) CORES.forEach((mc) => busy(mc, 0.75 * block));
  // tiny files must still be listed and opened: the folders again, listed; their files flash; do not write a folder per value
  const again = span(t, T.tiny - 0.1, T.end + 5, 0.6), relisted = ease(T.listed - 0.1, T.listed + 1.0, t);
  const files = Math.max(flash(t, T.opened - 0.05, 0.12, 0.45, 0.6), flash(t, T.tinyW - 0.05, 0.15, 0.6, 0.7));
  const folders = Math.max(0.5 * flash(t, T.everyOne - 0.05, 0.15, 0.6, 0.7), span(t, T.folderW - 0.1, T.leaves - 0.2, 0.3));
  const copy = many > 0.004 ? copyField(0.4 * flash(t, T.farTooMany + 0.3, 0.15, 0.5, 0.6), listed, 0, many) : copyField(folders, relisted, files, again);
  // AQE: the two hundred partitions, checked, folded into one
  const aqe = span(t, T.aqe - 0.05, T.tiny - 0.35, 0.5), check = ease(T.merges - 0.05, T.merges + 0.8, t), fold = ease(T.shuffleW - 0.1, T.shuffleW + 0.8, t);
  const parted = partitionsField(aqe * (1 - ease(T.shuffleW + 0.45, T.shuffleW + 0.85, t)), check, fold);
  const one = aqe * ease(T.shuffleW + 0.3, T.shuffleW + 0.8, t);
  if (one > 0.004) parts.push(onePartition('ruleOne', one, 0.5 * flash(t, T.tooSmall - 0.05, 0.15, 0.6, 0.6)));
  // the pane: the 250 pieces, then the sizing
  const size = span(t, T.sizes - 0.1, T.aqe - 0.2, 0.5), sized = sizing(t, T, size);
  const fields = [copy, pieceBlock(block, caps, started), parted].filter((f): f is FieldView => f !== null);
  const spark: SparkState = {
    ...base,
    machines: machines(L, {work: (m, c) => work[m][c]}),
    parts,
    pane: planPane(L, base.pane!.lit, sized.lines, [], base.pane!.show === undefined || close >= 0.999 ? 1 : lerp(base.pane!.show, 1, close)),
    ...(close < 0.999 ? {dim: 0.86 * (1 - close)} : {}),
    ...(fields.length ? {fields} : {}),
  };
  const awayK = 1 - 0.86 * (1 - close);
  const nb = before.texts.find((x) => x.key === 'notebook')!, ui = before.texts.find((x) => x.key === 'ui');
  const lit = (k: number) => {
    const s = RULE[k].s;
    return s === 0 ? flash(t, T.taskW - 0.1, 0.15, 0.6, 0.6) : s === 2 ? flash(t, T.cost - 0.1, 0.15, 0.6, 0.6) : s === 4 ? flash(t, T.tooSmall - 0.1, 0.15, 0.6, 0.6)
      : s === 6 ? flash(t, T.tinyW - 0.1, 0.15, 0.7, 0.7) : 0;
  };
  const texts: TextView[] = [
    {...nb, opacity: 1 - away},
    // the model's words come back with it (Proof left them at its dim: 1 - 0.86 of what they were)
    ...before.texts.filter((x) => x.key.startsWith('yearText') || x.key === 'driverTag' || x.key.startsWith('executorTag')).map((x) => ({...x, opacity: (x.opacity / (1 - 0.86)) * awayK})),
    ...sized.texts,
    ...RULE.map((_, k) => ruleLine(k, on[k] * away, lit(k))),
    ...(ui ? [{...proofUiText(S.proof.end, S), opacity: (ui.opacity ?? 1) * (1 - close)}] : []),
  ];
  return {...sparkModel(spark, texts.filter((x) => x.opacity > 0.004 || x.key === 'notebook')), beams: []};
}
