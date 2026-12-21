import {boomCamera} from '../../story/kit';
import {AMBER, type V3} from '../../story/model';
import {MAGENTA} from '../../story/spark/model';
import type {Headline, Shot} from '../../story/film';
import {unknownState} from './unknown';
import {lateState} from './late';
import type {Spark05Times} from './times';

// Thumbnails for Episode 5, drawn by the film's own model so they look like it. The headline sits on the left, where the
// notebook stands in the film; the model is framed to the right of it. The notebook and the model's words are left out: at
// thumbnail size they would be too small to read.
//   sizes:  the same directory read from a database (Unknown, on "eight exbibytes"): the gauge square on, the estimate's bar
//           rising through the 10 MB level and off the top of the pane; both sizes said in the film
//   slow:   executor 0's tray after the late switch (Late, on "about three point six megabytes"): the small directory's
//           file, one sheet, beside two stacks of every receipt; the episode's question
//   switch: the switch (Late, on "switches the join"): magenta wiping the sort-merge plan on the pane, while the receipts' four
//           tasks work on in the cores below

const still = (target: V3, az: number, el: number, dist: number, fov = 24) => boomCamera([{t: 0, target, az, el, dist}], 0, fov, 0);
const SCRIM = 'linear-gradient(100deg, rgba(2,4,8,0.94) 0%, rgba(2,4,8,0.78) 34%, rgba(2,4,8,0) 60%)';
/** The headline over each thumbnail. The first one is used for a pick that has none. */
export const HEADS: Record<string, Headline> = {
  sizes: {left: 86, top: 170, scrim: SCRIM,
    lines: [{text: '8.7 KB', size: 150}, {text: 'OR', size: 110}, {text: '8 EiB?', size: 150, color: AMBER, gap: 10}]},
  slow: {left: 86, top: 170, scrim: SCRIM,
    lines: [{text: 'SMALL TABLE.', size: 124}, {text: 'STILL', size: 124}, {text: 'SLOW?', size: 150, color: AMBER, gap: 10}]},
  switch: {left: 86, top: 170, scrim: SCRIM,
    lines: [{text: 'IT SWITCHES.', size: 124}, {text: 'TOO', size: 124}, {text: 'LATE.', size: 150, color: MAGENTA, gap: 10}]},
};

/** The gauge, square on: the bar rising through the 10 MB level and off the top of the pane. */
const GAUGE_VIEW = () => still([-2.9, 2.35, -3.4], 4, 12, 6.0);
/** Down on executor 0's tray: the directory's file, one sheet, beside two of the receipts' stacks. */
const TRAYS_VIEW = () => still([-1.2, 0.3, 1.3], 8, 34, 3.2);
/** The pane's plan and the executors under it. */
const PLAN_VIEW = () => still([-0.7, 1.05, -0.9], 4, 15, 8.6);
const noWords = (s: Shot['state']): Shot['state'] => ({...s, texts: []});

export function thumbAt(pick: string, T: Spark05Times): Shot {
  if (pick === 'slow') return {state: noWords(lateState(T.late.megabytes + 1.2, T)), pose: TRAYS_VIEW()};
  if (pick === 'switch') return {state: noWords(lateState(T.late.switches + 0.55, T)), pose: PLAN_VIEW()};
  return {state: noWords(unknownState(T.unknown.exbi + 1.2, T)), pose: GAUGE_VIEW()};
}
