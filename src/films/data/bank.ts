import {boomCamera, clamp, cueTime, ease, lerp, mixHex, type CamKey, type CamPose, type Word} from '../../story/kit';
import {KIND_TINT, MONEY, RED, cellAt, rowZ, tableX, type BeamView, type ModelState, type PaneView, type TextView, type TokenView, type V3} from '../../story/model';
import {SLOT} from './tables';
import {testCamera, testState} from './test';
import type {StoryTimes} from './times';

// Two scenes on the same stage. System R's tables become two bank ledgers, "your bank" and
// "across town"; the row that was customer 1042 is "your account".
//
// Scene Bank: "Picture two moments."
//   "you send five hundred dollars across town ... the power cuts out"   a coin leaves your account, the lights go out, it never lands
//   "two people swipe cards ... Both say yes"                           two cards read the same $500 and both take it
// Scene Deal: Gray's transaction, shown by running the same two moments again.
//   "written down before it counts"         each step appears in a list before the ledger changes
//   "hidden from everyone else"             the rows in mid-change are veiled; the veil still shows the old values
//   "rewinds to the moment before you began"   the power fails again; the list un-writes, the coin goes home
//   "one of them waits its turn"            the first card holds the row; the second waits, then finds nothing to take
//   "happens completely, or not at all"     the framed change lands on both sides at once

export type BankTimes = Record<'start' | 'bank' | 'first' | 'town' | 'takes' | 'account' | 'then' | 'cuts' | 'gone' | 'second' | 'cards' | 'same' | 'instant' | 'check' | 'enough' | 'yes' | 'end', number>;
export function bankTimes(words: Word[]): BankTimes {
  const first = cueTime(words, 'One problem is left');
  const c = (phrase: string, which = 0) => cueTime(words, phrase, first, which);
  return {
    start: first - 0.07, bank: c('your bank'), first: c('First, you send'), town: c('across town'), takes: c('The machine takes'), account: c('from your account', 1),
    then: c('and then the power'), cuts: c('cuts out'), gone: c('simply gone', 1), second: c('Second, two people'), cards: c('swipe cards', 1), same: c('against the same', 2),
    instant: c('exact same instant'), check: c('Both machines check'), enough: c('Both see enough'), yes: c('Both say yes'), end: c('Jim Gray, working') - 0.07,
  };
}
export type DealTimes = Record<'start' | 'gray' | 'transaction' | 'every' | 'counts' | 'hidden' | 'fails' | 'rewinds' | 'began' | 'two' | 'reach' | 'waits' | 'set' | 'completely' | 'nothing' | 'promise' | 'award' | 'end', number>;
export function dealTimes(words: Word[]): DealTimes {
  const first = cueTime(words, 'Jim Gray, working');
  const c = (phrase: string, which = 0) => cueTime(words, phrase, first, which);
  return {
    start: first - 0.07, gray: first, transaction: c('a transaction precise', 1), every: c('Every step is written'), counts: c('before it counts', 2), hidden: c('hidden from everyone'),
    fails: c('anything fails', 1), rewinds: c('rewinds'), began: c('you began', 1), two: c('when two changes'), reach: c('reach for'), waits: c('waits its turn'),
    set: c('A set of changes'), completely: c('completely'), nothing: c('Nothing is ever'), promise: c('That promise'), award: c('Gray receives'), end: c('Back at Berkeley') - 0.07,
  };
}

// ---- the stage
const ROW = 2;                                               // "your account": the row that was customer 1042
const SHIFT = 1.1;                                           // the two ledgers move in towards each other
export const ledgerX = (table: number) => tableX(table) + (table === 0 ? SHIFT : -SHIFT);
const balance = (table: number, row: number): V3 => { const c = cellAt(table, row, 1); return [c[0] + (table === 0 ? SHIFT : -SHIFT), c[1], c[2]]; };
const CELL_L = balance(0, ROW), CELL_R = balance(2, ROW);
const ACCOUNT = '#6fb6cc', EMPTY = '#3f6a55';                // an account number; a balance cell with nothing to show
const CARD_A = '#ffb45e', CARD_B = '#b9a6ff';
const GRAY_AT: V3 = [-0.3, 0, -3.3], GRAY_H = 3.7, GRAY_ASPECT = 0.8161;
const bump = (at: number, up: number, down: number, t: number) => ease(at - up, at, t) * (1 - ease(at, at + down, t));

