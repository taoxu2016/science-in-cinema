import {boomCamera, cueTime, ease, lerp, type CamPose, type Word} from '../../story/kit';
import type {BeamView, ModelState, NotebookCell, TextView, V3} from '../../story/model';
import {AMBER, CYAN, MONEY, PART, VIOLET, archive, between, chip, drawerAt, machines, paneAt, partition, planPane, slotAt, yearLabels,
  type ChipView, type PartLook, type PartView, type PathView, type View} from '../../story/spark/model';
import {ROWS_2025} from '../spark01/stage';
import {L1, NEAR_VIEW, PLAN_U, PLAN_V, WIDE_VIEW, YEAR0, Y2025, countPlan, ep1Cells, notebookText, planLabels, questionText,
  sparkModel, viewAt} from './stage';
import type {Spark02Times} from './times';

// Scene 2, Twice: the wrong idea, and the count once more on Episode 1's table. It starts on Two's last picture (stage.ts:
// oneTableSpark, twoEndTexts).
//   "It is natural to read each job as one run. You asked for a count, Spark ran it, and that is a job."
//                                                                 the camera comes a little nearer; on "Spark ran it", a dashed
//                                                                 violet trip runs from the count's read down to 2025's drawer
//   "Two jobs, two runs."                                         a second trip beside it
//   "If that were true, the count would have gone back to the files twice."   both trips light on "twice"
//   "Watch it again."                                             the trips go; the count's cell runs; the notebook and the
//                                                                 question step away and the camera goes to the table
//   "It opens 2025's drawer, once."                               2025's drawer opens (no column lifts: a count reads none);
//                                                                 on "once" the read's tie lights, once
//   "Four cores each count the rows in one piece,"               a piece fills on each core, from the drawer's side
//   "and each piece leaves one small number."                     each piece sinks into a small number
//   "That is the first job."                                      the read and count steps, and the four numbers, light
//   "The second never touches the files."                         the drawer shuts
//   "It brings the four numbers together, and adds them: four hundred thousand."   three numbers cross in amber to the
//                                                                 first core (its own is there already); they become one
//                                                                 green number: "400,000 rows"
//   "So Spark did not count twice. It counted once, in two parts."   "once": the read; "two parts": the four cores with
//                                                                 read and count, then the first core with add
//   "Who split it in two, and why?"                               the table clears; the camera goes back to the whole model
//                                                                 and the notebook comes back
// Episode 1's run, local mode: one machine, four cores. Which core added the four is not in the run; the film uses the first
// (the cluster run's adding task ran on executor 0, which the first core becomes in Driver). It ends where Driver starts:
// oneTableSpark() and twiceEndTexts(), on WIDE_VIEW.

export type TwiceTimes = Record<'start' | 'natural' | 'asked' | 'ranIt' | 'aJob' | 'twoRuns' | 'twice' | 'watch' | 'opens' | 'once' | 'four'
  | 'rows' | 'small' | 'firstJob' | 'touches' | 'brings' | 'adds' | 'total' | 'not' | 'once2' | 'two' | 'parts' | 'who' | 'why' | 'end', number>;
export function twiceTimes(words: Word[], start: number, end: number): TwiceTimes {
  const c = (phrase: string, which = 0) => cueTime(words, phrase, start, which);
  return {
    start, natural: c('It is natural to read'), asked: c('You asked for a count'), ranIt: c('Spark ran it'), aJob: c('and that is a job', 4),
    twoRuns: c('Two jobs two runs', 2), twice: c('back to the files twice', 4), watch: c('Watch it again'), opens: c('It opens', 1),
    once: c('drawer once', 1), four: c('Four cores each count'), rows: c('count the rows in one piece', 2), small: c('one small number', 1),
    firstJob: c('That is the first job', 3), touches: c('never touches the files', 1), brings: c('It brings the four numbers', 1),
    adds: c('and adds them', 1), total: c('four hundred thousand'), not: c('So Spark did not count twice', 3), once2: c('It counted once', 2),
    two: c('in two parts', 1), parts: c('in two parts', 2), who: c('Who split it in two'), why: c('and why', 1), end,
  };
}

const span = (t: number, a: number, b: number, len = 0.35) => ease(a, a + len, t) * (1 - ease(b, b + len, t));
const flash = (t: number, a: number, up = 0.12, hold = 0.4, down = 0.6) => ease(a, a + up, t) * (1 - ease(a + up + hold, a + up + hold + down, t));

// ---- when things happen
/** The pieces fill from the drawer's side (core 3 first), each a little after the one before. */
const fillAt = (T: TwiceTimes, c: number) => T.four + 0.15 + 0.14 * (3 - c);
const sinkAt = (T: TwiceTimes, c: number) => T.small - 0.25 + 0.1 * (3 - c);
const crossAt = (T: TwiceTimes, c: number) => T.brings - 0.05 + 0.12 * (c - 1);
const CROSS = 1.05;
const addAt = (T: TwiceTimes) => T.adds - 0.05;
const clearAt = (T: TwiceTimes) => T.who + 0.2;

