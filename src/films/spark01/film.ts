import type {Film, Scene} from '../../story/film';
import {cellsCamera, cellsState} from './cells';
import {proofCamera, proofState} from './proof';
import {spark01Times, type Spark01Times} from './times';

// Spark series, Episode 1: "Why is my Spark notebook fast until the last cell?" (lazy evaluation). Built with the Spark
// kit (src/story/spark) in Episode 0's look, with the series' first notebook: code beside the model, pinned to the screen.
// Design: project docs "Episode 1 Spark treatment - Fast until the last cell" and "Episode 1 visual design".
// Script: episodes/spark01/script.txt (locked and recorded 16 December 2026). Timings: public/spark01/words.json.
// The run it shows: demos/spark/ep01_checks.py, saved in public/spark01/ui.json. No photographs in this series.
//
// Built so far: Cells (the style test, approved 16 December 2026) and Proof (the Spark UI close-up). Add a scene as Episode 0 does (src/films/spark/film.ts): its own file with its cues,
// a camera and a state function that starts from the scene before, then one line here.
export type {Spark01Times};

export const SCENES: Scene<Spark01Times>[] = [
  {id: 'Cells', from: (T) => T.spans.cells.start, to: (T) => T.spans.cells.end, at: (t, T) => ({state: cellsState(t, T), pose: cellsCamera(t, T)})},
  // Still, Action and Again come here (not built yet); Proof starts from the picture Again must end on (stage.ts)
  {id: 'Proof', from: (T) => T.spans.proof.start, to: (T) => T.spans.proof.end, at: (t, T) => ({state: proofState(t, T), pose: proofCamera(t, T)})},
];

export const SPARK01: Film<Spark01Times> = {
  id: 'spark01',
  title: 'Why is my Spark notebook fast until the last cell?',
  media: 'spark01',
  script: 'episodes/spark01/script.txt',
  times: spark01Times,
  scenes: SCENES,
};
