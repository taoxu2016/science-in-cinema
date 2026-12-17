import type {Film, Scene} from '../../story/film';
import {piecesCamera, piecesState} from './pieces';
import {spark03Times, type Spark03Times} from './times';

// Spark series, Episode 3: "Why do partitions make or break Spark performance?" (who chose four; too few pieces; far too
// many: files, folders and shuffle partitions; AQE). Built with the Spark kit (src/story/spark) in Episode 2's look: the
// notebook pinned to the left, the model on the right. Design: project docs "Episode 3 Spark treatment - Who chose four" and
// "Episode 3 Spark visual design - the pieces on the pane". Script: episodes/spark03/script.txt (locked and recorded
// 17 December 2026). Timings: public/spark03/words.json. The runs it shows: demos/spark/ep03_checks.py (public/spark03/ui.json)
// and demos/spark/ep03_pieces.py (public/spark03/pieces.json).
//
// Nine scenes, 0:00 to 6:58: Four, Guesses, Pieces, Few, Files, Merge, Proof, Rule, Next. Pieces, the style test, is built
// first and starts on Guesses' last picture, written into stage.ts as a contract; Guesses will arrive at it exactly. Four
// will start on Episode 2's last picture. Each scene's file has its cues, a camera and a state function; bench/meet.mjs
// spark03 checks every join.
export type {Spark03Times};

export const SCENES: Scene<Spark03Times>[] = [
  {id: 'Pieces', from: (T) => T.spans.pieces.start, to: (T) => T.spans.pieces.end, at: (t, T) => ({state: piecesState(t, T), pose: piecesCamera(t, T)})},
];

export const SPARK03: Film<Spark03Times> = {
  id: 'spark03',
  title: 'Why do partitions make or break Spark performance?',
  media: 'spark03',
  script: 'episodes/spark03/script.txt',
  times: spark03Times,
  scenes: SCENES,
};
