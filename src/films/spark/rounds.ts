import {boomCamera, clamp, cueTime, ease, lerp, mixHex, type CamKey, type CamPose, type Word} from '../../story/kit';
import type {ModelState, TextView, V3} from '../../story/model';
import {AMBER, CYAN, PART, STEEL, disk, machines, paneAt, partition, slotAt, type PartView, type SparkState, type View} from '../../story/spark/model';
import {archiveCamera, archiveSpark, archiveState, reachOf} from './archive';
import {L, sparkModel} from './stage';
import type {SparkTimes} from './times';

// Scene 2, Rounds: MapReduce. It starts on the last picture of Archive and ends where Objection begins.
//   "In 2004, Google described a way to put a whole cluster to work, called MapReduce."   "2004", "MapReduce"; Archive's arcs fade; every core lights and the piles grow full
//   "Hadoop soon made it free for everyone."                        "Hadoop"
//   "split a job into rounds, and at the end of every round"        the piles work; the disk slab appears across the front of the table
//   "write the results down to disk"                                every pile turns amber, crosses to the slab and sinks into it
//   "If a machine failed, nothing was lost."                        one machine goes dark; the slab glows; the machine comes back
//   "But many questions take many rounds."                          the piles climb back to their slots (amber, then cyan) and work
//   "everything down to disk, then everything back up again"        down again; up again
// The piles are the same twenty throughout: what a round costs is the trip, drawn in amber.

export type RoundsTimes = Record<'start' | 'y2004' | 'cluster' | 'mapreduce' | 'hadoop' | 'simple' | 'split' | 'every' | 'write' | 'failed' | 'lost' | 'many' | 'down2' | 'up2' | 'end', number>;
export function roundsTimes(words: Word[], start: number, end: number): RoundsTimes {
  const c = (phrase: string, which = 0) => cueTime(words, phrase, start, which);
  return {
    start, y2004: c('In 2004', 1), cluster: c('a whole cluster', 1), mapreduce: c('called MapReduce', 1), hadoop: c('Hadoop soon'), simple: c('It was simple'), split: c('split a job'),
    every: c('at the end of every'), write: c('write the results'), failed: c('a machine failed', 2), lost: c('nothing was lost'), many: c('But many questions'),
    down2: c('everything down to disk'), up2: c('then everything back up', 1), end,
  };
}

export const FAILED = 3;                                   // the machine that fails here (and goes dark again in Untidy)
const SLOTS = Array.from({length: L.machines * L.cores}, (_, i) => ({m: Math.floor(i / L.cores), c: i % L.cores, i}));
/** A pile on its way to the disk: down 0 in its slot .. 0.6 over the slab .. 1 sunk into it. */
export function toDisk(m: number, c: number, down: number): V3 {
  const a = slotAt(L, m, c), over = clamp(down / 0.6), e = over * over * (3 - 2 * over), sink = clamp((down - 0.6) / 0.4);
  return [lerp(a[0], a[0] * 0.86, e), lerp(a[1], 0.02, e) + Math.sin(Math.PI * over) * 0.55 - sink * (L.part.h + 0.08), lerp(a[2], L.disk.z, e)];
}

const view = (T: RoundsTimes, t: number, v: View): CamKey => ({t, ...v, az: v.az - 0.22 * (t - T.start)});
/** Lower and a little nearer than the whole table: the machines and the disk in front of them, the archive still in view. */
export const DISK_VIEW: View = {target: [0, 0.6, 0.5], az: 6, el: 30, dist: 20.8};
export function roundsCamera(t: number, S: SparkTimes): CamPose {
  const T = S.rounds, from = archiveCamera(S.archive.end, S).key;
  return boomCamera([{t: T.start, ...from}, view(T, T.split - 0.6, from), view(T, T.every + 0.6, DISK_VIEW), view(T, T.end, DISK_VIEW)], t);
}

