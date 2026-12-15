import {boomCamera, clamp, cueTime, ease, lerp, type CamKey, type CamPose, type Word} from '../../story/kit';
import {CYAN, KINDS, TABLE, cellAt, rowZ, tableX, type Kind, type ModelState, type V3} from '../../story/model';
import {ROOMS, roomsCamera, roomsState, type Times as RoomTimes} from './rooms';

// Scene: Codd's answer. It starts exactly where the rooms scene stops: the rooms rearranged, the
// old routes red, one light stuck at a wall.
//   "Edgar Codd publishes a paper"        the paper stands beside the broken model
//   "Stop navigating."                    the routes and the light go out
//   "Put the facts in plain tables."      the records lift out, the walls fall, the records become rows
//   "a customer number, an order number"  the same number lights in two tables at once
//   "be the only link between them"       nothing joins the tables but those matching numbers
//   "say what you want"                   a question is typed
//   "leave the route to the machine"      the answer is found from table to table, by itself

export type TableTimes = Record<'start' | 'codd' | 'paper' | 'stop' | 'put' | 'facts' | 'plain' | 'tables' | 'shared' | 'custNo' | 'orderNo' | 'only' | 'say' | 'leave' | 'end', number>;
export function tablesTimes(words: Word[]): TableTimes {
  const first = cueTime(words, 'Three years before');
  const c = (phrase: string, which = 0) => cueTime(words, phrase, first, which);
  return {
    start: first - 0.07, codd: c('Edgar Codd publishes'), paper: c('publishes a paper', 2), stop: c('Stop navigating'),
    put: c('Put the facts'), facts: c('Put the facts', 2), plain: c('in plain tables'), tables: c('in plain tables', 2),
    shared: c('Let a shared value'), custNo: c('a customer number', 1), orderNo: c('an order number', 1), only: c('be the only link'),
    say: c('Then say what you want'), leave: c('leave the route'), end: c('In May of 1974') - 0.07,
  };
}

// The records the question is about keep fixed rows, so the eye can find them again.
export const CUSTOMER = 13, ORDER = 14, PARTS = [8, 16];
export const PINNED: Record<number, number> = {[CUSTOMER]: 2, [ORDER]: 4, [PARTS[0]]: 1, [PARTS[1]]: 5};
export const SLOT: {table: number; row: number}[] = (() => {
  const slot: {table: number; row: number}[] = [];
  KINDS.forEach((kind, table) => {
    const ids = ROOMS.filter((r) => r.kind === kind).map((r) => r.id);
    const rows: (number | null)[] = Array(ids.length).fill(null);
    ids.filter((id) => id in PINNED).forEach((id) => { rows[PINNED[id]] = id; });
    const rest = ids.filter((id) => !(id in PINNED));
    rows.forEach((id, row) => { slot[id ?? rest.shift()!] = {table, row}; });
  });
  return slot;
})();
/** The record standing in a given row of a given table. */
export const rowId = (table: number, row: number) => SLOT.findIndex((s) => s && s.table === table && s.row === row);
export const FK: Record<Kind, Kind | null> = {customer: null, order: 'customer', part: 'order'};
export const CUSTOMER_NO = '1042', ORDER_NO = '77';
export const QUESTION = 'which parts did customer 1042 order?';
export const PAPER_AT: V3 = [9.4, 0, 4.4], PAPER_H = 5.0, PAPER_ASPECT = 1320 / 1720;

export function tablesCamera(t: number, R: RoomTimes, T: TableTimes): CamPose {
  const from = roomsCamera(T.start, R).key;                   // exactly where the rooms scene left the camera
  const paper: Omit<CamKey, 't'> = {target: [2.9, 1.3, 1.4], az: -27, el: 27, dist: 27};
  const wide: Omit<CamKey, 't'> = {target: [0, 0, 0.1], az: -15, el: 50, dist: 21.5};
  const close: Omit<CamKey, 't'> = {target: [0, 0, 0.15], az: -13, el: 52, dist: 18.2};
  const ask: Omit<CamKey, 't'> = {target: [0, 0, 0.95], az: -12, el: 50, dist: 20.5};
  const keys: CamKey[] = [
    {t: T.start, ...from},
    {t: T.start + 0.5, ...from},
    {t: T.codd - 0.4, ...paper},
    {t: T.put - 0.15, ...paper},
    {t: T.tables + 0.55, ...wide},
    {t: T.shared + 0.2, ...wide},
    {t: T.custNo + 0.3, ...close},
    {t: T.only + 1.5, ...close},
    {t: T.say + 0.5, ...ask},
    {t: T.end, ...ask},
  ];
  return boomCamera(keys, t);
}

