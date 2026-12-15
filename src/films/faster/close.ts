import {boomCamera, clamp, cueTime, ease, lerp, type CamKey, type CamPose, type Word} from '../../story/kit';
import {AMBER, CYAN, benchTopY, type BenchView, type CardView, type ChipView, type GateView, type ModelState, type PhoneView, type StandView, type TextView, type V3} from '../../story/model';
import {SHORT_LEN} from './case';
import {LINE_W, LINE_Y, STATION, lin} from './line';
import {testCamera, testState} from './test';
import {BACK_Z, BENCH, CARD_D, KINDS, LANE, bump, cardLen, hop, spot} from './workshop';
import type {FasterTimes} from './times';

// Scene 8, Close: where the simple machine went, and the film's first picture again.
//   "the descendants of that Cambridge chip are in nearly every phone"   the chip; a phone closes over it and lights; then a field of phones lights, all but a few
//   "the chips that still accept the old, complicated instructions"      on the other line, a covered first station; long cards wait at it
//   "now break them into simple steps inside"                            each long card goes in; short ones come out and run down the line, which turns cyan
//   "the Turing Award goes to Patterson and Hennessy"                    the two of them
//   "Ask it to do less each time. It will get more done."                the simple line, running, with the question over it
//   "three Turing Awards, and a good many people who never won one"      Wilkes and Cocke join them; the others are named
// This file is the choreography (plain numbers). ModelScene.tsx only draws what it says.

export type CloseTimes = Record<'start' | 'cambridge' | 'nearly' | 'every' | 'phone' | 'even' | 'accept' | 'old' | 'now' | 'simple' | 'in2017' | 'patterson' | 'hennessy' | 'so' | 'how' | 'ask' | 'itwill'
  | 'took' | 'three' | 'many' | 'settle' | 'end', number>;
export function closeTimes(words: Word[], duration: number): CloseTimes {
  const first = cueTime(words, 'Today the descendants');
  const c = (phrase: string, which = 0) => cueTime(words, phrase, first, which);
  return {
    start: first - 0.07, cambridge: c('that Cambridge chip', 1), nearly: c('in nearly every phone', 1), every: c('in nearly every phone', 2), phone: c('in nearly every phone', 3), even: c('Even the chips'),
    accept: c('still accept', 1), old: c('the old complicated instructions', 1), now: c('now break them'), simple: c('into simple steps', 1), in2017: c('In 2017'), patterson: c('goes to Patterson', 2), hennessy: c('and Hennessy', 1),
    so: c('So how do you make'), how: c('So how do you make', 1), ask: c('Ask it to do less'), itwill: c('It will get more done'), took: c('It took three'), three: c('It took three', 2), many: c('a good many people', 1),
    settle: c('to settle the argument', 1), end: duration,
  };
}

// ---- the stage
const PHONE_AT: V3 = [0, 0, 5.4], PHONE_L = 2.4;
const FIELD = (() => {                                                         // every other phone: three rows across the front of the table
  const out: {key: string; at: V3; far: number; dark: boolean}[] = [];
  [3.7, 5.4, 7.1].forEach((z, row) => { for (let col = -6; col <= 6; col++) { const x = col * 1.2; if (Math.abs(x) < 1.6) continue; out.push({key: `phone${row}_${col}`, at: [x, 0, z], far: Math.hypot(x, (z - 5.4) * 1.4), dark: (row === 0 && col === 5) || (row === 2 && col === -3) || (row === 1 && col === -6)}); } });
  return out;
})();
const ROW_Z = -5.2, ROW_X = (i: number) => -7.05 + i * 4.7;
const CAST = [
  {key: 'wilkes', image: 'wilkes', name: 'Maurice V. Wilkes', year: 1967, height: 3.6, aspect: 0.6782, tint: AMBER, backing: true},
  {key: 'cocke', image: 'cocke', name: 'John Cocke', year: 1987, height: 3.4, aspect: 1320 / 1720, tint: CYAN, backing: false},
  {key: 'patterson', image: 'patterson', name: 'David A. Patterson', year: 2017, height: 2.7, aspect: 1.2637, tint: CYAN, backing: true},
  {key: 'hennessy', image: 'hennessy', name: 'John L. Hennessy', year: 2017, height: 3.4, aspect: 0.8169, tint: CYAN, backing: true},
];
const OTHERS = ['David Ditzel', 'Douglas Clark', 'William Strecker', 'Sophie Wilson', 'Steve Furber'];
const LONG = cardLen(13), HEAD = -LINE_W / 2 - 0.45, BEAT = 0.6;

