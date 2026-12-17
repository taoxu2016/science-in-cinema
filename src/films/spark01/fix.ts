import {boomCamera, cueTime, ease, lerp, type CamPose, type Word} from '../../story/kit';
import type {ModelState, NotebookCell, SparkUiView, TextView, V3} from '../../story/model';
import {AMBER, MONEY, PART, PAPER, machines, partition, type SheetView, type SparkState} from '../../story/spark/model';
import {L, secs, sparkModel} from './stage';
import {WIDE_VIEW} from './cells';
import {proofCamera, proofState} from './proof';
import CSV from '../../../public/spark01/csv.json';
import UI from '../../../public/spark01/ui.json';
import type {Spark01Times} from './times';

// Scene 6, Fix: the fix, and two cautions. It starts on Proof's last picture (the UI open on the two queries).
//   "So the fix is simple."                                           the three words under the notebook go
//   "Every count or show you leave in to check your work"             the count's cell lights
//   "is one more trip back to the files."                             in the UI, the count's scan lights amber: a trip
//   "Take them out before the notebook runs for real."                the count's cell closes; its entry leaves the UI (and
//                                                                     its plan the pane)
//   "If you want the number, the write's own entry already has it:
//    four hundred thousand rows written."                             the write's last step shows "number of output rows:
//                                                                     400,000" (the run's own), in green
//   "Two cautions."                                                   the UI closes; the model comes back
//   "You might keep data in memory between actions, with cache."      the machine's memory band fills green; "cache"
//   "It made those cells more than twice as slow."                    "2.7×", "as slow": the saved run's two times, 5.57 s
//                                                                     against 2.03 s at Spark's default 200 shuffle partitions
//   "When caching pays is episode eight."                             the band empties
//   "And one kind of cell works early. Read a CSV and ask Spark to infer its schema, and that cell reads the whole file
//    before any action, just to guess the types."                     a cell opens at the bottom (the code that ran,
//                                                                     demos/spark/ep01_csv.py); a sheet, the CSV, by the machine;
//                                                                     the cell burns cyan as one core, then four, read the whole
//                                                                     file into piles that are thrown away; its time
// It ends with the notebook's four cells (the count taken out), the write's plan alone on the pane, the camera on the whole.

export type FixTimes = Record<'start' | 'so' | 'every' | 'trip' | 'takeOut' | 'forReal' | 'number' | 'entry' | 'has' | 'rows' | 'cautions'
  | 'memory' | 'cache' | 'pays' | 'twice' | 'eight' | 'early' | 'csvWord' | 'infer' | 'reads' | 'whole' | 'guess' | 'end', number>;
export function fixTimes(words: Word[], start: number, end: number): FixTimes {
  const c = (phrase: string, which = 0) => cueTime(words, phrase, start, which);
  return {
    start, so: c('So the fix is simple'), every: c('Every count or show'), trip: c('one more trip back', 2), takeOut: c('Take them out'),
    forReal: c('runs for real', 2), number: c('If you want the number'), entry: c("the write's own entry", 1), has: c('already has it'),
    rows: c('four hundred thousand rows written'), cautions: c('Two cautions'), memory: c('keep data in memory', 3), cache: c('with cache', 1),
    pays: c('Sometimes that pays'), twice: c('more than twice as slow', 2), eight: c('When caching pays is episode eight'),
    early: c('And one kind of cell works early'), csvWord: c('Read a CSV', 2), infer: c('infer its schema'), reads: c('that cell reads the whole'),
    whole: c('the whole file before', 1), guess: c('just to guess the types', 2), end,
  };
}

// ---- when things happen
const span = (t: number, a: number, b: number, len = 0.35) => ease(a, a + len, t) * (1 - ease(b, b + len, t));
const flash = (t: number, a: number, up = 0.08, hold = 0.14, down = 0.35) => ease(a, a + up, t) * (1 - ease(a + up + hold, a + up + hold + down, t));
const takenOut = (T: FixTimes, t: number) => ease(T.takeOut + 0.25, T.takeOut + 1.0, t);
const closed = (T: FixTimes, t: number) => ease(T.cautions - 0.65, T.cautions - 0.05, t);   // the UI closes; the model comes back
/** The CSV cell runs from "reads" (slowly: the picture spells out its 0.42 s) until "before any action". */
const csvGo = (T: FixTimes) => T.reads + 0.1, csvDone = (T: FixTimes) => T.guess - 0.55;
/** The cache test (ep01_checks.py, section 4), at Spark's default 200 shuffle partitions: the two later cells' time. */
const PERSIST = UI.persist as Record<string, number>;
const SLOWER = PERSIST['200 shuffle partitions, persisted'] / PERSIST['200 shuffle partitions, plain'];   // 5.57 / 2.03

