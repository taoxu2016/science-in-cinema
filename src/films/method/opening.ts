import {boomCamera, cueTime, ease, lerp, type CamKey, type CamPose, type Word} from '../../story/kit';
import {type ModelState, type PhoneView, type StripView, type TextView, type UprightView, type V3} from '../../story/model';
import {CARD_W, PITCH, bump} from './row';
import {triangleCamera, triangleState} from './triangle';
import type {MethodTimes} from './times';

// Scene 1, Opening: the phone, three lists in order, and the question. It ends on the empty table, where scene 2 starts.
//   "Open your phone and everything is in order"        a phone on the dark table is picked up and lights; three rows of cards rise behind it, each in order
//   "Names by the alphabet. Messages by the hour. Photographs by the day"   each row lights from end to end, with its words
//   (a breath)                                          the rows fall out of order
//   "Putting things in order is one of the oldest jobs we give computers"   and are put back
//   "In the 1960s, by one estimate, it took more than a quarter of their running time"   a bar; it lights as far as a quarter, and a little past
//   "Which helps more: a faster machine, or a better method?"   the question, alone on the empty table
// A card stands for a thing and is as tall as where it falls in its order: the film's one idea, before the film's own eight cards.
// The heights are invented and claim nothing. There is no light yet: the machine arrives in scene 2.

export type OpeningTimes = Record<'start' | 'open' | 'everything' | 'order' | 'names' | 'alphabet' | 'messages' | 'hour' | 'photos' | 'day' | 'putting' | 'oldest' | 'in1960' | 'took' | 'morethan' | 'quarter' | 'running'
  | 'which' | 'faster' | 'or' | 'end', number>;
export function openingTimes(words: Word[], end: number): OpeningTimes {
  const c = (phrase: string, which = 0) => cueTime(words, phrase, 0, which);
  return {
    start: 0, open: c('Open your phone'), everything: c('everything is in order'), order: c('everything is in order', 3), names: c('Names by the alphabet'), alphabet: c('Names by the alphabet', 1),
    messages: c('Messages by the hour'), hour: c('Messages by the hour', 1), photos: c('Photographs by the day'), day: c('Photographs by the day', 1), putting: c('Putting things in order'), oldest: c('one of the oldest jobs'),
    in1960: c('In the 1960s'), took: c('it took more than', 1), morethan: c('more than a quarter'), quarter: c('more than a quarter', 3), running: c('of their running time'),
    which: c('Which helps more'), faster: c('a faster machine or'), or: c('or a better method'), end,
  };
}

// ---- the stage
const PHONE_AT: V3 = [0, 0, 4.5], PHONE_L = 2.7;
const LISTS_Z = -0.5, PALE = '#e6f1f7';
/** Three lists, each of six things in order. `tall`: how tall each card stands, in its order. `mixed`: the place each one is thrown to when the rows fall out of order. */
const LISTS = [
  {key: 'names', x: -5.3, word: 'Names', by: 'by the alphabet', tall: [0.5, 0.9, 1.3, 1.6, 2.2, 2.6], mixed: [3, 0, 5, 1, 4, 2]},
  {key: 'messages', x: 0, word: 'Messages', by: 'by the hour', tall: [0.7, 1.0, 1.2, 1.7, 2.0, 2.5], mixed: [2, 5, 0, 4, 1, 3]},
  {key: 'photographs', x: 5.3, word: 'Photographs', by: 'by the day', tall: [0.4, 0.8, 1.5, 1.8, 2.3, 2.7], mixed: [4, 2, 0, 5, 3, 1]},
];
const placeX = (x: number, place: number) => x + (place - 2.5) * PITCH;
const BAR = {x0: -5, x1: 5, z: 1.3, w: 0.44};                             // the 1960s: all of their running time, as one bar

