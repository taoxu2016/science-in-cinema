import {boomCamera, type CamPose} from './kit';
import {AMBER, SURFACE_Y, type ModelState, type V3} from './model';
import {storyAt} from './story';
import type {StoryTimes} from './times';

// Thumbnails for the film, drawn by the film's own model so they look like it.
//   tap:   the card on its reader, on glass; underneath, Bachman's rooms with a route alight
//   rooms: the light walking the rooms, close

export type Thumb = {state: ModelState; pose: CamPose};
const still = (target: V3, az: number, el: number, dist: number, fov = 24) => boomCamera([{t: 0, target, az, el, dist}], 0, fov, 0);

export function thumbAt(pick: string, T: StoryTimes): Thumb {
  const R = T.rooms;
  if (pick === 'rooms') {
    const {state} = storyAt('Rooms', R.part + 1.2, T);
    return {state: {...state, texts: [], dark: 0}, pose: still([-3.5, 0.2, 0.9], -22, 37, 8.6)};
  }
  // every route drawn, the rooms not yet rearranged
  const {state} = storyAt('Rooms', R.rearr - 0.3, T);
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
