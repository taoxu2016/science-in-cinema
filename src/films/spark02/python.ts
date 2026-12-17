import {boomCamera, cueTime, ease, lerp, type CamPose, type Word} from '../../story/kit';
import type {ModelState, NotebookCell, TextView, V3} from '../../story/model';
import {AMBER, MONEY, PYTHON, archive, machineAt, machines, paneAt, planPane, yearLabels,
  type ChipView, type PathView, type SheetView, type View, type WorkerView} from '../../story/spark/model';
import {BOX_V, L, NATIVE_WRITE, QUESTION_Y, UDF_CODE, UDF_TIMES, UDF_WRITE, WIDE_VIEW, WRITE_AT, YEAR0, Y2025, driverEndCells, driverTag, executorTags,
  fileAt, notebookText, secs, sparkModel, viewAt, writeLabels, writePlan} from './stage';
import {FRAME1, NEUTRAL} from './stages';
import type {Spark02Times} from './times';

// Scene 6, Python: the cameo. It starts on Jobs' last picture (the write: its plan, one job, one stage, four files) and ends on
// the whole model with the notebook as Driver left it, where Proof opens the UI.
//   "Your cells are Python."                                      the notebook comes back; the write's job, stage and files go
//   "Spark's engine is not: the driver and the executors run on the Java virtual machine."   "driver", then the executors'
//                                                                 names, light; "java virtual machine" under each
//   "So your Python only describes the plan, and every step in it runs in Java, even the regular expression in cell three."
//                                                                 the three plan cells and the plan light; each step in turn;
//                                                                 regexp_extract in cell 3, with the withColumn step
//   "Now write that step as your own Python function: a user-defined function, or UDF."   cell 3 is written again as a UDF,
//                                                                 the cell exactly as it ran; the count's cell steps out (that
//                                                                 run had none); the cells' times are that run's
//   "Java cannot run it. So each executor starts Python workers beside it."   a Python worker rises beside each executor,
//                                                                 with a pipe to it, in Python's yellow
//   "Every note goes out to them, in batches, and every reference comes back."   2025's drawer opens, its note column lifted;
//                                                                 batches go out along the pipes (note lights in the cell), and
//                                                                 come back (ref lights)
//   "The answers are the same, for every receipt. But the write took about two-thirds longer."   the write runs, in real
//                                                                 time (1.36 s), its four files come; under the notebook, the
//                                                                 plain write's time and the UDF's: 0.81 s, 1.36 s
//   "That is the price of leaving Java: every note crosses to Python, goes through your function, and its reference crosses back."
//                                                                 one batch, slowly: out, through the worker (the function's
//                                                                 lines light), and back
//   "When one of Spark's built-in functions can do the job, use it."   cell 3 returns, with the count's cell and the first run's
//                                                                 times; the workers sink; regexp_extract lights
// The UDF run and the plain run are one application, back to back (ui.json: sessionUdf, sessionNative).

export type PythonTimes = Record<'start' | 'cells' | 'driverW' | 'executorsW' | 'jvm' | 'describes' | 'everyStep' | 'regex' | 'now' | 'udf'
  | 'cannot' | 'starts' | 'note' | 'reference' | 'back' | 'answers' | 'longer' | 'twoThirds' | 'crosses' | 'through' | 'crossesBack' | 'builtin'
  | 'useIt' | 'end', number>;
export function pythonTimes(words: Word[], start: number, end: number): PythonTimes {
  const c = (phrase: string, which = 0) => cueTime(words, phrase, start, which);
  return {
    start, cells: c('Your cells are Python'), driverW: c('the driver and the executors run', 1), executorsW: c('the driver and the executors run', 4),
    jvm: c('the Java virtual machine', 1), describes: c('your Python only describes the plan', 3), everyStep: c('every step in it runs in Java', 1),
    regex: c('even the regular expression in cell three', 2), now: c('Now write that step as your own'), udf: c('a user-defined function or UDF', 4),
    cannot: c('Java cannot run it', 1), starts: c('So each executor starts Python workers', 3), note: c('Every note goes out to them', 1),
    reference: c('and every reference comes back', 2), back: c('and every reference comes back', 4), answers: c('The answers are the same'),
    longer: c('But the write took about two-thirds longer'), twoThirds: c('about two-thirds longer', 1), crosses: c('every note crosses to Python', 2),
    through: c('goes through your function', 1), crossesBack: c('its reference crosses back', 2), builtin: c("When one of Spark's built-in functions", 4),
    useIt: c('use it'), end,
  };
}

