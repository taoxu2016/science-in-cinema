import {boomCamera} from '../../story/kit';
import type {V3} from '../../story/model';
import {AMBER, CYAN, VIOLET} from '../../story/spark/model';
import type {Headline, Shot} from '../../story/film';
import {actionState} from './action';
import {againState} from './again';
import {stillState} from './still';
import type {Spark01Times} from './times';

// Thumbnails for Episode 1, drawn by the film's own model so they look like it. The headline sits on the left, where the
// notebook stands in the film; the model is framed to the right of it, as in the film's wide view. The notebook itself is
// left out: its code would be too small to read at thumbnail size.
//   write:  the write at work (Action): the cores lit, four pieces crossing in amber to the files, "write" on top of the plan
//   lazy:   three cells' plan lit on the pane over a table where nothing has moved (Still; the narration's own words)
//   trips:  two plans tied to the same drawer, the count's and the write's, as their ties flash (Again)

const still = (target: V3, az: number, el: number, dist: number, fov = 24) => boomCamera([{t: 0, target, az, el, dist}], 0, fov, 0);
const SCRIM = 'linear-gradient(100deg, rgba(2,4,8,0.94) 0%, rgba(2,4,8,0.78) 34%, rgba(2,4,8,0) 60%)';
/** The headline over each thumbnail. The first one is used for a pick that has none. */
export const HEADS: Record<string, Headline> = {
  write: {left: 86, top: 150, scrim: SCRIM,
    lines: [{text: "IT'S NOT", size: 196}, {text: 'THE', size: 196}, {text: 'WRITE.', size: 196, color: CYAN, gap: 10}]},
  lazy: {left: 86, top: 150, scrim: SCRIM,
    lines: [{text: '3 CELLS.', size: 186}, {text: 'NOTHING', size: 186}, {text: 'MOVED.', size: 186, color: VIOLET, gap: 10}]},
  trips: {left: 86, top: 150, scrim: SCRIM,
    lines: [{text: 'ONE COUNT.', size: 150}, {text: 'ONE MORE', size: 150}, {text: 'TRIP.', size: 150, color: AMBER, gap: 10}]},
};

/** The film's wide view, held still and a little lower, so the whole model and 2025's drawer stay right of the headline. */
const VIEW = () => still([-2.3, 0.95, -0.8], 8, 19, 15.4);
/** Closer, for the two busy pictures: the machine, its pieces and files, and 2025's drawer, larger at thumbnail size. */
const CLOSE = () => still([-1.75, 1.12, -0.3], 8, 21, 12.9);
/** Only the plan's step names stay: the notebook and the years would be clutter at thumbnail size. */
const steps = (texts: Shot['state']['texts'] = []) => texts.filter((x) => /StepText|^stepText/.test(x.key));

export function thumbAt(pick: string, T: Spark01Times): Shot {
  if (pick === 'lazy') {
    const state = stillState(T.still.plan + 0.6, T);
    return {state: {...state, texts: steps(state.texts)}, pose: VIEW()};
  }
  if (pick === 'trips') {
    const state = againState(T.again.twoTrips + 0.55, T);
    return {state: {...state, texts: steps(state.texts)}, pose: CLOSE()};
  }
  const state = actionState((T.action.writesPart + T.action.newFiles) / 2 + 0.2, T);
  return {state: {...state, texts: steps(state.texts)}, pose: CLOSE()};
}
