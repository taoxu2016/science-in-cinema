import {boomCamera} from '../../story/kit';
import {AMBER, CYAN, type V3} from '../../story/model';
import {MAGENTA} from '../../story/spark/model';
import type {Headline, Shot} from '../../story/film';
import {piecesState} from './pieces';
import {filesState} from './files';
import {mergeState} from './merge';
import type {Spark03Times} from './times';

// Thumbnails for Episode 3, drawn by the film's own model so they look like it. The headline sits on the left, where the
// notebook stands in the film; the model is framed to the right of it. The notebook and the model's words are left out:
// at thumbnail size they would be too small to read.
//   four:     the packing (Pieces, just after "one for each core"): 2025's eight files packed two to a piece, each file's
//             bytes with its 4 MB cap; a task from each piece runs on a core, on the threads the run gave them
//   folders:  the by-store copy (Files, on "of about five kilobytes each"): 2,000 folders of four tiny files, looked down on.
//             "More than fifty times as long" is the film's own claim (the drawn run: 66 times)
//   aqe:      AQE's check (Merge, just after "checks the partitions it actually wrote"): the 200 shuffle partitions in front
//             of the executors, magenta passing over them

const still = (target: V3, az: number, el: number, dist: number, fov = 24) => boomCamera([{t: 0, target, az, el, dist}], 0, fov, 0);
const SCRIM = 'linear-gradient(100deg, rgba(2,4,8,0.94) 0%, rgba(2,4,8,0.78) 34%, rgba(2,4,8,0) 60%)';
/** The headline over each thumbnail. The first one is used for a pick that has none. */
export const HEADS: Record<string, Headline> = {
  four: {left: 86, top: 170, scrim: SCRIM,
    lines: [{text: 'WHO', size: 150}, {text: 'CHOSE', size: 150}, {text: 'FOUR?', size: 150, color: CYAN, gap: 10}]},
  folders: {left: 86, top: 170, scrim: SCRIM,
    lines: [{text: 'TINY FILES.', size: 124}, {text: '50 TIMES', size: 124}, {text: 'SLOWER.', size: 124, color: AMBER, gap: 10}]},
  aqe: {left: 86, top: 170, scrim: SCRIM,
    lines: [{text: '200', size: 140}, {text: 'PARTITIONS.', size: 124}, {text: 'ONE TASK.', size: 124, color: MAGENTA, gap: 10}]},
};

/** The pane and the four cores, right of the headline. */
const PANE = () => still([-1.75, 1.15, -1.2], 5, 17, 13.4);
/** Down on the folders in front of the executors. */
const FOLDERS = () => still([-1.05, 0.25, 2.2], 4, 44, 8.6);
/** The partitions in front of the executors, and the pane. */
const BLOCK = () => still([-1.3, 0.3, 1.3], 8, 28, 10.0);
const noWords = (s: Shot['state']): Shot['state'] => ({...s, texts: []});

export function thumbAt(pick: string, T: Spark03Times): Shot {
  if (pick === 'folders') return {state: noWords(filesState(T.files.fiveKB + 0.6, T)), pose: FOLDERS()};
  if (pick === 'aqe') return {state: noWords(mergeState(T.merge.wrote + 1.1, T)), pose: BLOCK()};
  return {state: noWords(piecesState(T.pieces.eachCore + 1.1, T)), pose: PANE()};
}