// ---- the camera holds on the whole model, as Proof's did
export const fixCamera = (t: number, S: Spark01Times): CamPose =>
  boomCamera([{t: S.fix.start, ...proofCamera(S.proof.end, S).key}, {t: S.fix.end, ...WIDE_VIEW, az: WIDE_VIEW.az - 0.22 * (S.fix.end - S.fix.start)}], t);

// ---- the UI: Proof's last page, changed
function fixUi(t: number, T: FixTimes, base: SparkUiView): SparkUiView {
  const [count, write] = base.queries!.items, last = write.nodes.length - 1, exec = write.nodes[last];
  const tripLit = span(t, T.trip - 0.1, T.takeOut + 0.2, 0.3);
  const shown = ease(T.rows - 0.1, T.rows + 0.45, t), entry = span(t, T.entry - 0.1, T.cautions - 0.9, 0.35);
  return {...base, queries: {...base.queries!, items: [
    {...count, show: count.show * (1 - takenOut(T, t)), nodes: count.nodes.map((n, i) => (i === 0 ? {...n, lit: Math.max(n.lit ?? 0, tripLit), tint: tripLit > 0.01 ? AMBER : n.tint} : n))},
    {...write, nodes: write.nodes.map((n, i) => (i !== last ? n : {...exec, lit: Math.max(entry * 0.6, shown * entry), tint: entry > 0.004 ? MONEY : exec.tint,
      lines: exec.lines!.map((l, k) => (k === 1 ? {...l, show: shown, lit: shown * entry, tint: MONEY} : l))}))},
  ]}};
}

// ---- the table
/** The CSV: a sheet lying left of the machine (a file of lines), read whole by the cores. */
const CSV_AT: V3 = [-1.85, 0.02, 0.9];
export function fixSpark(t: number, S: Spark01Times, base: SparkState): SparkState {
  const T = S.fix, out = takenOut(T, t), back = closed(T, t);
  // the count's plan leaves the pane with its cell (behind the UI); the write's stays
  const isCount = (key: string) => key.startsWith('count');
  const pane = {...base.pane!, lines: base.pane!.lines.map((l) => (isCount(l.key) && out > 0 ? {...l, opacity: (l.opacity ?? 1) * (1 - out)} : l)).filter((l) => (l.opacity ?? 1) > 0.004),
    nodes: base.pane!.nodes.map((n) => (isCount(n.key) ? {...n, show: n.show * (1 - out)} : n)).filter((n) => n.show > 0.004)};
  // cache: the memory band fills while it is talked about, and empties for "episode eight"
  const mem = ease(T.memory - 0.2, T.cache + 0.3, t) * (1 - ease(T.eight - 0.1, T.eight + 1.2, t));
  // the CSV: one core reads its first line, then four read the whole file into piles that are not kept
  const g = csvGo(T), one = span(t, g, g + 0.45, 0.15), four = span(t, g + 0.5, csvDone(T) - 0.2, 0.25);
  const piles = t < g + 0.5 || t > csvDone(T) + 0.9 ? [] : [0, 1, 2, 3].map((c) =>
    partition(L, 0, c, {...PART.working, fill: ease(g + 0.55 + 0.08 * c, csvDone(T) - 0.3, t) * (1 - ease(csvDone(T), csvDone(T) + 0.8, t)), glow: four}));
  const sheet: SheetView = {key: 'csv', at: CSV_AT, w: 0.62, h: 0.8, stand: 0, tint: PAPER,
    show: ease(T.csvWord - 0.1, T.csvWord + 0.4, t) * (1 - ease(T.guess + 0.6, T.end - 0.6, t)), glow: Math.max(one, four) * 0.9};
  return {
    ...base,
    dim: (base.dim ?? 0) * (1 - back),
    machines: machines(L, {work: (_m, c) => Math.max(c === 0 ? one : 0, four), ...(mem > 0.001 ? {mem: () => mem} : {})}),
    parts: piles.filter((p) => p.fill > 0.004),
    pane,
    sheets: [...(base.sheets ?? []), ...(sheet.show > 0.004 ? [sheet] : [])],
  };
}