// ---- where things are
const slot = (c: number): V3 => slotAt(L1, 0, c);
function arc(a: V3, b: V3, lift: number, n = 18): V3[] {
  return Array.from({length: n + 1}, (_, i) => { const e = i / n; return [lerp(a[0], b[0], e), lerp(a[1], b[1], e) + Math.sin(Math.PI * e) * lift, lerp(a[2], b[2], e)] as V3; });
}
const along = (pts: V3[], e: number): V3 => {
  const x = Math.min(pts.length - 1.0001, Math.max(0, e * (pts.length - 1))), i = Math.floor(x), f = x - i;
  return [lerp(pts[i][0], pts[i + 1][0], f), lerp(pts[i][1], pts[i + 1][1], f), lerp(pts[i][2], pts[i + 1][2], f)];
};
/** A trip from the count's read step down to the front of 2025's drawer, bowing towards the viewer (bow) and landing at dx. */
function trip(bow: number, dx: number, n = 24): V3[] {
  const a = paneAt(L1, PLAN_U, PLAN_V.read, 0.03), d = drawerAt(L1, Y2025), b: V3 = [d[0] + dx, L1.drawer.h * 0.8, d[2] + 0.04];
  const c: V3 = [(a[0] + b[0]) / 2 + 0.25, (a[1] + b[1]) / 2 + 0.25, Math.max(a[2], b[2]) + bow];
  return Array.from({length: n + 1}, (_, i) => {
    const e = i / n, p = (k: number) => (1 - e) * (1 - e) * a[k] + 2 * (1 - e) * e * c[k] + e * e * b[k];
    return [p(0), p(1), p(2)] as V3;
  });
}
const TRIPS = [trip(0.45, -0.13), trip(1.25, 0.13)];

// ---- the camera: a little nearer while the idea is put; then the table (the notebook steps away); back to the whole model
/** The machine, 2025's drawer and the count's plan above it: the notebook has stepped away. */
const TABLE_VIEW: View = {target: [0.45, 1.25, -1.45], az: 6, el: 23, dist: 11.4};
export function twiceCamera(t: number, S: Spark02Times): CamPose {
  const T = S.twice, v = (time: number, view: View) => viewAt(T.start, time, view);
  return boomCamera([
    {t: T.start, ...WIDE_VIEW}, v(T.natural + 0.4, WIDE_VIEW), v(T.asked - 0.1, NEAR_VIEW), v(T.watch + 0.15, NEAR_VIEW), v(T.opens + 0.15, TABLE_VIEW),
    v(T.who - 0.1, TABLE_VIEW), v(T.why + 0.6, WIDE_VIEW), v(T.end, WIDE_VIEW),
  ], t);
}

// ---- the notebook: the count's cell runs on "Watch it again"; then the notebook steps away, and comes back at the end
function twiceCells(t: number, T: TwiceTimes): NotebookCell[] {
  const run = span(t, T.watch - 0.05, addAt(T) + 0.6, 0.25), focus = span(t, T.watch - 0.1, T.opens, 0.3);
  return ep1Cells().map((c, k) => (k === 3 && (run > 0.004 || focus > 0.004) ? {...c, run: 0.85 * run, focus} : c));
}