const span = (t: number, a: number, b: number, len = 0.35) => ease(a, a + len, t) * (1 - ease(b, b + len, t));
const flash = (t: number, a: number, up = 0.12, hold = 0.4, down = 0.6) => ease(a, a + up, t) * (1 - ease(a + up + hold, a + up + hold + down, t));
const YELLOW_TEXT = '#f7efa8', JAVA_TEXT = '#c9f3ff';

// ---- when things happen
/** Cell 3 is written again as a UDF while "Now write that step ... or UDF" is said; it goes back on "built-in". */
const swapAt = (T: PythonTimes) => T.now + 0.15, backAt = (T: PythonTimes) => T.builtin - 0.15;
/** The write runs in real time, with the UDF, as "The answers are the same" begins. */
const runAt = (T: PythonTimes) => T.answers - 0.05;

// ---- where things are: a worker beside each executor, on its outer side, and the pipe between them
const WORKER = {w: 0.62, d: 0.86, h: 0.3, gap: 0.62};
const workerAt = (m: number): V3 => { const s = m === 0 ? -1 : 1, x = machineAt(L, m)[0] + s * (L.bench.w / 2 + WORKER.gap + WORKER.w / 2); return [x, 0, L.benchZ]; };
/** The pipe from executor m's side to its worker, rising in a low arc. */
function pipe(m: number, n = 14): V3[] {
  const s = m === 0 ? -1 : 1, a: V3 = [machineAt(L, m)[0] + s * (L.bench.w / 2 - 0.02), L.bench.h - 0.06, L.benchZ], b: V3 = [workerAt(m)[0] - s * (WORKER.w / 2 - 0.02), WORKER.h - 0.04, L.benchZ];
  return Array.from({length: n + 1}, (_, i) => { const e = i / n; return [lerp(a[0], b[0], e), lerp(a[1], b[1], e) + Math.sin(Math.PI * e) * 0.28, lerp(a[2], b[2], e)] as V3; });
}
const along = (pts: V3[], e: number): V3 => {
  const x = Math.min(pts.length - 1.0001, Math.max(0, e * (pts.length - 1))), i = Math.floor(x), f = x - i;
  return [lerp(pts[i][0], pts[i + 1][0], f), lerp(pts[i][1], pts[i + 1][1], f), lerp(pts[i][2], pts[i + 1][2], f)];
};
/** Batches on the pipes: each leaves at `a`, takes `len` s, out (to the worker) or back. */
type Batch = {a: number; len: number; out: boolean};
function batches(T: PythonTimes): Batch[] {
  const list: Batch[] = [];
  for (let i = 0; i < 6; i++) list.push({a: T.note - 0.05 + 0.45 * i, len: 0.75, out: true});                 // every note goes out, in batches
  for (let i = 0; i < 4; i++) list.push({a: T.reference - 0.05 + 0.45 * i, len: 0.75, out: false});          // and every reference comes back
  for (let i = 0; i < 5; i++) list.push({a: runAt(T) + 0.05 + 0.25 * i, len: 0.4, out: i % 2 === 0});        // the real run: quick, both ways
  list.push({a: T.crosses - 0.1, len: 1.3, out: true}, {a: T.crossesBack - 0.1, len: 1.3, out: false});       // the price, slowly
  return list;
}

// ---- the camera: from Jobs' last view back to the whole model, with the notebook
export function pythonCamera(t: number, S: Spark02Times): CamPose {
  const T = S.python, v = (time: number, view: View) => viewAt(T.start, time, view);
  const JOBS_END: View = {target: [0.35, 0.95, -0.75], az: 5, el: 25, dist: 14.4};
  return boomCamera([{t: T.start, ...JOBS_END}, v(T.cells + 0.9, WIDE_VIEW), v(T.end, WIDE_VIEW)], t);
}

