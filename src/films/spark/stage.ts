import type {CamPose} from '../../story/kit';
import {boomCamera} from '../../story/kit';
import type {ModelState} from '../../story/model';
import {CAM, PART, archive, machines, partitions, planPane, slotNodes, sparkLayout, yearLabels, type SparkState, type View} from '../../story/spark/model';

// Episode 0's table: five machines of four cores, ten drawers of forty columns (all spoken, so all exact), and the
// pictures on which scenes meet. Every scene of this film builds its SparkState from L with the kit's builders.
export const L = sparkLayout();                    // 5 x 4, ten drawers, forty columns
export const YEAR0 = 2016, LAST_YEAR = 9;          // the drawers are 2016 to 2025; "last year" is the tenth
export const STORE = 7, AMOUNT = 26;               // which two of the forty columns the question needs (invented)
export const QUESTION = 'How much did each region sell last year?';
export const QUESTION_V = 2.06;                     // how high the question hangs over the archive (on the pane, once the pane is there)

/** A ModelState with nothing in it but one Spark table. */
export const sparkModel = (spark: SparkState, texts: ModelState['texts'] = []): ModelState =>
  ({rooms: [], records: [], strips: [], walkers: [], marks: [], stands: [], tables: [], beams: [], texts, rim: 0, spark: [spark]});

// ---- The last picture of scene Memory (not built yet). Memory must ARRIVE AT EXACTLY THIS: every machine up, a kept
// (green) pile in each of the twenty slots, a recipe card on the pane above each one, the pane faintly lit, the
// archive shut, no words. Scene Plan starts from it.
export const MEMORY_PANE = 0.3;
export function memoryEndSpark(): SparkState {
  return {
    machines: machines(L), archive: archive(L),
    parts: partitions(L, () => PART.kept),
    pane: planPane(L, MEMORY_PANE, [], slotNodes(L, 'card', () => 1)),
  };
}
export const memoryEndState = (): ModelState => sparkModel(memoryEndSpark(), yearLabels(L, YEAR0));
/** The camera Memory ends on: the whole table. Memory's last key must be this view (az as boomCamera reports it). */
export const MEMORY_END_VIEW: View = CAM.whole(L);
export const memoryEndPose = (): CamPose => boomCamera([{t: 0, ...MEMORY_END_VIEW}, {t: 1, ...MEMORY_END_VIEW}], 0);
