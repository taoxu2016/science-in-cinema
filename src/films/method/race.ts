import {boomCamera, clamp, cueTime, ease, lerp, mixHex, type CamKey, type CamPose, type Word} from '../../story/kit';
import {AMBER, CYAN, type ModelState, type SparkView, type StripView, type TextView, type V3} from '../../story/model';
import {countCamera, countState} from './count';
import {FLOOR, bump, mixV} from './row';
import type {MethodTimes} from './times';

// Scene 7, Race: Bentley's unfair race. It starts on the last picture of Count.
//   "In 1984 Jon Bentley, at Bell Laboratories"        Count's far view goes; his name (no photograph: he is not one of the film's four)
//   "stages the race as unfairly as he can"            two lanes are drawn on the table, from a start line to a finish line
//   "In one lane, a Cray-1 supercomputer"              the light, the film's machine, takes the far lane and grows large
//   "running a clumsy method"                          that lane turns amber
//   "In the other, a Radio Shack home computer"        a small light takes the near lane
//   "running a good one"                               that lane turns cyan
//   "The job: find the highest-scoring stretch in a row of numbers"   a row of numbers; its best stretch lights and is underlined
//   "On a thousand numbers the supercomputer wins, three seconds to twenty"   both lights run; the large one is home in 3 parts of the small one's 20
//   "At a million, the home computer needs five and a half hours"    again: the small light crosses its lane
//   "The supercomputer would need ninety-five years"   the large light has not visibly left the start
//   "So the method wins"                               the cyan lane glows
// Rule 2: no tiles in this scene. Bentley published times, not counts, and only the four spoken times are shown.
// A lane is the whole job, whatever its size: how far a light has come is how much of the job is done, at a steady rate.

export type RaceTimes = Record<'start' | 'bentley' | 'bell' | 'stages' | 'one' | 'cray' | 'clumsy' | 'other' | 'radio' | 'good' | 'job' | 'highest' | 'row' | 'thousand' | 'numbers' | 'wins' | 'three' | 'twenty'
  | 'million' | 'needs' | 'five' | 'would' | 'ninety' | 'so' | 'won' | 'end', number>;
export function raceTimes(words: Word[]): RaceTimes {
  const first = cueTime(words, 'In 1984 Jon Bentley');
  const c = (phrase: string, which = 0) => cueTime(words, phrase, first, which);
  return {
    start: first - 0.07, bentley: c('Jon Bentley'), bell: c('Bell Laboratories'), stages: c('stages the race'), one: c('In one lane'), cray: c('In one lane a', 3) + 0.16, clumsy: c('running a clumsy method', 2),
    other: c('In the other'), radio: c('Radio Shack'), good: c('running a good one', 2), job: c('The job'), highest: c('highest-scoring stretch'), row: c('row of numbers'),
    thousand: c('On a thousand numbers', 2), numbers: c('On a thousand numbers', 3), wins: c('supercomputer wins', 1), three: c('three seconds'), twenty: c('to twenty', 1),
    million: c('At a million'), needs: c('home computer needs', 2), five: c('five and a half hours'), would: c('would need'), ninety: c('ninety-five years'), so: c('So the method wins'), won: c('So the method wins', 3),
    end: c('Now ask the same cards') - 0.07,
  };
}

// ---- the two lanes
const X0 = -6.0, X1 = 4.0, FAR_Z = 0.8, NEAR_Z = 4.6, LANE_W = 0.44, HANG = 0.55;   // start and finish; the supercomputer's lane and the home computer's; how high a light hangs
// (Both lanes lie in front of the table's middle. A strip behind it is drawn before the table's pool of light, which then dulls it.)
const TRACK = '#7f909b', PALE = '#e6f1f7';
/** Bentley's four times, in seconds: the Cray-1 and the home computer, on a thousand numbers and on a million. */
const YEAR = 365.25 * 24 * 3600;
const TOOK = {thousand: {cray: 3, home: 20}, million: {cray: 95 * YEAR, home: 5.4 * 3600}};