// ---- the notebook
function pythonCells(t: number, T: PythonTimes): NotebookCell[] {
  const base = driverEndCells(), [read, filter, cell3, count, write] = base;
  const out = ease(swapAt(T), swapAt(T) + 0.6, t) * (1 - ease(backAt(T), backAt(T) + 0.6, t));       // the UDF cell is in (cell 3 out)
  const typed = ease(swapAt(T) + 0.4, T.udf - 0.1, t);
  const cleared = ease(swapAt(T) - 0.1, swapAt(T) + 0.25, t), udfRan = ease(T.udf + 0.15, T.udf + 0.5, t);
  const restored = ease(backAt(T) + 0.3, backAt(T) + 0.8, t);
  const run = span(t, runAt(T), runAt(T) + UDF_WRITE - 0.05, 0.05), wrote = ease(runAt(T) + UDF_WRITE, runAt(T) + UDF_WRITE + 0.15, t);
  // the first run's outputs, cleared when the UDF cell comes in; that run's while it is in; the first run's again after
  const inUdf = t >= swapAt(T) + 0.25 && t < backAt(T) + 0.3;
  const doneOf = (k: number) => (!inUdf ? Math.max(1 - cleared, restored) : k === 3 ? wrote : udfRan);
  const outOf = (k: number, c: NotebookCell) => (!inUdf ? c.out : secs(k === 3 ? UDF_WRITE : UDF_TIMES[k]));
  const marks = (on: (word: string) => number, words: string[]) => words.map((text) => ({text, tint: text === 'regexp_extract' ? '#7fe3ff' : text === 'note' ? '#ffe0b8' : YELLOW_TEXT, on: on(text)})).filter((m) => m.on > 0.004);
  const plan = (k: number) => Math.max(flash(t, T.describes - 0.1 + 0.08 * k, 0.12, 0.5, 0.6));
  const regex = Math.max(span(t, T.regex - 0.1, T.now - 0.3, 0.3), span(t, T.useIt - 0.1, T.end - 0.7, 0.3));
  const noteOn = Math.max(span(t, T.note - 0.1, T.reference - 0.2, 0.25), flash(t, T.crosses - 0.1, 0.15, 0.8, 0.6));
  const refOn = Math.max(span(t, T.reference - 0.1, T.back + 0.8, 0.25), flash(t, T.crossesBack - 0.1, 0.15, 0.8, 0.6));
  const fnOn = flash(t, T.through - 0.1, 0.15, 0.8, 0.6);
  const cell = (c: NotebookCell, k: number, extra: Partial<NotebookCell> = {}): NotebookCell => {
    const focus = Math.max(k < 3 ? plan(k) : 0, extra.focus ?? 0), done = doneOf(k);
    const {focus: _f, ...rest} = extra;
    return {...c, out: outOf(k, c), ...(done < 0.999 ? {done} : {}), ...(focus > 0.004 ? {focus} : {}), ...rest};
  };
  const cells: NotebookCell[] = [cell(read, 0), cell(filter, 1)];
  const regexMarks = marks(() => regex, ['regexp_extract']);
  if (out < 0.999) cells.push({...cell(cell3, 2), ...(out > 0.001 ? {grow: 1 - out, show: 1 - out} : {}), ...(regexMarks.length ? {marks: regexMarks} : {})});
  if (out > 0.001) {
    const m = marks((w) => (w === 'note' ? noteOn : w === 'ref' ? refOn : fnOn), ['note', 'ref', 're', 'search', 'group']);
    cells.push({code: UDF_CODE, show: out, type: typed, kind: 'plan', done: doneOf(2), out: secs(UDF_TIMES[2]), ...(out < 0.999 ? {grow: out} : {}),
      ...(typed < 0.999 && typed > 0.004 ? {cursor: 1} : {}), ...(m.length ? {marks: m} : {})});
  }
  if (out < 0.999) cells.push({...cell(count, 3), ...(out > 0.001 ? {grow: 1 - out, show: 1 - out} : {})});
  cells.push(cell(write, 3, {...(run > 0.004 ? {run: 0.9 * run} : {}), focus: span(t, T.longer - 0.1, T.twoThirds + 1.2, 0.3)}));
  return cells;
}

