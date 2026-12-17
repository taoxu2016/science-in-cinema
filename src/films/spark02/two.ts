import {boomCamera, cueTime, ease, type CamPose, type Word} from '../../story/kit';
import type {ModelState, NotebookCell, SparkUiView, TextView} from '../../story/model';
import type {SparkState} from '../../story/spark/model';
import {EP1_CELLS, EP1_END, EP1_JOBS, WIDE_VIEW, WORDS_Y, countPlan, notebookText, oneTableSpark, planLabels, questionText, sparkModel,
  viewAt, yearTexts} from './stage';
import type {Spark02Times} from './times';

// Scene 1, Two: the hook. It starts on Episode 1's last picture (stage.ts: EP1_END): the Jobs tab beside the notebook, the
// model dim behind it, "Why?" under the notebook.
//   "Episode 1 ended here, on the Jobs tab of the Spark UI, with a puzzle."   the Jobs tab lights
//   "Our notebook ran one count, and it shows up as two jobs."    "Why?" goes; the count's cell comes back into the notebook
//                                                                 (Episode 1's scene Fix took it out); jobs 1 and 2 light
//   (the pause)                                                   the table drops its Description and gains the two columns
//                                                                 Episode 1 left out: Stages and Tasks, Succeeded/Total
//   "The first job ran four tasks."                               job 1's "4/4" lights
//   "The second ran one task, and lists four more as skipped."    job 2's "1/1", then its "(4 skipped)"
//   "One action, two jobs. Did Spark count twice?"                the count's cell; both jobs; the question under the notebook
//   "To answer that, we need five words the Spark UI is written in: driver, executor, job, stage and task."
//                                                                 the five words in a row under the question, each as it is
//                                                                 said; the table's headings Job Id, Stages and Tasks light with
//                                                                 their words. (Behind the UI the table is made ready for this
//                                                                 episode: the count's plan on the pane; the write's plan and
//                                                                 its files are put away.)
//   "And we will see what changes when your own Python joins in."   the UI closes and the model comes back; the words go
// Every word and figure in the UI is Episode 1's run (public/spark01/ui.json): the job page's columns as the UI prints them.
// It ends on oneTableSpark() and twoEndTexts() (stage.ts), where Twice starts.

export type TwoTimes = Record<'start' | 'jobsTab' | 'our' | 'ranCount' | 'twoJobs' | 'fourTasks' | 'oneTask' | 'skipped'
  | 'oneAction' | 'twoJobs2' | 'did' | 'answer' | 'driver' | 'executor' | 'job' | 'stage' | 'task' | 'see' | 'end', number>;
export function twoTimes(words: Word[], start: number, end: number): TwoTimes {
  const c = (phrase: string, which = 0) => cueTime(words, phrase, start, which);
  return {
    start, jobsTab: c('on the Jobs tab', 2), our: c('Our notebook ran one count'), ranCount: c('Our notebook ran one count', 2),
    twoJobs: c('it shows up as two jobs', 4), fourTasks: c('The first job ran four tasks', 4), oneTask: c('The second ran one task', 3),
    skipped: c('and lists four more as skipped', 2), oneAction: c('One action two jobs'), twoJobs2: c('One action two jobs', 2),
    did: c('Did Spark count twice'), answer: c('To answer that'), driver: c('driver executor job'), executor: c('driver executor job', 1),
    job: c('driver executor job', 2), stage: c('job stage and task', 1), task: c('stage and task', 2), see: c('And we will see what changes', 3), end,
  };
}

const span = (t: number, a: number, b: number, len = 0.35) => ease(a, a + len, t) * (1 - ease(b, b + len, t));
const flash = (t: number, a: number, up = 0.12, hold = 0.4, down = 0.6) => ease(a, a + up, t) * (1 - ease(a + up + hold, a + up + hold + down, t));
const hex = (a: string, b: string, k: number) => '#' + [1, 3, 5].map((i) => {
  const x = parseInt(a.slice(i, i + 2), 16), y = parseInt(b.slice(i, i + 2), 16);
  return Math.round(x + (y - x) * Math.max(0, Math.min(1, k))).toString(16).padStart(2, '0');
}).join('');

// ---- the camera holds Episode 1's last view, the whole model (behind the UI until the end)
export const twoCamera = (t: number, S: Spark02Times): CamPose =>
  boomCamera([{t: S.two.start, ...WIDE_VIEW}, viewAt(S.two.start, S.two.end, WIDE_VIEW)], t);

