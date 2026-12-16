import {boomCamera, clamp, cueTime, ease, lerp, type CamKey, type CamPose, type Word} from '../../story/kit';
import type {ModelState, TextView} from '../../story/model';
import {AMBER, CAM, PART, archive as drawers, drawerAt, machineAt, machines, paneAt, partitions, shuffleArcs, yearLabels, type SparkState, type View} from '../../story/spark/model';
import {L, LAST_YEAR, QUESTION, QUESTION_V, YEAR0, sparkModel} from './stage';
import type {SparkTimes} from './times';

// Scene 1, Archive: the film's first thirty seconds. It starts on a dark table and ends where Rounds begins.
//   "Here is an archive"                                  close on one lit drawer, 2016: it slides open towards us
//   "a billion sales receipts"                            it is packed full: its columns light across it
//   "ten years of them, one drawer for each year"         it shuts as the camera pulls back; the other nine light; the years light in turn, 2016 to 2025
//   "And one simple question: how much did each region sell last year?"   the question hangs over the archive; the 2025 drawer answers "last year"
//   "One computer alone would take a long time."          one machine rises; one pile on it, barely growing
//   "So give the job to five machines"                    four more rise beside it
//   "with four cores each"                                each machine's four core lights, in turn
//   "Twenty cores should mean twenty times the speed."    twenty piles grow at once; "20 cores"
//   "It rarely does."                                     they stop, unfinished, and the cores go dim
//   "Most of the time does not go into the work."         "the work", in the work's colour (cyan)
//   "It goes into moving data between the work."          an amber arc from every machine to every other; "moving data", in amber
// The last two lines teach the series' two main colours. The piles' sizes are invented.

export type ArchiveTimes = Record<'start' | 'here' | 'billion' | 'ten' | 'question' | 'how' | 'last' | 'one' | 'long' | 'give' | 'five' | 'four' | 'twenty' | 'rarely' | 'work' | 'moving' | 'end', number>;
export function archiveTimes(words: Word[], start: number, end: number): ArchiveTimes {
  const c = (phrase: string, which = 0) => cueTime(words, phrase, start, which);
  return {
    start, here: c('Here is an archive'), billion: c('a billion sales', 1), ten: c('ten years of them'), question: c('one simple question'), how: c('how much did each'), last: c('last year'),
    one: c('One computer alone'), long: c('a long time', 1), give: c('So give the job'), five: c('five machines'), four: c('four cores each'), twenty: c('Twenty cores should'),
    rarely: c('It rarely does'), work: c('into the work', 2), moving: c('moving data'), end,
  };
}

const FIRST = 2;                                           // the one computer: the middle machine
/** How full each pile is when the work stops (invented; none is finished). */
export const reachOf = (m: number, c: number) => 0.46 + 0.2 * (((m * 7 + c * 3) % 5) / 4);

const view = (T: ArchiveTimes, t: number, v: View): CamKey => ({t, ...v, az: v.az - 0.22 * (t - T.start)});
export function archiveCamera(t: number, S: SparkTimes): CamPose {
  const T = S.archive;
  const near: View = {target: [drawerAt(L, 0)[0] + 0.75, 0.45, L.archiveZ + 0.7], az: 22, el: 31, dist: 6.4};   // close on the first drawer, the others running off into the dark
  const all: View = {target: [0, 1.25, -2.5], az: 5, el: 19, dist: 17.5};                      // all ten, and the air over them where the question will hang
  return boomCamera([
    {t: T.start, ...near},
    view(T, T.ten - 0.5, near), view(T, T.ten + 1.9, all), view(T, T.one - 0.4, all),
    view(T, T.long, CAM.whole(L)), view(T, T.end, CAM.whole(L)),
  ], t);
}