/** How far down the piles are (0 in their slots, 1 in the disk), for a pile that sets off `late` seconds after the first. */
function downAt(T: RoundsTimes, t: number, pile: number) {
  const x = t - stagger(T) * pile, climb = Math.min(1.3, T.end - 0.25 - T.up2 - 0.1 - stagger(T) * 19);   // the last climb must be over before the scene ends
  return ease(T.write + 0.2, T.write + 1.7, x) - ease(T.many + 0.1, T.many + 1.5, x) + ease(T.down2 + 0.1, T.down2 + 1.1, x) - ease(T.up2 + 0.1, T.up2 + 0.1 + climb, x);
}
/** Seconds between one pile setting off and the next (twenty piles, in order). Shorter when the last sentences are short. */
const stagger = (T: RoundsTimes) => Math.max(0.012, Math.min(0.035, (T.end - T.up2 - 1.25) / 19, (T.up2 - T.down2 - 1.05) / 19));   // ...and all are down before the first climbs

/** The model at time t. The scene after this one (Objection) calls roundsState(S.rounds.end, S). */
export function roundsSpark(t: number, S: SparkTimes): SparkState {
  const T = S.rounds, base = archiveSpark(S.archive.end, S);
  const grown = ease(T.cluster - 0.1, T.cluster + 1.9, t), dark = ease(T.failed - 0.15, T.failed + 0.3, t) * (1 - ease(T.lost + 0.7, T.lost + 1.5, t));
  // work is done while the piles are in their slots: after "to work", in each round, and at the end
  const round = ease(T.cluster, T.cluster + 0.8, t) * (1 - 0.55 * ease(T.hadoop, T.hadoop + 1.2, t)) + 0.55 * ease(T.split, T.split + 0.6, t);
  const parts: PartView[] = SLOTS.map(({m, c, i}) => {
    const down = downAt(T, t, i), home = 1 - ease(0.02, 0.2, down);
    return partition(L, m, c, {...PART.working, fill: lerp(reachOf(m, c), 1, grown), tint: mixHex(CYAN, AMBER, ease(0.02, 0.16, down)),
      glow: lerp(0.15, 0.25 + 0.6 * clamp(round) * home, grown), dim: m === FAILED ? dark * home : 0}, toDisk(m, c, down));
  });
  const inDisk = downAt(T, t, 10), safe = ease(T.lost - 0.1, T.lost + 0.4, t) * (1 - ease(T.lost + 0.9, T.lost + 1.8, t));
  return {
    ...base,
    machines: machines(L, {work: (m, c) => lerp(0.18, (1 - ease(0.02, 0.2, downAt(T, t, m * L.cores + c))) * (0.35 + 0.65 * clamp(round)), grown) * (m === FAILED ? 1 - dark : 1), dark: (m) => (m === FAILED ? dark : 0)}),
    parts,
    disks: [disk(L, ease(T.every - 0.2, T.every + 1.2, t), clamp(0.15 + 0.5 * inDisk + 0.5 * safe))],
  };
}

export function roundsState(t: number, S: SparkTimes): ModelState {
  const T = S.rounds, before = archiveState(S.archive.end, S), gone = 1 - ease(T.start + 0.1, T.start + 1.2, t);
  const fade = (a: number, b: number, len = 0.5) => ease(a, a + len, t) * (1 - ease(b - len, b, t));
  const texts: TextView[] = [
    ...before.texts.filter((x) => x.key.startsWith('yearText')),
    ...before.texts.filter((x) => x.key === 'theWork' || x.key === 'movingData').map((x) => ({...x, opacity: x.opacity * gone})),
    {key: 'y2004', at: paneAt(L, -3.9, 1.44), style: 'count', align: 'left', text: '2004', tint: STEEL, opacity: fade(T.y2004 - 0.1, T.simple)},
    {key: 'mapreduce', at: paneAt(L, -3.9, 1.0), style: 'side', align: 'left', text: 'MapReduce', opacity: fade(T.mapreduce - 0.1, T.simple)},
    {key: 'hadoop', at: paneAt(L, 0.4, 1.0), style: 'side', align: 'left', text: 'Hadoop', opacity: fade(T.hadoop - 0.1, T.simple)},
  ];
  return {...sparkModel(roundsSpark(t, S), texts), beams: before.beams.map((b) => ({...b, opacity: b.opacity * gone}))};
}