// ---- the UI: Episode 1's Jobs tab, then with the two columns it left out
const COLS = ['Job Id', 'Description', 'Duration', 'Stages: Succeeded/Total', 'Tasks (for all stages): Succeeded/Total'];
const WIDTHS = [90, 840, 110, 330, 500];
/** A Succeeded/Total cell as the UI prints it for a job that succeeded: how many, of how many, and how many were skipped. */
const progress = (n: number, skipped: number) => `${n}/${n}${skipped ? ` (${skipped} skipped)` : ''}`;
const COUNT_JOBS = [1, 2];                                        // the count's two jobs in Episode 1's run (its SQL entry: Succeeded Jobs 1, 2)
function twoUi(t: number, T: TwoTimes): SparkUiView {
  const ui = EP1_END.texts.find((x) => x.key === 'jobsui')!.ui!;
  const out = ease(T.twoJobs + 0.75, T.twoJobs + 1.35, t), come = ease(T.twoJobs + 1.05, T.twoJobs + 1.75, t);
  const cells = (on: number) => span(t, on - 0.1, T.oneAction - 0.35, 0.3);
  const rowLit = Math.max(1 - 0.7 * span(t, T.fourTasks - 0.45, T.oneAction - 0.35, 0.3), flash(t, T.twoJobs - 0.1), flash(t, T.twoJobs2 - 0.1));
  const head = (cue: number) => flash(t, cue - 0.08, 0.12, 0.6, 0.7);
  return {
    ...ui, tabLit: flash(t, T.jobsTab - 0.15, 0.15, 0.7, 0.6),
    list: {
      ...ui.list!, cols: COLS, widths: WIDTHS, colShow: [1, 1 - out, 1, come, come], headLit: [head(T.job), 0, 0, head(T.stage), head(T.task)],
      rows: EP1_JOBS.map((j) => ({
        cells: [String(j.id), j.description, j.duration, progress(j.stages, j.stagesSkipped), progress(j.tasks, j.tasksSkipped)], link: [1], tint: '#7fe3ff',
        lit: COUNT_JOBS.includes(j.id) ? rowLit : 0,
        marks: j.id === 1 ? [{col: 4, text: '4/4', tint: '#7fe3ff', on: cells(T.fourTasks)}]
          : j.id === 2 ? [{col: 4, text: '1/1', tint: '#7fe3ff', on: cells(T.oneTask)}, {col: 4, text: '(4 skipped)', tint: '#ffffff', on: cells(T.skipped)}] : [],
      })),
    },
  };
}

// ---- the notebook: the count's cell comes back (as Episode 1's Fix took it out, in reverse), and lights when named
function twoCells(t: number, T: TwoTimes): NotebookCell[] {
  const back = ease(T.ranCount - 0.05, T.ranCount + 0.75, t);
  const focus = Math.max(span(t, T.ranCount, T.twoJobs + 0.7), flash(t, T.oneAction - 0.1, 0.12, 0.45, 0.6));
  return EP1_CELLS.map((c, k): NotebookCell => {
    if (k !== 3) return c;
    const {grow: _, ...rest} = c;
    return {...rest, show: back, focus, ...(back < 0.999 ? {grow: back} : {})};
  });
}

// ---- the five words, in a row under the question, each as it is said
const FIVE = [['driver', 112], ['executor', 240], ['job', 398], ['stage', 478], ['task', 590]] as const;

export function twoState(t: number, S: Spark02Times): ModelState {
  const T = S.two, E = EP1_END.spark![0];
  // behind the UI (while it hides the model), the table is made ready for this episode: the write's plan and its four files go,
  // and the count's plan (read, count, add) takes the pane; then the UI closes, and the model comes back
  const swap = ease(T.answer + 0.3, T.answer + 1.3, t), close = ease(T.see - 0.05, T.see + 0.75, t);
  const away = 1 - 0.86 * (1 - close);
  const plan = countPlan(), end = oneTableSpark();
  const spark: SparkState = swap >= 0.999 ? {...end, ...(close < 0.999 ? {dim: 0.86 * (1 - close)} : {})} : {
    ...E, dim: 0.86 * (1 - close),
    pane: {...E.pane!, lines: [...E.pane!.lines.map((l) => ({...l, opacity: (l.opacity ?? 1) * (1 - swap)})), ...plan.lines.map((l) => ({...l, opacity: (l.opacity ?? 1) * swap}))],
      nodes: [...E.pane!.nodes.map((n) => ({...n, show: n.show * (1 - swap)})), ...plan.nodes.map((n) => ({...n, show: n.show * swap}))]},
    sheets: E.sheets!.map((s) => ({...s, show: s.show * (1 - swap)})),
  };
  const writeLabels = EP1_END.texts.filter((x) => x.key.startsWith('writeStepText')).map((x) => ({...x, opacity: 0.14 * (1 - swap)}));
  const words = 1 - ease(T.see - 0.05, T.see + 0.6, t);
  const texts: TextView[] = [
    notebookText(twoCells(t, T), 1),
    ...yearTexts().map((x) => ({...x, opacity: away})),
    ...writeLabels,
    ...planLabels({opacity: away * swap}),
    {key: 'jobsui', at: [0, 0, 0], screen: [818, 62], style: 'sparkui', text: '', ui: twoUi(t, T), opacity: 1 - close},
    {key: 'why', at: [0, 0, 0], screen: [112, 880], style: 'quote', align: 'left', text: 'Why?', opacity: 1 - ease(T.our - 0.3, T.our + 0.3, t)},
    questionText(ease(T.did - 0.05, T.did + 0.55, t)),
    ...FIVE.map(([word, x]): TextView => {
      const cue = T[word as 'driver' | 'executor' | 'job' | 'stage' | 'task'];
      return {key: `five_${word}`, at: [0, 0, 0], screen: [x, WORDS_Y], style: 'line', align: 'left', text: word,
        tint: hex('#d7e3ea', '#ffffff', flash(t, cue - 0.08, 0.12, 0.5, 0.8)), opacity: ease(cue - 0.08, cue + 0.35, t) * words};
    }),
  ];
  return sparkModel(spark, texts.filter((x) => x.opacity > 0.004 || x.key === 'notebook'));
}
