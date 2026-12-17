import {boomCamera} from '../../story/kit';
import type {V3} from '../../story/model';
import {AMBER, MONEY, PYTHON} from '../../story/spark/model';
import type {Headline, Shot} from '../../story/film';
import {jobsState} from './jobs';
import {pythonState} from './python';
import type {Spark02Times} from './times';

// Thumbnails for Episode 2, drawn by the film's own model so they look like it. The headline sits on the left, where the
// notebook stands in the film; the model is framed to the right of it. The notebook is left out: its code would be too
// small to read at thumbnail size.
//   twojobs:  the count as two jobs (Jobs, on "Two jobs, one trip"): two brackets on the pane, the second's lower part
//             skipped, the first stage's frame green on the table
//   skipped:  the same moment, headed with the film's own words, "Skipped is good news"
//   udf:      the UDF's cost (Python): a Python worker beside each executor, batches crossing on the yellow pipes

const still = (target: V3, az: number, el: number, dist: number, fov = 24) => boomCamera([{t: 0, target, az, el, dist}], 0, fov, 0);
const SCRIM = 'linear-gradient(100deg, rgba(2,4,8,0.94) 0%, rgba(2,4,8,0.78) 34%, rgba(2,4,8,0) 60%)';
/** The headline over each thumbnail. The first one is used for a pick that has none. */
export const HEADS: Record<string, Headline> = {
  twojobs: {left: 86, top: 150, scrim: SCRIM,
    lines: [{text: 'ONE COUNT.', size: 128}, {text: 'TWO', size: 128}, {text: 'JOBS?', size: 128, color: AMBER, gap: 10}]},
  skipped: {left: 86, top: 150, scrim: SCRIM,
    lines: [{text: 'SKIPPED', size: 150}, {text: 'IS GOOD', size: 150}, {text: 'NEWS.', size: 150, color: MONEY, gap: 10}]},
  udf: {left: 86, top: 150, scrim: SCRIM,
    lines: [{text: 'ONE UDF.', size: 124}, {text: 'TWO-THIRDS', size: 124}, {text: 'LONGER.', size: 124, color: PYTHON, gap: 10}]},
};

/** The pane and both executors, right of the headline. */
const VIEW = () => still([-2.55, 1.15, -0.7], 8, 20, 16.4);
/** Closer and lower, for the UDF: the executors, their Python workers and pipes, and 2025's drawer, larger. */
const TABLE = () => still([-1.75, 0.85, 0.2], 8, 24, 13.2);
/** Only the words that carry the picture stay: the plan's steps and the jobs' words. Years and names would be clutter. */
const KEEP = /^(step_|wstep_|job\dWord$|skipped$)/;
const words = (texts: Shot['state']['texts'] = []) => texts.filter((x) => KEEP.test(x.key));

export function thumbAt(pick: string, T: Spark02Times): Shot {
  if (pick === 'udf') {
    const state = pythonState(T.python.note + 1.2, T);
    return {state: {...state, texts: words(state.texts)}, pose: TABLE()};
  }
  const state = jobsState(T.jobs.twoJobs + 0.45, T);
  return {state: {...state, texts: words(state.texts)}, pose: VIEW()};
}
