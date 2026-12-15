import {boomCamera, clamp, cueTime, ease, lerp, type CamKey, type CamPose, type Word} from '../../story/kit';
import {CYAN, pullFor, type BeamView, type CardView, type DrawerView, type GateView, type ModelState, type SparkView, type StandView, type TextView, type V3} from '../../story/model';
import {wallCamera, wallState} from './wall';
import {CARD_D, CELLS, CORE, FAR_MAX, KINDS, LANE, bump, cardLen, cell, hop, mixV, padAt, plinthFor, spot, tabAt, type Cell} from './workshop';
import type {FasterTimes} from './times';

// Scene 4, Count: Cocke's question, and what the answer leaves standing.
//   "John Cocke's group had asked a plain question"    the long drawers shut; his lecture's title page stands beside the wall
//   "When real programs run, which drawers are actually opened?"   cards stream across the bench; each one lights the drawer it calls
//   "They count."                                      a green bar on every drawer front, as long as its count
//   "A handful ... used over and over"                 six bars fill; the stream keeps coming
//   "Most of the wall is hardly touched"               the rest of the wall dims: a sliver of green here and there
//   "keeps only the simple ones"                       the wall falls back to the first six, and they and the bench turn cyan
//   "The rare, complicated jobs are not lost"          a long card arrives; the light it sends finds no drawer
//   "pass through a compiler"                          a covered stretch of the lane, marked compiler
//   "it can build those jobs from simple pieces"       the long card goes in; four short ones come out, and the bench does each in a moment
//   "Cocke receives the Turing Award in 1987"          the title page again, beside the small machine
// This file is the choreography (plain numbers). ModelScene.tsx only draws what it says.

export type CountTimes = Record<'start' | 'ibm' | 'cocke' | 'question' | 'when' | 'run' | 'which' | 'opened' | 'count' | 'handful' | 'over' | 'most' | 'touched'
  | 'so' | 'keeps' | 'ones' | 'rare' | 'jobs' | 'lost' | 'programs' | 'pass' | 'compiler' | 'translator' | 'code' | 'build' | 'pieces' | 'award' | 'turing' | 'end', number>;
export function countTimes(words: Word[]): CountTimes {
  const first = cueTime(words, 'A few years earlier');
  const c = (phrase: string, which = 0) => cueTime(words, phrase, first, which);
  return {
    start: first - 0.07, ibm: c('at IBM', 1), cocke: c("John Cocke's group"), question: c('a plain question', 2), when: c('When real programs run'), run: c('When real programs run', 3),
    which: c('which drawers are actually opened'), opened: c('which drawers are actually opened', 4), count: c('They count', 1), handful: c('A handful of simple', 1), over: c('used over and over'),
    most: c('Most of the wall'), touched: c('hardly touched', 1), so: c('So Cocke builds'), keeps: c('that keeps only', 1), ones: c('the simple ones', 2),
    rare: c('The rare', 1), jobs: c('complicated jobs', 1), lost: c('are not lost', 2), programs: c('Most programs now'), pass: c('pass through a compiler'), compiler: c('pass through a compiler', 3),
    translator: c('a translator', 1), code: c('from human code', 2), build: c('and it can build'), pieces: c('from simple pieces', 2), award: c('Cocke receives'), turing: c('the Turing Award in 1987', 1),
    end: c('In 1980') - 0.07,
  };
}

// ---- the stage
const BESIDE: V3 = [-11.2, 0, 0.6], BESIDE_H = 4.6;                           // the title page while the wall is counted
const AFTER: V3 = [-8.3, 0, -0.9], AFTER_H = 3.9;                             // and beside the small machine, for the award
const PAGE_ASPECT = 1320 / 1720;
const BOX = {x: -4.2, w: 1.9, d: 0.8, h: 0.4};                                // the compiler: a covered stretch of the lane
const WAIT_X = -6.5;                                                          // where the long card waits

// Which drawer each card of the stream calls. 0-5: the first six. 6 and up: somewhere else on the wall, once each.
const RARE = [cell(-3, 1), cell(3, 4), cell(-6, 6), cell(6, 2), cell(2, 9), cell(-7, 1)];
const ORDER = [0, 1, 2, 0, 3, 1, 6, 0, 4, 2, 1, 0, 5, 3, 7, 0, 1, 2, 4, 0, 8, 1, 5, 0, 3, 2, 9, 1, 0, 4, 0, 2, 10, 1, 3, 0, 5, 11, 2, 0, 1, 4, 0, 3, 1, 5, 0, 2];
type Call = {k: number; at: number; cell: Cell; kind: number; pads: number[]};
/** The stream of real programs: one card after another, slowly at first. `at` is when a card reaches the bench. */
function stream(T: CountTimes): Call[] {
  const out: Call[] = [];
  for (let k = 0, at = T.when + 0.5; at < T.most + 0.95; at += lerp(0.56, 0.2, ease(0, 9, k)), k++) {
    const who = ORDER[k % ORDER.length], kind = who < 6 ? who : -1;
    out.push({k, at, cell: kind >= 0 ? CORE[kind] : RARE[who - 6], kind, pads: kind >= 0 ? KINDS[kind].steps : [0, 2, 4, 1, 3]});
  }
  return out;
}

