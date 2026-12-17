import type {Film, Scene} from '../../story/film';
import {driverCamera, driverState} from './driver';
import {stagesCamera, stagesState} from './stages';
import {twiceCamera, twiceState} from './twice';
import {twoCamera, twoState} from './two';
import {spark02Times, type Spark02Times} from './times';

// Spark series, Episode 2: "What actually happens when Spark executes your code?" (driver, executors, jobs, stages,
// tasks). Built with the Spark kit (src/story/spark) in Episode 1's look: the notebook pinned to the left, the model on
// the right. Design: project docs "Episode 2 Spark treatment - One count, two jobs" and "Episode 2 Spark visual design -
// the stages on the table". Script: episodes/spark02/script.txt (locked and recorded 17 December 2026). Timings:
// public/spark02/words.json. The run it shows: demos/spark/ep02_checks.py, saved in public/spark02/ui.json.
//
// Built so far: Two, Twice, Driver and Stages (0:00 to 3:14). Stages, the style test, was built first and starts on Driver's last
// picture, written into stage.ts as a contract; Driver arrives at it exactly. Two starts on Episode 1's last picture (EP1_END).
// Each scene's file has its cues, a camera and a state function; bench/meet.mjs spark02 checks every join.
export type {Spark02Times};

export const SCENES: Scene<Spark02Times>[] = [
  {id: 'Two', from: (T) => T.spans.two.start, to: (T) => T.spans.two.end, at: (t, T) => ({state: twoState(t, T), pose: twoCamera(t, T)})},
  {id: 'Twice', from: (T) => T.spans.twice.start, to: (T) => T.spans.twice.end, at: (t, T) => ({state: twiceState(t, T), pose: twiceCamera(t, T)})},
  {id: 'Driver', from: (T) => T.spans.driver.start, to: (T) => T.spans.driver.end, at: (t, T) => ({state: driverState(t, T), pose: driverCamera(t, T)})},
  {id: 'Stages', from: (T) => T.spans.stages.start, to: (T) => T.spans.stages.end, at: (t, T) => ({state: stagesState(t, T), pose: stagesCamera(t, T)})},
];

export const SPARK02: Film<Spark02Times> = {
  id: 'spark02',
  title: 'What actually happens when Spark executes your code?',
  media: 'spark02',
  script: 'episodes/spark02/script.txt',
  times: spark02Times,
  scenes: SCENES,
};