// ---- the job: a row of numbers, and its highest-scoring stretch. Invented for the picture (they are not Bentley's example).
export const SCORES = [3, -5, 6, -2, 7, 4, -12, 5, -3, 8, -6, 2];
/** The stretch of a row with the highest total, found by trying every stretch: [first, last, total]. It must be the only one. */
export function best(row: number[]): [number, number, number] {
  let top: [number, number, number] = [0, 0, row[0]], ties = 0;
  for (let i = 0; i < row.length; i++) for (let j = i, sum = 0; j < row.length; j++) {
    sum += row[j];
    if (sum > top[2]) { top = [i, j, sum]; ties = 0; } else if (sum === top[2] && (i !== top[0] || j !== top[1])) ties++;
  }
  if (ties) throw new Error('The row of numbers has more than one highest-scoring stretch');
  return top;
}
const BEST = best(SCORES);
const JOB_Z = -3.1, scoreX = (i: number) => lerp(X0 + 0.25, X1 - 0.6, i / (SCORES.length - 1));

const view = (T: RaceTimes, t: number, v: Omit<CamKey, 't'>): CamKey => ({t, ...v, az: v.az - 0.22 * (t - T.start)});
export function raceCamera(t: number, S: MethodTimes): CamPose {
  const T = S.race, from = countCamera(S.count.end, S).key;
  const lanes: Omit<CamKey, 't'> = {target: [0.1, 0.2, 1.25], az: 2, el: 40, dist: 25.5};
  const close: Omit<CamKey, 't'> = {target: [0.1, 0.2, 1.25], az: 5, el: 40, dist: 24.3};   // a slow move in, all through the race
  return boomCamera([{t: T.start, ...from}, view(T, T.start + 3.0, lanes), view(T, T.end, close)], t, 24, 0.22);
}

/** How far each light has come along its lane (0 to 1), and when each race starts and the home computer finishes it. */
function progress(T: RaceTimes, t: number) {
  const go1 = T.numbers, in1 = T.twenty + 0.05, go2 = T.million + 0.95, in2 = T.five + 0.3;
  const run = (go: number, home: number, took: {cray: number; home: number}) => ({cray: clamp(((t - go) / (home - go)) * (took.home / took.cray)), home: clamp((t - go) / (home - go))});
  const second = t >= T.million + 0.35;                                   // by then both lights are on their way back to the start
  return {...(second ? run(go2, in2, TOOK.million) : run(go1, in1, TOOK.thousand)), go1, in1, go2, in2, crayIn1: go1 + ((in1 - go1) * TOOK.thousand.cray) / TOOK.thousand.home};
}

