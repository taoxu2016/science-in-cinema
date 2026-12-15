import {boomCamera} from '../../story/kit';
import {AMBER, SURFACE_Y, type ModelState, type V3} from '../../story/model';
import type {Headline, Shot} from '../../story/film';
import {roomsState} from './rooms';
import type {StoryTimes} from './times';

// Thumbnails for the film, drawn by the film's own model so they look like it.
//   tap:   the card on its reader, on glass; underneath, Bachman's rooms with a route alight
//   rooms: the light walking the rooms, close

const still = (target: V3, az: number, el: number, dist: number, fov = 24) => boomCamera([{t: 0, target, az, el, dist}], 0, fov, 0);

const SCRIM = 'linear-gradient(100deg, rgba(2,4,8,0.9) 0%, rgba(2,4,8,0.72) 34%, rgba(2,4,8,0) 62%)';
/** The headline over each thumbnail. The first one is used for a pick that has none. */
export const HEADS: Record<string, Headline> = {
  tap: {left: 86, top: 96, scrim: SCRIM,
    lines: [{text: '4 TURING', size: 196}, {text: 'AWARDS', size: 196}, {text: 'FOR ONE TAP', size: 118, color: '#ffb45e', gap: 26}]},
  rooms: {left: 86, top: 96, scrim: SCRIM,
    lines: [{text: 'HOW DID IT', size: 150}, {text: 'KNOW WHERE', size: 150}, {text: 'TO LOOK?', size: 150, color: '#ffb45e'}]},
};

export function thumbAt(pick: string, T: StoryTimes): Shot {
  const R = T.rooms;
  if (pick === 'rooms') {
    const state = roomsState(R.part + 1.2, R);
    return {state: {...state, texts: [], dark: 0}, pose: still([-3.5, 0.2, 0.9], -22, 37, 8.6)};
  }
  // every route drawn, the rooms not yet rearranged
  const state = roomsState(R.rearr - 0.3, R);
  const at: V3 = [2.7, SURFACE_Y, 2.5], ring: V3 = [at[0], SURFACE_Y + 0.012, at[2] + 0.22];
  return {
    state: {
      ...state, texts: [], stands: [], dark: 0,
      surface: {far: -180, opacity: 0.16},
      tokens: [
        {key: 'reader', shape: 'reader', at, yaw: -0.35, tint: '#dff6ff', show: 1},
        {key: 'card', shape: 'card', at: [at[0] + 0.03, SURFACE_Y + 0.66, at[2] + 0.3], yaw: -0.5, tint: AMBER, show: 1},
      ],
      pulses: [{key: 'a', at: ring, r: 1.5, show: 0.75, tint: '#dff6ff'}, {key: 'b', at: ring, r: 3.1, show: 0.35, tint: '#dff6ff'}],
    },
    pose: still([1.25, 0.62, 1.55], 15, 27, 8.6),
  };
}
