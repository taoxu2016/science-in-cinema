import {boomCamera, cueTime, ease, lerp, type CamKey, type CamPose, type Word} from '../../story/kit';
import {AMBER, CYAN, MONEY, type ModelState, type PhoneView, type SparkView, type StandView, type StripView, type TextView, type TileView, type TilesView, type UprightView, type V3} from '../../story/model';
import {CARD_W, FIRST, FLOOR, ROW_Z, TILE, UNIT, bump, inOrder, mixV, obvious, outline, randomPicks, slotX, split, splitTileAt, tileAt} from './row';
import {equalWays, towerCamera, towerState, wayAt} from './tower';
import type {MethodTimes} from './times';

// Scene 9, Close: the question again, the answer, and the film in one picture. It starts on the last picture of Tower.
//   "So, which helps more, a faster machine or a better method?"   the far view goes; the table again: the eight cards in order, and behind them, dim, the tower. The question
//   "The method"                                        the answer, large. The four stand in a row, with their award years
//   "Faster machines mattered: they turned hours into seconds"   the light quickens and grows; the obvious method's 28 checks, in under a second
//   "But a faster machine only does the same work sooner"   the same 28 tiles go dim and are laid again, sooner
//   "A better method leaves less work to do"            the triangle fades to its outline; the split's 16 tiles, cyan; a phone, lit
//   "When there is one"                                 the tower behind the cards lights, amber
//   (silence)                                           the picture holds; then everything goes, and a card: Tony Hoare, 1934-2026
// The three shapes lie round one row of cards at one size of tile: the strip (16) inside the triangle (28) in front, the tower (256) behind.
// All three are real: the obvious method and the split (cards picked at random, as on the bad day's last run) on the row as it stands, in order;
// and every way of dealing these cards into two lines.

export type CloseTimes = Record<'start' | 'which' | 'themethod' | 'faster' | 'turned' | 'but' | 'same' | 'better' | 'leaves' | 'less' | 'when' | 'last' | 'card' | 'end', number>;
const HOLD = 2.8, CARD = 5.5;                                              // after the last word the picture holds; then the card, to the end of the film
export function closeTimes(words: Word[]): CloseTimes {
  const first = cueTime(words, 'So which helps more');
  const c = (phrase: string, which = 0) => cueTime(words, phrase, first, which);
  return {
    start: first - 0.07, which: c('which helps more'), themethod: c('The method Faster machines'), faster: c('Faster machines mattered'), turned: c('they turned hours', 1), but: c('But a faster machine only'),
    same: c('the same work sooner', 1), better: c('A better method leaves', 1), leaves: c('leaves less work'), less: c('leaves less work', 1), when: c('When there is one'),
    last: words[words.length - 1].end, card: words[words.length - 1].end + HOLD, end: words[words.length - 1].end + HOLD + CARD,
  };
}

// ---- the stage: one row of cards, in order; the triangle and the strip in front of it, the tower behind
const SORTED = inOrder(FIRST);
const TRIANGLE = obvious(FIRST, SORTED);                                   // the obvious method on the row as it stands: 28 checks
const STRIP = split(FIRST, SORTED, randomPicks(10)).flatMap((r) => r.checks);   // the split, cards picked at random, on the same row: 16 checks
const EQUAL = equalWays(8);
if (TRIANGLE.length !== 28 || STRIP.length !== 16) throw new Error('The closing picture expects 28 checks and 16');
const PALE = '#e6f1f7';
// ---- the four, in a row behind the table, two on each side of the tower
const ROW_AT = -6.5, TALL = 3.5;
const CAST = [
  {key: 'hoare', image: 'portraits/hoare', name: 'Tony Hoare', year: 1980, x: -10.4, aspect: 1, tint: CYAN},
  {key: 'knuth', image: 'portraits/knuth', name: 'Donald Knuth', year: 1974, x: -5.6, aspect: 0.6758, tint: MONEY},
  {key: 'cook', image: 'portraits/cook_2007', name: 'Stephen Cook', year: 1982, x: 5.6, aspect: 0.817, tint: PALE},
  {key: 'karp', image: 'portraits/karp', name: 'Richard Karp', year: 1985, x: 10.4, aspect: 0.9525, tint: PALE},
];
const PHONE_AT: V3 = [-6.6, 0, 3.1], PHONE_L = 2.3;
const REST: V3 = [-3.5, 0.85, 2.7];                                        // where the light waits: in front of the row, clear of the names

const view = (T: CloseTimes, t: number, v: Omit<CamKey, 't'>): CamKey => ({t, ...v, az: v.az - 0.22 * (t - T.start)});
export function closeCamera(t: number, S: MethodTimes): CamPose {
  const T = S.close, from = towerCamera(S.tower.end, S).key;
  const table: Omit<CamKey, 't'> = {target: [0, 2.85, -1.2], az: -4, el: 22, dist: 32.5};
  const last: Omit<CamKey, 't'> = {target: [0, 2.85, -1.2], az: -2, el: 22, dist: 31.7};   // a slow move in, to the end
  return boomCamera([{t: T.start, ...from}, view(T, T.start + 3.2, table), view(T, T.end, last)], t, 24, 0.22);
}