export function raceState(t: number, S: MethodTimes): ModelState {
  const T = S.race, base = countState(S.count.end, S), pose = raceCamera(t, S), mid = pose.lookAt;
  const gone = 1 - ease(T.start + 0.1, T.start + 0.9, t);                  // Count's picture goes: the areas, the table's edge, the small row
  const uprights = gone > 0.01 ? base.uprights!.map((u) => ({...u, show: u.show * gone})) : [];
  const strips: StripView[] = base.strips.map((s) => ({...s, opacity: s.opacity * gone})).filter((s) => s.opacity > 0.01);

  // ---- the lanes: drawn from the start line to the finish line; each takes its method's colour when the method is named
  const drawn = ease(T.stages + 0.1, T.stages + 1.3, t), P = progress(T, t);
  const clumsy = ease(T.clumsy - 0.1, T.clumsy + 0.6, t), good = ease(T.good - 0.1, T.good + 0.6, t), won = bump(T.won + 0.15, 0.5, 1.2, t), settled = ease(T.won - 0.3, T.won + 0.5, t);
  const again = 1 - bump(T.million + 0.3, 0.4, 0.5, t);                    // between the races the lit stretches go out
  if (drawn > 0.01) {
    const post = (key: string, x: number, f: number): StripView => ({key, a: [x, FAR_Z - 0.75], b: [x, NEAR_Z + 0.75], f, y: 0.02, w: 0.07, color: PALE, to: PALE, mix: 0, gain: 1.1, opacity: 0.85 * ease(0, 0.1, f)});
    strips.push(post('start-line', X0 - LANE_W / 2 - 0.1, ease(T.stages + 0.1, T.stages + 0.6, t)), post('finish-line', X1 + LANE_W / 2 + 0.1, ease(T.stages + 0.9, T.stages + 1.4, t)));
    // a lane: the stretch its machine has done, lit, and the rest of it. (Two strips end to end, never one over the other.)
    const laneOf = (key: string, z: number, p: number, tint: string, named: number, dim: number, bright: number) => {
      const run = p > 0.004, xp = lerp(X0, X1, p), from = run ? xp + LANE_W : X0;
      if (from < X1) strips.push({key: `lane-${key}`, a: [from, z], b: [X1, z], f: run ? 1 : drawn, y: 0.01, w: LANE_W, color: TRACK, to: tint, mix: named, gain: dim, opacity: 0.9 * ease(0, 0.08, drawn)});
      if (run) strips.push({key: `done-${key}`, a: [X0, z], b: [xp, z], f: 1, y: 0.01, w: LANE_W, color: tint, to: tint, mix: 0, gain: lerp(dim, bright, again), opacity: 0.9});
    };
    laneOf('far', FAR_Z, P.cray, AMBER, clumsy, 0.2 * lerp(1, 0.75, settled), 0.8);
    laneOf('near', NEAR_Z, P.home, CYAN, good, 0.2 + 0.12 * won, 0.8 + 0.5 * won);
  }

  // ---- the job: a row of numbers; its highest-scoring stretch lights and is underlined. When the race starts the example dims.
  const jobOn = (i: number) => ease(T.job + 0.1 + i * 0.05, T.job + 0.4 + i * 0.05, t), found = ease(T.highest - 0.05, T.highest + 0.6, t), past = ease(T.thousand - 0.3, T.thousand + 0.4, t);
  const inBest = (i: number) => i >= BEST[0] && i <= BEST[1];
  if (found > 0.01) strips.push({key: 'best', a: [scoreX(BEST[0]) - 0.34, JOB_Z + 0.5], b: [scoreX(BEST[1]) + 0.34, JOB_Z + 0.5], f: found, y: 0.02, w: 0.07, color: PALE, to: PALE, mix: 0, gain: 1.2, opacity: lerp(1, 0.45, past)});

  // ---- the lights. The large one is the light the film has had from the start: the machine. The small one is new.
  const was = base.sparks![0], dive = ease(T.start + 0.2, T.start + 3.0, t), grown = ease(T.cray - 0.1, T.cray + 0.7, t);
  const wait: V3 = [X0 - 1.0, 1.25, (FAR_Z + NEAR_Z) / 2], toLane = ease(T.one + 0.05, T.one + 0.8, t), back = ease(T.million + 0.3, T.million + 0.9, t);
  const along = (p: number, z: number, lift = 0): V3 => [lerp(X0, X1, p), HANG + lift, z];
  // the first race, then back to the start for the second (a light is lifted over its lane on the way back)
  const place = (p: number, z: number): V3 => (t < T.million + 0.3 || t >= T.million + 0.9 ? along(p, z) : mixV(along(1, z), along(0, z, 0.5 * Math.sin(Math.PI * back)), back));
  let cray: V3 = mixV(was.at, wait, dive);
  if (t >= T.one) cray = mixV(wait, along(0, FAR_Z), toLane);
  if (t >= P.go1) cray = place(P.cray, FAR_Z);
  const homeOn = ease(T.other + 0.15, T.other + 0.7, t), home = t >= P.go1 ? place(P.home, NEAR_Z) : along(0, NEAR_Z);
  const hum = 0.86 + 0.14 * Math.sin(2 * Math.PI * 9 * t), tick = 0.78 + 0.22 * (0.5 + 0.5 * Math.sin(2 * Math.PI * 0.9 * (t - T.other)));   // the fast machine hums; the slow one beats
  const crayShow = lerp(was.show, 1, dive) * lerp(1, hum, grown), crayR = lerp(lerp(was.r!, 0.085, dive), 0.15, grown), crayPool = lerp(lerp(was.pool!, 1.4, dive), 2.2, grown);
  const pool = (key: string, at: V3, show: number, size: number): SparkView => ({key, at: [at[0], FLOOR + 0.04, at[2]], show: 0.5 * show, tint: '#ffe9cc', r: 0.004, pool: size});   // the light it throws on its lane
  const wasPool = base.sparks![1], crayPoolNow = pool('machine-pool', cray, crayShow, crayPool * 1.05);
  const sparks: SparkView[] = [
    {...was, at: cray, show: clamp(crayShow, 0, 1.2), r: crayR, pool: crayPool, orb: true},
    {...wasPool, at: mixV(wasPool.at, crayPoolNow.at, dive), show: lerp(wasPool.show, crayPoolNow.show, dive), pool: lerp(wasPool.pool!, crayPoolNow.pool!, dive)},
    {key: 'home', at: home, show: homeOn * tick * (1 + 0.25 * won), tint: '#fff3e0', r: 0.06, pool: 1.0, orb: true},
    pool('home-pool', home, homeOn * tick, 1.1),
  ];

  // ---- the words: his name; a machine and a method over each lane's start; a time beyond each lane's finish
  const lane = (z: number): V3 => [X0 + 1.4, 0, z], clock = (z: number): V3 => [X1 + LANE_W / 2 + 0.45, 0, z];
  const first = 1 - ease(T.million - 0.15, T.million + 0.2, t), times1 = 1 - ease(T.million + 0.3, T.million + 0.75, t);   // "a thousand numbers" goes before "a million" comes in its place; the first race's times go as the lights go back
  const texts: TextView[] = [
    ...base.texts.map((x) => ({...x, opacity: x.opacity * (1 - ease(T.start + 0.05, T.start + 0.6, t))})).filter((x) => x.opacity > 0.01),
    {key: 'bentley', at: mid, dy: -418, opacity: ease(T.bentley - 0.05, T.bentley + 0.45, t), style: 'name', text: 'Jon Bentley'},
    {key: 'bell', at: mid, dy: -372, opacity: ease(T.bell - 0.05, T.bell + 0.45, t), style: 'tag', text: 'Bell Laboratories · 1984'},
    {key: 'cray', at: lane(FAR_Z), dy: -84, align: 'left', opacity: ease(T.cray - 0.05, T.cray + 0.45, t), style: 'side', text: 'Cray-1 supercomputer'},
    {key: 'clumsy', at: lane(FAR_Z), dy: -40, align: 'left', opacity: ease(T.clumsy - 0.05, T.clumsy + 0.45, t), style: 'side', text: '', sub: 'a clumsy method', tint: AMBER},
    {key: 'radio', at: lane(NEAR_Z), dy: -84, align: 'left', opacity: ease(T.radio - 0.05, T.radio + 0.45, t), style: 'side', text: 'Radio Shack home computer'},
    {key: 'good', at: lane(NEAR_Z), dy: -40, align: 'left', opacity: ease(T.good - 0.05, T.good + 0.45, t), style: 'side', text: '', sub: 'a good method', tint: CYAN},
    {key: 'job', at: [scoreX(0) - 0.2, 0, JOB_Z], dy: -50, align: 'left', opacity: ease(T.job - 0.05, T.job + 0.4, t) * lerp(1, 0.6, past), style: 'credit', text: 'the job'},
    ...SCORES.map((n, i): TextView => ({key: `score${i}`, at: [scoreX(i), 0, JOB_Z], opacity: jobOn(i) * lerp(1, inBest(i) ? 1 : 0.42, found) * lerp(1, 0.6, past), style: 'count',
      text: n < 0 ? `−${-n}` : String(n), tint: inBest(i) ? mixHex('#cfe0ea', '#fff4e2', found) : '#cfe0ea'})),
    {key: 'size1', at: clock(JOB_Z), align: 'left', opacity: ease(T.thousand - 0.05, T.thousand + 0.4, t) * first, style: 'tag', text: 'a thousand numbers'},
    {key: 'size2', at: clock(JOB_Z), align: 'left', opacity: ease(T.million + 0.3, T.million + 0.75, t), style: 'tag', text: 'a million'},
    {key: 'three', at: clock(FAR_Z), align: 'left', opacity: ease(T.three - 0.05, T.three + 0.4, t) * times1, style: 'side', text: 'three seconds'},
    {key: 'twenty', at: clock(NEAR_Z), align: 'left', opacity: ease(P.in1 - 0.05, P.in1 + 0.35, t) * times1, style: 'side', text: 'twenty seconds'},
    {key: 'hours', at: clock(NEAR_Z), align: 'left', opacity: ease(P.in2 - 0.05, P.in2 + 0.4, t), style: 'side', text: 'five and a half hours'},
    {key: 'years', at: clock(FAR_Z), align: 'left', opacity: ease(T.ninety - 0.05, T.ninety + 0.45, t), style: 'side', text: 'ninety-five years'},
  ];
  return {...base, uprights, strips, sparks, stands: [], texts};
}