type Tone = 'has' | 'zero' | 'owes';
type Step = {at: number; text: string; tone: Tone};
const TONE: Record<Tone, {tint: string; glow: number; ink: string}> = {
  has: {tint: MONEY, glow: 0.95, ink: '#06180e'}, zero: {tint: EMPTY, glow: 0, ink: '#cfe9dc'}, owes: {tint: RED, glow: 0.8, ink: '#ffffff'},
};
function valueAt(steps: Step[], t: number) {
  let k = 0;
  steps.forEach((s, i) => { if (t >= s.at) k = i; });
  return {now: steps[k], was: steps[Math.max(0, k - 1)], w: k === 0 ? 1 : ease(steps[k].at, steps[k].at + 0.18, t)};
}
const hop = (a: V3, b: V3, u: number, height: number): V3 => [lerp(a[0], b[0], u), lerp(a[1], b[1], u) + Math.sin(Math.PI * u) * height, lerp(a[2], b[2], u)];
const above = (p: V3, y: number): V3 => [p[0], y, p[2]];

// What is happening on the ledgers at one moment.
type Play = {
  turn: number;                    // 0..1: the tables have become two ledgers
  told: number;                    // 0..1: the two accounts of the story are picked out
  left: Step[]; right: Step[];     // what each account holds, over time
  hidden?: number;                 // 0..1: the accounts are veiled...
  seen?: [string, string];         // ...and this is what everyone else still sees
  glow?: (side: number, row: number) => number;   // other accounts lighting up
  town: number;                    // 0..1: "across town" is named
  named?: number;                  // 0..1: the ledgers still carry their bank names (default 1)
  tokens: TokenView[]; panes: PaneView[]; beams: BeamView[]; texts: TextView[]; dark: number;
};

