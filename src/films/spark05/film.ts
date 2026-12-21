import type {Film, Scene} from '../../story/film';
import {guessesCamera, guessesState} from './guesses';
import {hintCamera, hintState} from './hint';
import {keptCamera, keptState} from './kept';
import {proofCamera, proofState} from './proof';
import {ruleCamera, ruleState} from './rule';
import {nextCamera, nextState} from './next';
import {knownCamera, knownState} from './known';
import {lateCamera, lateState} from './late';
import {twiceCamera, twiceState} from './twice';
import {unknownCamera, unknownState} from './unknown';
import {HEADS, thumbAt} from './thumbs';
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
  {id: 'Twice', from: (T) => T.spans.twice.start, to: (T) => T.spans.twice.end, at: (t, T) => ({state: twiceState(t, T), pose: twiceCamera(t, T)})},
  {id: 'Guesses', from: (T) => T.spans.guesses.start, to: (T) => T.spans.guesses.end, at: (t, T) => ({state: guessesState(t, T), pose: guessesCamera(t, T)})},
  {id: 'Known', from: (T) => T.spans.known.start, to: (T) => T.spans.known.end, at: (t, T) => ({state: knownState(t, T), pose: knownCamera(t, T)})},
  {id: 'Unknown', from: (T) => T.spans.unknown.start, to: (T) => T.spans.unknown.end, at: (t, T) => ({state: unknownState(t, T), pose: unknownCamera(t, T)})},
  {id: 'Late', from: (T) => T.spans.late.start, to: (T) => T.spans.late.end, at: (t, T) => ({state: lateState(t, T), pose: lateCamera(t, T)})},
  {id: 'Hint', from: (T) => T.spans.hint.start, to: (T) => T.spans.hint.end, at: (t, T) => ({state: hintState(t, T), pose: hintCamera(t, T)})},
  {id: 'Kept', from: (T) => T.spans.kept.start, to: (T) => T.spans.kept.end, at: (t, T) => ({state: keptState(t, T), pose: keptCamera(t, T)})},
  {id: 'Proof', from: (T) => T.spans.proof.start, to: (T) => T.spans.proof.end, at: (t, T) => ({state: proofState(t, T), pose: proofCamera(t, T)})},
  {id: 'Rule', from: (T) => T.spans.rule.start, to: (T) => T.spans.rule.end, at: (t, T) => ({state: ruleState(t, T), pose: ruleCamera(t, T)})},
  {id: 'Next', from: (T) => T.spans.next.start, to: (T) => T.spans.next.end, at: (t, T) => ({state: nextState(t, T), pose: nextCamera(t, T)})},
];

export const SPARK05: Film<Spark05Times> = {
  id: 'spark05',
  title: 'Why is joining a small table to a huge table still slow?',
  media: 'spark05',
  script: 'episodes/spark05/script.txt',
  times: spark05Times,
  scenes: SCENES,
  thumbs: {at: thumbAt, heads: HEADS},
};
