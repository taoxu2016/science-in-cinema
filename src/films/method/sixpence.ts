import {boomCamera, cueTime, ease, lerp, type CamKey, type CamPose, type Word} from '../../story/kit';
import {CYAN, type ModelState, type SparkView, type StandView, type TextView, type TilesView, type TokenView, type UprightView, type V3} from '../../story/model';
import {FIRST, FLOOR, ROW_Z, mixV, slotX, split, splitLaid, tileAt, type SplitRun} from './row';
import {HOARE_AT, HOARE_H, splitCamera, splitParts, splitState} from './split';
import type {MethodTimes} from './times';

// Scene 4, Sixpence: the bet. It starts on the last picture of Split.
//   "In 1960, back in England, he joins a small computer company"   the line under his name changes
//   "His first task is to program a fast new sorting method"        a job to do: the cards go back to where they first stood, and the strip dims
//   "Hoare says he thinks he knows a faster one"                    the faint strip stirs
//   "His boss, Pat Shackleton, bets him sixpence that he does not"  his boss's name across the table, and a sixpence beside it
//   "Hoare wins the sixpence"                                       the split runs, quickly: the same 16 checks; the coin crosses to Hoare
//   "He calls the method Quicksort"                                 the word, over the strip
//   "In 1980 he receives the Turing Award, for his work on programming languages"   the word has gone; the award, and what it was for
// Rule: the award year never sits beside the word Quicksort. The 1980 citation is for programming languages.

export type SixpenceTimes = Record<'start' | 'in1960' | 'task' | 'says' | 'faster' | 'pat' | 'sixpence' | 'hoare2' | 'coin2' | 'calls' | 'quicksort' | 'in1980' | 'award' | 'for' | 'end', number>;
export function sixpenceTimes(words: Word[]): SixpenceTimes {
  const first = cueTime(words, 'In 1960');
  const c = (phrase: string, which = 0) => cueTime(words, phrase, first, which);
  return {
    start: first - 0.07, in1960: first, task: c('His first task'), says: c('Hoare says'), faster: c('knows a faster one', 2), pat: c('Pat Shackleton'), sixpence: c('bets him sixpence', 2),
    hoare2: c('Hoare wins the sixpence'), coin2: c('wins the sixpence', 2), calls: c('He calls the method'), quicksort: c('the method Quicksort', 2), in1980: c('In 1980'), award: c('the Turing Award', 1),
    for: c('for his work on'), end: c('Quicksort can have') - 0.07,
  };
}

const START = FIRST.map((_, i) => i);
const BOSS_AT: V3 = [4.7, 1.15, 0.2], COIN_THERE: V3 = [4.0, 0.07, 1.5], COIN_HERE: V3 = [-3.65, 0.07, 0.3];
/** The split again, as fast as it can be seen: the same rounds, the same checks. */
function again(from: number): SplitRun {
  const rounds = split(FIRST, START), pick: number[] = [], at: number[][] = [], move: [number, number][] = [];
  let t = from;
  for (const r of rounds) {
    pick.push(t); t += 0.07;
    at.push(r.checks.map((_, i) => t + i * 0.045)); t += r.checks.length * 0.045 + 0.03;
    move.push([t, t + 0.15]); t += 0.17;
  }
  return {heights: FIRST, rounds, pick, at, move};
}

const view = (T: SixpenceTimes, t: number, v: Omit<CamKey, 't'>): CamKey => ({t, ...v, az: v.az - 0.22 * (t - T.start)});
export function sixpenceCamera(t: number, S: MethodTimes): CamPose {
  const T = S.sixpence, from = splitCamera(S.split.end, S).key;
  const bet: Omit<CamKey, 't'> = {target: [-0.5, 1.25, 0.9], az: 7, el: 22, dist: 19.5};
  const award: Omit<CamKey, 't'> = {target: [-2.0, 1.2, 1.0], az: 9, el: 22, dist: 18};
  return boomCamera([
    {t: T.start, ...from},
    view(T, T.in1960 + 2.4, bet), view(T, T.in1980 - 0.3, bet),
    view(T, T.in1980 + 1.9, award), view(T, T.end, award),
  ], t);
}