function ledgers(base: ModelState, t: number, play: Play): ModelState {
  const {turn, told} = play, hidden = play.hidden ?? 0;
  const side = [valueAt(play.left, t), null, valueAt(play.right, t)];
  const records = base.records.map((rec) => {
    if (rec.id >= 100) return rec;
    const {table, row} = SLOT[rec.id];
    if (table === 1) return {...rec, scale: (rec.scale ?? 1) * (1 - ease(0.05, 0.7, turn))};        // the orders leave: a gap, "across town"
    const v = side[table]!, story = row === ROW, extra = play.glow?.(table, row) ?? 0;
    const tint = story ? mixHex(EMPTY, mixHex(TONE[v.was.tone].tint, TONE[v.now.tone].tint, v.w), play.named ?? 1) : extra > 0 ? mixHex(EMPTY, MONEY, extra) : EMPTY;
    const glow = story ? lerp(TONE[v.was.tone].glow, TONE[v.now.tone].glow, v.w) * told * (1 - hidden * 0.85) : extra * 0.8;
    return {
      ...rec, glow: lerp(rec.glow, 0, turn), x: rec.x + (table === 0 ? SHIFT : -SHIFT) * ease(0.1, 1, turn),
      keyTint: mixHex(KIND_TINT[rec.kind], ACCOUNT, turn), keyGlow: lerp(rec.keyGlow, story ? 0.3 * told : 0, turn),
      fk: 'order' as const, fkTint: mixHex(table === 2 ? KIND_TINT.order : EMPTY, tint, turn), fkShow: table === 0 ? turn : 1,
      fkGlow: lerp(rec.fkGlow, glow, turn), fkText: lerp(rec.fkText, story ? told : 0, turn),
    };
  });
  const values: TextView[] = [0, 2].flatMap((table) => {
    const v = side[table]!, at = table === 0 ? CELL_L : CELL_R, real = told * (1 - hidden);
    const seen = play.seen?.[table === 0 ? 0 : 1];
    return [
      {key: `bal${table}-was`, at, opacity: real * (1 - v.w), style: 'cell' as const, text: v.was.text, tint: TONE[v.was.tone].ink, world: 0.215},
      {key: `bal${table}-now`, at, opacity: real * v.w, style: 'cell' as const, text: v.now.text, tint: TONE[v.now.tone].ink, world: 0.215},
      ...(seen ? [{key: `bal${table}-seen`, at: above(at, 0.1), opacity: told * hidden, style: 'cell' as const, text: seen, tint: '#a9c3cf', world: 0.215}] : []),
    ];
  });
  const veils: PaneView[] = [0, 2].map((table) => ({key: `veil${table}`, kind: 'veil' as const, at: [ledgerX(table), 0.075, rowZ(ROW)] as V3, w: 3.42, d: 0.44, show: hidden}));
  const slide = ease(0.1, 1, turn), titleAt = (k: number): V3 => [lerp(tableX(k), ledgerX(k), slide), 0.05, -2.14];
  return {
    ...base, records,
    tables: base.tables.map((tb) => (tb.key === 'order' ? {...tb, show: tb.show * (1 - turn)} : tb.key === 'customer' ? {...tb, x: tb.x + SHIFT * slide} : tb.key === 'part' ? {...tb, x: tb.x - SHIFT * slide} : tb)),
    beams: [...base.beams, ...play.beams],
    tokens: play.tokens, panes: [...veils, ...play.panes], dark: play.dark,
    texts: [
      ...base.texts.map((x) => (x.key.startsWith('title-') ? {...x, opacity: x.opacity * (1 - ease(0, 0.5, turn))} : x)),
      {key: 'bank-left', at: titleAt(0), dy: -30, opacity: ease(0.5, 1, turn) * (play.named ?? 1), style: 'title', text: 'your bank'},
      {key: 'bank-right', at: titleAt(2), dy: -30, opacity: play.town * (play.named ?? 1), style: 'title', text: 'across town'},
      {key: 'your-account', at: [ledgerX(0) + 1.65, 0.05, rowZ(ROW)], dx: 150, dy: -64, leader: true, opacity: told * (1 - hidden), style: 'tag', text: 'your account', tint: '#d9f7e4'},
      ...values, ...play.texts,
    ],
  };
}

// ---- Scene Bank: the two moments
const CARD_FROM: V3[] = [[-10.5, 2.4, 5.5], [1.8, 2.4, 6.8]];
const CARD_REST: V3[] = [[CELL_L[0] - 1.3, 0.9, CELL_L[2] + 1.9], [CELL_L[0] + 1.3, 0.9, CELL_L[2] + 1.9]];
const CARD_YAW = [0.45, -0.45], CARD_TINT = [CARD_A, CARD_B];
const HOVER = 0.95, FLIGHT = 2.3;

