import type {Film, Scene} from '../../story/film';
import {fewCamera, fewState} from './few';
import {filesCamera, filesState} from './files';
import {mergeCamera, mergeState} from './merge';
import {proofCamera, proofState} from './proof';
import {ruleCamera, ruleState} from './rule';
import {nextCamera, nextState} from './next';
import {fourCamera, fourState} from './four';
import {guessesCamera, guessesState} from './guesses';
import {piecesCamera, piecesState} from './pieces';
import {HEADS, thumbAt} from './thumbs';
import {spark03Times, type Spark03Times} from './times';

// Spark series, Episode 3: "Why do partitions make or break Spark performance?" (who chose four; too few pieces; far too
// many: files, folders and shuffle partitions; AQE). Built with the Spark kit (src/story/spark) in Episode 2's look: the
// notebook pinned to the left, the model on the right. Design: project docs "Episode 3 Spark treatment - Who chose four" and
// "Episode 3 Spark visual design - the pieces on the pane". Script: episodes/spark03/script.txt (locked and recorded
// 17 December 2026). Timings: public/spark03/words.json. The runs it shows: demos/spark/ep03_checks.py (public/spark03/ui.json)
// demos/spark/ep03_pieces.py (public/spark03/pieces.json) and demos/spark/ep03_folders.py (public/spark03/folders.json).
//
// Nine scenes, 0:00 to 6:58: Four, Guesses, Pieces, Few, Files, Merge, Proof, Rule, Next. Pieces, the style test, was built
// first and starts on Guesses' last picture, written into stage.ts as a contract; Guesses arrives at it exactly. Four starts
// on Episode 2's last picture (EP2_END). Each scene's file has its cues, a camera and a state function; bench/meet.mjs
// spark03 checks every join. Thumbnails: thumbs.ts (node bench/thumbs.mjs spark03).
export type {Spark03Times};

export const SCENES: Scene<Spark03Times>[] = [
  {id: 'Four', from: (T) => T.spans.four.start, to: (T) => T.spans.four.end, at: (t, T) => ({state: fourState(t, T), pose: fourCamera(t, T)})},
  {id: 'Guesses', from: (T) => T.spans.guesses.start, to: (T) => T.spans.guesses.end, at: (t, T) => ({state: guessesState(t, T), pose: guessesCamera(t, T)})},
  {id: 'Pieces', from: (T) => T.spans.pieces.start, to: (T) => T.spans.pieces.end, at: (t, T) => ({state: piecesState(t, T), pose: piecesCamera(t, T)})},
  {id: 'Few', from: (T) => T.spans.few.start, to: (T) => T.spans.few.end, at: (t, T) => ({state: fewState(t, T), pose: fewCamera(t, T)})},
  {id: 'Files', from: (T) => T.spans.files.start, to: (T) => T.spans.files.end, at: (t, T) => ({state: filesState(t, T), pose: filesCamera(t, T)})},
  {id: 'Merge', from: (T) => T.spans.merge.start, to: (T) => T.spans.merge.end, at: (t, T) => ({state: mergeState(t, T), pose: mergeCamera(t, T)})},
  {id: 'Proof', from: (T) => T.spans.proof.start, to: (T) => T.spans.proof.end, at: (t, T) => ({state: proofState(t, T), pose: proofCamera(t, T)})},
  {id: 'Rule', from: (T) => T.spans.rule.start, to: (T) => T.spans.rule.end, at: (t, T) => ({state: ruleState(t, T), pose: ruleCamera(t, T)})},
  {id: 'Next', from: (T) => T.spans.next.start, to: (T) => T.spans.next.end, at: (t, T) => ({state: nextState(t, T), pose: nextCamera(t, T)})},
];

export const SPARK03: Film<Spark03Times> = {
  id: 'spark03',
  title: 'Why do partitions make or break Spark performance?',
  media: 'spark03',
  script: 'episodes/spark03/script.txt',
  times: spark03Times,
  scenes: SCENES,
  thumbs: {at: thumbAt, heads: HEADS},
};