export function pythonState(t: number, S: Spark02Times): ModelState {
  const T = S.python;
  const paths: PathView[] = [], chips: ChipView[] = [], sheets: SheetView[] = [], workers: WorkerView[] = [];
  const leftovers = 1 - ease(T.cells - 0.1, T.cells + 0.6, t);
  // Jobs' write: its frame, its job's bracket and its files go
  if (leftovers > 0.004) {
    paths.push({key: 'frame1', pts: FRAME1, f: 1, tint: NEUTRAL, dash: false, w: 0.018, gain: 1.05, ...(leftovers < 0.999 ? {opacity: leftovers} : {})});
    WRITE_AT.forEach((mc, k) => sheets.push({key: `file${k}`, at: fileAt(mc), w: 0.36, h: 0.46, show: leftovers, stand: 0.22, tint: MONEY, glow: 0}));
  }
  // the workers, beside the executors, with their pipes; batches on the pipes
  const up = ease(T.starts - 0.1, T.starts + 0.7, t) * (1 - ease(backAt(T), backAt(T) + 0.8, t));
  const through = flash(t, T.through - 0.1, 0.15, 0.9, 0.6);
  const list = batches(T);
  [0, 1].forEach((m) => {
    if (up < 0.004) return;
    const inside = Math.max(through, ...list.map((b) => (b.out ? flash(t, b.a + b.len - 0.05, 0.05, 0.12, 0.3) : 0)));
    workers.push({key: `worker${m}`, at: workerAt(m), ...WORKER, show: up, lit: 0.8 * inside, tint: PYTHON});
    paths.push({key: `pipe${m}`, pts: pipe(m), f: ease(T.starts + 0.2, T.starts + 0.9, t), tint: PYTHON, dash: false, w: 0.03, gain: 1.05, ...(up < 0.999 ? {opacity: up} : {})});
    list.forEach((b, i) => {
      const e = ease(b.a, b.a + b.len, t);
      if (e > 0.004 && e < 0.996 && up > 0.5) {
        const at = along(pipe(m), b.out ? e : 1 - e);
        chips.push({key: `batch${m}-${i}`, at: [at[0], at[1] + 0.02, at[2]], w: 0.16, d: 0.2, tint: AMBER, show: 1, lit: 0.5});
      }
    });
  });
  // the write, run with the UDF, in real time: its four cores, and four files again
  const run = span(t, runAt(T), runAt(T) + UDF_WRITE - 0.05, 0.05);
  const files = ease(runAt(T) + UDF_WRITE - 0.1, runAt(T) + UDF_WRITE + 0.35, t) * (1 - ease(backAt(T), backAt(T) + 0.7, t));
  if (files > 0.004) WRITE_AT.forEach((mc, k) => sheets.push({key: `file${k}`, at: fileAt(mc), w: 0.36, h: 0.46, show: files, stand: 0.22, tint: MONEY, glow: 0}));
  const work = (m: number, c: number) => Math.max(0.75 * run, WRITE_AT.some(([mm, cc]) => mm === m && cc === c) ? 0.3 * span(t, T.note - 0.1, T.back + 0.6, 0.3) : 0);
  // the plan: all of it as "your Python only describes the plan"; each step in turn as "every step in it runs in Java";
  // withColumn with the regular expression; the read and the write while the write runs
  const lit = (s: 'read' | 'withColumn' | 'write') => Math.max(
    span(t, T.describes - 0.1, T.everyStep - 0.3, 0.3),
    flash(t, T.everyStep - 0.1 + (s === 'read' ? 0 : s === 'withColumn' ? 0.25 : 0.5), 0.1, 0.25, 0.4),
    s === 'withColumn' ? Math.max(span(t, T.regex - 0.1, T.now - 0.3, 0.3), flash(t, T.cannot - 0.1, 0.12, 0.5, 0.6)) : 0,
    0.7 * run);
  const wp = writePlan({lit});
  // 2025's drawer: open, its note column lifted, while notes go out to Python
  const open = Math.max(span(t, T.note - 0.2, T.back + 0.5, 0.4), span(t, runAt(T) - 0.1, runAt(T) + UDF_WRITE, 0.2), span(t, T.crosses - 0.3, T.crossesBack + 0.9, 0.4));
  const spark = {
    machines: machines(L, {work}), parts: [],
    archive: archive(L, {pull: (i) => (i === Y2025 ? L.drawer.pull * open : 0), dim: (i) => (i === Y2025 ? 0 : 0.55 * open), rest: (i) => (i === Y2025 && open > 0.004 ? 1 : 0),
      picks: (i) => (i === Y2025 && open > 0.004 ? [{i: 3, out: open}] : undefined)}),
    pane: planPane(L, 0.34, wp.lines, wp.nodes), paths, chips, sheets, ...(workers.length ? {workers} : {}),
  };

  // the words
  const level = ease(T.start + 0.1, T.cells + 0.8, t);
  const jvm = ease(T.jvm - 0.08, T.jvm + 0.45, t) * (1 - ease(T.now - 0.2, T.now + 0.4, t));
  const tagged = (x: TextView, k: number): TextView => (k > 0.004 ? {...x, tint: '#ffffff'} : x);
  const cmp = (key: string, y: number, name: string, time: number, tint: string, on: number): TextView[] => [
    {key: `${key}Name`, at: [0, 0, 0], screen: [112, y], style: 'line', align: 'left', text: name, tint, opacity: on},
    {key: `${key}Time`, at: [0, 0, 0], screen: [420, y], style: 'line', align: 'left', text: secs(time), tint: '#eef8fc', opacity: on}];
  const cmpGone = 1 - ease(backAt(T), backAt(T) + 0.6, t);
  const texts: TextView[] = [
    notebookText(pythonCells(t, T), level),
    ...yearLabels(L, YEAR0, {pull: (i) => spark.archive[i].pull, opacity: (i) => 1 - 0.6 * spark.archive[i].dim}),
    ...writeLabels(1),
    tagged(driverTag(1), flash(t, T.driverW - 0.1, 0.12, 0.5, 0.6)),
    ...executorTags(1).map((x) => tagged(x, flash(t, T.executorsW - 0.1, 0.12, 0.5, 0.6))),
    {key: 'jvmDriver', at: paneAt(L, -L.pane.w / 2 + 0.22, L.pane.h - 0.42, 0.03), style: 'credit', align: 'left', text: 'java virtual machine', tint: JAVA_TEXT, opacity: jvm},
    // one name for the two executors' (each its own JVM), under both: one under each would run into the other
    {key: 'jvmExecutors', at: [0, 0.02, L.benchZ + L.bench.d / 2 + 0.78], style: 'credit', text: 'java virtual machine', tint: JAVA_TEXT, opacity: jvm},
    ...[0, 1].map((m): TextView => ({key: `python${m}`, at: [workerAt(m)[0], 0.02, L.benchZ + L.bench.d / 2 + 0.3], style: 'tag', text: 'python', tint: YELLOW_TEXT, opacity: up})),
    {key: 'stageLower', at: paneAt(L, -2.3, BOX_V.map - 0.06, 0.03), style: 'tag', align: 'left', text: 'stage', tint: NEUTRAL, opacity: leftovers},
    {key: 'jobWWord', at: paneAt(L, -0.22, 0.86, 0.03), style: 'tag', text: 'job', tint: NEUTRAL, opacity: leftovers},
    ...cmp('cmpPlain', QUESTION_Y, 'regexp_extract', NATIVE_WRITE, '#c9f3ff', ease(T.longer + 0.2, T.longer + 0.6, t) * cmpGone),
    ...cmp('cmpUdf', QUESTION_Y + 52, 'UDF', UDF_WRITE, YELLOW_TEXT, ease(T.twoThirds - 0.05, T.twoThirds + 0.35, t) * cmpGone),
  ];
  // the write's bracket on the pane goes with the leftovers
  if (leftovers > 0.004) spark.pane.lines.push({key: 'jobW', pts: [[0.32, 1.5], [0.2, 1.5], [0.2, 0.22], [0.32, 0.22]], f: 1, tint: NEUTRAL, dash: false, w: 0.022, gain: 1.25, ...(leftovers < 0.999 ? {opacity: leftovers} : {})});
  return sparkModel(spark, texts.filter((x) => x.opacity > 0.004 || x.key === 'notebook'));
}
