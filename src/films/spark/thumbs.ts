import {boomCamera} from '../../story/kit';
import {AMBER, CYAN, type V3} from '../../story/model';
import type {Headline, Shot} from '../../story/film';
import {catchState} from './catch';
import {planState} from './plan';
import type {SparkTimes} from './times';

// Thumbnails for Episode 0, drawn by the film's own model so they look like it. The headline sits on the left;
// the model is framed to the right of it.
//   plan:    the plan on the pane and twenty dashed partitions waiting below it: nothing has moved yet
//   shuffle: the plain way's shuffle on the plan, in red, over the twenty planned slots

const still = (target: V3, az: number, el: number, dist: number, fov = 24) => boomCamera([{t: 0, target, az, el, dist}], 0, fov, 0);
const SCRIM = 'linear-gradient(100deg, rgba(2,4,8,0.94) 0%, rgba(2,4,8,0.78) 34%, rgba(2,4,8,0) 60%)';
/** The headline over each thumbnail. The first one is used for a pick that has none. */
export const HEADS: Record<string, Headline> = {
  plan: {left: 86, top: 110, scrim: SCRIM,
    lines: [{text: 'WHERE', size: 190}, {text: 'DOES THE', size: 150}, {text: 'TIME GO?', size: 190, color: CYAN, gap: 10}]},
  shuffle: {left: 86, top: 110, scrim: SCRIM,
    lines: [{text: '20 CORES.', size: 176}, {text: 'NOT 20×', size: 176}, {text: 'FASTER.', size: 176, color: AMBER, gap: 10}]},
};

export function thumbAt(pick: string, T: SparkTimes): Shot {
  if (pick === 'shuffle') {
    const state = catchState(T.catch.goes + 1.0, T);
    return {state: {...state, texts: []}, pose: still([-4.0, 1.35, -1.4], 8, 22, 26.5)};
  }
  const state = planState(T.plan.end, T);
  return {state: {...state, texts: state.texts.filter((x) => x.key === 'question')}, pose: still([-4.0, 1.2, -1.2], 8, 24, 27.5)};
}
