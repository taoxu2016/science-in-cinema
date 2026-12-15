import type {Film, Scene} from '../../story/film';
import type {Word} from '../../story/kit';
import {benchCamera, benchState, benchTimes} from './bench';
import type {FasterTimes} from './times';

// Episode 2, "How do you make a computer faster?". One workshop on the dark table, rebuilt three times:
// the wall of drawers, the count, the line. Each scene owns a stretch of the narration and starts exactly
// where the one before it stops. Add a scene: a file like bench.ts, then one line in SCENES.
export type {FasterTimes};
export const fasterTimes = (words: Word[], _duration: number): FasterTimes => ({bench: benchTimes(words)});

export const SCENES: Scene<FasterTimes>[] = [
  {id: 'Bench', from: (T) => T.bench.start, to: (T) => T.bench.end, at: (t, T) => ({state: benchState(t, T), pose: benchCamera(t, T)})},
];

export const FASTER: Film<FasterTimes> = {
  id: 'faster',
  title: 'How do you make a computer faster?',
  media: 'faster',
  script: 'episodes/faster/script.txt',
  times: fasterTimes,
  scenes: SCENES,
};