export function twiceState(t: number, S: Spark02Times): ModelState {
  const T = S.twice;
  const parts: PartView[] = [], chips: ChipView[] = [], paths: PathView[] = [], beams: BeamView[] = [];
  const work = [0, 0, 0, 0];
  const busy = (c: number, x: number) => { work[c] = Math.max(work[c], x); };
  const cleared = ease(clearAt(T), clearAt(T) + 0.8, t);

  // the trips the idea expects: one on "Spark ran it", a second on "two runs"; both light on "twice"; they go on "Watch"
  const gone = ease(T.watch - 0.1, T.watch + 0.5, t), both = flash(t, T.twice - 0.1, 0.15, 0.5, 0.7);
  [T.ranIt, T.twoRuns].forEach((cue, k) => {
    const f = ease(cue - 0.05, cue + 0.9, t);
    if (f > 0.004 && gone < 0.999) paths.push({key: `trip${k}`, pts: TRIPS[k], f, tint: VIOLET, dash: true, w: 0.024, opacity: 1 - gone, gain: 1.25 + 0.9 * both});
  });

  // the pieces: each fills on its core, counts, and sinks into a small number
  [0, 1, 2, 3].forEach((c) => {
    const fill = ease(fillAt(T, c), fillAt(T, c) + 0.8, t), sink = ease(sinkAt(T, c), sinkAt(T, c) + 0.6, t);
    if (fill > 0.004 && sink < 0.999) {
      const look: PartLook = {...between(PART.planned, PART.working, Math.min(1, fill * 3)), fill: fill * (1 - sink), glow: (1 - sink) * (0.5 + 0.5 * span(t, fillAt(T, c), T.small - 0.4, 0.3))};
      parts.push(partition(L1, 0, c, look));
    }
    busy(c, span(t, fillAt(T, c), sinkAt(T, c) + 0.4, 0.25));
    // its small number: cyan as it is made; lit on "the first job"; amber as it crosses to the first core; then one green number
    const made = ease(sinkAt(T, c) + 0.2, sinkAt(T, c) + 0.7, t), go = c === 0 ? 0 : ease(crossAt(T, c), crossAt(T, c) + CROSS, t);
    const merge = ease(addAt(T) + 0.05, addAt(T) + 0.45, t);
    if (made > 0.004 && merge < 0.999) {
      const at = go > 0.001 ? along(arc(slot(c), slot(0), 0.42), go) : undefined, moving = ease(crossAt(T, c) - 0.2, crossAt(T, c) + 0.1, t);
      chips.push(chip(L1, 0, c, 1, 3, {show: made * (1 - merge), tint: moving > 0.5 && c > 0 ? AMBER : CYAN, lit: 0.6 * flash(t, T.firstJob - 0.1, 0.15, 0.6, 0.6) + 0.4 * go * (1 - go) * 4,
        ...(at ? {at: [at[0], at[1] + 0.012, at[2]] as V3} : {})}));
    }
    if (c > 0) {
      const f = ease(crossAt(T, c), crossAt(T, c) + CROSS, t);
      if (f > 0.004) beams.push({key: `cross${c}`, from: [slot(c)[0], L1.bench.h + 0.03, slot(c)[2]], to: [slot(0)[0], L1.bench.h + 0.03, slot(0)[2]], f,
        opacity: 0.9 * (1 - ease(addAt(T) + 0.2, addAt(T) + 1.2, t)), lift: 0.42, gain: 1.7, tint: AMBER});
    }
  });
  // the first core adds them: one green number, and its figure
  const result = ease(addAt(T) + 0.25, addAt(T) + 0.65, t) * (1 - cleared);
  const part1 = flash(t, T.two - 0.1, 0.15, 0.45, 0.6), part2 = flash(t, T.parts + 0.25, 0.15, 0.6, 0.6);
  if (result > 0.004) chips.push({...chip(L1, 0, 0, 1, 3, {show: result, tint: MONEY, lit: 0.6 * flash(t, addAt(T) + 0.3, 0.15, 0.4, 0.8) + 0.7 * part2}), key: 'total'});
  busy(0, span(t, addAt(T) - 0.1, addAt(T) + 0.6, 0.2));
  [0, 1, 2, 3].forEach((c) => busy(c, 0.7 * part1));
  busy(0, 0.8 * part2);

  // the plan: read lights on "once" (the drawer is opened once) and on "once" again; the first part's steps on "the first job"
  // and "two parts"; add as the numbers are added, and with the second part
  const lit = (step: 'read' | 'count' | 'exchange' | 'add') => Math.max(
    step === 'read' ? Math.max(flash(t, T.once - 0.1, 0.12, 0.5, 0.7), flash(t, T.once2 - 0.1, 0.12, 0.5, 0.7)) : 0,
    step === 'count' ? span(t, T.four, T.small + 0.3, 0.3) : 0,
    step === 'read' || step === 'count' ? Math.max(flash(t, T.firstJob - 0.1, 0.15, 0.6, 0.6), part1) : 0,
    step === 'add' ? Math.max(span(t, T.brings - 0.1, addAt(T) + 0.6, 0.3), part2) : 0);
  const plan = countPlan({lit});

  // 2025's drawer: open from "opens" until "never touches the files"; the others dim meanwhile; it lifts no column
  const open = ease(T.opens - 0.1, T.opens + 0.7, t) * (1 - ease(T.touches - 0.25, T.touches + 0.55, t));
  // the notebook steps away before the camera brings the archive under it, and comes back as the camera returns
  const level = 1 - ease(T.watch + 0.05, T.watch + 0.6, t) * (1 - ease(T.why + 0.45, T.end - 0.25, t));
  const spark = {
    machines: machines(L1, {work: (_m, c) => work[c]}), parts,
    archive: archive(L1, {pull: (i) => (i === Y2025 ? L1.drawer.pull * open : 0), dim: (i) => (i === Y2025 ? 0 : 0.55 * open), rest: (i) => (i === Y2025 && open > 0.004 ? 1 : 0)}),
    pane: planPane(L1, 0.34, plan.lines, plan.nodes), chips, paths,
  };
  const tally = ease(T.total - 0.08, T.total + 0.45, t) * (1 - cleared);
  const texts: TextView[] = [
    notebookText(twiceCells(t, T), level),
    questionText(1 - ease(T.watch + 0.05, T.watch + 0.6, t)),
    ...yearLabels(L1, YEAR0, {pull: (i) => spark.archive[i].pull, opacity: (i) => 1 - 0.6 * spark.archive[i].dim}),
    ...planLabels(),
    {key: 'rows', at: [-1.75, 0.02, 0.72], style: 'tally', text: ROWS_2025.toLocaleString('en-US'), sub: 'rows', tint: '#c9f7da', opacity: tally},
  ];
  return {...sparkModel(spark, texts.filter((x) => x.opacity > 0.004 || x.key === 'notebook')), beams};
}
