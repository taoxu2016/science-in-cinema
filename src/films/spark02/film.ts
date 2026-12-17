import type {Film, Scene} from '../../story/film';
import {driverCamera, driverState} from './driver';
import {jobsCamera, jobsState} from './jobs';
import {pythonCamera, pythonState} from './python';
import {proofCamera, proofState} from './proof';
import {ruleCamera, ruleState} from './rule';
import {nextCamera, nextState} from './next';
import {stagesCamera, stagesState} from './stages';
import {twiceCamera, twiceState} from './twice';
import {twoCamera, twoState} from './two';
import {spark02Times, type Spark02Times} from './times';
import {HEADS, thumbAt} from './thumbs';

// Spark series, Episode 2: "What actually happens when Spark executes your code?" (driver, executors, jobs, stages,
// tasks). Built with the Spark kit (src/story/spark) in Episode 1's look: the notebook pinned to the left, the model on
// the right. Design: project docs "Episode 2 Spark treatment - One count, two jobs" and "Episode 2 Spark visual design -
// the stages on the table". Script: episodes/spark02/script.txt (locked and recorded 17 December 2026). Timings:
// public/spark02/words.json. The run it shows: demos/spark/ep02_checks.py, saved in public/spark02/ui.json.
//
// Nine scenes, 0:00 to 6:23: Two, Twice, Driver, Stages, Jobs, Python, Proof, Rule, Next. Stages, the style test, was built
// first and starts on Driver's last picture, written into stage.ts as a contract; Driver arrives at it exactly. Two starts
// on Episode 1's last picture (EP1_END). Proof's pages show only what the saved run's UI shows (ui.json, its job 26 DAG
// from the event log by demos/spark/ep02_dag.py). Each scene's file has its cues, a camera and a state function;
// bench/meet.mjs spark02 checks every join. Thumbnails: thumbs.ts (node bench/thumbs.mjs spark02).
export type {Spark02Times};

export const SCENES: Scene<Spark02Times>[] = [
  {id: 'Two', from: (T) => T.spans.two.start, to: (T) => T.spans.two.end, at: (t, T) => ({state: twoState(t, T), pose: twoCamera(t, T)})},
  {id: 'Twice', from: (T) => T.spans.twice.start, to: (T) => T.spans.twice.end, at: (t, T) => ({state: twiceState(t, T), pose: twiceCamera(t, T)})},
  {id: 'Driver', from: (T) => T.spans.driver.start, to: (T) => T.spans.driver.end, at: (t, T) => ({state: driverState(t, T), pose: driverCamera(t, T)})},
  {id: 'Stages', from: (T) => T.spans.stages.start, to: (T) => T.spans.stages.end, at: (t, T) => ({state: stagesState(t, T), pose: stagesCamera(t, T)})},
  {id: 'Jobs', from: (T) => T.spans.jobs.start, to: (T) => T.spans.jobs.end, at: (t, T) => ({state: jobsState(t, T), pose: jobsCamera(t, T)})},
  {id: 'Python', from: (T) => T.spans.python.start, to: (T) => T.spans.python.end, at: (t, T) => ({state: pythonState(t, T), pose: pythonCamera(t, T)})},
  {id: 'Proof', from: (T) => T.spans.proof.start, to: (T) => T.spans.proof.end, at: (t, T) => ({state: proofState(t, T), pose: proofCamera(t, T)})},
  {id: 'Rule', from: (T) => T.spans.rule.start, to: (T) => T.spans.rule.end, at: (t, T) => ({state: ruleState(t, T), pose: ruleCamera(t, T)})},
  {id: 'Next', from: (T) => T.spans.next.start, to: (T) => T.spans.next.end, at: (t, T) => ({state: nextState(t, T), pose: nextCamera(t, T)})},
];

export const SPARK02: Film<Spark02Times> = {
  id: 'spark02',
  title: 'What actually happens when Spark executes your code?',
  media: 'spark02',
  script: 'episodes/spark02/script.txt',
  times: spark02Times,
  scenes: SCENES,
  thumbs: {at: thumbAt, heads: HEADS},
};