function bankPlay(t: number, S: StoryTimes): Play {
  const B = S.bank;
  const lift = ease(B.takes + 0.5, B.account + 0.1, t), cross = clamp((t - B.then) / FLIGHT), lost = clamp((B.cuts - B.then) / FLIGHT);
  const out = ease(B.cuts - 0.04, B.cuts + 0.06, t), back = ease(B.second - 0.6, B.second - 0.1, t);
  const coinAt = (u: number): V3 => hop(above(CELL_L, HOVER), above(CELL_R, HOVER), u, 1.0);
  const coin: V3 = cross > 0 ? coinAt(cross) : above(CELL_L, lerp(0.12, HOVER, lift));
  const coinShow = ease(B.takes + 0.45, B.takes + 0.6, t) * (1 - out);

  const arrive = ease(B.cards - 0.7, B.cards + 0.6, t), swipe = bump(B.instant - 0.05, 0.3, 0.35, t);
  const cards = [0, 1].map((i) => { const p = hop(CARD_FROM[i], CARD_REST[i], arrive, 0); return [p[0], p[1] - 0.2 * swipe, p[2] - 0.35 * swipe] as V3; });
  const take = ease(B.yes + 0.55, B.yes + 1.15, t);
  const tokens: TokenView[] = [
    {key: 'coin', shape: 'coin', at: coin, tint: MONEY, show: coinShow},
    ...cards.map((at, i) => ({key: `card${i}`, shape: 'card' as const, at, yaw: CARD_YAW[i], tint: CARD_TINT[i], show: ease(B.cards - 0.7, B.cards - 0.4, t)})),
    ...cards.map((at, i) => ({key: `taken${i}`, shape: 'coin' as const, at: hop(above(CELL_L, 0.15), above(at, at[1] + 0.3), take, 0.5), tint: MONEY, show: ease(B.yes + 0.5, B.yes + 0.6, t)})),
  ];
  const beams: BeamView[] = cards.map((at, i) => ({key: `check${i}`, from: at, to: above(CELL_L, 0.08), f: ease(B.check + 0.1, B.check + 0.45, t), opacity: 1 - ease(B.yes + 0.2, B.yes + 0.6, t), lift: 0.25, gain: 1.6}));
  const said = (key: string, i: number, text: string, tint: string, opacity: number): TextView => ({key: `${key}${i}`, at: above(cards[i], cards[i][1] + 0.55), dy: -44, opacity, style: 'tag', text, tint});
  return {
    turn: ease(B.start + 0.5, B.bank + 0.5, t), told: ease(B.first - 0.2, B.first + 0.3, t), town: ease(B.town - 0.2, B.town + 0.3, t),
    left: [{at: -1e9, text: '$500', tone: 'has'}, {at: B.account - 0.05, text: '$0', tone: 'zero'}, {at: B.second - 0.35, text: '$500', tone: 'has'}, {at: B.yes + 0.75, text: '−$500', tone: 'owes'}],
    right: [{at: -1e9, text: '$0', tone: 'zero'}],
    glow: () => 0,
    dark: out * lerp(0.95, 0.22, ease(B.cuts + 0.7, B.cuts + 1.5, t)) * (1 - back),
    tokens, beams, panes: [],
    texts: [
      {key: 'coin-label', at: coin, dy: -40, opacity: coinShow, style: 'tag', text: '$500', tint: MONEY},
      {key: 'gone', at: coinAt(lost), opacity: ease(B.gone - 0.25, B.gone + 0.1, t) * (1 - back), style: 'tag', text: 'gone', tint: '#ff8d7d'},
      ...[0, 1].flatMap((i) => [
        said('enough', i, 'enough', MONEY, ease(B.enough + 0.2, B.enough + 0.45, t) * (1 - ease(B.yes - 0.1, B.yes + 0.1, t))),
        said('yes', i, 'yes', '#ffffff', ease(B.yes + 0.15, B.yes + 0.4, t)),
      ]),
    ],
  };
}

export function bankCamera(t: number, S: StoryTimes): CamPose {
  const B = S.bank, from = testCamera(B.start, S).key;
  const both: Omit<CamKey, 't'> = {target: [0, 0.5, 0.35], az: -8, el: 47, dist: 17.5};
  const mine: Omit<CamKey, 't'> = {target: [-0.3, 0.5, 0.7], az: -6, el: 46, dist: 15.2};
  return boomCamera([
    {t: B.start, ...from}, {t: B.start + 0.3, ...from},
    {t: B.bank + 0.9, ...both}, {t: B.second - 0.2, ...both},
    {t: B.cards + 0.6, ...mine}, {t: B.end, ...mine},
  ], t);
}
export function bankState(t: number, S: StoryTimes): ModelState {
  const B = S.bank, play = bankPlay(t, S);
  const pulse = bump(B.same + 0.15, 0.25, 0.6, t);
  return ledgers(testState(t, S, ease(B.start + 0.1, B.start + 1.3, t)), t, {...play, glow: (side, row) => (side === 0 && row === ROW ? pulse : 0)});
}

