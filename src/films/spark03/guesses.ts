import {boomCamera, cueTime, ease, type CamPose, type Word} from '../../story/kit';
import type {ModelState, TextView, V3} from '../../story/model';
import {archive, machines, packBlock, packOutline, planPane, yearLabels, type PaneLine, type PaneNode, type SparkState, type View} from '../../story/spark/model';
import {BARS_VIEW, FILES_LIT, FILES25, GUESSES_END_VIEW, L, MAX_PARTITION_BYTES, MiB, NEAR_VIEW, PACK_VIEW, PLAN_DIM, REST_FILES, YEAR0, Y2025, countPlan, drawerFiles,
  driverTag, executorTags, notebookText, paneWord, piecesInSlots, planLabels, sparkModel, viewAt, whoText} from './stage';
import {agendaText, fourCells} from './four';
import type {Spark03Times} from './times';

// Scene 2, Guesses: two natural answers, and why neither explains four. It starts on Four's last picture and ends on Pieces'
// first (stage.ts, guessesEnd*).
//   "It is natural to think a partition is a file."                   the question and its two lines go, then the notebook steps
//                                                                     away; the count's plan dims; the camera comes close on 2025's drawer
//   "Open 2025's drawer: eight files, of about four megabytes each."  the drawer opens; its columns are cut across into eight
//                                                                     files, which light front to back: "8 files", "about 4 MB each"
//   "That would make eight pieces."                                   the camera comes back to the whole pane; eight dashed boxes
//                                                                     on it over the cores, one as each file lights
//   "Or that a partition is a hundred and twenty-eight megabytes, the default you will find in Spark's documentation."
//                                                                     the boxes go; one tall dashed outline draws itself: "128 MB"
//   "The whole year is about thirty megabytes."                       the year's bytes rise in it, to scale: "about 30 MB"
//   "That would make one piece."                                      the outline brightens
//   "Spark made four."                                                the outline goes; the four pieces in the slots glow
//   "Neither answer explains it."                                     the picture holds

export type GuessesTimes = Record<'start' | 'natural' | 'open' | 'eightFiles' | 'fourMB' | 'eightPieces' | 'or' | 'hundred' | 'megabytes' | 'whole' | 'thirty'
  | 'onePiece' | 'madeFour' | 'four' | 'neither' | 'end', number>;
export function guessesTimes(words: Word[], start: number, end: number): GuessesTimes {
  const c = (phrase: string, which = 0) => cueTime(words, phrase, start, which);
  return {start, natural: c('It is natural to think'), open: c("Open 2025's drawer"), eightFiles: c('eight files of about'), fourMB: c('of about four megabytes each', 2),
    eightPieces: c('That would make eight pieces', 3), or: c('Or that a partition'), hundred: c('is a hundred and twenty-eight megabytes', 2),
    megabytes: c('is a hundred and twenty-eight megabytes', 5), whole: c('The whole year is about thirty'), thirty: c('The whole year is about thirty', 5),
    onePiece: c('That would make one piece', 3), madeFour: c('Spark made four'), four: c('Spark made four', 2), neither: c('Neither answer explains it'), end};
}

const span = (t: number, a: number, b: number, len = 0.35) => ease(a, a + len, t) * (1 - ease(b, b + len, t));
const flash = (t: number, a: number, up = 0.12, hold = 0.4, down = 0.55) => ease(a, a + up, t) * (1 - ease(a + up + hold, a + up + hold + down, t));

// ---- the camera: Four's NEAR_VIEW; close on 2025's drawer once the notebook has gone; the whole pane for the guesses
export function guessesCamera(t: number, S: Spark03Times): CamPose {
  const T = S.guesses, v = (time: number, view: View) => viewAt(T.start, time, view);
  return boomCamera([{t: T.start, ...NEAR_VIEW}, v(T.natural + 0.95, NEAR_VIEW), v(T.open - 0.15, BARS_VIEW), v(T.eightPieces - 0.85, BARS_VIEW),
    v(T.eightPieces + 0.55, PACK_VIEW), v(T.end, GUESSES_END_VIEW)], t);
}

// ---- the guesses on the pane: eight boxes over the cores (a piece for each file); one tall outline of 128 MB with the
// year's bytes in it, to scale. The tall one stands as Pieces will draw its pieces against the ceiling (foot 0.36, 0.01156
// pane units a MB), so the two pictures agree.
const U8 = (j: number) => -1.4 + 0.4 * j, BOX_V = 0.55;
const V_FOOT = 0.36, S_CEIL = 0.01156, TALL_U = 0, TALL_W = 0.28;
const YEAR_MB = FILES25.reduce((a, f) => a + f.bytes, 0) / MiB;              // 30.5: "about thirty"
const CEIL = MAX_PARTITION_BYTES / MiB;
/** When file s lights, and its box appears: front to back, on "eight files"; again on "eight pieces". */
const fileAt = (T: GuessesTimes, s: number) => T.eightFiles + 0.05 + 0.11 * s;
const boxAt = (T: GuessesTimes, s: number) => T.eightPieces - 0.3 + 0.08 * s;

