import {boomCamera, cueTime, ease, type CamPose, type Word} from '../../story/kit';
import {CYAN, MONEY, type ModelState, type TextView, type V3} from '../../story/model';
import {machines, slotAt, type PaneLine, type PathView, type SheetView, type SparkState, type View} from '../../story/spark/model';
import {arc} from '../spark02/stages';
import {trayEdgePts} from '../spark04/dies';
import {COST_TINT, NEUTRAL_TINT} from '../spark04/stage';
import {mapStage, type MapTask} from './mapstage';
import {CARD, CARD_AT, DRAWER_OUT, drawerEdge, flash} from './parts';
import {DB_CORE, DB_OUT, FILE_CORE, FILE_OUT} from './places';
import {FILE_MAP_TASKS, PARTIAL_BYTES, RECEIPT_BYTES, RECEIPT_TASKS, TOTALS} from './run';
import {COST_VIEW, EP4_END, L, sparkModel, viewAt} from './stage';
import type {Spark05Times} from './times';

// Scene 1, Twice: the hook. It starts on Episode 4's last picture (EP4_END: the directory card left of executor 0 with a copy
// on each bench, 2025's drawer open with its files lit, the trays out and empty, the question on the left, Cost's view).
//   "Episode 4 ended on this question, and on Episode 0's join."   the question holds; on "Episode 0's join" the card and its
//                                                                   copies glow and the question goes
//   "Each of twenty twenty-five's four hundred thousand receipts finds its store's region in a directory of two thousand stores
//    and five regions."                                             the camera comes round to the whole table (WIDE_VIEW);
//                                                                   "400,000 receipts" by the drawer; on "finds its store's
//                                                                   region" a cyan thread from the drawer to the card; "2,000
//                                                                   stores" and "5 regions" by the card
//   "We ran that join twice:"                                       the words go
//   "the same receipts, the same directory, and the same five totals at the end."   the drawer lights, then the card; five
//                                                                   green bars stand on the pane, the driver's: the five regions'
//                                                                   totals the collect returned, the run's own (equal within half
//                                                                   a percent, so the bars are all but equal)
//   "The first time, not one receipt was written to a shuffle file."   the file's run: the four tasks fill where it placed them,
//                                                                   each sinks into five small numbers, which sink into its tray
//                                                                   as a speck; the trays glow, all but empty
//   "The second time, all four hundred thousand were."             the specks and the copies go; the database's run: the four
//                                                                   tasks fill where it placed them, turn amber and sink into the
//                                                                   trays as stacks; "400,000"
//   "The only difference was where the directory was read from."   the card glows alone
// Neither of the directory's sources is shown yet (Known and Unknown show them).

export type TwiceTimes = Record<'start' | 'question' | 'episode0' | 'join' | 'each' | 'receipts' | 'finds' | 'region' | 'twoThousand' | 'stores' | 'five' | 'regions'
  | 'we' | 'twice' | 'sameReceipts' | 'sameDirectory' | 'sameTotals' | 'totals' | 'first' | 'notOne' | 'written' | 'shuffleFile' | 'second' | 'all' | 'thousand'
  | 'were' | 'only' | 'where' | 'directory' | 'readFrom' | 'end', number>;
export function twiceTimes(words: Word[], start: number, end: number): TwiceTimes {
  const c = (phrase: string, which = 0) => cueTime(words, phrase, start, which);
  return {start, question: c('ended on this question', 3), episode0: c("and on Episode 0's join", 2), join: c("Episode 0's join", 2), each: c("Each of twenty twenty-five's"),
    receipts: c('four hundred thousand receipts finds', 3), finds: c("receipts finds its store's region", 1), region: c("its store's region", 2),
    twoThousand: c('two thousand stores'), stores: c('two thousand stores and', 2), five: c('and five regions', 1), regions: c('and five regions', 2),
    we: c('We ran that join twice'), twice: c('ran that join twice', 3), sameReceipts: c('the same receipts', 1), sameDirectory: c('the same directory', 1),
    sameTotals: c('the same five totals', 1), totals: c('same five totals at the end', 2), first: c('The first time not one'), notOne: c('not one receipt was written'),
    written: c('receipt was written to', 2), shuffleFile: c('to a shuffle file', 2), second: c('The second time all'), all: c('time all four hundred', 1),
    thousand: c('all four hundred thousand were', 3), were: c('four hundred thousand were', 3), only: c('The only difference'), where: c('was where the directory', 1),
    directory: c('where the directory was read', 2), readFrom: c('was read from', 1), end};
}

