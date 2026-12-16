import {boomCamera, clamp, cueTime, ease, lerp, mixHex, type CamKey, type CamPose, type Word} from '../../story/kit';
import type {ModelState, TextView, V3} from '../../story/model';
import {AMBER, CAM, CYAN, MONEY, PART, VIOLET, chip, chipAt, machineAt, machines, partitions, totalAt, totals,
  type ChipView, type PathView, type SparkState, type View} from '../../story/spark/model';
import {CATCH_END_VIEW, catchEndSpark, catchEndState} from './catch';
import {L, sparkModel} from './stage';
import type {SparkTimes} from './times';

// Scene 7, Shrink. It starts on the last picture of Catch (catch.ts) and ends where Law begins.
//   "One trip is left."                                             the table as Catch left it: a working pile in every slot
//   "To add up a region, its numbers have to meet"                  five dashed outlines in front of the machines, one for each region, named
//   "and that takes one more shuffle"                               a dashed line from every machine to every outline; "shuffle"
//   "So before anything leaves, each partition adds up its own"     close on one machine: each pile sinks, and leaves
//   "five small numbers, one for each region"                       five small numbers lying where it was; they light in turn
//   "Twenty partitions, a hundred small numbers."                   the whole table; "100 small numbers"
//   "That is all that crosses the network."                         the small numbers turn amber and cross, along lines now amber
//   "And out of them come five totals."                             five green bars rise as they land
// Region names and the bars' heights are invented example data.

export const REGIONS = ['North', 'South', 'East', 'West', 'Central'], N = REGIONS.length;
export const HEIGHTS = [1.0, 0.65, 1.25, 0.85, 0.5], PITCH = 1.5;
const CLOSE = 2;        // the bars; how far apart; the machine the camera goes close on

export type ShrinkTimes = Record<'start' | 'meet' | 'more' | 'shuffle' | 'before' | 'each' | 'five' | 'region' | 'twenty' | 'hundred' | 'crosses' | 'totals' | 'end', number>;
export function shrinkTimes(words: Word[], start: number, end: number): ShrinkTimes {
  const c = (phrase: string, which = 0) => cueTime(words, phrase, start, which);
  return {
    start, meet: c('its numbers have to meet'), more: c('takes one more shuffle'), shuffle: c('one more shuffle', 2), before: c('So before anything'), each: c('each partition adds up'),
    five: c('five small numbers'), region: c('one for each region'), twenty: c('Twenty partitions'), hundred: c('a hundred small numbers', 1), crosses: c('crosses the network'),
    totals: c('five totals'), end,
  };
}

const SLOTS = Array.from({length: L.machines * L.cores}, (_, i) => ({m: Math.floor(i / L.cores), c: i % L.cores, i}));
/** When a partition adds up its own: the machine the camera is on first, then its neighbours, and outwards. */
const sumAt = (T: ShrinkTimes, m: number, c: number) => T.each + 0.15 + Math.abs(m - CLOSE) * 0.42 + c * 0.14;
/** When a small number leaves its slot, and how long it is on its way. */
const leaveAt = (T: ShrinkTimes, i: number, k: number) => T.crosses + 0.3 + i * 0.05 + k * 0.09, TRIP = 1.0;
const landing = (r: number): V3 => { const at = totalAt(L, r, N, PITCH); return [at[0], 0.08, at[2]]; };

const view = (T: ShrinkTimes, t: number, v: View): CamKey => ({t, ...v, az: v.az - 0.22 * (t - T.start)});
export function shrinkCamera(t: number, S: SparkTimes): CamPose {
  const T = S.shrink, whole = CAM.whole(L), close = CAM.machine(L, CLOSE);
  return boomCamera([
    {t: T.start, ...CATCH_END_VIEW},
    view(T, T.before, whole), view(T, T.each + 0.1, close), view(T, T.region + 0.2, close),
    view(T, T.twenty + 0.6, whole), view(T, T.end, whole),
  ], t);
}