/** When each of a quick run of checks is made: n of them, evenly, from `from` for `takes` seconds. */
const quick = (n: number, from: number, takes: number) => Array.from({length: n}, (_, i) => from + (takes * i) / (n - 1));

export function closeState(t: number, S: MethodTimes): ModelState {
  const T = S.close, base = towerState(S.tower.end, S), pose = closeCamera(t, S), mid = pose.lookAt;
  const out = ease(T.start + 0.1, T.start + 1.1, t), gone = 1 - out;      // Tower's far view goes
  const off = 1 - ease(T.card, T.card + 0.8, t);                           // at the end everything goes, for the card

  // ---- the cards, standing in order again
  const uprights: UprightView[] = [
    ...base.uprights!.map((u) => ({...u, show: u.show * gone})),
    ...FIRST.map((h, c): UprightView => ({key: `row${c}`, at: [slotX(SORTED[c]), 0, ROW_Z], w: CARD_W, h: h * UNIT, show: ease(T.start + 1.0 + SORTED[c] * 0.07, T.start + 1.7 + SORTED[c] * 0.07, t) * off, glow: 0,
      edge: 0.45 + 0.55 * bump(T.start + 2.1 + SORTED[c] * 0.07, 0.15, 0.5, t)})),
  ].filter((u) => u.show > 0.01);

  // ---- the three shapes
  const fast = quick(28, T.turned + 0.05, 0.85), sooner = quick(28, T.same - 0.1, 0.4), strip = quick(16, T.leaves + 0.05, 0.95);
  const dimmed = ease(T.but - 0.1, T.but + 0.4, t), over = ease(T.better - 0.25, T.better + 0.45, t);   // the triangle goes dim before its second run, and away for the strip
  const amber: TileView[] = TRIANGLE.map((c, i) => {
    const [x, z] = tileAt(c.pass, c.pair);                                  // each tile stays dim until the faster machine comes to it again
    return {x, z, show: ease(fast[i], fast[i] + 0.1, t) * (1 - over) * off, lit: (t < sooner[i] ? lerp(0.6, 0.1, dimmed) : 0.6) + 0.5 * (bump(fast[i] + 0.02, 0.02, 0.3, t) + bump(sooner[i] + 0.02, 0.02, 0.25, t))};
  });
  const cyan: TileView[] = STRIP.map((c, i) => { const [x, z] = splitTileAt(c); return {x, z, show: ease(strip[i], strip[i] + 0.12, t) * off, lit: 0.7 + 0.5 * bump(strip[i] + 0.03, 0.03, 0.4, t)}; });
  const stood = ease(T.start + 1.3, T.start + 2.6, t), lit = ease(T.when - 0.1, T.when + 0.6, t);
  const tower: TileView[] = [], right: TileView[] = [];
  for (let i = 0; i < 256; i++) {
    const [x, z] = wayAt(i), show = ease(T.start + 1.3 + i * 0.004, T.start + 1.7 + i * 0.004, t) * off;
    tower.push({x, z, show, lit: lerp(0.07, 0.5, lit) + 0.25 * bump(T.when + 0.35 + (i / 256) * 0.5, 0.2, 0.5, t)});
    if (EQUAL.includes(i)) right.push({x, z, show, lit: lerp(0.2, 0.75, lit)});
  }
  const fading = (g: TilesView): TilesView => ({...g, tiles: g.tiles.map((x) => ({...x, show: x.show * gone}))});
  const tiles: TilesView[] = [
    ...(gone > 0.01 ? base.tiles!.map(fading) : []),
    ...(stood > 0.001 && off > 0.01 ? [{key: 'tower', size: TILE, tint: AMBER, y: FLOOR, tiles: tower}, {key: 'tower-right', size: TILE, tint: PALE, y: FLOOR + 0.004, tiles: right}] : []),
    ...(t > fast[0] && off > 0.01 ? [{key: 'triangle', size: TILE, tint: AMBER, y: FLOOR, tiles: amber}] : []),
    ...(t > strip[0] && off > 0.01 ? [{key: 'strip', size: TILE, tint: CYAN, y: FLOOR + 0.002, tiles: cyan}] : []),
  ];
  const strips: StripView[] = [
    ...base.strips.map((s) => ({...s, opacity: s.opacity * gone})).filter((s) => s.opacity > 0.01),
    ...outline('shape', 8, ease(T.start + 2.2, T.start + 3.4, t), PALE, 0.9, 0.75 * off),   // where the triangle is: the pale line of scene 2
  ];

  // ---- the light: the machine. It quickens and grows, and goes where the checks are made.
  const was = base.sparks![0], wasPool = base.sparks![1], home = ease(T.start + 0.3, T.start + 2.6, t), quicker = ease(T.faster, T.turned, t), more = ease(T.but + 0.3, T.same - 0.1, t);
  const over28 = (at: number[]): V3 | null => { const i = at.filter((a) => a <= t).length - 1; if (i < 0 || t > at[27] + 0.25) return null; const [x, z] = tileAt(TRIANGLE[i].pass, TRIANGLE[i].pair); return [x, 0.9, z]; };
  const over16 = (): V3 | null => { const i = strip.filter((a) => a <= t).length - 1; if (i < 0 || t > strip[15] + 0.25) return null; const [x, z] = splitTileAt(STRIP[i]); return [x, 0.9, z]; };
  const busy = over28(fast) ?? over28(sooner) ?? over16();
  const light = busy ?? mixV(was.at, REST, home);
  const beat = 0.5 + 0.5 * Math.sin(2 * Math.PI * (0.9 + 4 * quicker + 4 * more) * (t - T.start));
  const show = lerp(was.show, 0.8 + 0.2 * beat, home) * off, r = lerp(lerp(was.r!, 0.075, home), 0.12, 0.5 * (quicker + more)), pool = lerp(lerp(was.pool!, 1.3, home), 2.2, 0.5 * (quicker + more));
  const sparks: SparkView[] = [
    {...was, at: light, show, r, pool, orb: true},
    {...wasPool, at: mixV(wasPool.at, [light[0], FLOOR + 0.04, light[2] + 0.3], home), show: lerp(wasPool.show, 0.5 * show, home), pool: lerp(wasPool.pool!, pool * 1.1, home)},
  ].filter((s) => s.show > 0.005);

  // ---- the four, and the phone of the first picture
  const up = (i: number) => ease(T.themethod + 0.15 + i * 0.3, T.themethod + 0.95 + i * 0.3, t) * off;
  const lean = (x: number) => Math.cos(Math.atan2(pose.position[1] - TALL / 2, Math.hypot(pose.position[0] - x, pose.position[2] - ROW_AT)));   // drawn taller by as much as the camera's height would squash it
  const stands: StandView[] = [
    ...base.stands.map((p) => ({...p, show: p.show * gone})),
    ...CAST.map((p, i): StandView => ({key: `cast-${p.key}`, image: p.image, at: [p.x, (up(i) - 1) * 0.5, ROW_AT], height: TALL / lean(p.x), aspect: p.aspect * lean(p.x), show: up(i), tint: p.tint, backing: true})),
  ].filter((p) => p.show > 0.01);
  const phoneOn = ease(T.leaves - 0.3, T.leaves + 0.5, t) * off;
  const phones: PhoneView[] = phoneOn > 0.01 ? [{key: 'phone', at: PHONE_AT, size: PHONE_L, show: phoneOn, lit: ease(T.less + 0.2, T.less + 0.7, t)}] : [];

  // ---- the words: the question, the answer, and at the end the card
  const said = (at: number) => ease(at - 0.05, at + 0.55, t) * off, card = ease(T.card + 0.6, T.card + 1.5, t);
  // text set to a size of its own: how large it must be on the table to come out `scale` times its usual size at that point
  const perUnit = 540 / Math.tan((12 * Math.PI) / 180), ahead = mid.map((v, i) => (v - pose.position[i]) / pose.key.dist);
  const sized = (scale: number, at: V3) => (scale * 100 * at.reduce((sum, v, i) => sum + (v - pose.position[i]) * ahead[i], 0)) / perUnit;
  const texts: TextView[] = [
    ...base.texts.map((x) => ({...x, opacity: x.opacity * (1 - ease(T.start + 0.05, T.start + 0.6, t))})).filter((x) => x.opacity > 0.01),
    {key: 'ask', at: mid, dy: -486, opacity: said(T.which), style: 'serif', text: 'Which helps more, a faster machine or a better method?'},
    {key: 'answer', at: mid, dy: -396, opacity: said(T.themethod), style: 'quote', text: 'The method.'},
    {key: 'when', at: mid, dy: -306, opacity: said(T.when), style: 'serif', text: 'When there is one.'},
    ...CAST.map((p, i): TextView => ({key: `name-${p.key}`, at: [p.x, 0, ROW_AT], dy: 40, opacity: ease(T.themethod + 0.5 + i * 0.3, T.themethod + 1.0 + i * 0.3, t) * off, style: 'cast', text: p.name})),
    ...CAST.map((p, i): TextView => ({key: `award-${p.key}`, at: [p.x, 0, ROW_AT], dy: 78, opacity: ease(T.themethod + 1.1 + i * 0.3, T.themethod + 1.6 + i * 0.3, t) * off, style: 'credit', text: `Turing Award · ${p.year}`, world: sized(0.86, [p.x, 0, ROW_AT])})),   // a little smaller than usual: four in a row
    {key: 'card', at: mid, dy: -20, opacity: card, style: 'name', text: 'Tony Hoare', sub: '1934–2026', tint: '#cfe0ea', world: sized(1.55, mid)},   // half as large again as a name under a photograph
  ];
  return {...base, uprights, tiles, strips, sparks, stands, phones, texts};
}
