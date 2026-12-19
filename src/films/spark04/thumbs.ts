import {boomCamera} from '../../story/kit';
import {AMBER, CYAN, type V3} from '../../story/model';
import type {Headline, Shot} from '../../story/film';
import {insideState} from './inside';
import {costState} from './cost';
import {diesState} from './dies';
import type {Spark04Times} from './times';

// Thumbnails for Episode 4, drawn by the film's own model so they look like it. The headline sits on the left, where the
// notebook stands in the film; the model is framed to the right of it. The notebook and the model's words are left out:
// at thumbnail size they would be too small to read.
//   files:  the four data files opened on the table under the trays (Inside, on "eight thousand partial totals"): each a row
//           of its 200 segments by bytes, a light sweeping over their stores. The question Episode 3 ended on
//   cost:   the two shuffles' bytes as squares on the pane (Cost, on "That is more than two hundred times as much"): the
//           totals' 170 KB against every receipt's 34 MB, both said in the film
//   rerun:  the third collect after the kill (Dies, on "the two whose files were lost"): the crossed outputs on the pane
//           turned into recipe cards, two tasks running again on executor 1, the dead executor's files dim in its tray

const still = (target: V3, az: number, el: number, dist: number, fov = 24) => boomCamera([{t: 0, target, az, el, dist}], 0, fov, 0);
const SCRIM = 'linear-gradient(100deg, rgba(2,4,8,0.94) 0%, rgba(2,4,8,0.78) 34%, rgba(2,4,8,0) 60%)';
/** The headline over each thumbnail. The first one is used for a pick that has none. */
export const HEADS: Record<string, Headline> = {
  files: {left: 86, top: 170, scrim: SCRIM,
    lines: [{text: 'WHAT IS IN', size: 124}, {text: 'THOSE', size: 124}, {text: 'FILES?', size: 150, color: AMBER, gap: 10}]},
  cost: {left: 86, top: 170, scrim: SCRIM,
    lines: [{text: '170 KB', size: 150}, {text: 'OR', size: 110}, {text: '34 MB?', size: 150, color: AMBER, gap: 10}]},
  rerun: {left: 86, top: 170, scrim: SCRIM,
    lines: [{text: 'KILL ONE.', size: 124}, {text: 'TWO TASKS', size: 124}, {text: 'RERUN.', size: 150, color: CYAN, gap: 10}]},
};

/** Down on the trays and the right part of the four rows. */
const ROWS = () => still([1.0, 0.05, 1.92], 2, 50, 7.0);
/** The squares on the pane, square on. */
const SQUARES = () => still([-0.95, 1.62, -2.6], 4, 10, 6.2);
/** The pane's list and the two executors. */
const TABLE = () => still([-1.2, 1.05, -0.6], 7, 22, 11.0);
const noWords = (s: Shot['state']): Shot['state'] => ({...s, texts: []});

export function thumbAt(pick: string, T: Spark04Times): Shot {
  if (pick === 'cost') return {state: noWords(costState(T.cost.moreThan + 0.4, T)), pose: SQUARES()};
  if (pick === 'rerun') return {state: noWords(diesState(T.dies.whoseLost + 0.5, T)), pose: TABLE()};
  return {state: noWords(insideState(T.inside.eightK + 0.65, T)), pose: ROWS()};
}
