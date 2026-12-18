import type {Word} from '../../story/kit';
import type {ModelState, TextView, V3} from '../../story/model';
import {machines, type SparkState, type View} from '../../story/spark/model';
import {EXEC, L, YEAR0, Y2025, driverTag, executorTags, paneWord, sparkModel, viewAt} from '../spark03/stage';
import {nextState} from '../spark03/next';
import {spark03Times} from '../spark03/times';
import {FILES, TRAY_GLOW, trayFiles} from './shuffle';
import W3 from '../../../public/spark03/words.json';

// Spark series, Episode 4 ("Why does Spark shuffle data, and why is it so expensive?"): the table, and the run it shows.
// The table is Episode 3's exactly (spark03/stage.ts, after Episode 2's): Episode 1's archive and pane, two executors of two
// cores, each with its disk tray pulled out. The run is this episode's demo (demos/spark/ep04_checks.py, saved in
// public/spark04/ui.json: a standalone cluster on one machine, as in Episodes 2 and 3); the files of its shuffle, read from
// the executors' disks by the demo, are in shuffle.ts. Re-run the demo and these figures change with it.
export {EXEC, L, YEAR0, Y2025, driverTag, executorTags, paneWord, sparkModel, viewAt};
export {FILES};

// ---- Episode 3's last picture (its scene Next, at its end), where this episode starts: the trays out with two amber files
// each, the table dimmed as Episode 3's rule left it, the three questions on the left, the camera at Episode 3's NEXT_VIEW.
// Computed from Episode 3's own scene and timings, as Episode 3 computed Episode 2's.
const S3 = spark03Times((W3 as unknown as {words: Word[]}).words, (W3 as unknown as {duration: number}).duration);
export const EP3_END: ModelState = nextState(S3.spans.next.end, S3);

// ---- the contract with scene Stream: its last picture, where Inside (built first, as the style test) starts. Stream arrives
// at exactly this (bench/meet.mjs checks it):
//   the table as Episode 3 left it, but no longer dimmed: the archive shut, 2025 lit and the other years dim; the pane empty;
//   the trays out, the cores idle; in each tray the three files of each of its two map tasks (a data file, an index and a
//   checksum), as this run placed the tasks, lit; "12 files" between the trays; no notebook, no questions; the camera close
//   on the trays (TRAYS_VIEW). No stream, no second-stage task and no 800 sheets.
/** Close on the two trays, the front of the table below them in view. */
export const TRAYS_VIEW: View = {target: [0, 0.3, 1.35], az: 4, el: 34, dist: 5.0};
/** "12 files": between the two trays. Words about files on disk take the pale amber of a cost. */
export const COST_TINT = '#ffe0b8', NEUTRAL_TINT = '#d7e3ea', KEPT_TINT = '#c9f7da';
export const filesCount = (opacity: number): TextView =>
  ({key: 'filesCount', at: [0, 0.02, 1.5] as V3, style: 'count', align: 'center', text: '12 files', tint: COST_TINT, opacity});
export function streamEndSpark(): SparkState {
  const base = EP3_END.spark![0];
  return {...base, dim: 0, machines: machines(L, {tray: () => 1}), parts: [], sheets: trayFiles(() => ({glow: TRAY_GLOW}))};
}
/** Episode 3's words as it ended (the year labels, the driver's name, the executors' names stepped forward with the trays, the
 *  notebook's key at nothing), without its questions, and "12 files". */
export const streamEndTexts = (): TextView[] => [...EP3_END.texts.filter((x) => !x.key.startsWith('question')), filesCount(1)];
export const STREAM_END_VIEW = TRAYS_VIEW;
export const streamEndState = (): ModelState => sparkModel(streamEndSpark(), streamEndTexts());
