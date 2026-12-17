import {boomCamera, cueTime, ease, type CamPose, type Word} from '../../story/kit';
import type {ModelState, NotebookCell, TextView} from '../../story/model';
import {PART, archive, between, machines, planPane, yearLabels, type PartView, type SparkState} from '../../story/spark/model';
import {L, MAP_AT, NEAR_VIEW, WIDE_VIEW, YEAR0, Y2025, driverEndCells, driverTag, executorTags, notebookText, planLabels, sparkModel, viewAt} from './stage';
import {slot, task} from './stages';
import {countJobsTable, countJobsWords} from './countjobs';
import {RULE, ruleLine} from './rule';
import type {Spark02Times} from './times';

// Scene 9, Next: four tasks because four pieces; who chose four? It starts on Rule's last picture.
//   "The count's first stage ran four tasks,"                     the rule's lines go and the notebook comes back, the count's
//                                                                 cell lit; the first stage's frame, and a task in each of its
//                                                                 four slots, which runs
//   "because the year was read in four pieces."                   2025's drawer opens; on "four pieces" a piece lies in each slot
//   "Who chose four?"                                             under the notebook; the camera comes a little nearer
//   "And what happens with too few pieces, or far too many? That is the next episode."   the picture holds to the end

export type NextTimes = Record<'start' | 'four' | 'because' | 'pieces' | 'who' | 'episode' | 'end', number>;
export function nextTimes(words: Word[], start: number, end: number): NextTimes {
  const c = (phrase: string, which = 0) => cueTime(words, phrase, start, which);
  return {start, four: c("The count's first stage ran four tasks", 4), because: c('because the year was read'), pieces: c('read in four pieces', 2),
    who: c('Who chose four'), episode: c('That is the next episode'), end};
}

const span = (t: number, a: number, b: number, len = 0.35) => ease(a, a + len, t) * (1 - ease(b, b + len, t));
const flash = (t: number, a: number, up = 0.12, hold = 0.45, down = 0.6) => ease(a, a + up, t) * (1 - ease(a + up + hold, a + up + hold + down, t));

export const nextCamera = (t: number, S: Spark02Times): CamPose => {
  const T = S.next, v = (time: number, view: typeof WIDE_VIEW) => viewAt(T.start, time, view);
  return boomCamera([{t: T.start, ...WIDE_VIEW}, v(T.who - 0.2, WIDE_VIEW), v(T.who + 1.6, NEAR_VIEW), v(T.end, NEAR_VIEW)], t);
};

export function nextState(t: number, S: Spark02Times): ModelState {
  const T = S.next;
  const gone = ease(T.start + 0.05, T.start + 0.55, t), back = ease(T.start + 0.5, T.start + 1.1, t);   // the rule's lines go; then the notebook comes back
  const frames = span(t, T.start + 0.2, T.who + 0.4, 0.4);
  const table = countJobsTable({plan: 0, cut: 0, exchange: 0, frames, jobs: 0});
  // the first stage's four tasks: they come on "ran four tasks", and run; four pieces lie in the slots on "four pieces"
  const parts: PartView[] = [], work = [[0, 0], [0, 0]];
  const tasksOn = ease(T.four - 0.15, T.four + 0.35, t), run = span(t, T.four, T.four + 0.9, 0.2), pieces = ease(T.pieces - 0.1, T.pieces + 0.5, t);
  const pulse = flash(t, T.who - 0.05, 0.15, 0.6, 0.8);
  MAP_AT.forEach((mc, k) => {
    if (tasksOn < 0.004) return;
    const look = pieces > 0.004 ? {...PART.working, fill: pieces, glow: 0.35 + 0.65 * pulse, plan: 1 - pieces} : {...between(PART.planned, PART.working, run), fill: 0.6 * run, glow: run, plan: tasksOn * (1 - run * 0.5)};
    parts.push(task(`next${k}`, slot(mc), look));
    work[mc[0]][mc[1]] = Math.max(0.8 * run, 0.5 * pulse);
  });
  const open = span(t, T.because - 0.1, T.who - 0.3, 0.45);
  const spark: SparkState = {
    machines: machines(L, {work: (m, c) => work[m][c]}), parts,
    archive: archive(L, {pull: (i) => (i === Y2025 ? L.drawer.pull * open : 0), dim: (i) => (i === Y2025 ? 0 : 0.55 * open), rest: (i) => (i === Y2025 && open > 0.004 ? 1 : 0)}),
    pane: planPane(L, 0.34, table.lines, table.nodes), paths: table.paths,
  };
  const countCell = span(t, T.start + 0.3, T.end + 5, 0.5);
  const cells: NotebookCell[] = driverEndCells().map((c, k) => (k === 3 ? {...c, focus: countCell} : c));
  const texts: TextView[] = [
    notebookText(cells, back),
    ...yearLabels(L, YEAR0, {pull: (i) => spark.archive[i].pull, opacity: (i) => 1 - 0.6 * spark.archive[i].dim}),
    ...planLabels({ex: 1}), driverTag(1), ...executorTags(1), ...countJobsWords(1),
    ...RULE.map((_, k) => ruleLine(k, 1 - gone)),
    {key: 'who', at: [0, 0, 0], screen: [112, 948], style: 'quote', align: 'left', text: 'Who chose four?', opacity: ease(T.who - 0.05, T.who + 0.6, t)},
  ];
  return sparkModel(spark, texts.filter((x) => x.opacity > 0.004 || x.key === 'notebook'));
}
