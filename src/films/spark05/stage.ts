import type {Word} from '../../story/kit';
import type {ModelState, NotebookCell, TextView} from '../../story/model';
import {machines, type SparkState, type View} from '../../story/spark/model';
import {EXEC, L, YEAR0, Y2025, driverTag, executorTags, paneWord, sparkModel, viewAt} from '../spark04/stage';
import {notebookText} from '../spark03/stage';
import {nextState} from '../spark04/next';
import {spark04Times} from '../spark04/times';
import {COST_VIEW} from '../spark04/cost';
import {CELL, printedLines, ranCell} from './run';
import {CARD, CARD_AT, COPY, caseWord, dbCase, gaugeH, gaugeLines, limitWord, mergedPlan, topWord} from './parts';
import W4 from '../../../public/spark04/words.json';

// Spark series, Episode 5 ("Why is joining a small table to a huge table still slow?"): the table, and where the film starts.
// The table is Episode 4's exactly (spark04/stage.ts, after Episodes 2 and 3): Episode 1's archive and pane, two executors of
// two cores, their disk trays pulled out; Episode 0's directory card stands left of executor 0, as Episode 4's Next left it.
// The run is this episode's demo (run.ts); the kit's additions are in parts.ts.
export {COST_VIEW, EXEC, L, YEAR0, Y2025, driverTag, executorTags, notebookText, paneWord, sparkModel, viewAt};

// ---- Episode 4's last picture (its scene Next, at its end), where this episode starts: the card with a copy on each bench,
// 2025's drawer open with its files lit, the trays out and empty, the question on the left, the camera in Cost's view.
// Computed from Episode 4's own scene and timings, as Episode 4 computed Episode 3's.
const S4 = spark04Times((W4 as unknown as {words: Word[]}).words, (W4 as unknown as {duration: number}).duration);
export const EP4_END: ModelState = nextState(S4.spans.next.end, S4);
{
  const sheets = EP4_END.spark![0].sheets ?? [], card = sheets.find((s) => s.key === 'card'), copy = sheets.find((s) => s.key === 'copy0');
  if (!card || card.at.some((x, i) => Math.abs(x - CARD_AT[i]) > 1e-9) || card.w !== CARD.w || card.h !== CARD.h || !copy || copy.w !== COPY.w || copy.h !== COPY.h)
    throw new Error('Episode 5: the directory card is not where Episode 4 left it');
}
/** Episode 4's words as it ended, but its question: the years, the driver's name, the executors' names. */
export const ep4Texts = (): TextView[] => EP4_END.texts.filter((x) => !x.key.startsWith('question') && x.key !== 'notebook');

// ---- the contract with scene Unknown: its last picture, where Late (built first, as the style test) starts. Unknown arrives at
// exactly this (bench/meet.mjs checks it):
//   the steel case round the card, "database" beside it; no file under the card and no copies on the benches;
//   2025's drawer open, its files lit; the trays out and empty, the cores idle;
//   on the pane: the gauge with the 10 MB level and the database's estimate, 8 EiB, a bar off the top of the pane, "8 EiB"
//   beside it; the sort-merge plan, its 200 dashed pairs merged, the receipts' boxes edged amber;
//   the notebook: the receipts' read and filter; the directory read from the database; explain with the two lines it printed;
//   the join; and the collect, typed, not yet run;
//   the camera in Cost's view (COST_VIEW).
export const DB_ESTIMATE = 9223372036854775807;            // Long.MaxValue bytes: spark.sql.defaultSizeInBytes (ui.json estimates)
export const unknownEndCells = (): NotebookCell[] => [
  ranCell(CELL.receipts, 'plan'), ranCell(CELL.y2025, 'plan'), ranCell(CELL.storesDb, 'plan'),
  ranCell(CELL.explainDb, 'plan', {printed: {lines: printedLines(CELL.explainDb), show: 1}}),
  ranCell(CELL.joinDb, 'plan'),
  {code: CELL.collectDb.code, show: 1, type: 1, kind: 'work'},
];
export function unknownEndSpark(): SparkState {
  const base = EP4_END.spark![0];
  return {
    ...base,
    machines: machines(L, {tray: () => 1, work: () => 0}),
    parts: [],
    pane: {...base.pane!, lines: gaugeLines({level: 1, h: gaugeH(DB_ESTIMATE), bar: 1}), nodes: []},
    sheets: (base.sheets ?? []).filter((s) => s.key === 'card'),
    workers: dbCase(1),
    fields: [mergedPlan()],
  };
}
export const unknownEndTexts = (): TextView[] => [
  notebookText(unknownEndCells(), 1),
  ...ep4Texts(),
  caseWord(1), limitWord(1), topWord('estimateTag', '8 EiB', 1),
];
export const UNKNOWN_END_VIEW: View = COST_VIEW;
export const unknownEndState = (): ModelState => sparkModel(unknownEndSpark(), unknownEndTexts());