// ---- Scene Deal: the transaction
const LINES = ['take $500 from your account', 'give $500 across town', 'done'];
const typedOver = (line: string, a: number, b: number, t: number) => line.slice(0, Math.floor(line.length * clamp((t - a) / (b - a))));
const FRAME: {at: V3; w: number; d: number} = {at: [0, 0.07, rowZ(ROW)], w: ledgerX(2) - ledgerX(0) + 3.7, d: 0.6};
const FLOWS = [{row: 0, dir: 1}, {row: 5, dir: -1}, {row: 7, dir: 1}, {row: 1, dir: -1}, {row: 4, dir: 1}, {row: 6, dir: -1}];

export function dealCamera(t: number, S: StoryTimes): CamPose {
  const G = S.deal, from = bankCamera(G.start, S).key;
  const stage: Omit<CamKey, 't'> = {target: [0, 0.95, -0.25], az: -8, el: 41, dist: 20.5};
  const wide: Omit<CamKey, 't'> = {target: [0, 1.0, -0.35], az: -7, el: 39, dist: 23};
  return boomCamera([
    {t: G.start, ...from}, {t: G.start + 0.3, ...from},
    {t: G.gray + 1.6, ...stage}, {t: G.promise - 0.2, ...stage},
    {t: G.promise + 1.6, ...wide}, {t: G.end, ...wide},
  ], t);
}

