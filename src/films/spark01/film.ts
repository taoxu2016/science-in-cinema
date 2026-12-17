import type {Film, Scene} from '../../story/film';
import {actionCamera, actionState} from './action';
import {againCamera, againState} from './again';
import {cellsCamera, cellsState} from './cells';
import {fixCamera, fixState} from './fix';
import {nextCamera, nextState} from './next';
import {proofCamera, proofState} from './proof';
import {ruleCamera, ruleState} from './rule';
import {stillCamera, stillState} from './still';
import {HEADS, thumbAt} from './thumbs';
import {spark01Times, type Spark01Times} from './times';

// Spark series, Episode 1: "Why is my Spark notebook fast until the last cell?" (lazy evaluation). Built with the Spark
// kit (src/story/spark) in Episode 0's look, with the series' first notebook: code beside the model, pinned to the screen.
// Design: project docs "Episode 1 Spark treatment - Fast until the last cell" and "Episode 1 visual design".
// Script: episodes/spark01/script.txt (locked and recorded 16 December 2026). Timings: public/spark01/words.json.
// The run it shows: demos/spark/ep01_checks.py, saved in public/spark01/ui.json. No photographs in this series.
//
// All eight scenes are built and the whole film is rendered (5:55, 17 December 2026; the maker: "I love this"). Thumbnails: thumbs.ts.
// Each scene's file has its cues, a camera and a state function that starts from the picture the
// scene before ends on (bench/meet.mjs spark01 checks every join).
export type {Spark01Times};

export const SCENES: Scene<Spark01Times>[] = [
  {id: 'Cells', from: (T) => T.spans.cells.start, to: (T) => T.spans.cells.end, at: (t, T) => ({state: cellsState(t, T), pose: cellsCamera(t, T)})},
  {id: 'Still', from: (T) => T.spans.still.start, to: (T) => T.spans.still.end, at: (t, T) => ({state: stillState(t, T), pose: stillCamera(t, T)})},
  {id: 'Action', from: (T) => T.spans.action.start, to: (T) => T.spans.action.end, at: (t, T) => ({state: actionState(t, T), pose: actionCamera(t, T)})},
  {id: 'Again', from: (T) => T.spans.again.start, to: (T) => T.spans.again.end, at: (t, T) => ({state: againState(t, T), pose: againCamera(t, T)})},
  {id: 'Proof', from: (T) => T.spans.proof.start, to: (T) => T.spans.proof.end, at: (t, T) => ({state: proofState(t, T), pose: proofCamera(t, T)})},
  {id: 'Fix', from: (T) => T.spans.fix.start, to: (T) => T.spans.fix.end, at: (t, T) => ({state: fixState(t, T), pose: fixCamera(t, T)})},
  {id: 'Rule', from: (T) => T.spans.rule.start, to: (T) => T.spans.rule.end, at: (t, T) => ({state: ruleState(t, T), pose: ruleCamera(t, T)})},
  {id: 'Next', from: (T) => T.spans.next.start, to: (T) => T.spans.next.end, at: (t, T) => ({state: nextState(t, T), pose: nextCamera(t, T)})},
];

export const SPARK01: Film<Spark01Times> = {
  id: 'spark01',
  title: 'Why is my Spark notebook fast until the last cell?',
  media: 'spark01',
  script: 'episodes/spark01/script.txt',
  times: spark01Times,
  scenes: SCENES,
  thumbs: {at: thumbAt, heads: HEADS},
};
