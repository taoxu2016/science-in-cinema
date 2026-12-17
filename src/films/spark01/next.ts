import {boomCamera, cueTime, ease, type CamPose, type Word} from '../../story/kit';
import type {ModelState, SparkUiView, TextView} from '../../story/model';
import {SESSION, UI_TABS, sparkModel} from './stage';
import {WIDE_VIEW} from './cells';
import {PANEL, PANEL_H, PANEL_W} from './proof';
import {ruleCamera, ruleState} from './rule';
import type {Spark01Times} from './times';

// Scene 8, Next: one count, two jobs; the hand-off to episode 02. It starts on Rule's last picture.
//   "One more thing in the UI."                               the rule's lines go; the model dims; the UI opens beside the
//                                                             notebook, as in Proof
//   "In its Jobs tab,"                                        the Jobs tab lights: Spark Jobs, Completed Jobs (4), the run's
//                                                             four jobs, newest first, as the UI lists them
//   "our one count shows up as two jobs."                     jobs 1 and 2 light: the count's (its SQL entry in Proof:
//                                                             Succeeded Jobs 1, 2)
//   "Why does one action become two jobs?"                    "Why?" under the notebook, where Cells put it
//   "And who, inside Spark, does the work? That is the next episode."   (the picture holds)
// Every word and figure in the UI is the run's own (public/spark01/ui.json, section 6 of the demo). Left out on purpose:
// the Submitted, Stages and Tasks columns, and the page's summary lines.

export type NextTimes = Record<'start' | 'ui' | 'jobs' | 'count' | 'two' | 'why' | 'who' | 'episode' | 'end', number>;
export function nextTimes(words: Word[], start: number, end: number): NextTimes {
  const c = (phrase: string, which = 0) => cueTime(words, phrase, start, which);
  return {
    start, ui: c('One more thing in the UI', 5), jobs: c('In its Jobs tab', 2), count: c('our one count shows up', 2), two: c('as two jobs', 1),
    why: c('Why does one action become'), who: c('And who inside Spark'), episode: c('That is the next episode'), end,
  };
}

const span = (t: number, a: number, b: number, len = 0.35) => ease(a, a + len, t) * (1 - ease(b, b + len, t));

// ---- the camera holds on the whole model (behind the UI)
export const nextCamera = (t: number, S: Spark01Times): CamPose =>
  boomCamera([{t: S.next.start, ...ruleCamera(S.rule.end, S).key}, {t: S.next.end, ...WIDE_VIEW, az: WIDE_VIEW.az - 0.22 * (S.next.end - S.next.start)}], t);

/** The Jobs tab as the UI shows it for the run: its four jobs, newest first. */
const JOBS = [...SESSION.jobs].sort((a, b) => b.id - a.id);
function nextUi(t: number, T: NextTimes): SparkUiView {
  const count = span(t, T.two - 0.25, T.end + 5);                // jobs 1 and 2: the count's (Proof showed its entry: Succeeded Jobs 1, 2)
  return {
    tabs: UI_TABS, tab: 'Jobs', tabOn: ease(T.jobs - 0.35, T.jobs + 0.1, t), tabLit: span(t, T.jobs - 0.4, T.jobs + 1.0),
    width: PANEL_W, height: PANEL_H,
    list: {show: ease(T.jobs - 0.2, T.jobs + 0.55, t), title: 'Spark Jobs', heading: `Completed Jobs (${JOBS.length})`, cols: ['Job Id', 'Description', 'Duration'],
      widths: [90, 840, 100],
      rows: JOBS.map((j) => ({cells: [String(j.id), j.description, j.duration], link: [1], tint: '#7fe3ff',
        lit: j.id === 1 || j.id === 2 ? count : 0}))},
  };
}

export function nextState(t: number, S: Spark01Times): ModelState {
  const T = S.next, R = ruleState(S.rule.end, S), open = ease(T.ui - 0.6, T.ui + 0.3, t);
  const away = 1 - 0.86 * ease(T.start + 0.2, T.ui + 0.5, t);
  const spark = {...R.spark![0], dim: 0.86 * ease(T.start + 0.2, T.ui + 0.5, t)};
  const texts: TextView[] = R.texts.map((x): TextView => {
    if (x.key.startsWith('rule')) return {...x, opacity: x.opacity * (1 - ease(T.start + 0.05, T.start + 0.6, t))};
    if (x.key === 'notebook') return x;
    return {...x, opacity: x.opacity * away};                      // the model's words dim with it
  });
  texts.push(
    {key: 'jobsui', at: [0, 0, 0], screen: PANEL, style: 'sparkui', text: '', ui: nextUi(t, T), opacity: open},
    {key: 'why', at: [0, 0, 0], screen: [112, 880], style: 'quote', align: 'left', text: 'Why?', opacity: ease(T.why - 0.05, T.why + 0.6, t)},
  );
  return sparkModel(spark, texts.filter((x) => x.opacity > 0.004 || x.key === 'notebook'));
}
