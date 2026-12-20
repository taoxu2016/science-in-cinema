import type {Film, Scene} from '../../story/film';
import {lateCamera, lateState} from './late';
import {spark05Times, type Spark05Times} from './times';

// Spark series, Episode 5: "Why is joining a small table to a huge table still slow?" (a small table Spark can size is copied whole
// to every executor before anything runs; one it can't is shuffled with the huge one, and adaptive query execution switches to
// the copy only once the huge table's shuffle is under way). Built with the Spark kit (src/story/spark) in Episode 4's look, on
// Episode 4's table, with the directory card left of executor 0. Design: project docs "Episode 5 Spark treatment - Same directory,
// two plans" and "Episode 5 Spark visual design - the plan redrawn". Script: episodes/spark05/script.txt (locked and recorded 19
// December 2026). Timings: public/spark05/words.json. The run it shows: demos/spark/ep05_checks.py (public/spark05/ui.json; run.ts).
//
// Ten scenes, 0:00 to 5:54: Twice, Guesses, Known, Unknown, Late, Hint, Kept, Proof, Rule, Next. Late, the style test, is built
// first and starts on Unknown's last picture, written into stage.ts as a contract; Unknown will arrive at it exactly. Twice will
// start on Episode 4's last picture (EP4_END). Each scene's file has its cues, a camera and a state function; bench/meet.mjs
// spark05 checks every join. The kit's additions for this episode (the gauge, the plan's boxes, the database's case, stacked
// shuffle files) are in parts.ts.
export type {Spark05Times};

export const SCENES: Scene<Spark05Times>[] = [
  {id: 'Late', from: (T) => T.spans.late.start, to: (T) => T.spans.late.end, at: (t, T) => ({state: lateState(t, T), pose: lateCamera(t, T)})},
];

export const SPARK05: Film<Spark05Times> = {
  id: 'spark05',
  title: 'Why is joining a small table to a huge table still slow?',
  media: 'spark05',
  script: 'episodes/spark05/script.txt',
  times: spark05Times,
  scenes: SCENES,
};