// ---- the camera: Cost's view, where Episode 4 ended; once the question has gone, round to the whole table, the pane above it
/** The pane, the archive, both executors with their trays and names, the card and 2025's drawer, the frame's middle on the table. */
export const WIDE_VIEW: View = {target: [0.2, 1.3, -0.2], az: 3, el: 22, dist: 12.5};
export function twiceCamera(t: number, S: Spark05Times): CamPose {
  const T = S.twice, v = (time: number, view: View) => viewAt(T.start, time, view);
  return boomCamera([v(T.start, COST_VIEW), v(T.join + 0.4, COST_VIEW), v(T.receipts + 0.1, WIDE_VIEW), v(T.end, WIDE_VIEW)], t);
}

// ---- the five totals the collect returned to the driver: green bars on the pane, over executor 1, as tall as each total
export const TOTAL_BARS = {u0: 0.95, du: 0.3, v0: 0.3, h: 0.6, w: 0.085};
export const totalBars = (f: (r: number) => number, o: {opacity?: number; lit?: number} = {}): PaneLine[] => {
  const top = Math.max(...TOTALS), op = o.opacity ?? 1;
  if (op < 0.004) return [];
  return TOTALS.map((v, r): PaneLine | null => {
    const fr = f(r);
    if (fr < 0.004) return null;
    const u = TOTAL_BARS.u0 + r * TOTAL_BARS.du;
    return {key: `total${r}`, pts: [[u, TOTAL_BARS.v0], [u, TOTAL_BARS.v0 + (TOTAL_BARS.h * v) / top]], f: fr, tint: MONEY, dash: false, w: TOTAL_BARS.w,
      gain: 0.95 + 0.7 * (o.lit ?? 0), ...(op < 0.999 ? {opacity: op} : {})};
  }).filter((x): x is PaneLine => x !== null);
};

// ---- the two runs' receipts' tasks, as each placed them (places.ts)
export const FILE_TASKS: MapTask[] = FILE_MAP_TASKS.map((r, p) => ({p, m: r.m, c: FILE_CORE[`r${p}`], slot: slotAt(L, r.m, FILE_CORE[`r${p}`]), out: FILE_OUT[`r${p}`], bytes: PARTIAL_BYTES[p]}));
export const DB_TASKS: MapTask[] = RECEIPT_TASKS.map((r, p) => ({p, m: r.m, c: DB_CORE[`r${p}`], slot: slotAt(L, r.m, DB_CORE[`r${p}`]), out: DB_OUT[`r${p}`], bytes: RECEIPT_BYTES[p]}));
/** The order the database's receipts' tasks finished in (the run's), and the order the file's ran in. */
const DB_FINISH = [...RECEIPT_TASKS.keys()].sort((a, b) => RECEIPT_TASKS[a].to - RECEIPT_TASKS[b].to || a - b);

const CARD_TOP: V3 = [CARD_AT[0], CARD_AT[1] + CARD.h / 2 + 0.04, CARD_AT[2]];