function guessesSpark(t: number, T: GuessesTimes): SparkState {
  // the count's plan dims while the guesses have the pane
  const dim = 1 - (1 - PLAN_DIM) * ease(T.natural + 0.1, T.natural + 1.1, t), plan = countPlan({ex: 1});
  const lines: PaneLine[] = plan.lines.map((x) => (dim < 0.999 ? {...x, opacity: (x.opacity ?? 1) * dim} : x));
  const nodes: PaneNode[] = plan.nodes.map((n) => (dim < 0.999 ? {...n, show: n.show * dim} : n));
  // guess one: a box for each file, over the cores
  const boxesGone = 1 - ease(T.or - 0.05, T.or + 0.45, t);
  for (let s = 0; s < 8; s++) {
    const on = ease(boxAt(T, s), boxAt(T, s) + 0.35, t) * boxesGone;
    if (on > 0.004) nodes.push({key: `guess${s}`, at: [U8(s), BOX_V], shape: 'box', show: on, size: 0.3, lit: 0.6 * flash(t, boxAt(T, s), 0.1, 0.2, 0.4)});
  }
  // guess two: one outline of 128 MB, the year's bytes in it
  const tallGone = 1 - ease(T.madeFour - 0.05, T.madeFour + 0.55, t);
  const drawn = ease(T.hundred - 0.1, T.hundred + 0.9, t) * tallGone;
  if (drawn > 0.004) lines.push(packOutline('tall', TALL_U, V_FOOT, TALL_W, CEIL * S_CEIL, {f: Math.min(1, drawn * 1.5), opacity: Math.min(1, drawn * 3) * tallGone,
    lit: Math.max(flash(t, T.onePiece - 0.1, 0.15, 0.6, 0.6), 0.5 * flash(t, T.megabytes, 0.15, 0.4, 0.5))}));
  const year = ease(T.whole + 0.25, T.whole + 1.15, t);
  if (year > 0.004 && tallGone > 0.004) lines.push(...packBlock('yearBytes', TALL_U, V_FOOT, TALL_W - 0.08, YEAR_MB * S_CEIL * year, 'bytes', {opacity: tallGone, lit: 0.5 * flash(t, T.thirty, 0.15, 0.5, 0.6)}));
  // the drawer: it opens on "Open 2025's drawer"; its files come, and light front to back on "eight files", and as their boxes come
  const open = ease(T.open - 0.05, T.open + 0.75, t), files = ease(T.open + 0.55, T.open + 1.25, t);
  const lit = (s: number) => Math.max(FILES_LIT * files, flash(t, fileAt(T, s) - 0.05, 0.1, 0.25, 0.45), 0.8 * flash(t, boxAt(T, s) - 0.05, 0.1, 0.2, 0.4) * boxesGone);
  // "Spark made four": the four real pieces in the slots glow
  const four = flash(t, T.four - 0.1, 0.15, 0.6, 0.7);
  return {
    machines: machines(L, {work: () => 0.5 * four}),
    parts: piecesInSlots(1, 0.35 + 0.65 * four),
    archive: archive(L, {pull: (i) => (i === Y2025 ? L.drawer.pull * open : 0), dim: (i) => (i === Y2025 ? 0 : 0.55 * open),
      rest: (i) => (i === Y2025 && open > 0.004 ? REST_FILES : 0), files: (i) => (i === Y2025 && files > 0.004 ? drawerFiles(8, lit, files) : undefined)}),
    pane: planPane(L, 0.34, lines, nodes), paths: [],
  };
}

/** Beside 2025's drawer, on the model: what the drawer holds. */
const drawerWord = (key: string, at: V3, text: string, opacity: number, dy = 0): TextView =>
  ({key, at, dy, style: 'count', align: 'left', text, tint: '#d7e3ea', opacity});
const BESIDE: V3 = [3.08, 0.4, -1.95];

export function guessesState(t: number, S: Spark03Times): ModelState {
  const T = S.guesses, spark = guessesSpark(t, T);
  // the question and its two lines go first; then the notebook steps away, before the camera brings the model under it
  const lines = 1 - ease(T.natural, T.natural + 0.45, t), level = 1 - ease(T.natural + 0.35, T.natural + 1.05, t);
  const drawerWords = 1 - ease(T.eightPieces - 0.95, T.eightPieces - 0.6, t);
  const tallGone = 1 - ease(T.madeFour - 0.05, T.madeFour + 0.55, t);
  const texts: TextView[] = [
    notebookText(fourCells(S.four.end, S.four), level),
    ...yearLabels(L, YEAR0, {pull: (i) => spark.archive[i].pull, opacity: (i) => 1 - 0.6 * spark.archive[i].dim}),
    ...planLabels({ex: 1, opacity: 1 - (1 - PLAN_DIM) * ease(T.natural + 0.1, T.natural + 1.1, t)}), driverTag(1), ...executorTags(1),
    whoText(lines), agendaText(0, lines), agendaText(1, lines),
    drawerWord('eightFiles', BESIDE, '8 files', ease(T.eightFiles - 0.1, T.eightFiles + 0.35, t) * drawerWords, -22),
    drawerWord('fourEach', BESIDE, 'about 4 MB each', ease(T.fourMB - 0.15, T.fourMB + 0.3, t) * drawerWords, 22),
    paneWord('tallMB', TALL_U + TALL_W / 2 + 0.07, V_FOOT + CEIL * S_CEIL, '128 MB', ease(T.megabytes - 0.1, T.megabytes + 0.35, t) * tallGone, {align: 'left'}),
    paneWord('yearMB', TALL_U + TALL_W / 2 + 0.07, V_FOOT + (YEAR_MB * S_CEIL) / 2, 'about 30 MB', ease(T.thirty - 0.1, T.thirty + 0.35, t) * tallGone, {align: 'left'}),
  ];
  return sparkModel(spark, texts.filter((x) => x.opacity > 0.004 || x.key === 'notebook'));
}
