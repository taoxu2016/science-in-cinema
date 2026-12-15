import {boomCamera, clamp, cueTime, ease, lerp, type CamKey, type CamPose, type Word} from '../../story/kit';
import {SURFACE_Y, type ModelState, type StandView, type TextView, type V3} from '../../story/model';
import {dealCamera, dealState, ledgerX} from './bank';
import {CAST} from './opening';
import type {StoryTimes} from './times';

// Scene Coda: Stonebraker, and the tables leaving the laboratory.
//   "Both Ingres and its successor, Postgres"       the two tables take those names
//   "released as open software"                     copies of the tables spread across the world, wave after wave
//   "underneath the software the world runs on"     a sheet of glass slides over all of it
// Scene Close: the film's first picture again.
//   "You are not supposed to know."                 the glass turns solid: a plain surface, a reader, a card
//   "four Turing Awards, and a good many people who never won one"   the four stand on it, and the others are named

export type CodaTimes = Record<'start' | 'stonebraker' | 'ingres' | 'postgres' | 'released' | 'carrying' | 'underneath' | 'award' | 'end', number>;
export function codaTimes(words: Word[]): CodaTimes {
  const first = cueTime(words, 'Back at Berkeley');
  const c = (phrase: string, which = 0) => cueTime(words, phrase, first, which);
  return {start: first - 0.07, stonebraker: c('Stonebraker keeps'), ingres: c('Both Ingres', 1), postgres: c('Postgres'), released: c('are released', 1), carrying: c('carrying these ideas'),
    underneath: c('underneath'), award: c('His award comes'), end: c('So, where does') - 0.07};
}
export type CloseTimes = Record<'start' | 'where' | 'not' | 'know' | 'took' | 'many' | 'true' | 'end', number>;
export function closeTimes(words: Word[], duration: number): CloseTimes {
  const first = cueTime(words, 'So, where does');
  const c = (phrase: string, which = 0) => cueTime(words, phrase, first, which);
  return {start: first - 0.07, where: c('where does the data'), not: c('You are not supposed'), know: c('supposed to know', 2), took: c('It took four'), many: c('a good many'), true: c('make it true', 2), end: duration};
}

const MAN_AT: V3 = [-0.3, 0, -3.3], MAN_H = 2.9, MAN_ASPECT = 1.1799, PALE = '#d6f3ff';

export function codaCamera(t: number, S: StoryTimes): CamPose {
  const C = S.coda, from = dealCamera(C.start, S).key;
  const near: Omit<CamKey, 't'> = {target: [0, 1.0, -0.5], az: -8, el: 37, dist: 23.5};
  const world: Omit<CamKey, 't'> = {target: [0, 0.4, -13], az: -9, el: 26, dist: 46};
  return boomCamera([{t: C.start, ...from}, {t: C.start + 0.3, ...from}, {t: C.released - 0.3, ...near}, {t: C.carrying + 2.6, ...world}, {t: C.end, ...world}], t);
}
export function codaState(t: number, S: StoryTimes, rest = 0): ModelState {
  const C = S.coda, keep = 1 - rest;
  const base = dealState(t, S, ease(C.start + 0.1, C.start + 1.2, t));          // Gray and the bank step back
  const man = ease(C.stonebraker - 0.5, C.stonebraker + 0.4, t) * keep;
  const label: V3 = [MAN_AT[0] + (MAN_H * MAN_ASPECT) / 2 + 0.35, MAN_H * 0.62, MAN_AT[2]];
  const title = (k: number): V3 => [ledgerX(k), 0.05, -2.14];
  return {
    ...base,
    stands: [...base.stands, {key: 'stonebraker', image: 'portraits/stonebraker', at: [MAN_AT[0], (man - 1) * 0.5, MAN_AT[2]], height: MAN_H, aspect: MAN_ASPECT, show: man, tint: PALE, backing: true}],
    slabs: {wave: Math.max(0, t - C.released) * 11, show: 1},
    surface: {far: lerp(95, -180, ease(C.underneath - 0.2, C.underneath + 2.8, t)), opacity: 0.4},
    texts: [
      ...base.texts,
      {key: 'ingres-name', at: title(0), dy: -30, opacity: ease(C.ingres - 0.15, C.ingres + 0.3, t) * keep, style: 'title', text: 'Ingres'},
      {key: 'postgres-name', at: title(2), dy: -30, opacity: ease(C.postgres - 0.15, C.postgres + 0.3, t) * keep, style: 'title', text: 'Postgres'},
      {key: 'stonebraker', at: label, align: 'left', opacity: man, style: 'side', text: 'Michael Stonebraker'},
      {key: 'stonebraker-award', at: label, dy: 44, align: 'left', opacity: ease(C.award - 0.1, C.award + 0.4, t) * keep, style: 'tag', text: 'Turing Award · 2014', tint: PALE},
    ],
  };
}

