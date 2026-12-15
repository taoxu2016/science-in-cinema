import type {Film, Scene} from '../../story/film';
import type {Word} from '../../story/kit';
import {benchCamera, benchState, benchTimes} from './bench';
import {caseCamera, caseState, caseTimes} from './case';
import {closeCamera, closeState, closeTimes} from './close';
import {countCamera, countState, countTimes} from './count';
import {lineCamera, lineState, lineTimes} from './line';
import {openingCamera, openingState, openingTimes} from './opening';
import {testCamera, testState, testTimes} from './test';
import {HEADS, thumbAt} from './thumbs';
import type {FasterTimes} from './times';
import {wallCamera, wallState, wallTimes} from './wall';

// Episode 2, "How do you make a computer faster?". One workshop on the dark table, rebuilt three times:
// the wall of drawers, the count, the line. Each scene owns a stretch of the narration and starts exactly
// where the one before it stops. Add a scene: a file like bench.ts, then one line in SCENES.
export type {FasterTimes};
export const fasterTimes = (words: Word[], duration: number): FasterTimes => ({opening: openingTimes(words, benchTimes(words).start), bench: benchTimes(words), wall: wallTimes(words), count: countTimes(words), case: caseTimes(words), line: lineTimes(words), test: testTimes(words), close: closeTimes(words, duration)});

export const SCENES: Scene<FasterTimes>[] = [
  {id: 'Opening', from: () => 0, to: (T) => T.opening.end, at: (t, T) => ({state: openingState(t, T), pose: openingCamera(t, T)})},
  {id: 'Bench', from: (T) => T.bench.start, to: (T) => T.bench.end, at: (t, T) => ({state: benchState(t, T), pose: benchCamera(t, T)})},
  {id: 'Wall', from: (T) => T.wall.start, to: (T) => T.wall.end, at: (t, T) => ({state: wallState(t, T), pose: wallCamera(t, T)})},
  {id: 'Count', from: (T) => T.count.start, to: (T) => T.count.end, at: (t, T) => ({state: countState(t, T), pose: countCamera(t, T)})},
  {id: 'Case', from: (T) => T.case.start, to: (T) => T.case.end, at: (t, T) => ({state: caseState(t, T), pose: caseCamera(t, T)})},
  {id: 'Line', from: (T) => T.line.start, to: (T) => T.line.end, at: (t, T) => ({state: lineState(t, T), pose: lineCamera(t, T)})},
  {id: 'Test', from: (T) => T.test.start, to: (T) => T.test.end, at: (t, T) => ({state: testState(t, T), pose: testCamera(t, T)})},
  {id: 'Close', from: (T) => T.close.start, to: (T) => T.close.end, at: (t, T) => ({state: closeState(t, T), pose: closeCamera(t, T)})},
];

export const FASTER: Film<FasterTimes> = {
  id: 'faster',
  title: 'How do you make a computer faster?',
  media: 'faster',
  script: 'episodes/faster/script.txt',
  times: fasterTimes,
  scenes: SCENES,
  thumbs: {at: thumbAt, heads: HEADS},
};
