import {boomCamera} from '../../story/kit';
import {AMBER, CYAN, type V3} from '../../story/model';
import type {Headline, Shot} from '../../story/film';
import {lineState} from './line';
import {wallState} from './wall';
import type {FasterTimes} from './times';

// Thumbnails for the film, drawn by the film's own model so they look like it.
//   drawer: one very long drawer pulled out of the wall, one step of its list gone wrong
//   lines:  the simple line with five cards in work, and behind it the old line waiting on a long list

const still = (target: V3, az: number, el: number, dist: number, fov = 24) => boomCamera([{t: 0, target, az, el, dist}], 0, fov, 0);

const SCRIM = 'linear-gradient(100deg, rgba(2,4,8,0.92) 0%, rgba(2,4,8,0.74) 34%, rgba(2,4,8,0) 62%)';
/** The headline over each thumbnail. The first one is used for a pick that has none. */
export const HEADS: Record<string, Headline> = {
  drawer: {left: 86, top: 96, scrim: SCRIM,
    lines: [{text: '3 TURING', size: 196}, {text: 'AWARDS', size: 196}, {text: 'FOR ONE ARGUMENT', size: 104, color: AMBER, gap: 26}]},
  lines: {left: 86, top: 96, scrim: SCRIM,
    lines: [{text: 'HOW CAN', size: 176}, {text: 'MORE BE', size: 176}, {text: 'FASTER?', size: 176, color: CYAN}]},
};

export function thumbAt(pick: string, T: FasterTimes): Shot {
  if (pick === 'lines') {
    const state = lineState(T.line.special + 0.35, T);
    return {state: {...state, texts: [], stands: [], panes: []}, pose: still([-0.1, 0.6, -0.3], -24, 27, 13.5)};
  }
  const state = wallState(T.wall.mistakes + 0.7, T);
  return {state: {...state, texts: [], stands: []}, pose: still([1.5, 2.3, 1.3], -24, 27, 11.5)};
}