// What the compiler makes of the long card: four of the first six, one after another.
const PIECES = [0, 3, 1, 0];
type Piece = {i: number; kind: number; out: number; arrive: number; open: number; steps: number[]; gap: number; end: number};
function pieces(T: CountTimes): Piece[] {
  return PIECES.map((kind, i) => {
    const out = T.build + 0.05 + i * 0.7, arrive = out + 0.8, gap = 0.1, steps = KINDS[kind].steps.map((_, j) => arrive + 0.22 + j * gap);
    return {i, kind, out, arrive, open: out + 0.65, steps, gap, end: steps[steps.length - 1] + gap};
  });
}

export function countCamera(t: number, S: FasterTimes): CamPose {
  const T = S.count, from = wallCamera(T.start, S).key;
  const ask: Omit<CamKey, 't'> = {target: [-6.6, 2.7, 0.6], az: -5, el: 16, dist: 22};
  const near: Omit<CamKey, 't'> = {target: [-0.3, 2.0, 0.6], az: -12, el: 22, dist: 15.5};
  const count: Omit<CamKey, 't'> = {target: [-2.2, 3.0, 0.3], az: -8, el: 17, dist: 32};
  const simple: Omit<CamKey, 't'> = {target: [-3.0, 1.0, 0.9], az: -10, el: 31, dist: 13.8};
  const award: Omit<CamKey, 't'> = {target: [-3.9, 1.5, 0.4], az: -14, el: 23, dist: 17.5};
  return boomCamera([
    {t: T.start, ...from}, {t: T.start + 0.2, ...from},
    {t: T.cocke + 0.4, ...ask}, {t: T.question + 0.4, ...ask},
    {t: T.run + 0.2, ...near}, {t: T.most - 0.1, ...near},
    {t: T.touched + 0.2, ...count}, {t: T.so + 0.9, ...count},
    {t: T.ones + 0.3, ...simple}, {t: T.pieces + 0.1, ...simple},
    {t: T.award + 0.9, ...award}, {t: T.end, ...award},
  ], t);
}

/** What the next scene changes about this one: `away` puts Cocke's page, its lines and the compiler away. */
export type CountRest = {away?: number};