export function openingCamera(t: number, S: MethodTimes): CamPose {
  const T = S.opening, to = triangleCamera(S.triangle.start, S).key;
  const still = (at: number, v: Omit<CamKey, 't'>): CamKey => ({t: at, ...v, az: v.az - 0.22 * at});   // the boom drifts 0.22 degrees a second; a key says where it is at that moment
  const phone: Omit<CamKey, 't'> = {target: [0, 0.75, 4.3], az: -5, el: 27, dist: 9.5};
  const lists: Omit<CamKey, 't'> = {target: [0, 0.9, 1.1], az: -3, el: 23, dist: 21.5};
  const lists2: Omit<CamKey, 't'> = {target: [0, 0.9, 1.1], az: 0, el: 23, dist: 20.3};
  const bar: Omit<CamKey, 't'> = {target: [0, 0.6, 1.1], az: 2, el: 25, dist: 18};
  return boomCamera([
    still(0, phone), still(T.everything - 0.1, phone),
    still(T.order + 0.6, lists), still(T.in1960 - 0.5, lists2),
    still(T.in1960 + 0.8, bar), still(T.which - 0.4, bar),
    still(T.which + 1.4, to), still(T.end, to),                               // the empty table, as scene 2 first sees it
  ], t);
}

export function openingState(t: number, S: MethodTimes): ModelState {
  const T = S.opening, base = triangleState(S.triangle.start, S), mid = openingCamera(t, S).lookAt;
  const away = ease(T.in1960 - 0.5, T.in1960 + 0.2, t), here = 1 - away;   // the phone and the lists leave before the 1960s

  // ---- the phone: picked up, lit, put down again
  const lift = ease(T.open - 0.05, T.open + 0.8, t) * (1 - ease(T.everything - 0.1, T.order, t));
  const phones: PhoneView[] = here > 0.01 ? [{key: 'phone', at: PHONE_AT, size: PHONE_L, show: ease(0.05, 0.5, t) * here, lit: ease(T.open + 0.45, T.open + 0.8, t), lift}] : [];

  // ---- three lists, in order; thrown out of order; put back
  const cues = [T.names, T.messages, T.photos];
  const thrown = ease(T.day + 0.75, T.day + 1.2, t);
  const uprights: UprightView[] = [...base.uprights!];
  LISTS.forEach((list, l) => list.tall.forEach((h, i) => {
    const up = ease(T.everything + l * 0.22 + i * 0.07, T.everything + 0.55 + l * 0.22 + i * 0.07, t) * here;
    if (up < 0.01) return;
    const back = ease(T.putting + 0.1 + i * 0.13, T.putting + 0.75 + i * 0.13, t), u = thrown * (1 - back);    // put back one at a time, the shortest first
    const side = list.mixed[i] > i ? 1 : -1, round = Math.sin(Math.PI * u) * 0.34 * side;                         // two cards changing places pass round each other
    uprights.push({key: `${list.key}${i}`, at: [lerp(placeX(list.x, i), placeX(list.x, list.mixed[i]), u), 0, LISTS_Z + (list.mixed[i] === i ? 0 : round)], w: CARD_W, h, show: up, glow: 0.4 * bump(T.putting + 0.75 + i * 0.13, 0.12, 0.45, t),
      edge: 0.35 + 0.65 * Math.max(bump(cues[l] + 0.1 + i * 0.09, 0.1, 0.5, t), bump(T.oldest + 0.2 + l * 0.2 + i * 0.07, 0.1, 0.5, t))});
  }));

  // ---- the 1960s: their running time as one bar, and how much of it went on putting things in order
  const strips: StripView[] = [];
  const drawn = ease(T.in1960 - 0.1, T.in1960 + 0.9, t), gone = 1 - ease(T.which - 0.55, T.which - 0.05, t);
  if (drawn > 0.01 && gone > 0.01) {
    const {x0, x1, z, w} = BAR, at = (f: number) => lerp(x0, x1, f), lit = ease(T.took, T.quarter + 0.1, t) * 0.25, more = ease(T.quarter + 0.05, T.quarter + 0.6, t), STEP = 0.016;
    // a stretch of the bar. (Stretches lie end to end, never one over another; one shorter than the bar is wide is drawn across it.)
    const piece = (key: string, from: number, to: number, color: string, gain: number, opacity: number, f = 1): StripView => {
      const long = at(to) - at(from), middle = (at(from) + at(to)) / 2, look = {key, f, y: 0.012, color, to: color, mix: 0, gain, opacity: opacity * gone};
      return long >= w ? {...look, a: [at(from) + w / 2, z], b: [at(to) - w / 2, z], w} : {...look, a: [middle, z - w / 2 + long / 2], b: [middle, z + w / 2 - long / 2], w: long};
    };
    const past = more > 0.01 ? 0.25 + 4 * STEP : lit;                         // where the unlit rest of the bar begins
    strips.push(piece('time', past, 1, '#7f909b', 0.2, 0.9, past > 0 ? 1 : drawn));
    if (lit > 0.05) strips.push(piece('sorting', 0, lit, PALE, 0.95, 1));
    // "more than": past the quarter the lit stretch goes on a little, fading. How far is not claimed.
    if (more > 0.01) [0.75, 0.5, 0.28, 0.12].forEach((o, i) => strips.push(piece(`more${i}`, 0.25 + i * STEP, 0.25 + (i + 1) * STEP, PALE, lerp(0.2, 0.95, o * more), 0.95)));
    const tick = ease(T.quarter - 0.15, T.quarter + 0.25, t);
    if (tick > 0.01) strips.push({key: 'quarter', a: [at(0.25), z - 0.5], b: [at(0.25), z + 0.5], f: tick, y: 0.02, w: 0.05, color: PALE, to: PALE, mix: 0, gain: 1.1, opacity: 0.9 * gone});
  }

  // ---- the words
  const said = (at: number, till = T.in1960 - 0.5) => ease(at - 0.05, at + 0.45, t) * (1 - ease(till, till + 0.5, t));
  const asked = (at: number) => ease(at - 0.05, at + 0.5, t) * (1 - ease(T.end - 0.75, T.end - 0.2, t));
  const quarterAt: V3 = [lerp(BAR.x0, BAR.x1, 0.25), 0, BAR.z];
  const own: TextView[] = [
    ...LISTS.flatMap((list, l): TextView[] => [
      {key: `word-${list.key}`, at: [list.x, 0, LISTS_Z], dy: 52, opacity: said(cues[l]), style: 'side', text: list.word},
      {key: `by-${list.key}`, at: [list.x, 0, LISTS_Z], dy: 92, opacity: said([T.alphabet, T.hour, T.day][l]), style: 'side', text: '', sub: list.by, tint: '#cfe0ea'},
    ]),
    {key: 'sixties', at: [BAR.x0 - BAR.w / 2, 0, BAR.z], dy: -52, align: 'left', opacity: said(T.in1960 + 0.25, T.which - 0.55), style: 'tag', text: 'the 1960s'},
    {key: 'quarter', at: quarterAt, dy: 62, opacity: said(T.morethan, T.which - 0.55), style: 'side', text: 'more than a quarter'},
    {key: 'running', at: quarterAt, dy: 102, opacity: said(T.running, T.which - 0.55), style: 'side', text: '', sub: 'of their running time', tint: '#cfe0ea'},
    {key: 'ask1', at: mid, dy: -128, opacity: asked(T.which), style: 'quote', text: 'Which helps more:'},
    {key: 'ask2', at: mid, dy: 0, opacity: asked(T.faster), style: 'quote', text: 'a faster machine,'},
    {key: 'ask3', at: mid, dy: 128, opacity: asked(T.or), style: 'quote', text: 'or a better method?'},
  ];
  return {...base, uprights, strips, phones, texts: [...base.texts, ...own.filter((x) => x.opacity > 0.005)]};
}
