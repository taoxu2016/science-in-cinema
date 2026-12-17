import {boomCamera, cueTime, ease, type CamPose, type Word} from '../../story/kit';
import type {ModelState, TextView, V3} from '../../story/model';
import {PART, archive, machines, planPane, type PartView, type SparkState} from '../../story/spark/model';
import {L, MAP_AT, WIDE_VIEW, driverEndCells, driverTag, executorTags, notebookText, planLabels, sparkModel, viewAt, yearTexts} from './stage';
import {ADD_SLOT, slot, task} from './stages';
import {countJobsTable, countJobsWords, type CountJobsLight} from './countjobs';
import {proofUiText} from './proof';
import type {Spark02Times} from './times';

// Scene 8, Rule: the rule, in six lines where the notebook stood, each tinted by what it names and lighting its part of the
// model. It starts on Proof's last picture: the UI open beside the notebook, and behind it (made ready while the UI hid it) the
// count as Jobs left it: the plan cut at the exchange, the two stages, the two jobs.
//   "So what actually happens when Spark executes your code?"    the UI closes and the model comes back; the notebook steps away
//   "The driver plans, and cuts the plan into stages at every shuffle."   lines 1 and 2: the plan, then the cut, the stages and
//                                                                 the exchange
//   "Each stage is a set of tasks, one for each partition, and the executors run them, one at a time on each core."
//                                                                 lines 3 and 4: the frames; a task in each, one for each piece;
//                                                                 they run, one on each core
//   "And jobs are how the driver sends the stages out, so one action can be more than one job."   lines 5 and 6: the brackets

export type RuleTimes = Record<'start' | 'so' | 'plans' | 'cuts' | 'shuffle' | 'eachStage' | 'tasks' | 'partition' | 'executors' | 'oneAtATime'
  | 'jobs' | 'sends' | 'oneAction' | 'moreThan' | 'end', number>;
export function ruleTimes(words: Word[], start: number, end: number): RuleTimes {
  const c = (phrase: string, which = 0) => cueTime(words, phrase, start, which);
  return {
    start, so: c('So what actually happens'), plans: c('The driver plans', 2), cuts: c('and cuts the plan into stages', 1), shuffle: c('at every shuffle', 2),
    eachStage: c('Each stage is a set of tasks', 1), tasks: c('a set of tasks', 3), partition: c('one for each partition', 3),
    executors: c('and the executors run them', 2), oneAtATime: c('one at a time on each core'), jobs: c('And jobs are how the driver', 1),
    sends: c('sends the stages out'), oneAction: c('so one action can be more than one job', 1), moreThan: c('more than one job', 3), end,
  };
}

const span = (t: number, a: number, b: number, len = 0.35) => ease(a, a + len, t) * (1 - ease(b, b + len, t));
const flash = (t: number, a: number, up = 0.12, hold = 0.45, down = 0.6) => ease(a, a + up, t) * (1 - ease(a + up + hold, a + up + hold + down, t));

// ---- the rule's lines, where the notebook stood, and the tint of what each names
export const RULE = [
  {text: 'The driver plans,', tint: '#e9e2ff'},
  {text: 'and cuts the plan into stages at every shuffle.', tint: '#ffe0b8'},
  {text: 'Each stage is a set of tasks, one for each partition,', tint: '#c9f3ff'},
  {text: 'and the executors run them, one at a time on each core.', tint: '#c9f3ff'},
  {text: 'And jobs are how the driver sends the stages out,', tint: '#d7e3ea'},
  {text: 'so one action can be more than one job.', tint: '#d7e3ea'},
];
export const ruleLine = (k: number, opacity: number): TextView =>
  ({key: `rule${k}`, at: [0, 0, 0], screen: [112, 330 + 48 * k], style: 'line', align: 'left', text: RULE[k].text, tint: RULE[k].tint, opacity});