// ---- the notebook: the count's cell closes; a CSV cell opens at the bottom, runs, and closes
function fixCells(t: number, T: FixTimes, base: NotebookCell[]): NotebookCell[] {
  const out = takenOut(T, t), code = CSV.code;
  const cells = base.map((c, k): NotebookCell => {
    if (k === 3) {                                                 // the count
      const lit = span(t, T.every - 0.1, T.takeOut + 0.2);
      return {...c, focus: Math.max(c.focus ?? 0, lit), show: c.show * (1 - out), ...(out > 0.001 ? {grow: 1 - out} : {})};
    }
    if (k === 4) return {...c, focus: Math.max(c.focus ?? 0, span(t, T.number - 0.1, T.cautions - 0.9))};   // the write: its entry has the number
    return c;
  });
  const open = ease(T.early, T.early + 0.7, t) * (1 - ease(T.guess + 0.6, T.guess + 1.4, t));
  const typed = ease(T.csvWord - 0.3, T.csvWord - 0.3 + code.length / 30, t);
  const marks = [{text: 'csv', tint: '#c9f3ff', on: span(t, T.csvWord - 0.05, T.whole + 0.6)}, {text: 'inferSchema', tint: '#c9f3ff', on: span(t, T.infer - 0.05, T.whole + 0.6)}]
    .filter((m) => m.on > 0.004);
  const csv: NotebookCell = {code, show: open, type: typed, kind: 'work', ...(open < 0.999 ? {grow: open} : {}), run: 0.9 * span(t, csvGo(T), csvDone(T) - 0.1, 0.2),
    done: ease(csvDone(T), csvDone(T) + 0.3, t), out: secs(CSV.seconds), outLit: span(t, T.guess - 0.1, T.guess + 0.8),
    focus: span(t, T.early - 0.05, T.guess + 0.6), ...(marks.length ? {marks} : {})};
  return [...cells, csv];
}

export function fixState(t: number, S: Spark01Times): ModelState {
  const T = S.fix, P = proofState(S.proof.end, S), back = closed(T, t), out = takenOut(T, t);
  const spark = fixSpark(t, S, P.spark![0]);
  const texts: TextView[] = P.texts.map((x): TextView => {
    if (x.key === 'notebook') return {...x, cells: fixCells(t, T, x.cells!)};
    if (x.key === 'sparkui') return {...x, ui: fixUi(t, T, x.ui!), opacity: x.opacity * (1 - back)};
    if (x.key.startsWith('aside')) return {...x, opacity: x.opacity * (1 - ease(T.so - 0.05, T.so + 0.6, t))};
    if (x.key.startsWith('countStepText')) return {...x, opacity: lerp(x.opacity, 1, back) * (1 - out)};
    if (x.key.startsWith('yearText') || x.key.startsWith('writeStepText')) return {...x, opacity: lerp(x.opacity, 1, back)};
    return x;
  });
  const cacheOn = ease(T.cache - 0.1, T.cache + 0.4, t) * (1 - ease(T.eight - 0.1, T.eight + 0.8, t));
  const slow = ease(T.twice - 0.1, T.twice + 0.45, t) * (1 - ease(T.eight - 0.1, T.eight + 0.8, t));
  texts.push(
    {key: 'cache', at: [-1.62, 0.5, -0.05], style: 'tag', text: 'cache', tint: '#c9f7da', opacity: cacheOn},
    {key: 'slower', at: [-2.05, 0.15, 0.95], style: 'tally', text: `${SLOWER.toFixed(1)}×`, sub: 'as slow', tint: '#ffe0b8', opacity: slow},
  );
  return sparkModel(spark, texts.filter((x) => x.opacity > 0.004 || x.key === 'notebook'));
}
