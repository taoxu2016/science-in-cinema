import {boomCamera} from '../../story/kit';
import {AMBER, CYAN, type V3} from '../../story/model';
import type {Headline, Shot} from '../../story/film';
import {countState} from './count';
import {towerState} from './tower';
import type {MethodTimes} from './times';

// Thumbnails for the film, drawn by the film's own model so they look like it.
//   triangle: 64 cards, the obvious method's triangle of 2,016 tiles and the split's strip of 360 lying on it
//   tower:    the eight cards in two equal lines, and the tower of 256 tiles behind them

const still = (target: V3, az: number, el: number, dist: number, fov = 24) => boomCamera([{t: 0, target, az, el, dist}], 0, fov, 0);

const SCRIM = 'linear-gradient(100deg, rgba(2,4,8,0.92) 0%, rgba(2,4,8,0.74) 34%, rgba(2,4,8,0) 62%)';
/** The headline over each thumbnail. The first one is used for a pick that has none. */
export const HEADS: Record<string, Headline> = {
  triangle: {left: 86, top: 96, scrim: SCRIM,
    lines: [{text: '4 TURING', size: 196}, {text: 'AWARDS', size: 196}, {text: 'ONE OPEN QUESTION', size: 100, color: AMBER, gap: 26}]},
  tower: {left: 86, top: 96, scrim: SCRIM,
    lines: [{text: 'FASTER', size: 176}, {text: 'MACHINE OR', size: 176}, {text: 'BETTER METHOD?', size: 128, color: CYAN, gap: 12}]},
};

export function thumbAt(pick: string, T: MethodTimes): Shot {
  if (pick === 'tower') {
    const state = towerState(T.tower.tower + 0.8, T);
    return {state: {...state, texts: []}, pose: still([-8.6, 0, -8.2], 8, 46, 46)};
  }
  const state = countState(T.count.million - 0.4, T);
  return {state: {...state, texts: [], stands: []}, pose: still([-8, 0, 22], 24, 46, 122)};
}