// ---- the camera: the whole model (behind the UI at first), held
export const ruleCamera = (t: number, S: Spark02Times): CamPose => boomCamera([{t: S.rule.start, ...WIDE_VIEW}, viewAt(S.rule.start, S.rule.end, WIDE_VIEW)], t);

export function ruleState(t: number, S: Spark02Times): ModelState {
  const T = S.rule;
  const close = ease(T.so + 0.35, T.so + 1.0, t);                 // the UI closes, and the model comes back
  const away = ease(T.so + 1.0, T.so + 1.6, t);                   // then the notebook steps away for the rule
  const on = [T.plans, T.cuts, T.eachStage, T.executors, T.jobs, T.oneAction].map((a) => ease(a - 0.1, a + 0.45, t));
  const light: CountJobsLight = {
    plan: Math.max(span(t, T.plans - 0.1, T.cuts - 0.2, 0.3), 0.5 * span(t, T.sends - 0.1, T.sends + 0.9, 0.3)),
    cut: flash(t, T.cuts + 0.3, 0.15, 0.7, 0.6), exchange: flash(t, T.shuffle - 0.1, 0.12, 0.6, 0.6),
    frames: Math.max(span(t, T.eachStage - 0.1, T.partition + 0.6, 0.3), 0.5 * span(t, T.sends - 0.1, T.sends + 0.9, 0.3)),
    jobs: Math.max(flash(t, T.jobs - 0.1, 0.15, 0.7, 0.6), flash(t, T.moreThan - 0.1, 0.15, 0.7, 0.6)),
  };
  const table = countJobsTable(light), ui = proofUiText(S.proof.end, S);
  // a task in each frame as "a set of tasks" is said (planned: dashed violet); the four flash, "one for each partition"; they
  // run, one on each core, as "the executors run them"
  const parts: PartView[] = [], work = [[0, 0], [0, 0]];
  const planned = ease(T.tasks - 0.1, T.tasks + 0.4, t) * (1 - ease(T.jobs - 0.3, T.jobs + 0.3, t));
  const each = flash(t, T.partition - 0.1, 0.12, 0.5, 0.6), ran = span(t, T.executors - 0.05, T.oneAtATime + 1.2, 0.3);
  if (planned > 0.004) {
    [0, 1, 2, 3].forEach((k) => {
      parts.push(task(`ruleTask${k}`, slot(MAP_AT[k]), ran > 0.004 ? {...PART.working, fill: 0.85 * ran, glow: ran, plan: planned * (1 - ran)} : {...PART.planned, plan: planned * (0.7 + 0.3 * each)}));
      work[MAP_AT[k][0]][MAP_AT[k][1]] = Math.max(0.8 * ran, 0.5 * each);
    });
    parts.push(task('ruleAdd', ADD_SLOT, {...PART.planned, plan: planned * 0.75}));
  }
  const spark: SparkState = {machines: machines(L, {work: (m, c) => work[m][c]}), parts, archive: archive(L), pane: planPane(L, 0.34 + 0.18 * light.plan, table.lines, table.nodes),
    paths: table.paths, ...(close < 0.999 ? {dim: 0.86 * (1 - close)} : {})};
  const awayK = 1 - 0.86 * (1 - close);
  const texts: TextView[] = [
    notebookText(driverEndCells(), 1 - away),
    ...yearTexts().map((x) => ({...x, opacity: awayK})),
    ...planLabels({ex: 1, opacity: awayK}),
    {...driverTag(awayK), ...(light.plan > 0.3 ? {tint: '#ffffff'} : {})},
    ...executorTags(awayK).map((x) => (ran > 0.3 ? {...x, tint: '#ffffff'} : x)),
    ...countJobsWords(awayK, {cut: light.cut, jobs: light.jobs}),
    ...RULE.map((_, k) => ruleLine(k, on[k] * away)),
    {...ui, opacity: ui.opacity * (1 - close)},
  ];
  return sparkModel(spark, texts.filter((x) => x.opacity > 0.004 || x.key === 'notebook'));
}