export function twiceState(t: number, S: Spark05Times): ModelState {
  const T = S.twice, base = EP4_END.spark![0];
  const paths: PathView[] = [], sheets: SheetView[] = [], paneLines: PaneLine[] = [];
  const work = [[0, 0], [0, 0]], trayLit = [0, 0];

  // -- the card and its copies: they glow on "Episode 0's join"; the card on "the same directory" and, alone, on "where the
  // directory was read from"; the copies go with the first run's specks, on "The second time"
  const ep0 = 0.8 * flash(t, T.episode0 - 0.05, 0.15, 0.8, 0.6);
  const cardGlow = Math.max(ep0, 0.8 * flash(t, T.sameDirectory - 0.05, 0.15, 0.6, 0.6), flash(t, T.directory - 0.1, 0.2, 1.1, 0.8));
  const copiesGone = ease(T.second - 0.05, T.second + 0.5, t);
  for (const s of base.sheets ?? []) {
    if (s.key === 'card') sheets.push(cardGlow > 0.0005 ? {...s, glow: cardGlow} : s);
    else if (copiesGone < 0.999) sheets.push({...s, ...(copiesGone > 0 ? {show: s.show * (1 - copiesGone)} : {}), ...(ep0 > 0.0005 ? {glow: ep0} : {})});
  }

  // -- "finds its store's region in a directory": a thread from 2025's drawer to the card, while the sentence lasts
  const lookUp = ease(T.finds - 0.05, T.region + 0.4, t) * (1 - ease(T.we - 0.2, T.we + 0.3, t));
  if (lookUp > 0.004) paths.push({key: 'lookUp', pts: arc(DRAWER_OUT, CARD_TOP, 1.0), f: lookUp, tint: CYAN, dash: true, w: 0.013, gain: 1.4});

  // -- "the same receipts": the drawer lights
  const drawerLit = flash(t, T.sameReceipts - 0.05, 0.15, 0.6, 0.6);
  if (drawerLit > 0.004) paths.push(drawerEdge(drawerLit));

  // -- "the same five totals": five green bars on the pane, the driver's
  const bars = totalBars((r) => ease(T.sameTotals + 0.1 + 0.1 * r, T.sameTotals + 0.6 + 0.1 * r, t), {lit: flash(t, T.totals - 0.1, 0.15, 0.5, 0.6)});
  paneLines.push(...bars);

  // -- "The first time": the file's run; each task adds up its own, and five small numbers sink into its tray as a speck
  const first = mapStage('first', t, FILE_TASKS, 'totals', {come: T.first - 0.05, work: T.first + 0.25, fill: 0.65,
    shrink: FILE_TASKS.map((_, p) => T.notOne + 0.0 + 0.06 * p), done: FILE_TASKS.map((_, p) => T.written - 0.15 + 0.07 * p)},
  {show: 1 - ease(T.second - 0.05, T.second + 0.45, t)});
  // -- "The second time": the database's run; every receipt is written, a stack in the trays
  const second = mapStage('second', t, DB_TASKS, 'rows', {come: T.second + 0.05, work: T.second + 0.35, fill: 0.7,
    done: DB_TASKS.map((x) => T.all + 0.05 + 0.16 * DB_FINISH.indexOf(x.p))});
  const parts = [...first.parts, ...second.parts], chips = [...first.chips, ...second.chips];
  paths.push(...first.paths, ...second.paths);
  sheets.push(...first.sheets, ...second.sheets);
  for (const r of [first, second]) r.work.forEach((w, m) => w.forEach((x, c) => { work[m][c] += x; }));
  [first, second].forEach((r) => r.trayLit.forEach((x, m) => { trayLit[m] = Math.max(trayLit[m], x); }));
  // "not one receipt was written": the trays glow, all but empty
  const empty = flash(t, T.shuffleFile - 0.1, 0.15, 0.6, 0.6);
  trayLit[0] = Math.max(trayLit[0], empty); trayLit[1] = Math.max(trayLit[1], empty);
  trayLit.forEach((x, m) => { if (x > 0.004) paths.push({key: `trayEdge${m}`, ...trayEdgePts(m), opacity: x}); });

  // -- the words
  const on = (a: number) => ease(a - 0.1, a + 0.35, t), setUp = 1 - ease(T.we - 0.1, T.we + 0.4, t);
  const question = 1 - ease(T.episode0 - 0.05, T.join + 0.2, t);
  const cardWord = (key: string, text: string, dy: number, op: number): TextView =>
    ({key, at: [CARD_AT[0] - CARD.w / 2 - 0.06, CARD_AT[1], CARD_AT[2]], style: 'count', align: 'right', text, tint: NEUTRAL_TINT, dy, opacity: op});
  const texts: TextView[] = [
    ...EP4_END.texts.map((x) => (x.key.startsWith('question') ? {...x, opacity: x.opacity * question} : x)),
    {key: 'receiptsWord', at: [3.0, 0.42, -1.45], style: 'count', align: 'left', dx: 14, text: '400,000 receipts', tint: NEUTRAL_TINT, opacity: on(T.receipts) * setUp},
    cardWord('storesWord', '2,000 stores', -16, on(T.stores) * setUp),
    cardWord('regionsWord', '5 regions', 18, on(T.regions) * setUp),
    {key: 'writtenWord', at: [0, 0.62, 1.25], style: 'count', align: 'center', text: '400,000', tint: COST_TINT,
      opacity: ease(T.thousand + 0.1, T.thousand + 0.45, t) * (1 - ease(T.only - 0.3, T.only + 0.2, t))},
  ];

  const spark: SparkState = {
    ...base,
    machines: machines(L, {tray: () => 1, work: (m, c) => Math.min(1, work[m][c])}),
    parts, sheets,
    pane: {...base.pane!, lines: paneLines},
    ...(paths.length ? {paths} : {}), ...(chips.length ? {chips} : {}),
  };
  return sparkModel(spark, texts.filter((x) => x.opacity > 0.004 || x.key === 'notebook'));
}

