import type {Film, Scene} from '../../story/film';
import type {Word} from '../../story/kit';
import {badDayCamera, badDayState, badDayTimes} from './badday';
import {closeCamera, closeState, closeTimes} from './close';
import {countCamera, countState, countTimes} from './count';
import {openingCamera, openingState, openingTimes} from './opening';
import {raceCamera, raceState, raceTimes} from './race';
import {sixpenceCamera, sixpenceState, sixpenceTimes} from './sixpence';
import {splitCamera, splitState, splitTimes} from './split';
import {HEADS, thumbAt} from './thumbs';
import {towerCamera, towerState, towerTimes} from './tower';
import type {MethodTimes} from './times';
import {triangleCamera, triangleState, triangleTimes} from './triangle';

// Episode 3, "The Better Method": which helps more, a faster machine or a better method? One row of cards on the
// dark table, and the work each method does laid out as tiles: the triangle, the strip, the tower. Each scene owns
// a stretch of the narration and starts exactly where the one before it stops. Add a scene: a file like
// triangle.ts, then one line in SCENES.
// All nine scenes are built. Triangle was the style test; Opening was built last, because it has to end on Triangle's first picture.
export type {MethodTimes};
export const methodTimes = (words: Word[], _duration: number): MethodTimes => ({opening: openingTimes(words, triangleTimes(words).start), triangle: triangleTimes(words), split: splitTimes(words), sixpence: sixpenceTimes(words), badday: badDayTimes(words), count: countTimes(words), race: raceTimes(words), tower: towerTimes(words), close: closeTimes(words)});

export const SCENES: Scene<MethodTimes>[] = [
  {id: 'Opening', from: (T) => T.opening.start, to: (T) => T.opening.end, at: (t, T) => ({state: openingState(t, T), pose: openingCamera(t, T)})},
  {id: 'Triangle', from: (T) => T.triangle.start, to: (T) => T.triangle.end, at: (t, T) => ({state: triangleState(t, T), pose: triangleCamera(t, T)})},
  {id: 'Split', from: (T) => T.split.start, to: (T) => T.split.end, at: (t, T) => ({state: splitState(t, T), pose: splitCamera(t, T)})},
  {id: 'Sixpence', from: (T) => T.sixpence.start, to: (T) => T.sixpence.end, at: (t, T) => ({state: sixpenceState(t, T), pose: sixpenceCamera(t, T)})},
  {id: 'BadDay', from: (T) => T.badday.start, to: (T) => T.badday.end, at: (t, T) => ({state: badDayState(t, T), pose: badDayCamera(t, T)})},
  {id: 'Count', from: (T) => T.count.start, to: (T) => T.count.end, at: (t, T) => ({state: countState(t, T), pose: countCamera(t, T)})},
  {id: 'Race', from: (T) => T.race.start, to: (T) => T.race.end, at: (t, T) => ({state: raceState(t, T), pose: raceCamera(t, T)})},
  {id: 'Tower', from: (T) => T.tower.start, to: (T) => T.tower.end, at: (t, T) => ({state: towerState(t, T), pose: towerCamera(t, T)})},
  {id: 'Close', from: (T) => T.close.start, to: (T) => T.close.end, at: (t, T) => ({state: closeState(t, T), pose: closeCamera(t, T)})},
];

export const METHOD: Film<MethodTimes> = {
  id: 'method',
  title: 'The Better Method',
  media: 'method',
  script: 'episodes/method/script.txt',
  times: methodTimes,
  scenes: SCENES,
  thumbs: {at: thumbAt, heads: HEADS},
};