export function sixpenceState(t: number, S: MethodTimes): ModelState {
  const T = S.sixpence, base = splitState(S.split.end, S), R = again(T.hoare2 + 0.1), go = R.pick[0] - 0.25;
  const back = ease(T.task + 0.2, T.task + 1.7, t), running = t >= go, parts = splitParts(R, Math.max(t, go));

  // ---- the cards: back to where they first stood, then split again
  const uprights: UprightView[] = base.uprights!.map((u, card) => {
    if (card >= 8) return u;
    if (running) return parts.uprights[card];
    const far = slotX(card) - u.at[0];
    return {...u, at: [lerp(u.at[0], slotX(card), back), 0, ROW_Z + Math.sin(Math.PI * back) * -Math.sign(far) * Math.min(1.5, Math.abs(far) * 0.3) * 0.34] as V3, edge: (u.edge ?? 0) * (1 - back)};
  });
  // ---- the strip: dimmed to faint marks, stirred when he says he knows a faster one, then laid again
  const stir = 0.3 * (ease(T.faster - 0.1, T.faster + 0.4, t) * (1 - ease(T.pat - 0.2, T.pat + 0.6, t)));
  const fresh = new Map(parts.tiles.map((c) => [`${c.x},${c.z}`, c]));
  const tiles: TilesView[] = base.tiles!.map((g) => (g.key !== 'split' ? g : {...g, tiles: g.tiles.map((c) => {
    const now = running ? fresh.get(`${c.x},${c.z}`) : undefined;
    return {...c, lit: Math.max(lerp(c.lit, 0.06, back) + stir, now ? now.lit * now.show : 0)};
  })}));

  // ---- the light
  const was = base.sparks![0], wait: V3 = [slotX(3.5), 3.2, ROW_Z];
  const done = R.move[R.move.length - 1][1] + 0.1;
  const light = !running ? was.at : t < done ? mixV(was.at, parts.light, ease(go, R.pick[0], t)) : mixV(parts.light, wait, ease(done, done + 0.8, t));
  const sparks: SparkView[] = [{...was, at: light}, {...base.sparks![1], at: [light[0], FLOOR + 0.04, light[2] + 0.32]}, ...(running ? parts.drops : [])];

  // ---- the sixpence
  const cross = ease(T.coin2 + 0.3, T.coin2 + 1.2, t);
  const tokens: TokenView[] = [{key: 'sixpence', shape: 'coin', at: [lerp(COIN_THERE[0], COIN_HERE[0], cross), COIN_THERE[1] + Math.sin(Math.PI * cross) * 2.1, lerp(COIN_THERE[2], COIN_HERE[2], cross)], tint: '#dfe9ee', show: ease(T.sixpence - 0.1, T.sixpence + 0.3, t)}];

  // ---- the words
  const foot: V3 = [HOARE_AT[0], 0, HOARE_AT[2]], prize = ease(T.in1980 + 0.2, T.in1980 + 0.8, t), named = ease(T.quicksort - 0.1, T.quicksort + 0.3, t) * (1 - ease(T.in1980 - 0.7, T.in1980 - 0.2, t));
  const man = ease(T.in1960 + 0.3, T.in1960 + 1.4, t);                 // his photograph stands again
  const stands: StandView[] = [{key: 'hoare', image: 'portraits/hoare', at: [HOARE_AT[0], (man - 1) * 0.5, HOARE_AT[2]], height: HOARE_H, aspect: 1, show: man, tint: CYAN, backing: true}];
  const texts: TextView[] = [
    ...base.texts.filter((x) => !['place', 'tally', 'hoare'].includes(x.key)),
    {...base.texts.find((x) => x.key === 'hoare')!, opacity: ease(T.in1960 + 0.9, T.in1960 + 1.4, t)},
    {key: 'england', at: foot, dy: 104, opacity: ease(T.in1960 + 1.1, T.in1960 + 1.6, t) * (1 - ease(T.in1980 - 0.2, T.in1980 + 0.2, t)), style: 'tag', text: 'England · 1960'},
    {key: 'prize', at: foot, dy: 104, opacity: prize, style: 'tag', text: 'Turing Award · 1980', tint: CYAN},
    {key: 'for', at: foot, dy: 142, opacity: ease(T.for - 0.1, T.for + 0.4, t), style: 'credit', text: 'for his work on programming languages'},
    {key: 'boss', at: BOSS_AT, opacity: ease(T.pat - 0.15, T.pat + 0.35, t) * (1 - ease(T.calls - 0.3, T.calls + 0.4, t)), style: 'name', text: 'Pat Shackleton', sub: 'his boss', tint: '#ffe9cc'},
    {key: 'quicksort', at: [slotX(5.6), 0, tileAt(5.0, 0)[1]], opacity: named, style: 'serif', text: 'Quicksort'},
    // the count is away while the word is there
    {...base.texts.find((x) => x.key === 'tally')!, text: String(running ? splitLaid(R, t) : 16), opacity: (running ? ease(go, go + 0.2, t) : 1 - ease(T.task + 0.2, T.task + 0.9, t)) * (1 - ease(T.quicksort - 0.5, T.quicksort - 0.15, t) * (1 - ease(T.in1980 - 0.1, T.in1980 + 0.4, t)))},
  ];

  return {...base, uprights, tiles, sparks, tokens, stands, texts};
}