/** The model at time t. The scene after this one (Rounds) calls archiveState(S.archive.end, S). */
export function archiveSpark(t: number, S: SparkTimes): SparkState {
  const T = S.archive;
  const lit = (i: number) => (i === 0 ? 1 : ease(T.ten - 0.45 + i * 0.12, T.ten + 0.15 + i * 0.12, t));       // the first drawer is lit from the first frame
  const open = L.drawer.pull * ease(T.here, T.here + 1.4, t) * (1 - ease(T.ten - 0.3, T.ten + 1.0, t));
  // the machines: one, then five
  const up = (m: number) => (m === FIRST ? ease(T.one + 0.1, T.one + 1.1, t) : ease(T.five - 0.1 + 0.18 * Math.abs(m - FIRST), T.five + 0.9 + 0.18 * Math.abs(m - FIRST), t));
  const stop = ease(T.rarely - 0.25, T.rarely + 0.5, t);
  const blink = (c: number) => { const a = T.four + 0.2 + c * 0.2; return ease(a, a + 0.08, t) * (1 - ease(a + 0.16, a + 0.4, t)); };
  const alone = 0.1 * clamp((t - T.one - 1.2) / (T.twenty - T.one - 1.2));
  const fill = (m: number, c: number) => {
    const grown = reachOf(m, c) * clamp((t - T.twenty - 0.1) / (T.rarely - 0.45 - T.twenty - 0.1)) ** 0.8;
    return m === FIRST && c === 0 ? Math.max(alone, grown) : grown;
  };
  const working = (m: number, c: number) => (fill(m, c) > 0.004 ? 1 : 0);
  return {
    machines: machines(L, {
      show: (m) => up(m),
      work: (m, c) => Math.max(blink(c) * up(m), working(m, c)) * (1 - 0.82 * stop),
    }),
    parts: partitions(L, (m, c) => ({...PART.working, fill: fill(m, c), glow: 0.75 * (1 - 0.8 * stop)})),
    archive: drawers(L, {
      dim: (i) => 1 - lit(i), pull: (i) => (i === 0 ? open : 0),
      sweep: lerp(0, L.cols, clamp((t - T.billion + 0.2) / 1.3)),
    }),
  };
}

export function archiveState(t: number, S: SparkTimes): ModelState {
  const T = S.archive, spark = archiveSpark(t, S);
  const named = (i: number) => (i === 0 ? 1 : ease(T.ten - 0.05 + i * 0.25, T.ten + 0.2 + i * 0.25, t));
  const lastYear = ease(T.last - 0.05, T.last + 0.3, t) * (1 - ease(T.last + 1.0, T.last + 1.9, t));
  const texts: TextView[] = [
    ...yearLabels(L, YEAR0, {pull: (i) => spark.archive[i].pull, opacity: (i) => (1 - spark.archive[i].dim) * (0.22 + 0.78 * named(i)) * (1 - 0.45 * lastYear * (i === LAST_YEAR ? 0 : 1))}),
    {key: 'question', at: paneAt(L, 0, QUESTION_V), style: 'serif', text: QUESTION, world: 0.34 / 0.6, opacity: ease(T.how - 0.1, T.how + 0.8, t) * (1 - ease(T.rarely - 0.2, T.rarely + 0.8, t))},
    {key: 'cores', at: [0, 0, L.frontZ + 0.1], style: 'tally', text: '20', sub: 'cores', tint: '#c9f3ff', opacity: ease(T.twenty - 0.05, T.twenty + 0.4, t) * (1 - ease(T.rarely + 0.3, T.rarely + 1.2, t))},
    {key: 'theWork', at: [machineAt(L, 1)[0], 0, L.frontZ + 0.1], style: 'tag', text: 'the work', tint: '#9fe9ff', opacity: ease(T.work - 0.05, T.work + 0.45, t)},
    {key: 'movingData', at: [machineAt(L, 3)[0], 0, L.frontZ + 0.1], style: 'tag', text: 'moving data', tint: '#ffc98a', opacity: ease(T.moving - 0.05, T.moving + 0.45, t)},
  ];
  const arcs = shuffleArcs(L, (a, b) => ease(T.moving - 0.3 + 0.07 * (a * L.machines + b), T.moving + 0.7 + 0.07 * (a * L.machines + b), t), AMBER, 0.75);
  return {...sparkModel(spark, texts), beams: arcs};
}