export function countState(t: number, S: FasterTimes, rest: CountRest = {}): ModelState {
  const T = S.count, calls = stream(T), P = pieces(T), keep = 1 - (rest.away ?? 0);
  const base = wallState(t, S, {calm: ease(T.start + 0.1, T.start + 1.3, t)});

  // ---- the count: how often each drawer has been called so far
  const byCell = new Map<string, Call[]>();
  calls.forEach((c) => byCell.set(c.cell.key, [...(byCell.get(c.cell.key) ?? []), c]));
  const most = Math.max(...CORE.map((c) => byCell.get(c.key)!.length));
  const counted = ease(T.count - 0.25, T.count + 0.25, t) * (1 - ease(T.keeps + 0.5, T.ones + 0.5, t));
  const dim = ease(T.most - 0.1, T.most + 0.9, t), cool = ease(T.keeps - 0.2, T.ones + 0.4, t);

  // ---- the simple pieces at the small machine
  const job = new Map<string, Piece[]>();
  P.forEach((p) => job.set(CORE[p.kind].key, [...(job.get(CORE[p.kind].key) ?? []), p]));

  const drawers: DrawerView[] = base.drawers!.map((d) => {
    const c = CELLS_BY.get(d.key);
    if (!c) return d;
    const mine = byCell.get(c.key) ?? [], core = c.core >= 0, jobs = job.get(c.key) ?? [];
    const blip = Math.max(0, ...mine.map((x) => bump(x.at + 0.13, 0.1, 0.2, t)));
    const gone = core ? 0 : ease(T.so + 0.25 + (FAR_MAX - c.far) * 0.125, T.so + 0.8 + (FAR_MAX - c.far) * 0.125, t);
    const doing = jobs.find((p) => t > p.open - 0.05 && t < p.end + 0.6);
    return {
      ...d,
      pull: Math.max(d.pull, Math.min(0.5, pullFor(c.steps) * 0.6) * blip, doing ? pullFor(c.steps) * ease(doing.open, doing.open + 0.35, t) * (1 - ease(doing.end + 0.08, doing.end + 0.5, t)) : 0),
      active: doing && t > doing.open ? [...doing.steps, doing.end].reduce((n, s) => n + ease(s - 0.04, s + 0.02, t), -1) : d.active,
      heat: Math.max(d.heat ?? 0, 0.8 * Math.max(0, ...mine.map((x) => bump(x.at + 0.1, 0.07, 0.35, t)))),
      tally: (counted * mine.reduce((n, x) => n + ease(x.at + 0.1, x.at + 0.3, t), 0)) / most,
      show: d.show * (core ? 1 : (1 - 0.34 * dim) * (1 - gone)), cool: core ? cool : 0,
    };
  }).filter((d) => d.show > 0.01);

  // ---- the stream of cards
  const s = spot(1), y = LANE.y, IN: V3 = [LANE.in, y, LANE.z], L: V3 = [LANE.left, y, LANE.z], R: V3 = [LANE.right, y, LANE.z], OUT: V3 = [LANE.out, y, LANE.z];
  const lin = (a: number, b: number, x: number) => clamp((x - a) / (b - a));
  const cards: CardView[] = [], sparks: SparkView[] = [], beams: BeamView[] = [];
  calls.forEach((c) => {
    const u = t - c.at, up = 0.26, slide = 0.8, stay = 0.1;
    if (u < -up - slide - 0.05 || u > stay + up + slide + 0.05) return;
    const at = u < -up ? mixV(IN, L, lin(-up - slide, -up, u)) : u < 0 ? hop(L, s, ease(-up, 0, u), 0.3) : u < stay ? s : u < stay + up ? hop(s, R, ease(stay, stay + up, u), 0.3) : mixV(R, OUT, lin(stay + up, stay + up + slide, u));
    const steps = Math.min(c.cell.steps, 14);
    cards.push({key: `run${c.k}`, at, len: cardLen(steps), d: CARD_D, pips: c.kind >= 0 ? KINDS[c.kind].pips : 0, done: ease(0, stay, u), glow: 0.3 * bump(c.at + stay, 0.1, 0.4, t),
      show: lin(-up - slide, -up - slide + 0.15, u) * (1 - lin(stay + up + slide - 0.2, stay + up + slide, u))});
    const front = c.cell.at;
    sparks.push({key: `ask${c.k}`, at: hop([s[0], s[1] + 0.08, s[2]], [front[0], front[1], front[2] + 0.12], ease(c.at - 0.02, c.at + 0.16, t), 0.5 + c.cell.far * 0.08), show: bump(c.at + 0.07, 0.08, 0.16, t), r: 0.085});
  });

  // ---- the long card, the compiler, and the simple pieces it makes
  const longLen = cardLen(RARE[0].steps), gateY = y + 0.004;
  const inAt = T.rare - 0.15, goAt = T.translator + 0.05, gone = ease(goAt + 0.75, goAt + 0.95, t);
  const longX = t < goAt ? lerp(-9.8, WAIT_X, ease(inAt, inAt + 0.85, t)) : lerp(WAIT_X, BOX.x, ease(goAt, goAt + 1.0, t));
  cards.push({key: 'rare', at: [longX, gateY, LANE.z], len: longLen, d: CARD_D, pips: 0, done: 0, glow: 0.3 * bump(T.jobs, 0.3, 0.8, t), show: ease(inAt, inAt + 0.3, t) * (1 - gone)});
  const was = RARE[0].at, look = T.jobs - 0.05;                                 // the light it sends finds no drawer there
  sparks.push({key: 'nowhere', at: hop([WAIT_X, 0.12, LANE.z], [was[0], was[1], was[2] + 0.1], ease(look, look + 0.45, t), 0.7), show: ease(look, look + 0.1, t) * (1 - ease(T.lost - 0.1, T.lost + 0.5, t)), r: 0.07});
  P.forEach((p) => {
    const kind = KINDS[p.kind], n = kind.steps.length, front = CORE[p.kind].at, pull = pullFor(n), leave = p.end + 0.05, up = 0.3;
    const at = t < p.out + 0.5 ? mixV([BOX.x + 0.3, gateY, LANE.z], L, lin(p.out, p.out + 0.5, t)) : t < p.arrive ? hop(L, s, ease(p.out + 0.5, p.arrive, t), 0.3)
      : t < leave ? s : t < leave + up ? hop(s, R, ease(leave, leave + up, t), 0.3) : mixV(R, OUT, lin(leave + up, leave + up + 0.8, t));
    cards.push({key: `piece${p.i}`, at, len: cardLen(n), d: CARD_D, pips: kind.pips, done: p.steps.reduce((m, x) => m + ease(x + 0.04, x + 0.1, t), 0) / n, glow: 0.4 * bump(p.end + 0.05, 0.15, 0.6, t),
      show: ease(p.out - 0.02, p.out + 0.12, t) * (1 - lin(leave + up + 0.6, leave + up + 0.8, t))});
    sparks.push({key: `call${p.i}`, at: hop([LANE.left, 0.12, LANE.z], [front[0], front[1], front[2] + 0.1], ease(p.out + 0.45, p.open + 0.05, t), 0.5), show: bump(p.out + 0.55, 0.1, 0.2, t), tint: '#c9f3ff'});
    p.steps.forEach((x, j) => beams.push({key: `piece${p.i}-${j}`, from: tabAt(front, pull, j), to: padAt(kind.steps[j], 1), f: ease(x, x + 0.06, t), opacity: 0.9 * (1 - ease(x + p.gap - 0.02, x + p.gap + 0.05, t)), lift: 0.2, gain: 1.5}));
  });
  const working = ease(goAt + 0.3, goAt + 0.9, t) * (1 - ease(P[P.length - 1].out - 0.1, P[P.length - 1].out + 0.5, t));
  const gates: GateView[] = [{key: 'compiler', at: [BOX.x, 0, LANE.z], w: BOX.w, d: BOX.d, h: BOX.h, show: ease(T.programs + 0.3, T.pass + 0.3, t) * keep, glow: 0.25 + 0.75 * working}];

  // ---- the bench: its pads fire for every card, and it turns cyan with the drawers it keeps
  const benches = base.benches!.map((b) => {
    if (b.key === 'plinth') return {...plinthFor(lerp(9, 1, ease(T.so + 0.6, T.so + 2.4, t))), cool};
    if (b.key !== 'bench') return b;
    return {...b, cool, pads: b.pads.map((pad, i) => ({...pad, fire: Math.max(
      pad.fire,
      ...calls.map((c) => Math.max(0, ...c.pads.map((q, j) => (q === i ? bump(c.at + 0.03 + j * 0.035, 0.03, 0.14, t) : 0)))),
      ...P.map((p) => Math.max(0, ...KINDS[p.kind].steps.map((q, j) => (q === i ? bump(p.steps[j] + 0.06, 0.04, 0.16, t) : 0)))),
    )}))};
  });

  // ---- Cocke's title page, and the few words the narration gives the screen
  const beside = ease(T.cocke - 0.55, T.cocke + 0.4, t) * (1 - ease(T.keeps - 0.2, T.keeps + 0.6, t)), after = ease(T.award + 0.3, T.award + 1.2, t) * keep;
  const page = (key: string, at: V3, height: number, show: number): StandView => ({key, image: 'portraits/cocke', at: [at[0], (show - 1) * 0.5, at[2]], height, aspect: PAGE_ASPECT, show, tint: CYAN, backing: false});
  const texts: TextView[] = [
    ...base.texts,
    {key: 'cocke', at: BESIDE, dy: 58, opacity: ease(T.cocke, T.cocke + 0.5, t) * beside, style: 'name', text: 'John Cocke'},
    {key: 'cocke-ibm', at: BESIDE, dy: 104, opacity: ease(T.cocke + 0.4, T.cocke + 0.9, t) * beside, style: 'tag', text: 'IBM'},
    {key: 'compiler', at: [BOX.x, BOX.h + 0.06, LANE.z - BOX.d / 2], dy: -30, opacity: ease(T.compiler - 0.05, T.compiler + 0.4, t) * keep, style: 'tag', text: 'compiler', tint: CYAN},
    {key: 'cocke-after', at: AFTER, dy: 58, opacity: ease(T.award + 0.8, T.award + 1.3, t) * keep, style: 'name', text: 'John Cocke'},
    {key: 'cocke-prize', at: AFTER, dy: 104, opacity: ease(T.turing + 0.5, T.turing + 1.0, t) * keep, style: 'tag', text: 'Turing Award · 1987', tint: CYAN},
  ];

  return {...base, benches, drawers, cards, sparks, beams, gates, texts, stands: [...base.stands, page('cocke', BESIDE, BESIDE_H, beside), page('cocke-after', AFTER, AFTER_H, after)]};
}

const CELLS_BY = new Map(CELLS.map((c) => [c.key, c]));
