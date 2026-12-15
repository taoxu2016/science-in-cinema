import {boomCamera, clamp, cueTime, ease, lerp, type CamKey, type CamPose, type Word} from '../../story/kit';
import {CYAN, benchTopY, pullFor, type BeamView, type BenchView, type CardView, type ChipView, type ModelState, type SparkView, type StandView, type TextView, type V3} from '../../story/model';
import {LONGS, PIECES, PITCH, QUEUE_X, SHORT_LEN, caseCamera, caseState} from './case';
import {BACK_Z, BENCH, CARD_D, CORE, KINDS, LANE, OLD, OLD_CELLS, PAD_X, bump, cardLen, hop, mixV, padAt, spot, tabAt} from './workshop';
import type {FasterTimes} from './times';

// Scene 6, Line: the answer.
//   "If every instruction is the same size"            the waiting cards, which were not, become one size
//   "and made of the same few steps"                   the six drawers open on lists of three, four and five; all become the same five
//   "the bench can become a line"                      the five steps leave the drawers and settle along the bench, which stretches: five stations
//   "One instruction moves on to the next station"     the first card does
//   "and another starts behind it"                     the second card does
//   "Several are in work at once"                      five cards on the line, and one finished at every beat
//   "The line itself was not a new idea"               the other machine's bench stretches into a line too
//   "almost nothing on it needs special handling"      on the old line a card stops while its drawer is opened and its long list worked; behind it, the next one waits
//   "At Berkeley, and at Stanford under John Hennessy, students build chips this way. They work."   two chips, each with the line on it, running
//   "at a small company called Acorn, Sophie Wilson and Steve Furber finish a simple processor of their own"   a third chip
// This file is the choreography (plain numbers). ModelScene.tsx only draws what it says.

export type LineTimes = Record<'start' | 'answer' | 'same' | 'size' | 'made' | 'same2' | 'steps' | 'bench' | 'become' | 'line' | 'one' | 'moves' | 'starts' | 'several'
  | 'notnew' | 'wasnot' | 'whatnew' | 'special' | 'berkeley' | 'stanford' | 'hennessy' | 'students' | 'work' | 'in1985' | 'cambridge' | 'acorn' | 'sophie' | 'steve' | 'finish' | 'end', number>;
export function lineTimes(words: Word[]): LineTimes {
  const first = cueTime(words, 'The answer is in the workshop');
  const c = (phrase: string, which = 0) => cueTime(words, phrase, first, which);
  return {
    start: first - 0.07, answer: c('The answer is in the workshop', 1), same: c('is the same size', 2), size: c('is the same size', 3), made: c('and made of the same few steps', 1), same2: c('and made of the same few steps', 4),
    steps: c('the same few steps', 3), bench: c('the bench can become a line', 1), become: c('the bench can become a line', 3), line: c('the bench can become a line', 5),
    one: c('One instruction moves on'), moves: c('One instruction moves on', 2), starts: c('and another starts behind it', 2), several: c('Several are in work'),
    notnew: c('The line itself was not', 1), wasnot: c('The line itself was not', 3), whatnew: c('What is new is that'), special: c('needs special handling', 1),
    berkeley: c('At Berkeley', 1), stanford: c('at Stanford under', 1), hennessy: c('John Hennessy'), students: c('students build chips'), work: c('They work'),
    in1985: c('In 1985'), cambridge: c('back in Cambridge', 2), acorn: c('called Acorn', 1), sophie: c('Sophie Wilson'), steve: c('Steve Furber'), finish: c('finish a simple processor'),
    end: c('The fair test asked') - 0.07,
  };
}

// ---- the line: five stations along a longer bench, one for each of the five steps
export const STATION = [-2, -1, 0, 1, 2], LINE_W = 5.5, MAT_W = 0.92;
const HEAD = (line: number) => lerp(QUEUE_X, -LINE_W / 2 - 0.45, line);       // where the queue ends, as the bench grows towards it
const Y = benchTopY(BENCH.h, 1) + 0.014, FLOOR = LANE.y;
export const lin = (a: number, b: number, x: number) => clamp((x - a) / (b - a));
export const LINE_Y = Y;

