import type {Film, Scene} from '../../story/film';
import {archiveCamera, archiveState} from './archive';
import {catchCamera, catchState} from './catch';
import {lawCamera, lawState} from './law';
import {memoryCamera, memoryState} from './memory';
import {objectionCamera, objectionState} from './objection';
import {planCamera, planState} from './plan';
import {roundsCamera, roundsState} from './rounds';
import {shrinkCamera, shrinkState} from './shrink';
import {untidyCamera, untidyState} from './untidy';
import {HEADS, thumbAt} from './thumbs';
import {sparkTimes, type SparkTimes} from './times';

// Episode 0 of the Spark series, "Where does the time go?". One model on the dark table: ten drawers of an archive,
// five machines of four cores, and the plan drawn on a glass pane above them before anything below moves.
// Design: project docs "Episode 0 Spark treatment - Where does the time go" and "Spark kit brief (for the design session)".
// Script: episodes/spark/script.txt (draft 2, not yet locked). Timings: public/spark/words.json, ESTIMATED from the
// script (make_narration.py, no audio) until the recording replaces them with scripts/time_recording.py.
// No photographs in this series: people are names in type, their work drawn title pages.
//
// Built so far: Archive, Plan (the style test) and Shrink, with the kit in src/story/spark. Add a scene: a file like src/films/method/split.ts (its own cues, a camera, a state function
// that calls the scene before it), then one line in SCENES using the scene's span from times.ts, e.g.
//   {id: 'Plan', from: (T) => T.spans.plan.start, to: (T) => T.spans.plan.end, at: (t, T) => ({state: planState(t, T), pose: planCamera(t, T)})},
export type {SparkTimes};

export const SCENES: Scene<SparkTimes>[] = [
  {id: 'Archive', from: (T) => T.spans.archive.start, to: (T) => T.spans.archive.end, at: (t, T) => ({state: archiveState(t, T), pose: archiveCamera(t, T)})},
  {id: 'Rounds', from: (T) => T.spans.rounds.start, to: (T) => T.spans.rounds.end, at: (t, T) => ({state: roundsState(t, T), pose: roundsCamera(t, T)})},
  {id: 'Objection', from: (T) => T.spans.objection.start, to: (T) => T.spans.objection.end, at: (t, T) => ({state: objectionState(t, T), pose: objectionCamera(t, T)})},
  {id: 'Memory', from: (T) => T.spans.memory.start, to: (T) => T.spans.memory.end, at: (t, T) => ({state: memoryState(t, T), pose: memoryCamera(t, T)})},
  {id: 'Plan', from: (T) => T.spans.plan.start, to: (T) => T.spans.plan.end, at: (t, T) => ({state: planState(t, T), pose: planCamera(t, T)})},
  {id: 'Catch', from: (T) => T.spans.catch.start, to: (T) => T.spans.catch.end, at: (t, T) => ({state: catchState(t, T), pose: catchCamera(t, T)})},
  {id: 'Shrink', from: (T) => T.spans.shrink.start, to: (T) => T.spans.shrink.end, at: (t, T) => ({state: shrinkState(t, T), pose: shrinkCamera(t, T)})},
  {id: 'Law', from: (T) => T.spans.law.start, to: (T) => T.spans.law.end, at: (t, T) => ({state: lawState(t, T), pose: lawCamera(t, T)})},
  {id: 'Untidy', from: (T) => T.spans.untidy.start, to: (T) => T.spans.untidy.end, at: (t, T) => ({state: untidyState(t, T), pose: untidyCamera(t, T)})},
];

export const SPARK: Film<SparkTimes> = {
  id: 'spark',
  title: 'Where does the time go?',
  media: 'spark',
  script: 'episodes/spark/script.txt',
  times: sparkTimes,
  scenes: SCENES,
  thumbs: {at: thumbAt, heads: HEADS},
};