export function closeCamera(t: number, S: FasterTimes): CamPose {
  const T = S.close, from = testCamera(T.start, S).key;
  const phones: Omit<CamKey, 't'> = {target: [0, 0.3, 5.0], az: -6, el: 38, dist: 15.5};
  const old: Omit<CamKey, 't'> = {target: [-0.9, 0.8, -4.3], az: -8, el: 32, dist: 12.5};
  const award: Omit<CamKey, 't'> = {target: [4.7, 1.7, -4.4], az: -10, el: 21, dist: 14};
  const final: Omit<CamKey, 't'> = {target: [0, 2.6, 0.4], az: -8, el: 20, dist: 27};
  return boomCamera([
    {t: T.start, ...from}, {t: T.start + 0.2, ...from},
    {t: T.cambridge + 0.3, ...phones}, {t: T.even - 0.1, ...phones},
    {t: T.accept + 0.4, ...old}, {t: T.in2017 - 0.3, ...old},
    {t: T.in2017 + 1.5, ...award}, {t: T.so - 0.5, ...award},
    {t: T.how + 1.2, ...final}, {t: T.end, ...final},
  ], t);
}

export function closeState(t: number, S: FasterTimes): ModelState {
  const T = S.close;
  const base = testState(t, S, {away: ease(T.start + 0.1, T.start + 1.2, t)});
  const calm = ease(T.in2017 - 0.2, T.in2017 + 1.6, t);                         // the other machine, the beds and the field of phones leave before the last picture
  const cards: CardView[] = [...(base.cards ?? [])];
  const z = spot(1)[2], zb = BACK_Z, stationX = (s: number) => BENCH.at[0] + STATION[s];

  // ---- the Cambridge chip, the phone that closes over it, and nearly every other phone
  const closed = ease(T.phone - 0.45, T.phone + 0.15, t);
  const chips: ChipView[] = [{key: 'descendant', at: [PHONE_AT[0], 0.03, PHONE_AT[2]], size: 1.05, show: ease(T.cambridge - 0.5, T.cambridge + 0.3, t) * (1 - closed), lit: 1, run: (t - T.start) * 7}];
  const phones: PhoneView[] = [
    {key: 'phone', at: PHONE_AT, size: PHONE_L, show: ease(T.nearly - 0.6, T.nearly + 0.2, t), see: 1 - closed, lit: ease(T.phone, T.phone + 0.35, t)},
    ...FIELD.map((p) => { const a = T.every - 0.15 + p.far * 0.07; return {key: p.key, at: p.at, size: 1.15, show: ease(a, a + 0.4, t) * (1 - calm), lit: p.dark ? 0 : ease(a + 0.3, a + 0.6, t)}; }).filter((p) => p.show > 0.01),
  ];

  // ---- the old line now: a covered first station, where each long card is broken into short ones
  const top = benchTopY(BENCH.h, 1);
  const longs = [0, 1].map((k) => ({k, go: T.now + 0.15 + k * 1.35}));
  const working = Math.max(0, ...longs.map((o) => bump(o.go + 0.2, 0.2, 0.9, t)));
  const gates: GateView[] = [...(base.gates ?? []), {key: 'decode', at: [stationX(0), top + 0.01, zb], w: 1.06, d: 0.86, h: 0.34, show: ease(T.accept - 0.5, T.accept + 0.3, t) * (1 - calm), glow: 0.2 + 0.8 * working, tint: AMBER}];
  longs.forEach((o) => {
    const a = T.old - 0.5 + o.k * 0.2;
    let ahead = 0;
    for (let m = 0; m < o.k; m++) ahead += 1 - ease(longs[m].go - 0.4, longs[m].go - 0.1, t);
    const wait: V3 = [HEAD - LONG / 2 - ahead * (LONG + 0.2) - 3 * (1 - ease(a, a + 0.9, t)), LANE.y, zb];
    const at = t < o.go - 0.3 ? wait : hop(wait, [stationX(0), LINE_Y, zb], ease(o.go - 0.3, o.go, t), 0.3);
    cards.push({key: `late${o.k}`, at, len: lerp(LONG, 0.9, ease(o.go - 0.2, o.go, t)), d: CARD_D, pips: 0, done: 0, glow: 0, show: ease(a, a + 0.3, t) * (1 - ease(o.go - 0.12, o.go, t)) * (1 - calm)});
    [0, 1, 2].forEach((j) => {
      const born = o.go + 0.3 + j * 0.3, at2 = (s: number) => born + (s - 1) * 0.3, leave = at2(5);
      const x = [2, 3, 4].reduce((u, s) => u + (stationX(s) - stationX(s - 1)) * ease(at2(s) - 0.14, at2(s), t), stationX(1));
      const here: V3 = t < leave - 0.1 ? [x, LINE_Y, zb] : hop([stationX(4), LINE_Y, zb], [LINE_W / 2 + 0.75, LANE.y, zb], ease(leave - 0.1, leave + 0.15, t), 0.25);
      cards.push({key: `late${o.k}-${j}`, at: here, len: SHORT_LEN, d: CARD_D, pips: KINDS[(o.k * 2 + j) % 6].pips, done: 0.2 + [2, 3, 4].reduce((n, s) => n + 0.2 * ease(at2(s) + 0.03, at2(s) + 0.12, t), 0) + 0.2 * ease(leave - 0.1, leave, t), glow: 0.35 * bump(leave + 0.1, 0.1, 0.4, t),
        show: ease(born - 0.12, born, t) * (1 - lin(leave + 0.3, leave + 0.7, t)) * (1 - calm), marks: 1});
    });
  });

  // ---- the simple line, running again for the last picture
  const F0 = T.so - 2.6;
  for (let i = 0; i < 30; i++) {
    const p = (t - F0) / BEAT - i;
    if (p < -9 || p > 6.2) continue;
    const s = Math.floor(p), f = p - s;
    const at: V3 = p < -0.5 ? [HEAD - SHORT_LEN / 2 - (-p - 0.5) * (SHORT_LEN + 0.1), LANE.y, z]
      : p < 0 ? hop([HEAD - SHORT_LEN / 2, LANE.y, z], [stationX(0), LINE_Y, z], ease(-0.5, 0, p), 0.3)
      : p < 4.55 ? [s >= 4 ? stationX(4) : lerp(stationX(s), stationX(s + 1), ease(0.6, 1, f)), LINE_Y, z]
      : p < 5 ? hop([stationX(4), LINE_Y, z], [LINE_W / 2 + 0.8, LANE.y, z], ease(4.55, 5, p), 0.3) : [LINE_W / 2 + 0.8 + (p - 5) * 1.6, LANE.y, z];
    cards.push({key: `last${i}`, at, len: SHORT_LEN, d: CARD_D, pips: KINDS[(i * 5 + 1) % 6].pips, done: [0, 1, 2, 3, 4].reduce((n, k) => n + ease(k + 0.12, k + 0.4, p), 0) / 5, glow: 0.3 * bump(5, 0.25, 0.8, p),
      show: clamp(p + 9) * (1 - lin(5.5, 6.2, p)), marks: 1});
  }
  const flowFire = (pad: number) => { const i0 = Math.round((t - F0) / BEAT - pad - 0.15); return Math.max(0, ...[i0 - 1, i0, i0 + 1].filter((i) => i >= 0 && i < 30).map((i) => bump(F0 + (i + pad + 0.15) * BEAT, 0.06, 0.3, t))); };

  const benches: BenchView[] = base.benches!.map((b) => {
    if (b.key === 'bench') return {...b, pads: b.pads.map((pad, p) => ({...pad, fire: Math.max(pad.fire, flowFire(p))}))};
    if (b.key === 'old-bench') return {...b, show: b.show * (1 - calm), cool: ease(T.now + 0.3, T.simple + 0.5, t),
      pads: b.pads.map((pad, p) => ({...pad, fire: Math.max(pad.fire, ...longs.flatMap((o) => [0, 1, 2].map((j) => (p === 0 ? 0 : bump(o.go + 0.3 + j * 0.3 + (p - 1) * 0.3 + 0.05, 0.04, 0.2, t)))))}))};
    if (b.key === 'old-plinth') return {...b, show: b.show * (1 - calm)};
    return b;
  });
  const drawers = base.drawers!.map((d) => (d.key.startsWith('old-') ? {...d, show: d.show * (1 - calm)} : d)).filter((d) => d.show > 0.01);
  const panes = (base.panes ?? []).map((p) => (p.key.startsWith('bed-') ? {...p, show: p.show * (1 - calm)} : p));

  // ---- the people
  const rise = [T.how + 0.3, T.how + 0.7, T.in2017 + 0.1, T.in2017 + 0.5].map((a) => ease(a, a + 0.9, t));
  const named = [ease(0.5, 1, rise[0]), ease(0.5, 1, rise[1]), ease(T.patterson - 0.1, T.patterson + 0.4, t), ease(T.hennessy - 0.1, T.hennessy + 0.4, t)];
  const awarded = [T.three - 0.1, T.three + 0.25, T.patterson + 0.2, T.hennessy + 0.2].map((a) => ease(a, a + 0.5, t));   // "three Turing Awards": 1967, 1987, 2017
  const stands: StandView[] = [...base.stands, ...CAST.map((p, i) => ({key: `last-${p.key}`, image: `portraits/${p.image}`, at: [ROW_X(i), (rise[i] - 1) * 0.5, ROW_Z] as V3, height: p.height, aspect: p.aspect, show: rise[i], tint: p.tint, backing: p.backing}))];
  const texts: TextView[] = [
    ...base.texts,
    {key: 'ask', at: [0, 5.9, ROW_Z], opacity: ease(T.how, T.how + 0.7, t), style: 'quote', text: 'How do you make a computer faster?'},
    {key: 'answer-1', at: [0, 4.98, ROW_Z], opacity: ease(T.ask, T.ask + 0.5, t), style: 'serif', text: 'Ask it to do less each time.'},
    {key: 'answer-2', at: [0, 4.4, ROW_Z], opacity: ease(T.itwill, T.itwill + 0.5, t), style: 'serif', text: 'It will get more done.'},
    ...CAST.map((p, i) => ({key: `cast-${p.key}`, at: [ROW_X(i), 0, ROW_Z] as V3, dy: 40, opacity: named[i], style: 'cast' as const, text: p.name})),
    ...CAST.map((p, i) => ({key: `award-${p.key}`, at: [ROW_X(i), 0, ROW_Z] as V3, dy: 78, opacity: awarded[i] * rise[i], style: 'credit' as const, text: `Turing Award · ${p.year}`})),
    ...OTHERS.map((name, i) => ({key: `other${i}`, at: [-7.2 + i * 3.6, 0, 2.9] as V3, opacity: ease(T.many - 0.05 + i * 0.22, T.many + 0.4 + i * 0.22, t), style: 'credit' as const, text: name})),
  ];

  return {...base, benches, drawers, panes, cards, chips: [...(base.chips ?? []), ...chips], phones, gates, stands, texts};
}