/** When the simple line's card i reaches station s (s = 5: it leaves, finished). One beat apart, once the line is running. */
export function beats(T: LineTimes) {
  const tick = (k: number) => (k === 0 ? T.one + 0.3 : k === 1 ? T.moves + 0.5 : T.several - 0.1 + (k - 2) * 0.6);
  return (i: number, s: number) => (i === 1 && s === 0 ? T.starts : tick(i + s));
}
const FRONT_N = 40;                                                            // the last of them leaves just after the scene ends
const PIPS = (i: number) => KINDS[i < PIECES.length ? PIECES[i].kind : [0, 3, 1, 4, 0, 2, 3, 5][i % 8]].pips;

// ---- the old line: the same five stations, but each card stops at the second while its drawer is opened and its list worked
const OLD_STEPS = [12, 9, 14, 10, 15, 8, 13, 11, 14, 9];
const OLD_DRAWER = [[-2, 2], [1, 3], [3, 2], [-3, 3], [2, 4], [-1, 2], [0, 4], [-4, 2], [4, 3], [-2, 4]];
type OldCard = {k: number; steps: number; len: number; at: number[]; open: number; first: number; gap: number; cell: (typeof OLD_CELLS)[number]};
/** at[s]: when old card k reaches station s (at[5]: it leaves). It waits at station 1 (the second) for its whole list. */
export function oldLine(first: number, n: number): OldCard[] {
  const out: OldCard[] = [];
  for (let k = 0, a = first; k < n; k++) {
    const steps = OLD_STEPS[k % OLD_STEPS.length], gap = 0.11, hold = 0.45 + steps * gap, at = [a, a + 0.55, a + 0.55 + hold, a + 1.1 + hold, a + 1.65 + hold, a + 2.2 + hold];
    const [col, row] = OLD_DRAWER[k % OLD_DRAWER.length];
    out.push({k, steps, len: cardLen(Math.min(steps, 14)), at, open: at[1] + 0.02, first: at[1] + 0.4, gap, cell: OLD_CELLS.find((c) => c.col === col && c.row === row)!});
    a = at[2];                                                                 // the next card starts as this one moves on
  }
  return out;
}

// ---- the stage for the chips
const PATTERSON_AT: V3 = [-4.7, 0, 3.0], HENNESSY_AT: V3 = [4.7, 0, 3.0];
const CHIP_B: V3 = [-2.25, 0, 4.0], CHIP_S: V3 = [2.25, 0, 4.0], CHIP_A: V3 = [0, 0, 4.5];

export function lineCamera(t: number, S: FasterTimes): CamPose {
  const T = S.line, from = caseCamera(T.start, S).key;
  const front: Omit<CamKey, 't'> = {target: [-3.2, 0.5, 0.7], az: -8, el: 38, dist: 14.5};
  const line: Omit<CamKey, 't'> = {target: [-0.8, 0.5, 1.1], az: -8, el: 36, dist: 11.8};
  const two: Omit<CamKey, 't'> = {target: [-0.6, 0.6, -1.8], az: -6, el: 36, dist: 19.5};
  const chips: Omit<CamKey, 't'> = {target: [0, 0.6, 3.35], az: -6, el: 34, dist: 18};
  return boomCamera([
    {t: T.start, ...from}, {t: T.start + 0.2, ...from},
    {t: T.answer + 1.5, ...front}, {t: T.bench - 0.2, ...front},
    {t: T.line + 0.5, ...line}, {t: T.notnew - 0.4, ...line},
    {t: T.notnew + 1.2, ...two}, {t: T.berkeley - 0.4, ...two},
    {t: T.berkeley + 1.2, ...chips}, {t: T.end, ...chips},
  ], t);
}

/** What the next scene changes about this one: `away` puts the chips, the two photographs and their lines away. */
export type LineRest = {away?: number};

