import {boomCamera, cueTime, ease, lerp, mixHex, type CamKey, type CamPose, type Word} from '../../story/kit';
import type {ModelState} from '../../story/model';
import {CYAN, PART, RED, machines, partitions, type SparkState, type View} from '../../story/spark/model';
import {lawCamera, lawSpark, lawState} from './law';
import {FAILED} from './rounds';
import {L, sparkModel} from './stage';
import type {SparkTimes} from './times';

// Scene 9, Untidy: the cliffhanger, and the hand-off to the tutorials. It starts on the last picture of Law.
//   "That is the tidy version."                              Law's words, small numbers, lines and totals go
//   "Real data is rarely tidy."                              the twenty piles are back in their slots, working
//   "Sometimes most of a year lands in one partition."       one pile swells (red, hatched) while the others shrink: the same data, badly shared
//   "Sometimes a machine goes dark halfway through."         one machine goes dark, its piles with it; its recipes stay lit on the pane
//   "This series opens the machine, one part at a time."     everything dims but the pane
//   "And it starts where Spark starts: with the plan."       the camera goes to the pane; the plan brightens, and holds to the end
// The swollen pile holds ten times a fair share and the others half a share each (invented; the piles' volumes show it).

export type UntidyTimes = Record<'start' | 'real' | 'most' | 'dark' | 'series' | 'plan' | 'end', number>;
export function untidyTimes(words: Word[], start: number, end: number): UntidyTimes {
  const c = (phrase: string, which = 0) => cueTime(words, phrase, start, which);
  return {start, real: c('Real data is rarely'), most: c('most of a year'), dark: c('a machine goes dark', 2), series: c('This series opens'), plan: c('with the plan'), end};
}

export const SKEWED = {m: 1, c: 2};                        // the partition that most of the year lands in
/** Close on the pane alone: the last picture of the film. */
export const PLAN_VIEW: View = {target: [0, 1.95, -2.7], az: 3, el: 13, dist: 15.2};
const view = (T: UntidyTimes, t: number, v: View): CamKey => ({t, ...v, az: v.az - 0.22 * (t - T.start)});
export function untidyCamera(t: number, S: SparkTimes): CamPose {
  const T = S.untidy, from = lawCamera(S.law.end, S).key;
  return boomCamera([{t: T.start, ...from}, view(T, T.series + 0.2, from), view(T, T.plan + 1.2, PLAN_VIEW), view(T, T.end, PLAN_VIEW)], t);
}

export function untidySpark(t: number, S: SparkTimes): SparkState {
  const T = S.untidy, base = lawSpark(S.law.end, S), pane = base.pane!;
  const away = 1 - ease(T.start + 0.1, T.start + 1.3, t), back = ease(T.real - 0.2, T.real + 1.0, t);
  const skew = ease(T.most - 0.1, T.most + 1.9, t), dark = ease(T.dark - 0.1, T.dark + 0.5, t), last = ease(T.plan - 0.2, T.plan + 1.0, t);
  const dim = 0.9 * ease(T.series, T.series + 1.8, t);      // the piles take it twice over (their own dim as well), or the red one still outshines the plan
  return {
    ...base,
    dim,
    machines: machines(L, {mem: away, work: (m) => back * (m === FAILED ? 1 - dark : 1) * 0.8, dark: (m) => (m === FAILED ? dark : 0)}),
    parts: [
      ...base.parts.filter((p) => p.key.startsWith('total')).map((p) => ({...p, fill: away})),
      ...partitions(L, (m, c) => (m === SKEWED.m && c === SKEWED.c
        ? {...PART.working, fill: back, size: lerp(1, 10, skew), tint: mixHex(CYAN, RED, ease(0.15, 0.7, skew)), hatch: ease(0.3, 0.9, skew), glow: 0.5 * (1 - dim), dim}
        : {...PART.working, fill: back, size: lerp(1, 0.5, skew), glow: 0.5 * (m === FAILED ? 1 - dark : 1) * (1 - dim), dim: Math.max(dim, m === FAILED ? dark : 0)})),
    ],
    pane: {...pane, lines: pane.lines.map((l) => ({...l, gain: (l.gain ?? 1.7) + 1.0 * last})), nodes: pane.nodes.map((n) => (n.shape === 'card' && n.key.startsWith(`card${FAILED}-`) ? {...n, lit: dark} : n))},
    paths: (base.paths ?? []).map((p) => (p.key.startsWith('trip') ? {...p, opacity: (p.opacity ?? 1) * away} : p)),
    chips: (base.chips ?? []).map((c) => ({...c, show: c.show * away})).filter((c) => c.show > 0.004),
  };
}

export function untidyState(t: number, S: SparkTimes): ModelState {
  const T = S.untidy, spark = untidySpark(t, S), away = 1 - ease(T.start + 0.1, T.start + 1.3, t), dim = spark.dim ?? 0;
  const texts = lawState(S.law.end, S).texts.map((x) => (x.key === 'question' ? x : x.key.startsWith('yearText') ? {...x, opacity: x.opacity * (1 - 0.85 * dim)} : {...x, opacity: x.opacity * away}));
  return sparkModel(spark, texts);
}