const YEARS = ['1973', '1981', '1998', '2014'];
const OTHERS = ['Chris Date', 'Donald Chamberlin', 'Raymond Boyce', 'Patricia Selinger', 'Eugene Wong'];
const DESK: V3 = [0, SURFACE_Y, 3.5];

export function closeCamera(t: number, S: StoryTimes): CamPose {
  const Z = S.close, from = codaCamera(Z.start, S).key;
  const last: Omit<CamKey, 't'> = {target: [0, 2.2, -1.0], az: -5, el: 21, dist: 23.5};
  return boomCamera([{t: Z.start, ...from}, {t: Z.start + 0.2, ...from}, {t: Z.where + 1.2, ...last}, {t: Z.end, ...last}], t);
}
export function closeState(t: number, S: StoryTimes): ModelState {
  const Z = S.close;
  const base = codaState(t, S, ease(Z.start + 0.1, Z.start + 1.0, t));
  const tap = Z.know, down = ease(tap - 0.7, tap - 0.03, t);
  const ring = (key: string, at: number, reach: number, secs: number) => { const u = clamp((t - at) / secs); return {key, at: [DESK[0], SURFACE_Y + 0.012, DESK[2] + 0.22] as V3, r: 0.32 + reach * u, show: t > at ? (1 - u) ** 1.4 : 0, tint: '#dff6ff'}; };
  const glimpse = ease(tap + 0.15, tap + 0.5, t) * (1 - ease(tap + 0.6, tap + 1.4, t));        // for a moment the tap shows what is underneath
  const shown = ease(Z.where - 0.3, Z.where + 0.5, t);
  const stands: StandView[] = CAST.map((p, i) => {
    const show = ease(Z.took + 0.15 + i * 0.28, Z.took + 0.85 + i * 0.28, t);
    return {key: `last${i}`, image: p.image, at: [-6.45 + i * 4.3, SURFACE_Y + (show - 1) * 0.5, -3.2], height: p.h * 0.82, aspect: p.aspect, show, tint: p.tint, backing: p.backing};
  });
  const texts: TextView[] = [
    ...base.texts,
    {key: 'ask', at: [0, 5.7, -3.2], opacity: ease(Z.where + 0.1, Z.where + 0.8, t), style: 'quote', text: 'Where does the data live?'},
    {key: 'answer', at: [0, 4.72, -3.2], opacity: ease(Z.not, Z.not + 0.5, t), style: 'serif', text: 'You are not supposed to know.'},
    ...CAST.map((p, i) => ({key: `last${i}`, at: [-6.45 + i * 4.3, SURFACE_Y, -3.2] as V3, dy: 52, opacity: stands[i].show, style: 'cast' as const, text: p.name, sub: `Turing Award · ${YEARS[i]}`, tint: p.tint})),
    ...OTHERS.map((name, i) => ({key: `other${i}`, at: [-6.6 + i * 3.3, SURFACE_Y, 1.0] as V3, opacity: ease(Z.many - 0.05 + i * 0.2, Z.many + 0.4 + i * 0.2, t), style: 'credit' as const, text: name})),
  ];
  return {
    ...base, texts, stands: [...base.stands, ...stands],
    surface: {far: -180, opacity: lerp(0.4, 1, ease(Z.not - 0.8, Z.not + 0.1, t)) - 0.42 * glimpse},
    tokens: [
      ...(base.tokens ?? []),
      {key: 'reader', shape: 'reader', at: DESK, tint: '#dff6ff', show: shown},
      {key: 'card', shape: 'card', at: [lerp(2.3, DESK[0] + 0.03, down), lerp(3.8, SURFACE_Y + 0.38, down) + 0.14 * ease(tap + 0.1, tap + 0.6, t), lerp(7.0, DESK[2] + 0.22, down)], yaw: -0.25, tint: '#ffb45e', show: ease(tap - 1.0, tap - 0.6, t)},
    ],
    pulses: [ring('tap', tap, 15, 2.3), ring('true', Z.true + 0.1, 20, 2.6)],
    dark: ease(Z.end - 1.0, Z.end - 0.15, t),
  };
}
