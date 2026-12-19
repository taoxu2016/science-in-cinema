import type {Film, Scene} from '../../story/film';
import {costCamera, costState} from './cost';
import {insideCamera, insideState} from './inside';
import {pullCamera, pullState} from './pull';
import {streamCamera, streamState} from './stream';
import {traysCamera, traysState} from './trays';
import {spark04Times, type Spark04Times} from './times';

// Spark series, Episode 4: "Why does Spark shuffle data, and why is it so expensive?" (what is in the shuffle's files; why
// moving them costs; what happens when a machine that holds them dies). Built with the Spark kit (src/story/spark) in
// Episode 3's look, on Episode 3's table: the two executors with their disk trays pulled out. Design: project docs
// "Episode 4 Spark treatment - What is in those files" and "Episode 4 Spark visual design - the files in the trays". Script:
// episodes/spark04/script.txt (locked and recorded 18 December 2026). Timings: public/spark04/words.json. The run it shows:
// demos/spark/ep04_checks.py (public/spark04/ui.json), including the shuffle's own files, read from the executors' disks.
//
// Nine scenes, 0:00 to 6:43: Trays, Stream, Inside, Pull, Cost, Dies, Proof, Rule, Next. Inside, the style test, is built
// first and starts on Stream's last picture, written into stage.ts as a contract; Stream will arrive at it exactly. Trays
// will start on Episode 3's last picture (EP3_END). Each scene's file has its cues, a camera and a state function;
// bench/meet.mjs spark04 checks every join. The kit's additions for this episode (the trays' three files a task, a shuffle
// file opened as a row of segments, its index and checksum, the totals' block) are in shuffle.ts.
export type {Spark04Times};

export const SCENES: Scene<Spark04Times>[] = [
  {id: 'Trays', from: (T) => T.spans.trays.start, to: (T) => T.spans.trays.end, at: (t, T) => ({state: traysState(t, T), pose: traysCamera(t, T)})},
  {id: 'Stream', from: (T) => T.spans.stream.start, to: (T) => T.spans.stream.end, at: (t, T) => ({state: streamState(t, T), pose: streamCamera(t, T)})},
  {id: 'Inside', from: (T) => T.spans.inside.start, to: (T) => T.spans.inside.end, at: (t, T) => ({state: insideState(t, T), pose: insideCamera(t, T)})},
  {id: 'Pull', from: (T) => T.spans.pull.start, to: (T) => T.spans.pull.end, at: (t, T) => ({state: pullState(t, T), pose: pullCamera(t, T)})},
  {id: 'Cost', from: (T) => T.spans.cost.start, to: (T) => T.spans.cost.end, at: (t, T) => ({state: costState(t, T), pose: costCamera(t, T)})},
];

export const SPARK04: Film<Spark04Times> = {
  id: 'spark04',
  title: 'Why does Spark shuffle data, and why is it so expensive?',
  media: 'spark04',
  script: 'episodes/spark04/script.txt',
  times: spark04Times,
  scenes: SCENES,
};
