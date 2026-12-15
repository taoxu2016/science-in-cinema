import type {Film, Scene} from '../../story/film';
import type {Word} from '../../story/kit';
import {sixpenceCamera, sixpenceState, sixpenceTimes} from './sixpence';
import {splitCamera, splitState, splitTimes} from './split';
import type {MethodTimes} from './times';
import {triangleCamera, triangleState, triangleTimes} from './triangle';

// Episode 3, "The Better Method": which helps more, a faster machine or a better method? One row of cards on the
// dark table, and the work each method does laid out as tiles: the triangle, the strip, the tower. Each scene owns
// a stretch of the narration and starts exactly where the one before it stops. Add a scene: a file like
// triangle.ts, then one line in SCENES.
// Built so far: scenes 2 to 4 (Triangle, the style test; Split; Sixpence).
export type {MethodTimes};
export const methodTimes = (words: Word[], _duration: number): MethodTimes => ({triangle: triangleTimes(words), split: splitTimes(words), sixpence: sixpenceTimes(words)});

export const SCENES: Scene<MethodTimes>[] = [
  {id: 'Triangle', from: (T) => T.triangle.start, to: (T) => T.triangle.end, at: (t, T) => ({state: triangleState(t, T), pose: triangleCamera(t, T)})},
  {id: 'Split', from: (T) => T.split.start, to: (T) => T.split.end, at: (t, T) => ({state: splitState(t, T), pose: splitCamera(t, T)})},
  {id: 'Sixpence', from: (T) => T.sixpence.start, to: (T) => T.sixpence.end, at: (t, T) => ({state: sixpenceState(t, T), pose: sixpenceCamera(t, T)})},
];

export const METHOD: Film<MethodTimes> = {
  id: 'method',
  title: 'The Better Method',
  media: 'method',
  script: 'episodes/method/script.txt',
  times: methodTimes,
  scenes: SCENES,
};