export function lineState(t: number, S: FasterTimes, rest: LineRest = {}): ModelState {
  const T = S.line, E = beats(T), keep = 1 - (rest.away ?? 0);
  const base = caseState(t, S, {clear: ease(T.start + 0.1, T.start + 0.9, t)});
  const same = ease(T.same - 0.5, T.size + 0.3, t), line = ease(T.become - 0.25, T.line + 0.45, t);
  const sparks: SparkView[] = [], beams: BeamView[] = [], cards: CardView[] = [];

  // ---- the simple machine's cards: the queue, then the line
  const s0 = spot(1), z = s0[2], head = HEAD(line), marks = ease(T.same2 - 0.1, T.same2 + 0.5, t);
  const stationX = (s: number) => BENCH.at[0] + STATION[s];
  for (let i = 0; i < FRONT_N; i++) {
    const enter = E(i, 0), leave = E(i, 5), pips = PIPS(i);
    if (t > leave + 1.5) continue;
    let ahead = 0;                                                             // how many cards are still waiting in front of this one
    for (let m = 0; m < i; m++) ahead += 1 - ease(E(m, 0) - 0.42, E(m, 0) - 0.12, t);
    if (ahead > 9.5) continue;
    const slot = head - SHORT_LEN / 2 - ahead * PITCH, first = i < PIECES.length ? PIECES[i] : undefined;
    const waitX = first ? lerp(first.at, slot, same) : slot, len = first ? lerp(first.len, SHORT_LEN, same) : SHORT_LEN;
    const done = [0, 1, 2, 3, 4].reduce((n, s) => n + ease(E(i, s) + 0.08, E(i, s) + 0.24, t), 0) / 5;
    const come = first ? 1 : ease(T.line + (i - PIECES.length) * 0.3, T.line + 0.8 + (i - PIECES.length) * 0.3, t);   // the cards after the first seven arrive once the line is running
    let at: V3, show = lin(9.5, 8.5, ahead) * come;
    if (t < enter - 0.3) at = [waitX - 3 * (1 - come), FLOOR, z];
    else if (t < enter) at = hop([waitX, FLOOR, z], [stationX(0), Y, z], ease(enter - 0.3, enter, t), 0.3);
    else if (t < leave - 0.28) at = [STATION.reduce((x, _, s) => (s === 0 ? x : x + (stationX(s) - stationX(s - 1)) * ease(E(i, s) - 0.25, E(i, s), t)), stationX(0)), Y, z];
    else if (t < leave) at = hop([stationX(4), Y, z], [LINE_W / 2 + 0.8, FLOOR, z], ease(leave - 0.28, leave, t), 0.3);
    else { at = mixV([LINE_W / 2 + 0.8, FLOOR, z], [LANE.out, FLOOR, z], lin(leave, leave + 1.1, t)); show = 1 - lin(leave + 0.8, leave + 1.1, t); }
    cards.push({key: `go${i}`, at, len, d: CARD_D, pips, done, glow: 0.35 * bump(leave, 0.15, 0.5, t) + (first ? 0.3 * bump(T.size, 0.4, 0.6, t) : 0), show, marks});
  }

  // ---- the six drawers: open, made the same, and then their steps go to the bench
  const going = ease(T.bench + 0.25, T.become + 0.2, t), gone = ease(T.become + 0.1, T.line + 0.3, t);
  const sweep = (t - (T.steps - 0.15)) / 0.7;
  const padX = (p: number) => lerp(PAD_X[p], STATION[p], line);
  CORE.forEach((c, i) => {
    for (let j = 0; j < 5; j++) {
      const a = T.bench + 0.1 + j * 0.07 + i * 0.035, from = tabAt(c.at, pullFor(5), j), to: V3 = [BENCH.at[0] + padX(j), padAt(j, 1)[1], padAt(j, 1)[2]];
      sparks.push({key: `step${i}-${j}`, at: hop(from, to, ease(a, a + 0.55, t), 0.5), show: ease(a - 0.02, a + 0.05, t) * (1 - ease(a + 0.5, a + 0.62, t)), tint: '#c9f3ff', r: 0.045});
    }
  });

  // ---- the old line's cards
  const old = oldLine(T.wasnot + 0.2, 9), line2 = ease(T.notnew - 0.1, T.wasnot + 0.1, t), head2 = HEAD(line2), zb = BACK_Z;
  old.forEach((o) => {
    if (t > o.at[5] + 1.6) return;
    let room = 0;                                                              // the length of queue still in front of it
    for (let m = 0; m < o.k; m++) room += (old[m].len + 0.2) * (1 - ease(old[m].at[0] - 0.45, old[m].at[0] - 0.1, t));
    if (room > 9) return;
    const waitX = (o.k < LONGS.length ? lerp(LONGS[o.k].at, head2 - o.len / 2 - room, Math.max(line2, ease(old[0].at[0] - 0.45, old[0].at[0] - 0.1, t))) : head2 - o.len / 2 - room);
    const enter = o.at[0], leave = o.at[5];
    const come = o.k < LONGS.length ? 1 : ease(old[0].at[0] + (o.k - LONGS.length) * 0.7, old[0].at[0] + 0.9 + (o.k - LONGS.length) * 0.7, t);
    let at: V3, show = lin(9, 8, room) * come;
    if (t < enter - 0.3) at = [waitX - 3 * (1 - come), FLOOR, zb];
    else if (t < enter) at = hop([waitX, FLOOR, zb], [stationX(0), Y, zb], ease(enter - 0.3, enter, t), 0.3);
    else if (t < leave - 0.28) at = [STATION.reduce((x, _, s) => (s === 0 ? x : x + (stationX(s) - stationX(s - 1)) * ease(o.at[s] - 0.25, o.at[s], t)), stationX(0)), Y, zb];
    else if (t < leave) at = hop([stationX(4), Y, zb], [LINE_W / 2 + 1.1, FLOOR, zb], ease(leave - 0.28, leave, t), 0.3);
    else { at = mixV([LINE_W / 2 + 1.1, FLOOR, zb], [LANE.out, FLOOR, zb], lin(leave, leave + 1.1, t)); show = 1 - lin(leave + 0.8, leave + 1.1, t); }
    const list = Array.from({length: o.steps}, (_, j) => o.first + j * o.gap);
    const done = (0.1 * ease(o.at[0] + 0.1, o.at[0] + 0.25, t) + 0.6 * (list.reduce((n, x) => n + ease(x, x + 0.06, t), 0) / o.steps) + [2, 3, 4].reduce((n, s) => n + 0.1 * ease(o.at[s] + 0.1, o.at[s] + 0.25, t), 0));
    cards.push({key: `old${o.k}`, at, len: o.len, d: CARD_D, pips: 0, done, glow: 0.3 * bump(leave, 0.15, 0.5, t), show});
    const front: V3 = [o.cell.at[0] + OLD.at[0], o.cell.at[1], o.cell.at[2] + OLD.at[2]], pull = pullFor(o.steps), pad = padAt(1, 1), to: V3 = [stationX(1), pad[1], pad[2] + OLD.at[2]];
    sparks.push({key: `oldcall${o.k}`, at: hop([stationX(1), Y + 0.08, zb], [front[0], front[1], front[2] + 0.1], ease(o.open - 0.28, o.open + 0.04, t), 0.6), show: bump(o.open - 0.16, 0.12, 0.26, t)});
    list.forEach((x, j) => { if (t > x - 0.05 && t < x + o.gap + 0.1) beams.push({key: `old${o.k}-${j}`, from: tabAt(front, pull, j), to, f: ease(x, x + 0.05, t), opacity: 0.9 * (1 - ease(x + o.gap - 0.02, x + o.gap + 0.05, t)), lift: 0.3, gain: 1.4, tint: '#ffd9a0'}); });
  });
  const stall = new Map(old.map((o) => [`old-${o.cell.key}`, o]));

  const drawers = base.drawers!.map((d) => {
    const i = CORE.findIndex((c) => c.key === d.key);
    if (i >= 0) {
      const n = CORE[i].steps, opened = ease(T.made - 0.15 + i * 0.05, T.made + 0.45 + i * 0.05, t), evened = ease(T.same2 - 0.05, T.same2 + 0.55, t);
      return {...d, steps: 5, pull: lerp(pullFor(n), pullFor(5), evened) * opened * (1 - going), active: sweep > 0 && sweep < 1 ? lerp(-0.6, 4.6, sweep) : -1, show: d.show * (1 - gone)};
    }
    const o = stall.get(d.key);
    if (!o) return d;
    const end = o.first + o.steps * o.gap;
    return {...d, steps: o.steps, pull: pullFor(o.steps) * ease(o.open, o.open + 0.4, t) * (1 - ease(end + 0.05, end + 0.5, t)),
      active: t > o.open && t < end + 0.5 ? Array.from({length: o.steps + 1}, (_, j) => o.first + j * o.gap).reduce((n, x) => n + ease(x - 0.04, x + 0.02, t), -1) : -1};
  }).filter((d) => d.show > 0.01);

  // ---- the two benches become lines; their pads fire as cards reach them
  const mats = (u: number) => (u > 0 ? [{x: 0, w: 1.3, show: 1 - u}, ...STATION.map((x) => ({x, w: MAT_W, show: u}))] : undefined);   // until it stretches, the bench has its one place in the middle
  const benches: BenchView[] = base.benches!.map((b) => {
    if (b.key === 'plinth') return {...b, show: b.show * (1 - gone)};
    if (b.key === 'bench') {
      const fire = (p: number) => { let f = bump(T.bench + 0.65 + p * 0.07, 0.1, 0.5, t); for (let i = Math.max(0, Math.floor((t - T.several) / 0.6) - 8); i < FRONT_N; i++) { const a = E(i, p); if (a > t + 0.2) break; f = Math.max(f, bump(a + 0.1, 0.06, 0.3, t)); } return f; };
      return {...b, w: lerp(BENCH.w, LINE_W, line), pads: b.pads.map((pad, p) => ({...pad, x: padX(p), fire: fire(p)})), mats: mats(line), glow: 1.1 * bump(T.line, 0.7, 0.9, t)};
    }
    if (b.key === 'old-bench') {
      const fire = (p: number) => Math.max(0, ...old.map((o) => Math.max(p === 1 ? Math.max(0, ...Array.from({length: o.steps}, (_, j) => bump(o.first + j * o.gap + 0.05, 0.03, 0.12, t))) : 0, bump(o.at[p] + 0.1, 0.06, 0.3, t) * (p === 1 ? 0 : 1))));
      return {...b, w: lerp(BENCH.w, LINE_W, line2), pads: b.pads.map((pad, p) => ({...pad, x: lerp(PAD_X[p], STATION[p], line2), fire: fire(p)})), mats: mats(line2), glow: 0.9 * bump(T.wasnot, 0.6, 0.8, t)};
    }
    return b;
  });

  // ---- the chips, the two photographs, and the few words the narration gives the screen
  const rise = (a: number) => ease(a, a + 0.9, t) * keep, run = (from: number) => (t > from ? (t - from) / 0.16 : -1);
  const b = rise(T.berkeley - 0.2), st = rise(T.stanford - 0.2), ac = rise(T.cambridge - 0.3), drawn = ease(T.students + 0.5, T.students + 1.3, t);
  const chips: ChipView[] = [
    {key: 'chip-berkeley', at: CHIP_B, size: 1.5, show: b, lit: drawn, run: run(T.work - 0.1)},
    {key: 'chip-stanford', at: CHIP_S, size: 1.5, show: st, lit: drawn, run: run(T.work + 0.05)},
    {key: 'chip-acorn', at: CHIP_A, size: 1.9, show: ac, lit: ease(T.acorn + 0.2, T.acorn + 1.0, t), run: run(T.finish + 0.3)},
  ];
  const stand = (key: string, image: string, at: V3, height: number, aspect: number, show: number): StandView => ({key, image: `portraits/${image}`, at: [at[0], (show - 1) * 0.5, at[2]], height, aspect, show, tint: CYAN, backing: true});
  const under = (c: V3, size: number): V3 => [c[0], 0, c[2] + size / 2 + 0.1];
  const texts: TextView[] = [
    ...base.texts,
    {key: 'patterson-2', at: PATTERSON_AT, dy: 52, opacity: ease(T.berkeley, T.berkeley + 0.5, t) * keep, style: 'name', text: 'David A. Patterson'},
    {key: 'berkeley', at: under(CHIP_B, 1.5), dy: 30, opacity: ease(T.berkeley - 0.05, T.berkeley + 0.4, t) * keep, style: 'tag', text: 'Berkeley', tint: CYAN},
    {key: 'hennessy', at: HENNESSY_AT, dy: 52, opacity: ease(T.hennessy - 0.05, T.hennessy + 0.45, t) * keep, style: 'name', text: 'John L. Hennessy'},
    {key: 'stanford', at: under(CHIP_S, 1.5), dy: 30, opacity: ease(T.stanford - 0.05, T.stanford + 0.4, t) * keep, style: 'tag', text: 'Stanford', tint: CYAN},
    {key: 'acorn', at: under(CHIP_A, 1.9), dy: 30, opacity: ease(T.acorn - 0.1, T.acorn + 0.4, t) * keep, style: 'tag', text: 'Acorn · Cambridge · 1985', tint: CYAN},
    {key: 'sophie', at: under(CHIP_A, 1.9), dx: -190, dy: 92, opacity: ease(T.sophie - 0.1, T.sophie + 0.4, t) * keep, style: 'name', text: 'Sophie Wilson'},
    {key: 'steve', at: under(CHIP_A, 1.9), dx: 190, dy: 92, opacity: ease(T.steve - 0.1, T.steve + 0.4, t) * keep, style: 'name', text: 'Steve Furber'},
  ];

  return {
    ...base, benches, drawers, cards, sparks, beams, chips, texts,
    stands: [...base.stands, stand('patterson-2', 'patterson', PATTERSON_AT, 2.1, 1.2637, b), stand('hennessy', 'hennessy', HENNESSY_AT, 2.9, 0.8169, st)],
  };
}
