import {boomCamera, cueTime, ease, type CamPose, type Word} from '../../story/kit';
import type {ModelState, NotebookCell, TextView} from '../../story/model';
import {archive, machines, planPane, yearLabels, type PaneLine, type PathView, type SparkState} from '../../story/spark/model';
import {countJobsTable, countJobsWords} from '../spark02/countjobs';
import {FRAME1, NEUTRAL, frame2} from '../spark02/stages';
import {EP2_CELLS, L, NEAR_VIEW, YEAR0, Y2025, countPlan, driverTag, executorTags, notebookText, piecesInSlots, planLabels, sparkModel, viewAt, whoText} from './stage';
import type {Spark03Times} from './times';

// Scene 1, Four: the hook. It starts on Episode 2's last picture (stage.ts, EP2_END), computed from Episode 2's own scene.
//   "Episode 2 ended here."                                           the picture holds
//   "The count's first stage ran four tasks,"                         the first stage's frame lights, and "stage"; the four
//                                                                     pieces glow and the cores light, as they ran
//   "because 2025 was read in four pieces."                           2025's drawer opens; on "four pieces" the pieces glow
//   "Who chose four?"                                                 the drawer has shut; Episode 2's jobs, cut, frames and
//                                                                     their words leave the pane: the count's plan stays
//   "Nothing in our notebook says four."                              the notebook's five cells light in turn
//   "And the number matters, because every piece is a task."          the four pieces pulse
//   "Too few, and cores sit idle."                                    "too few", beside the question
//   "Far too many, and the same four hundred thousand receipts can take more than fifty times as long to read and count."
//                                                                     "far too many" under it

export type FourTimes = Record<'start' | 'stage' | 'ran' | 'because' | 'pieces' | 'who' | 'nothing' | 'every' | 'tooFew' | 'farTooMany' | 'end', number>;
export function fourTimes(words: Word[], start: number, end: number): FourTimes {
  const c = (phrase: string, which = 0) => cueTime(words, phrase, start, which);
  return {start, stage: c("The count's first stage ran four tasks", 3), ran: c("The count's first stage ran four tasks", 5), because: c('because 2025 was read'),
    pieces: c('read in four pieces', 2), who: c('Who chose four'), nothing: c('Nothing in our notebook says four'), every: c('because every piece is a task', 1),
    tooFew: c('Too few and cores sit idle'), farTooMany: c('Far too many and the same'), end};
}

const span = (t: number, a: number, b: number, len = 0.35) => ease(a, a + len, t) * (1 - ease(b, b + len, t));
const flash = (t: number, a: number, up = 0.12, hold = 0.45, down = 0.6) => ease(a, a + up, t) * (1 - ease(a + up + hold, a + up + hold + down, t));
/** A line, faded by k; a whole line is left untouched (bench/meet.mjs tells an explicit opacity 1 from none). */
const fade = <X extends {opacity?: number}>(x: X, k: number): X => (k < 0.999 ? {...x, opacity: (x.opacity ?? 1) * k} : x);

export const fourCamera = (t: number, S: Spark03Times): CamPose =>
  boomCamera([{t: S.four.start, ...NEAR_VIEW}, viewAt(S.four.start, S.four.end, NEAR_VIEW)], t);

/** The two ways to get the number wrong, beside the question: the rule's line style. */
export const AGENDA_X = 790, AGENDA_Y = [925, 975];
export const agendaText = (k: 0 | 1, opacity: number): TextView =>
  ({key: k ? 'farTooMany' : 'tooFew', at: [0, 0, 0], screen: [AGENDA_X, AGENDA_Y[k]], style: 'line', align: 'left', text: k ? 'far too many' : 'too few', tint: '#d7e3ea', opacity});

/** The pane and the table, at time t of Four. */
function fourSpark(t: number, T: FourTimes): SparkState {
  // Episode 2's jobs, cut, frames and their words go once the question is asked; the count's plan stays
  const extras = 1 - ease(T.who + 0.1, T.who + 0.9, t);
  const frameLit = flash(t, T.stage - 0.1, 0.15, 0.7, 0.7);
  const table = countJobsTable();
  const plan = countPlan({ex: 1});
  const planKeys = new Set(plan.lines.map((x) => x.key));
  const lines: PaneLine[] = table.lines.map((x) => (planKeys.has(x.key) ? x : fade(x, extras))).filter((x) => (x.opacity ?? 1) > 0.004);
  const paths: PathView[] = extras > 0.004 ? [
    fade<PathView>({key: 'frame1', pts: FRAME1, f: 1, tint: NEUTRAL, dash: false, w: 0.018, gain: 1.05 + 0.9 * frameLit}, extras),
    fade<PathView>({key: 'frame2', pts: frame2(L.bench.h + 0.06), f: 1, tint: NEUTRAL, dash: false, w: 0.018, gain: 1.05}, extras),
  ] : [];
  // the four pieces: they glow as they ran, as "four pieces" is said, and as each is called a task
  const pulse = Math.max(flash(t, T.ran - 0.05), flash(t, T.pieces - 0.05), flash(t, T.every - 0.05, 0.15, 0.9, 0.7));
  const ran = flash(t, T.ran - 0.05, 0.15, 0.5, 0.6);
  const open = span(t, T.because - 0.1, T.who - 0.3, 0.45);
  return {
    machines: machines(L, {work: () => 0.6 * ran}),
    parts: piecesInSlots(1, 0.35 + 0.65 * pulse),
    archive: archive(L, {pull: (i) => (i === Y2025 ? L.drawer.pull * open : 0), dim: (i) => (i === Y2025 ? 0 : 0.55 * open), rest: (i) => (i === Y2025 && open > 0.004 ? 1 : 0)}),
    pane: planPane(L, 0.34, lines, table.nodes), paths,
  };
}

/** The notebook: Episode 2's five cells, the count's lit; on "Nothing in our notebook says four" each lights in turn. */
export function fourCells(t: number, T: FourTimes): NotebookCell[] {
  const sweep = span(t, T.nothing, T.nothing + 1.75, 0.3);
  return EP2_CELLS().map((c, k) => ({...c, focus: Math.max(k === 3 ? 1 - sweep : 0, flash(t, T.nothing + 0.2 + 0.22 * k, 0.12, 0.2, 0.45))}));
}

export function fourState(t: number, S: Spark03Times): ModelState {
  const T = S.four, spark = fourSpark(t, T);
  const extras = 1 - ease(T.who + 0.1, T.who + 0.9, t), stageLit = flash(t, T.stage - 0.1, 0.15, 0.7, 0.7);
  const words = countJobsWords(1).map((x) => (x.key === 'stageLower' && stageLit > 0.004 ? {...x, tint: '#ffffff'} : x)).map((x) => fade(x, extras));
  const texts: TextView[] = [
    notebookText(fourCells(t, T), 1),
    ...yearLabels(L, YEAR0, {pull: (i) => spark.archive[i].pull, opacity: (i) => 1 - 0.6 * spark.archive[i].dim}),
    ...planLabels({ex: 1}), driverTag(1), ...executorTags(1), ...words,
    whoText(1),
    agendaText(0, ease(T.tooFew - 0.1, T.tooFew + 0.35, t)),
    agendaText(1, ease(T.farTooMany - 0.1, T.farTooMany + 0.35, t)),
  ];
  return sparkModel(spark, texts.filter((x) => x.opacity > 0.004 || x.key === 'notebook'));
}