/** What a later scene lets go of (0 = kept, 1 = gone): the numbers, the answer (per step, or all at once), the typed question. */
export type TablesRest = {numbers: number; answer: number | [number, number, number]; question: number};

export function tablesState(t: number, R: RoomTimes, T: TableTimes, rest: TablesRest = {numbers: 0, answer: 0, question: 0}): ModelState {
  const kept = (i: number) => 1 - (Array.isArray(rest.answer) ? rest.answer[i] : rest.answer);
  const base = roomsState(t, R);                              // the broken model, as the rooms scene left it

  const hush = ease(T.stop - 0.05, T.stop + 0.7, t);          // "Stop navigating."
  const paper = ease(T.paper - 0.5, T.paper + 0.5, t) * (1 - ease(T.put - 0.25, T.put + 0.55, t));

  // while the narration travels to California the stuck light keeps trying its wall
  const tries = [T.start + 1.25, T.start + 2.95];
  const walkers = base.walkers.map((w) => {
    if (w.key !== 'again') return {...w, show: w.show * (1 - hush)};
    const nudge = tries.reduce((s, at) => s + 0.11 * (ease(at - 0.4, at, t) - ease(at, at + 0.35, t)), 0);
    const red = Math.max(w.red, ...tries.map((at) => 0.7 * ease(at - 0.1, at, t) * (1 - ease(at, at + 0.4, t))));
    return {...w, x: w.x + nudge, red, show: w.show * (1 - hush)};
  });

  // the rooms fall away: each wall tips outwards and fades
  const rooms = base.rooms.map((room) => {
    const d = Math.hypot(room.x, room.z);
    return {...room, fall: ease(T.facts - 0.15 + d * 0.035, T.facts + 0.7 + d * 0.035, t)};
  });

  // the records: lifted out of the rooms, then flown into rows
  const cG = ease(T.custNo - 0.1, T.custNo + 0.3, t) * (1 - rest.numbers), oG = ease(T.orderNo - 0.1, T.orderNo + 0.3, t) * (1 - rest.numbers);
  const beat = t > T.only && t < T.only + 1.8 ? Math.sin((Math.PI * (t - T.only)) / 0.9) ** 2 : 0;   // two soft pulses, together
  const found = [ease(T.leave, T.leave + 0.25, t) * kept(0), ease(T.leave + 0.45, T.leave + 0.7, t) * kept(1), ease(T.leave + 0.9, T.leave + 1.2, t) * kept(2)];
  const records = base.records.map((rec) => {
    const {table, row} = SLOT[rec.id], d = Math.hypot(rec.x, rec.z);
    const lift = ease(T.put - 0.05 + d * 0.035, T.put + 0.6 + d * 0.035, t);
    const delay = row * 0.045 + table * 0.12;
    const fly = ease(T.plain - 0.25 + delay, T.plain + 0.75 + delay, t);
    const story = rec.id === CUSTOMER || rec.id === ORDER || PARTS.includes(rec.id);
    const key = table === 0 ? cG : table === 1 ? oG : 0, fk = table === 1 ? cG : table === 2 ? oG : 0;
    const answer = rec.id === CUSTOMER ? found[0] * 0.5 : rec.id === ORDER ? found[1] * 0.5 : PARTS.includes(rec.id) ? found[2] : 0;
    const hover = rec.y + lift * (1.0 + ((rec.id * 13) % 5) * 0.07);
    return {
      ...rec,
      x: lerp(rec.x, tableX(table), fly), z: lerp(rec.z, rowZ(row), fly),
      y: lerp(hover, 0.03, fly) + Math.sin(Math.PI * fly) * 0.45 + (PARTS.includes(rec.id) ? found[2] * 0.13 : 0),
      yaw: rec.yaw * (1 - ease(0, 0.6, fly)),
      lit: lerp(lerp(rec.lit, 0.1, hush), 0.34, lift),
      m: ease(0.2, 0.95, fly),
      fk: FK[rec.kind],
      glow: answer,
      keyGlow: story ? key * (1 + 0.45 * beat) : key * 0.22,
      fkGlow: story ? fk * (1 + 0.45 * beat) : fk * 0.22,
      fkText: story ? fk : 0,
    };
  });

  const tables = KINDS.map((kind, k) => ({key: kind, x: tableX(k), show: ease(T.tables - 0.15 + k * 0.1, T.tables + 0.55 + k * 0.1, t)}));

  // the machine's own route: drawn in an instant, from matching number to matching number
  const custKey = cellAt(0, PINNED[CUSTOMER], 0), orderFk = cellAt(1, PINNED[ORDER], 1), orderKey = cellAt(1, PINNED[ORDER], 0);
  const partFk = PARTS.map((id) => cellAt(2, PINNED[id], 1));
  const linger = 1 - 0.5 * ease(T.leave + 1.5, T.leave + 2.2, t);
  const beams = [
    {key: 'b1', from: custKey, to: orderFk, f: ease(T.leave + 0.12, T.leave + 0.5, t), opacity: linger * kept(1)},
    ...partFk.map((to, i) => ({key: `b${i + 2}`, from: orderKey, to, f: ease(T.leave + 0.58, T.leave + 0.95, t), opacity: linger * kept(2)})),
  ];

  // words on screen
  const typed = Math.floor(QUESTION.length * clamp((t - (T.say - 0.05)) / 1.4));
  const quote = ease(T.stop - 0.05, T.stop + 0.25, t) * (1 - ease(T.put - 0.4, T.put + 0.05, t));
  const number = (key: string, at: V3, text: string, opacity: number) => ({key, at, opacity, style: 'cell' as const, text, world: 0.215});
  const texts: ModelState['texts'] = [
    ...base.texts.map((x) => ({...x, opacity: x.opacity * (1 - ease(T.start + 0.3, T.start + 1.3, t))})),
    {key: 'codd', at: [PAPER_AT[0], 0, PAPER_AT[2]], dy: 70, opacity: paper, style: 'name', text: 'Edgar F. Codd', sub: '1970', tint: CYAN},
    {key: 'stop', at: [PAPER_AT[0] - (PAPER_H * PAPER_ASPECT) / 2 + 0.3, PAPER_H * 0.7, PAPER_AT[2]], dx: -500, dy: -70, leader: true, opacity: quote, style: 'quote', text: 'Stop navigating.'},
    ...KINDS.map((kind, k) => ({key: `title-${kind}`, at: [tableX(k), 0.05, TABLE.top - TABLE.pitch - 0.3] as V3, dy: -30, opacity: tables[k].show, style: 'title' as const, text: `${kind}s`})),
    number('n-cust', custKey, CUSTOMER_NO, cG), number('n-cust-fk', orderFk, CUSTOMER_NO, cG),
    number('n-order', orderKey, ORDER_NO, oG), ...partFk.map((at, i) => number(`n-order-fk${i}`, [at[0], at[1] + (found[2] * 0.13), at[2]], ORDER_NO, oG)),
    {key: 'question', at: [-0.9, 0, rowZ(TABLE.rows - 1) + 1.35], opacity: ease(T.say - 0.3, T.say - 0.05, t) * (1 - rest.question), style: 'query', text: QUESTION.slice(0, typed), full: QUESTION, cursor: typed < QUESTION.length || Math.floor(t * 2.4) % 2 === 0},
  ];

  return {
    rim: lerp(base.rim, 0.24, hush),
    rooms, records, walkers, tables, beams, texts,
    strips: base.strips.map((s) => ({...s, opacity: s.opacity * (1 - hush)})).filter((s) => s.opacity > 0.01),
    marks: base.marks.map((m) => ({...m, show: m.show * (1 - hush)})),
    stands: [...base.stands, {key: 'codd', image: 'portraits/codd', at: [PAPER_AT[0], (paper - 1) * 0.5, PAPER_AT[2]], height: PAPER_H, aspect: PAPER_ASPECT, show: paper, tint: CYAN, backing: false}],
  };
}
