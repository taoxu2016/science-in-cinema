import {boomCamera, cueTime, ease, type CamKey, type CamPose, type Word} from '../../story/kit';
import type {ModelState, TextView} from '../../story/model';
import {AMBER, chip, machines, paneAt, type ChipView, type SparkState, type View} from '../../story/spark/model';
import {N, shrinkCamera, shrinkSpark, shrinkState} from './shrink';
import {L, sparkModel} from './stage';
import type {SparkTimes} from './times';

// Scene 8, Law: the four things Spark does, each lit on the part of the model that did it. It starts on the last picture of Shrink.
//   "So where did the time go? Not into adding."      the camera pulls back; the five totals glow once
//   "it plans before it moves"                        the plan on the pane brightens; the phrase, in the plan's colour, on the pane
//   "keeps the data it will need again"               a green band fills along the back of every machine (their memory); the phrase in green
//   "shrinks what it must send"                       the small numbers are back in every slot; the phrase in cyan
//   "and sends as little as it can across the network"   the lines of the one shuffle, in amber; the phrase in amber
// Each phrase wears the colour of what it names, so no pointer lines are needed.

export type LawTimes = Record<'start' | 'adding' | 'plans' | 'keeps' | 'shrinks' | 'sends' | 'across' | 'end', number>;
export function lawTimes(words: Word[], start: number, end: number): LawTimes {
  const c = (phrase: string, which = 0) => cueTime(words, phrase, start, which);
  return {start, adding: c('Not into adding'), plans: c('plans before it moves'), keeps: c('keeps the data'), shrinks: c('shrinks what it must'), sends: c('sends as little'), across: c('across the network'), end};
}

/** Further back than the whole table, with room in front for two lines of words. */
export const LAW_VIEW: View = {target: [0, 0.9, -0.3], az: 6, el: 28, dist: 23.6};
const view = (T: LawTimes, t: number, v: View): CamKey => ({t, ...v, az: v.az - 0.22 * (t - T.start)});
export function lawCamera(t: number, S: SparkTimes): CamPose {
  const T = S.law, from = shrinkCamera(S.shrink.end, S).key;
  return boomCamera([{t: T.start, ...from}, view(T, T.plans - 0.2, LAW_VIEW), view(T, T.end, LAW_VIEW)], t);
}

const pulse = (a: number, t: number) => ease(a - 0.1, a + 0.4, t) * (1 - 0.6 * ease(a + 0.9, a + 2.0, t));
/** The model at time t. The scene after this one (Untidy) calls lawState(S.law.end, S). */
export function lawSpark(t: number, S: SparkTimes): SparkState {
  const T = S.law, base = shrinkSpark(S.shrink.end, S), pane = base.pane!;
  const added = pulse(T.adding, t), planned = pulse(T.plans, t), small = ease(T.shrinks - 0.1, T.shrinks + 0.8, t), sent = ease(T.sends - 0.1, T.sends + 1.0, t);
  const chips: ChipView[] = [];
  if (small > 0.004) for (let m = 0; m < L.machines; m++) for (let c = 0; c < L.cores; c++) for (let k = 0; k < N; k++) chips.push(chip(L, m, c, k, N, {show: 0.8 * small, lit: 0.5 * pulse(T.shrinks, t)}));
  return {
    ...base,
    machines: machines(L, {mem: ease(T.keeps - 0.1, T.keeps + 1.3, t)}),
    parts: base.parts.map((p) => (p.key.startsWith('total') ? {...p, glow: 0.8 * added * (1 - ease(T.plans - 0.5, T.plans + 0.3, t))} : p)),
    pane: {...pane, lines: pane.lines.map((l) => ({...l, gain: (l.gain ?? 1.7) + 1.1 * planned}))},
    paths: (base.paths ?? []).map((p) => (p.key.startsWith('trip') ? {...p, tint: AMBER, opacity: 0.55 * sent} : p)),
    chips,
  };
}

export function lawState(t: number, S: SparkTimes): ModelState {
  const T = S.law, on = (a: number) => ease(a - 0.05, a + 0.5, t);
  const row = L.frontZ + 1.5;                                // in front of the totals and their names
  const texts: TextView[] = [
    ...shrinkState(S.shrink.end, S).texts.filter((x) => x.opacity > 0.01),
    {key: 'law1', at: paneAt(L, -5.7, 1.42), style: 'count', align: 'left', text: 'plans before it moves', tint: '#e9e2ff', opacity: on(T.plans)},
    {key: 'law2', at: [-1.6, 0, -1.8], style: 'count', text: 'keeps the data it will need again', tint: '#c9f7da', opacity: on(T.keeps)},
    {key: 'law3', at: [-3.3, 0, row], style: 'count', text: 'shrinks what it must send', tint: '#c9f3ff', opacity: on(T.shrinks)},
    {key: 'law4', at: [2.9, 0, row], style: 'count', text: 'sends as little as it can', tint: '#ffe0b8', opacity: on(T.sends)},
    {key: 'law5', at: [2.9, 0, row + 0.5], style: 'count', text: 'across the network', tint: '#ffe0b8', opacity: on(T.across)},
  ];
  return sparkModel(lawSpark(t, S), texts);
}
