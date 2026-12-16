import type {Film, Scene} from '../../story/film';
import {sparkTimes, type SparkTimes} from './times';

// Episode 0 of the Spark series, "Where does the time go?". One model on the dark table: ten drawers of an archive,
// five machines of four cores, and the plan drawn on a glass pane above them before anything below moves.
// Design: project docs "Episode 0 Spark treatment - Where does the time go" and "Spark kit brief (for the design session)".
// Script: episodes/spark/script.txt (draft 2, not yet locked). Timings: public/spark/words.json, ESTIMATED from the
// script (make_narration.py, no audio) until the recording replaces them with scripts/time_recording.py.
// No photographs in this series: people are names in type, their work drawn title pages.
//
// No scene is built yet. Add a scene: a file like src/films/method/split.ts (its own cues, a camera, a state function
// that calls the scene before it), then one line in SCENES using the scene's span from times.ts, e.g.
//   {id: 'Plan', from: (T) => T.spans.plan.start, to: (T) => T.spans.plan.end, at: (t, T) => ({state: planState(t, T), pose: planCamera(t, T)})},
export type {SparkTimes};

export const SCENES: Scene<SparkTimes>[] = [];

export const SPARK: Film<SparkTimes> = {
  id: 'spark',
  title: 'Where does the time go?',
  media: 'spark',
  script: 'episodes/spark/script.txt',
  times: sparkTimes,
  scenes: SCENES,
};
