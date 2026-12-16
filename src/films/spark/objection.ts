import {boomCamera, cueTime, ease, type CamKey, type CamPose, type Word} from '../../story/kit';
import type {ModelState, StandView, TextView, V3} from '../../story/model';
import {CAM, STEEL, archive, machines, paneAt, partitions, PART, type SparkState, type View} from '../../story/spark/model';
import {roundsCamera, roundsSpark, roundsState} from './rounds';
import {L, QUESTION_V, sparkModel} from './stage';
import type {SparkTimes} from './times';

// Scene 3, Objection: Stonebraker and DeWitt, 2008. It starts on the last picture of Rounds and ends where Memory begins.
//   "In 2008, two database researchers, Michael Stonebraker and David DeWitt"   "2008"; the drawn title page of their post stands over the archive; their names in type
//   "called MapReduce 'a major step backwards.'"                   the words, in quotation marks
//   "It solved everything by brute force"                          every drawer of the archive is pulled open at once; "brute force"
//   "Many disagreed. MapReduce ran on cheap machines, at a scale..."   the page, the names and the quotation step back (dim); the machines work on
//   "But the question they raised would not go away"               the page and names go
//   "how much of all that work needed doing at all?"               their question hangs where ours hung, over ten open drawers and twenty busy piles
// No photographs in this series: the two people are their names and their post's title page (scripts/make_document_card.py, slug mr2008).

export type ObjectionTimes = Record<'start' | 'y2008' | 'stonebraker' | 'dewitt' | 'step' | 'brute' | 'many' | 'but' | 'how' | 'end', number>;
export function objectionTimes(words: Word[], start: number, end: number): ObjectionTimes {
  const c = (phrase: string, which = 0) => cueTime(words, phrase, start, which);
  return {start, y2008: c('In 2008', 1), stonebraker: c('Michael Stonebraker'), dewitt: c('David DeWitt'), step: c('a major step'), brute: c('by brute force', 1), many: c('Many disagreed'),
    but: c('But the question they'), how: c('how much of all that'), end};
}

export const PAGE_ASPECT = 1320 / 1720, PAGE_H = 2.7;
/** Where a title page stands: on the archive, at its left end (where the plan pane's left part will be). */
export const PAGE_AT: V3 = [-4.35, L.drawer.h + 0.06, L.pane.z + 0.1];
export const page = (key: string, slug: string, show: number): StandView =>
  ({key, image: `portraits/${slug}`, at: [PAGE_AT[0], PAGE_AT[1] + (ease(0, 1, show) - 1) * 0.4, PAGE_AT[2]], height: PAGE_H, aspect: PAGE_ASPECT, show, tint: '#cfe0ea', backing: false});
export const THEIR_QUESTION = 'How much of all that work needed doing at all?';

const view = (T: ObjectionTimes, t: number, v: View): CamKey => ({t, ...v, az: v.az - 0.22 * (t - T.start)});
export function objectionCamera(t: number, S: SparkTimes): CamPose {
  const T = S.objection, from = roundsCamera(S.rounds.end, S).key;
  return boomCamera([{t: T.start, ...from}, view(T, T.y2008 + 1.6, CAM.whole(L)), view(T, T.end, CAM.whole(L))], t);
}

/** The model at time t. The scene after this one (Memory) calls objectionState(S.objection.end, S). */
export function objectionSpark(t: number, S: SparkTimes): SparkState {
  const T = S.objection, base = roundsSpark(S.rounds.end, S);
  const force = ease(T.brute - 0.5, T.brute + 0.5, t), calm = ease(T.start + 0.2, T.start + 1.8, t);   // Rounds ends with every core working: ease down from that, then up again for "brute force"
  return {
    ...base,
    machines: machines(L, {work: 1 - 0.55 * calm * (1 - force)}),
    parts: partitions(L, () => ({...PART.working, glow: 0.85 - 0.4 * calm * (1 - force)})),
    archive: archive(L, {pull: (i) => 1.1 * ease(T.brute - 0.5 + i * 0.05, T.brute + 0.7 + i * 0.05, t)}),
  };
}

export function objectionState(t: number, S: SparkTimes): ModelState {
  const T = S.objection, spark = objectionSpark(t, S), before = roundsState(S.rounds.end, S);
  const stepBack = 1 - 0.6 * ease(T.many - 0.2, T.many + 0.8, t), gone = 1 - ease(T.but - 0.1, T.but + 1.0, t), on = (a: number) => ease(a - 0.1, a + 0.45, t) * stepBack * gone;
  const texts: TextView[] = [
    ...before.texts.filter((x) => x.key.startsWith('yearText')).map((x, i) => ({...x, at: [x.at[0], x.at[1], x.at[2] + spark.archive[i].pull] as V3})),
    {key: 'y2008', at: paneAt(L, -2.9, 1.95), style: 'count', align: 'left', text: '2008', tint: STEEL, opacity: on(T.y2008)},
    {key: 'stonebraker', at: paneAt(L, -2.9, 1.5), style: 'side', align: 'left', text: 'Michael Stonebraker', opacity: on(T.stonebraker)},
    {key: 'dewitt', at: paneAt(L, -2.9, 1.02), style: 'side', align: 'left', text: 'David DeWitt', opacity: on(T.dewitt)},
    {key: 'step', at: paneAt(L, 1.1, 1.28), style: 'serif', align: 'left', text: '“a major step backwards”', opacity: on(T.step)},
    {key: 'brute', at: [0, 0, L.frontZ + 0.1], style: 'tag', text: 'brute force', tint: '#d7e3ea', opacity: ease(T.brute - 0.05, T.brute + 0.45, t) * (1 - ease(T.many - 0.2, T.many + 0.6, t))},
    {key: 'theirs', at: paneAt(L, 0, QUESTION_V), style: 'serif', text: THEIR_QUESTION, world: 0.34 / 0.6, opacity: ease(T.how - 0.1, T.how + 0.8, t)},
  ];
  return {...sparkModel(spark, texts), stands: [page('post2008', 'mr2008', ease(T.y2008 + 0.2, T.y2008 + 1.4, t) * (0.25 + 0.75 * stepBack) * gone)]};
}