export function shrinkSpark(t: number, S: SparkTimes): SparkState {
  const T = S.shrink, base = catchEndSpark(S);
  const landed = (r: number) => SLOTS.reduce((n, {i}) => n + ease(leaveAt(T, i, r) + TRIP - 0.12, leaveAt(T, i, r) + TRIP + 0.3, t), 0) / SLOTS.length;
  // a small number: it appears as its pile sinks, lights when it is counted, turns amber and crosses, and is gone into its total
  const chips: ChipView[] = [];
  for (const {m, c, i} of SLOTS) for (let k = 0; k < N; k++) {
    const born = sumAt(T, m, c) + 0.25 + k * 0.05, go = leaveAt(T, i, k), u = clamp((t - go) / TRIP), e = u * u * (3 - 2 * u);
    const home = chipAt(L, m, c, k, N), to = landing(k);
    const counted = ease(T.five + k * 0.24, T.five + k * 0.24 + 0.12, t) * (1 - ease(T.five + k * 0.24 + 0.3, T.five + k * 0.24 + 0.9, t));
    const show = ease(born, born + 0.35, t) * (1 - ease(0.88, 1, u));
    if (show > 0.004) chips.push(chip(L, m, c, k, N, {
      show, lit: Math.max(counted, 1 - ease(born + 0.2, born + 0.9, t), 0.3 * Math.sin(Math.PI * u)), tint: mixHex(CYAN, AMBER, ease(0, 0.12, u)),
      at: [lerp(home[0], to[0], e), lerp(home[1], to[1], e) + Math.sin(Math.PI * u) * 0.75, lerp(home[2], to[2], e)],
    }));
  }
  // the shuffle: planned (dashed violet) from every machine to every total, then amber while the small numbers cross
  const drawn = (m: number, r: number) => ease(T.more + 0.1 + 0.05 * (m * N + r), T.more + 0.9 + 0.05 * (m * N + r), t);
  const crossing = ease(T.crosses + 0.1, T.crosses + 0.6, t), over = ease(T.totals + 0.5, T.totals + 1.5, t);
  const quiet = ease(T.before + 0.2, T.before + 1.2, t) * (1 - ease(T.region + 0.5, T.region + 1.6, t));          // fainter while the camera is close on one machine
  const paths: PathView[] = [...(base.paths ?? [])];
  for (let m = 0; m < L.machines; m++) for (let r = 0; r < N; r++) {
    const a = machineAt(L, m);
    paths.push({key: `trip${m}-${r}`, pts: [[a[0], L.bench.h + 0.01, a[2] + L.bench.d / 2], landing(r)], f: drawn(m, r), tint: mixHex(VIOLET, AMBER, crossing), opacity: (0.42 + 0.1 * crossing) * (1 - 0.85 * quiet) * (1 - over), w: 0.013});
  }
  return {
    ...base,
    machines: machines(L, {work: (m, c) => lerp(lerp(1, 0.3, ease(sumAt(T, m, c), sumAt(T, m, c) + 0.8, t)), 0, ease(leaveAt(T, m * L.cores + c, 0), leaveAt(T, m * L.cores + c, N - 1) + 0.2, t))}),
    parts: [
      ...partitions(L, (m, c) => ({...PART.working, glow: 0.7, fill: 1 - ease(sumAt(T, m, c), sumAt(T, m, c) + 0.8, t)})),
      ...totals(L, HEIGHTS, (r) => {
        const planned = ease(T.meet + 0.1 + r * 0.22, T.meet + 0.6 + r * 0.22, t), fill = landed(r);
        return {plan: planned * (1 - 0.75 * quiet) * (1 - ease(0.9, 1, fill)), fill, tint: MONEY, glow: 0.5 * Math.sin(Math.PI * clamp(fill))};
      }, PITCH),
    ],
    paths, chips,
  };
}

/** The model at time t. The scene after this one (Law) calls shrinkState(S.shrink.end, S). */
export function shrinkState(t: number, S: SparkTimes): ModelState {
  const T = S.shrink, spark = shrinkSpark(t, S);
  const made = SLOTS.reduce((n, {m, c}) => n + (t >= sumAt(T, m, c) + 0.5 ? N : 0), 0);
  const texts: TextView[] = [
    ...catchEndState(S).texts,
    ...REGIONS.map((name, r): TextView => ({key: `region${r}`, at: [totalAt(L, r, N, PITCH)[0], 0, L.frontZ + 0.5], style: 'count', text: name, tint: '#d7e3ea',
      opacity: ease(T.meet + 0.2 + r * 0.22, T.meet + 0.7 + r * 0.22, t) * (1 - 0.9 * ease(T.before + 0.3, T.before + 1.2, t) * (1 - ease(T.region + 0.6, T.region + 1.6, t)))})),
    {key: 'shuffle', at: [machineAt(L, 0)[0] + 0.1, 0, L.frontZ + 0.2], style: 'tag', text: 'shuffle', tint: mixHex('#e9e2ff', '#ffe0b8', ease(T.crosses + 0.1, T.crosses + 0.6, t)),
      opacity: ease(T.shuffle - 0.05, T.shuffle + 0.45, t) * (1 - ease(T.before + 0.3, T.before + 1.0, t) * (1 - ease(T.twenty, T.twenty + 0.8, t))) * (1 - ease(T.totals + 0.5, T.totals + 1.3, t))},
    {key: 'hundred', at: [machineAt(L, L.machines - 1)[0] + 0.1, 0, L.frontZ + 0.2], style: 'tally', text: String(Math.min(made, SLOTS.length * N)), sub: 'small numbers', tint: '#c9f3ff',
      opacity: ease(T.hundred - 0.1, T.hundred + 0.4, t) * (1 - ease(T.crosses + 0.5, T.crosses + 1.4, t))},
  ];
  return sparkModel(spark, texts);
}