export function dealState(t: number, S: StoryTimes, rest = 0): ModelState {
  const G = S.deal, keep = 1 - rest;
  const before = bankPlay(t, S), reset = ease(G.start + 0.3, G.start + 1.4, t);          // the second moment is put away

  // the first try: the transfer, written down, veiled, and interrupted
  const up1 = ease(G.counts, G.counts + 0.5, t), out1 = 0.62 * ease(G.counts + 0.6, G.hidden + 1.6, t);
  const home = ease(G.rewinds - 0.1, G.rewinds + 1.0, t), down1 = ease(G.rewinds + 1.0, G.rewinds + 1.4, t);
  const coin1 = out1 > 0 ? hop(above(CELL_L, HOVER), above(CELL_R, HOVER), out1 * (1 - home), 1.0) : above(CELL_L, lerp(0.12, HOVER, up1));
  const veil1 = ease(G.hidden - 0.1, G.hidden + 0.5, t) * (1 - ease(G.began - 0.5, G.began + 0.1, t));
  const frame1 = ease(G.transaction - 0.15, G.transaction + 0.45, t) * (1 - ease(G.two - 0.5, G.two - 0.1, t));
  const log1 = (() => {
    const whole = `${typedOver(LINES[0], G.every + 0.1, G.counts - 0.5, t)}${t > G.counts - 0.3 ? '\n' + typedOver(LINES[1], G.counts - 0.3, G.hidden - 0.1, t) : ''}`;
    return whole.slice(0, Math.ceil(whole.length * (1 - clamp((t - G.rewinds) / 1.2))));       // "the machine rewinds"
  })();

  // two changes reach for the same record
  const come = ease(G.two - 0.2, G.reach + 0.3, t), go = ease(G.set - 0.25, G.set + 0.5, t);
  const lock = ease(G.reach + 0.25, G.reach + 0.55, t) * (1 - ease(G.waits + 0.55, G.waits + 0.85, t));
  const cards = [0, 1].map((i) => {
    const p = hop(CARD_FROM[i], CARD_REST[i], come * (1 - go), 0);
    return (i === 1 ? [p[0] + 0.25 * lock, p[1], p[2] + 0.75 * lock] : p) as V3;               // the second card is held back
  });
  const take = ease(G.reach + 0.8, G.reach + 1.4, t);

  // the whole change, sealed
  const up2 = ease(G.set + 0.75, G.set + 1.0, t), out2 = ease(G.set + 1.0, G.completely - 0.2, t), down2 = ease(G.completely - 0.2, G.completely, t);
  const coin2 = out2 > 0 ? hop(above(CELL_L, HOVER), above(CELL_R, lerp(HOVER, 0.15, down2)), out2, 1.0) : above(CELL_L, lerp(0.12, HOVER, up2));
  const veil2 = ease(G.set + 0.3, G.set + 0.6, t) * (1 - ease(G.completely - 0.05, G.completely + 0.3, t));
  const closing = ease(G.nothing + 1.0, G.nothing + 1.8, t), frame2 = ease(G.set - 0.05, G.set + 0.4, t) * (1 - closing);
  const log2 = `${typedOver(LINES[0], G.set + 0.2, G.set + 0.7, t)}${t > G.set + 0.75 ? '\n' + typedOver(LINES[1], G.set + 0.75, G.set + 1.25, t) : ''}${t > G.completely - 0.15 ? '\n' + typedOver(LINES[2], G.completely - 0.15, G.completely + 0.1, t) : ''}`;
  const second = t >= G.set - 0.1, log = second ? log2 : log1;
  const logShow = second ? ease(G.set - 0.1, G.set + 0.2, t) * (1 - closing) : ease(G.every - 0.25, G.every + 0.1, t) * (1 - ease(G.rewinds + 1.15, G.rewinds + 1.6, t));

  // "strangers can trade": money crossing both ways, every piece arriving
  const flows = FLOWS.map((f, k) => {
    const at = G.promise + 0.5 + k * 0.5, u = ease(at, at + 1.1, t);
    const a = balance(f.dir > 0 ? 0 : 2, f.row), b = balance(f.dir > 0 ? 2 : 0, f.row);
    return {...f, u, at: hop(above(a, 0.15), above(b, 0.15), u, 1.3), show: ease(at, at + 0.12, t) * (1 - ease(at + 1.02, at + 1.12, t)), land: bump(at + 1.15, 0.12, 0.9, t), leave: bump(at, 0.1, 0.5, t)};
  });

  const gray = ease(G.gray - 0.1, G.gray + 0.9, t) * keep, award = ease(G.award - 0.1, G.award + 0.4, t) * keep;
  const fade = <T extends {show: number}>(x: T): T => ({...x, show: x.show * (1 - reset)});
  const said = (key: string, i: number, text: string, tint: string, opacity: number): TextView => ({key, at: above(cards[i], cards[i][1] + 0.55), dy: -44, opacity, style: 'tag', text, tint});
  const play: Play = {
    turn: 1, told: keep, town: 1, named: keep,
    left: [...before.left, {at: G.start + 1.0, text: '$500', tone: 'has'}, {at: G.counts + 0.1, text: '$0', tone: 'zero'}, {at: G.rewinds + 1.3, text: '$500', tone: 'has'},
      {at: G.reach + 1.0, text: '$0', tone: 'zero'}, {at: G.set + 0.15, text: '$500', tone: 'has'}, {at: G.set + 0.9, text: '$0', tone: 'zero'}],
    right: [...before.right, {at: G.completely - 0.1, text: '$500', tone: 'has'}],
    hidden: Math.max(veil1, veil2), seen: ['$500', '$0'],
    glow: (side, row) => Math.max(0, ...flows.filter((f) => f.row === row).map((f) => ((f.dir > 0 ? 0 : 2) === side ? f.leave * 0.6 : f.land))),
    dark: 0.85 * bump(G.fails + 0.05, 0.08, 0.5, t),
    tokens: [
      ...before.tokens.map(fade),
      {key: 'coin1', shape: 'coin', at: coin1, tint: MONEY, show: ease(G.counts - 0.05, G.counts + 0.1, t) * (1 - down1) * (1 - 0.55 * veil1)},
      ...cards.map((at, i) => ({key: `card${i}-again`, shape: 'card' as const, at, yaw: CARD_YAW[i], tint: CARD_TINT[i], show: ease(G.two - 0.2, G.two + 0.1, t) * (1 - ease(G.set + 0.2, G.set + 0.5, t))})),
      {key: 'taken-again', shape: 'coin', at: hop(above(CELL_L, 0.15), above(cards[0], cards[0][1] + 0.3), take, 0.5), tint: MONEY, show: ease(G.reach + 0.75, G.reach + 0.85, t) * (1 - ease(G.set + 0.2, G.set + 0.5, t))},
      {key: 'coin2', shape: 'coin', at: coin2, tint: MONEY, show: ease(G.set + 0.7, G.set + 0.85, t) * (1 - ease(G.completely - 0.05, G.completely + 0.05, t)) * (1 - 0.55 * veil2)},
      ...flows.map((f, k) => ({key: `flow${k}`, shape: 'coin' as const, at: f.at, tint: MONEY, show: f.show})),
    ],
    beams: before.beams.map((b) => ({...b, opacity: b.opacity * (1 - reset)})),
    panes: [
      {key: 'deal1', kind: 'frame', ...FRAME, show: frame1, gain: 1.8},
      {key: 'lock', kind: 'frame', at: [ledgerX(0), 0.07, rowZ(ROW)], w: 3.5, d: 0.56, show: lock, tint: CARD_A, gain: 2.2},
      {key: 'deal2', kind: 'frame', ...FRAME, show: frame2, gain: 1.8 + 1.6 * bump(G.completely + 0.1, 0.15, 0.7, t)},
    ],
    texts: [
      ...before.texts.map((x) => ({...x, opacity: x.opacity * (1 - reset)})),
      {key: 'deal-name', at: [0, 0.07, rowZ(ROW) + 0.3], dy: 34, opacity: ease(G.transaction - 0.05, G.transaction + 0.35, t) * (1 - ease(G.hidden - 0.4, G.hidden, t)), style: 'tag', text: 'a transaction', tint: '#e6f8ff'},
      {key: 'log', at: [0, 0, 2.75], opacity: logShow, style: 'code', sub: 'written down first', text: log, full: LINES.join('\n'), cursor: false},
      said('waits', 1, 'waits', '#e6f8ff', ease(G.waits - 0.15, G.waits + 0.15, t) * (1 - ease(G.waits + 0.7, G.waits + 0.9, t))),
      said('not-enough', 1, 'not enough', '#ff9d8f', ease(G.waits + 0.9, G.waits + 1.15, t) * (1 - ease(G.set - 0.15, G.set + 0.15, t))),
      {key: 'gray', at: [GRAY_AT[0] + (GRAY_H * GRAY_ASPECT) / 2 + 0.35, GRAY_H * 0.62, GRAY_AT[2]], align: 'left', opacity: gray, style: 'side', text: 'Jim Gray'},
      {key: 'gray-award', at: [GRAY_AT[0] + (GRAY_H * GRAY_ASPECT) / 2 + 0.35, GRAY_H * 0.62, GRAY_AT[2]], dy: 44, align: 'left', opacity: award, style: 'tag', text: 'Turing Award · 1998', tint: MONEY},
    ],
  };
  const state = ledgers(testState(t, S, 1), t, play);
  return {...state, stands: [...state.stands, {key: 'gray', image: 'portraits/gray', at: [GRAY_AT[0], (gray - 1) * 0.5, GRAY_AT[2]], height: GRAY_H, aspect: GRAY_ASPECT, show: gray, tint: MONEY, backing: true}]};
}
