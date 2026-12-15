import {boomCamera, cueTime, ease, lerp, type CamKey, type CamPose, type Word} from '../../story/kit';
import {type CardView, type ChipView, type ModelState, type PhoneView, type SparkView, type TextView, type V3} from '../../story/model';
import {benchCamera} from './bench';
import {CARD_D, EMPTY, bump, cardLen} from './workshop';
import type {FasterTimes} from './times';

// Scene 1, Opening: the phone, the chip inside it, and the question.
//   "You pick up your phone, and it is awake"          a phone on the dark table is lifted; its screen lights
//   "Inside it, a chip"                                it is put down, its case turns to glass, and there is the chip
//   "billions of small instructions every second"      the chip's line of stations flickers; points of light race across it
//   "making transistors smaller"                       the chip is ruled into squares, then smaller squares, and smaller again
//   "Should each instruction do more, or less?"        two cards: a long one with many steps, a short one with few
//   "For thirty years, the answer was more."           the long card grows; the short one goes
// The scene ends on the empty table, where the next scene starts.
// This file is the choreography (plain numbers). ModelScene.tsx only draws what it says.

export type OpeningTimes = Record<'start' | 'pick' | 'awake' | 'thought' | 'inside' | 'chip' | 'carrying' | 'billions' | 'second' | 'worth' | 'great' | 'making' | 'smaller' | 'but' | 'argument' | 'should' | 'more' | 'less'
  | 'thirty' | 'answer' | 'more2' | 'end', number>;
export function openingTimes(words: Word[], end: number): OpeningTimes {
  const c = (phrase: string, which = 0) => cueTime(words, phrase, 0, which);
  return {
    start: 0, pick: c('You pick up your phone', 1), awake: c('it is awake', 2), thought: c('finished the thought', 2), inside: c('Inside it'), chip: c('a chip is carrying', 1), carrying: c('a chip is carrying', 3),
    billions: c('billions of small'), second: c('every second', 1), worth: c('It is worth asking'), great: c('A great deal'), making: c('making transistors smaller'), smaller: c('making transistors smaller', 2),
    but: c('But part of it'), argument: c('an argument about design', 1), should: c('Should each instruction'), more: c('do more or less', 1), less: c('do more or less', 3),
    thirty: c('For thirty years'), answer: c('the answer was more', 1), more2: c('the answer was more', 3), end,
  };
}

const PHONE_AT: V3 = [0, 0, 0.6], PHONE_L = 3.4, CHIP_S = 1.15;
const LONG_AT: V3 = [-1.25, 0.015, 1.0], SHORT_AT: V3 = [1.5, 0.015, 1.0];

export function openingCamera(t: number, S: FasterTimes): CamPose {
  const T = S.opening, to = benchCamera(S.bench.start, S).key;
  const phone: Omit<CamKey, 't'> = {target: [0, 1.0, 0.5], az: -10, el: 28, dist: 11};
  const chip: Omit<CamKey, 't'> = {target: [0, 0.1, 0.65], az: -6, el: 50, dist: 5.4};
  const cards: Omit<CamKey, 't'> = {target: [-0.2, 0.1, 1.1], az: -8, el: 44, dist: 7.6};
  return boomCamera([
    {t: 0, ...phone}, {t: T.thought + 0.3, ...phone},
    {t: T.chip + 0.9, ...chip}, {t: T.but - 0.2, ...chip},
    {t: T.argument + 0.6, ...cards}, {t: T.more2 - 0.1, ...cards},
    {t: T.end, ...to, az: to.az - 0.22 * T.end},                             // the boom drifts 0.22 degrees a second: arrive where the next scene starts
  ], t);
}

export function openingState(t: number, S: FasterTimes): ModelState {
  const T = S.opening, out = 1 - ease(T.more2 + 0.25, T.end - 0.2, t);

  // ---- the phone: picked up, awake, put down again, and then glass
  const lift = ease(T.pick - 0.05, T.pick + 0.9, t) * (1 - ease(T.thought + 0.2, T.inside + 0.1, t));
  const glass = ease(T.inside, T.inside + 0.8, t), phoneShow = ease(0.1, 0.7, t) * (1 - ease(T.worth - 0.2, T.worth + 0.9, t));
  const phones: PhoneView[] = [{key: 'phone', at: PHONE_AT, size: PHONE_L, show: phoneShow, lit: ease(T.awake - 0.45, T.awake - 0.15, t), lift, see: glass}];

  // ---- the chip inside it
  const chipShow = ease(T.inside + 0.3, T.chip + 0.3, t) * (1 - ease(T.but + 0.2, T.argument + 0.2, t));
  const running = ease(T.carrying - 0.1, T.carrying + 0.5, t) * (1 - ease(T.great - 0.4, T.great + 0.3, t));
  const fine = ease(T.great + 0.1, T.smaller + 0.9, t);
  const chips: ChipView[] = [{key: 'chip', at: [PHONE_AT[0], 0.03, PHONE_AT[2]], size: CHIP_S, show: chipShow, lit: running, run: t > T.carrying ? (t - T.carrying) * 22 : -1, grid: t > T.great - 0.2 ? lerp(0, 5, fine) : undefined}];
  const sparks: SparkView[] = [];
  for (let k = 0; k < 44; k++) {                                              // "billions of small instructions": points of light racing along the chip's line
    const a = T.carrying + 0.2 + k * 0.085, u = (t - a) / 0.32;
    if (u < 0 || u > 1 || running < 0.05) continue;
    sparks.push({key: `bit${k}`, at: [PHONE_AT[0] + (u - 0.5) * CHIP_S * 0.8, 0.17, PHONE_AT[2] + ((k % 3) - 1) * 0.05], show: Math.sin(Math.PI * u) * running, tint: '#c9f3ff', r: 0.02, pool: 0.16});
  }

  // ---- "Should each instruction do more, or less?"
  const come = (a: number) => ease(a - 0.5, a + 0.2, t);
  const won = ease(T.thirty + 0.1, T.answer + 0.6, t);
  const cards: CardView[] = [
    {key: 'more', at: LONG_AT, len: lerp(cardLen(12), cardLen(21), won), d: CARD_D, pips: 0, done: 0, glow: 0.45 * bump(T.more + 0.1, 0.25, 0.6, t) + 0.4 * bump(T.more2 + 0.1, 0.3, 0.6, t), show: come(T.argument + 0.3) * out, marks: 1, markN: Math.round(lerp(12, 21, won))},
    {key: 'less', at: SHORT_AT, len: cardLen(3), d: CARD_D, pips: 0, done: 0, glow: 0.45 * bump(T.less + 0.1, 0.25, 0.6, t), show: come(T.argument + 0.6) * (1 - ease(T.thirty + 0.4, T.answer + 0.3, t)), marks: 1, markN: 3},
  ];
  const texts: TextView[] = [
    {key: 'more', at: [LONG_AT[0], 0, LONG_AT[2] + 0.3], dy: 44, opacity: ease(T.more - 0.1, T.more + 0.3, t) * out, style: 'tag', text: 'more'},
    {key: 'less', at: [SHORT_AT[0], 0, SHORT_AT[2] + 0.3], dy: 44, opacity: ease(T.less - 0.1, T.less + 0.3, t) * (1 - ease(T.thirty + 0.4, T.answer + 0.3, t)), style: 'tag', text: 'less'},
  ];
  return {...EMPTY, phones, chips, sparks, cards, texts};
}
