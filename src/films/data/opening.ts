import {boomCamera, clamp, cueTime, ease, lerp, mixHex, type CamKey, type CamPose, type Word} from '../../story/kit';
import {AMBER, CYAN, DISK_AT, MONEY, REEL_AT, SURFACE_Y, type ModelState, type RecordView, type StandView, type StripView, type TextView, type V3} from '../../story/model';
import {ROOMS, centre, roomsCamera, roomsState, type Times as RoomTimes} from './rooms';
import type {StoryTimes} from './times';

// Scene: the opening. It ends exactly where the rooms scene begins: 24 records lying on a dark table.
//   "You tap a card."                               a plain surface, a reader, a card
//   "a bank you have never visited agrees"          a line of light runs to a far-off bank and a green one comes back
//   "one fact among billions"                       the surface draws back: facts beyond counting, and one of them lit
//   "Four winners of the Turing Award"              the four stand in a row
//   "the early nineteen-sixties, at General Electric"   a tape reel and a spinning disk
//   "from reels of tape onto spinning disks"        the records fly from the reel to the disk
//   "nobody is sure how to organize it"             the disk stops; the records slide off and lie where they fall

export type OpenTimes = Record<'tap' | 'later' | 'bank' | 'agrees' | 'somewhere' | 'fact' | 'four' | 'start' | 'ge' | 'data' | 'reels' | 'nobody' | 'end', number>;
export function openTimes(words: Word[], rooms: RoomTimes): OpenTimes {
  const c = (phrase: string, which = 0) => cueTime(words, phrase, 0, which);
  return {
    tap: c('You tap a card', 3), later: c('A second later'), bank: c('a bank you have', 1), agrees: c('agrees that'), somewhere: c('Somewhere, a machine'), fact: c('one fact', 1),
    four: c('Four winners'), start: c('Start in the early'), ge: c('General Electric'), data: c('Data is moving'), reels: c('reels of tape'), nobody: c('nobody is sure'), end: rooms.start,
  };
}

export const READER: V3 = [0, SURFACE_Y, 1.4];
const ON = SURFACE_Y + 0.012, FAR_BANK = -38, FACT: V3 = [3.6, 0.03, -15.5];
const CAST: {image: string; name: string; aspect: number; h: number; tint: string; backing: boolean}[] = [
  {image: 'portraits/bachman', name: 'Charles W. Bachman', aspect: 918 / 1400, h: 4.0, tint: AMBER, backing: true},
  {image: 'portraits/codd', name: 'Edgar F. Codd', aspect: 1320 / 1720, h: 4.0, tint: CYAN, backing: false},
  {image: 'portraits/gray', name: 'Jim Gray', aspect: 0.8161, h: 4.0, tint: MONEY, backing: true},
  {image: 'portraits/stonebraker', name: 'Michael Stonebraker', aspect: 1.1799, h: 2.9, tint: '#d6f3ff', backing: true},
];
export {CAST};
const hop = (a: V3, b: V3, u: number, height: number): V3 => [lerp(a[0], b[0], u), lerp(a[1], b[1], u) + Math.sin(Math.PI * u) * height, lerp(a[2], b[2], u)];

export function openCamera(t: number, S: StoryTimes): CamPose {
  const O = S.open, DRIFT = 0.22;
  // angles here are what is seen; the slow drift of the boom is taken off so the last key lands exactly on the rooms scene
  const seen = (at: number, k: Omit<CamKey, 't'>): CamKey => ({t: at, ...k, az: k.az - DRIFT * at});
  const tap: Omit<CamKey, 't'> = {target: [0.1, 0.85, 1.3], az: -24, el: 27, dist: 8.5};
  const far: Omit<CamKey, 't'> = {target: [0.6, 0.6, -9], az: -16, el: 17, dist: 27};
  const field: Omit<CamKey, 't'> = {target: [1.5, 0, -14], az: -12, el: 40, dist: 37};
  const one: Omit<CamKey, 't'> = {target: [3.0, 0, -14.6], az: -10, el: 35, dist: 21};
  const four: Omit<CamKey, 't'> = {target: [0, 2.1, -9.5], az: -6, el: 19, dist: 25};
  const works: Omit<CamKey, 't'> = {target: [-0.3, 0.5, 0.7], az: -17, el: 36, dist: 15};
  const last = roomsCamera(O.end, S.rooms).key;
  return boomCamera([
    seen(0, tap), seen(O.later - 0.2, tap), seen(O.bank + 1.0, far), seen(O.somewhere - 0.3, far),
    seen(O.somewhere + 2.4, field), seen(O.fact + 0.6, field), seen(O.fact + 3.6, one), seen(O.four - 0.5, one),
    seen(O.four + 1.4, four), seen(O.start - 0.4, four), seen(O.start + 2.2, works), seen(O.nobody - 0.2, works),
    seen(O.end, last),
  ], t, 24, DRIFT);
}

export function openState(t: number, S: StoryTimes): ModelState {
  const O = S.open;
  const gone = ease(O.somewhere - 0.4, O.somewhere + 0.5, t);            // the reader and its lines leave with the surface
  const past = ease(O.start - 0.3, O.start + 1.6, t);                    // the present day recedes: we are going to the 1960s

  // the tap, the far-off bank, the answer coming back
  const down = ease(O.tap - 0.55, O.tap - 0.03, t), rest: V3 = [READER[0] + 0.03, SURFACE_Y + 0.38 + 0.14 * ease(O.tap + 0.1, O.tap + 0.6, t), READER[2] + 0.22];
  const yes = ease(O.agrees + 0.7, O.agrees + 0.95, t), reached = ease(O.bank + 0.75, O.bank + 1.05, t);
  const ring = (key: string, at: number, reach: number, secs: number, tint: string) => { const u = clamp((t - at) / secs); return {key, at: [READER[0], ON, READER[2] + 0.22] as V3, r: 0.32 + reach * u, show: t > at ? (1 - u) ** 1.5 * (1 - gone) : 0, tint}; };

  // facts beyond counting, and the one that was found
  const found = ease(O.fact - 0.1, O.fact + 0.3, t) * (1 - past);
  const fact: RecordView = {id: 900, kind: 'order', x: FACT[0], y: FACT[1], z: FACT[2], yaw: 0.2, lit: found * 1.4, m: 0, fk: null, glow: 0, keyGlow: 0, fkGlow: 0, fkText: 0, keyTint: MONEY, scale: 1 - past};

  // the four
  const stands: StandView[] = CAST.map((p, i) => {
    const show = ease(O.four + 0.1 + i * 0.45, O.four + 0.9 + i * 0.45, t) * (1 - ease(O.start - 0.6, O.start + 0.3, t));
    return {key: `cast${i}`, image: p.image, at: [-6.15 + i * 4.1, (show - 1) * 0.6, -9.5], height: p.h, aspect: p.aspect, show, tint: p.tint, backing: p.backing};
  });

  // 1962: the reel, the disk, and the records going from one to the other
  const leaving = ease(O.nobody + 0.5, O.nobody + 1.3, t);
  let spin = 0;                                                          // the disk's angle: its speed, added up from the start
  for (let x = O.data, dt = 1 / 30; x < t; x += dt) spin += 2.3 * ease(O.data + 0.3, O.data + 1.2, x) * (1 - ease(O.nobody, O.nobody + 0.9, x)) * dt;
  const next = roomsState(O.end, S.rooms).records;                       // the rooms scene's first moment: arrive exactly there
  const records: RecordView[] = ROOMS.map((room, i) => {
    const [gx, gz] = centre(room.cell), go = O.reels - 0.45 + i * 0.082;
    const r = 0.75 + 1.6 * ((i * 0.618) % 1), a = i * 2.4 + spin;
    const onDisk: V3 = [DISK_AT[0] + r * Math.cos(a), 0.13, DISK_AT[2] - r * Math.sin(a)];
    const p = hop([REEL_AT[0] + 1.25, 0.3, REEL_AT[2]], onDisk, ease(go, go + 0.85, t), 1.7);
    const slide = ease(O.nobody + 0.15 + i * 0.028, O.nobody + 1.05 + i * 0.028, t);
    return {id: room.id, kind: room.kind, x: lerp(p[0], gx, slide), y: lerp(p[1], 0.012, slide) + Math.sin(Math.PI * slide) * 0.3, z: lerp(p[2], gz, slide),
      yaw: lerp(a, room.yaw, slide), lit: (next.find((r) => r.id === room.id)?.lit ?? 0) * slide, m: 0, fk: null, glow: 0, keyGlow: 0, fkGlow: 0, fkText: 0, scale: ease(go - 0.05, go + 0.15, t)};
  });

  const names: TextView[] = CAST.map((p, i) => ({key: `cast${i}`, at: [-6.15 + i * 4.1, 0, -9.5] as V3, dy: 44, opacity: stands[i].show, style: 'credit' as const, text: p.name}));
  return {
    rim: 1, rooms: [], tables: [], beams: [], walkers: [], marks: [],
    records: [fact, ...records], stands,
    strips: ([
      {key: 'out', a: [READER[0], READER[2] - 0.6], b: [READER[0], FAR_BANK + 2.2], f: ease(O.later - 0.1, O.bank + 0.9, t), y: ON, w: 0.07, color: '#dff6ff', to: '#dff6ff', mix: 0, gain: 2.1, opacity: (1 - gone) * (1 - 0.6 * ease(O.agrees - 0.2, O.agrees + 0.4, t))},
      {key: 'back', a: [READER[0] + 0.3, FAR_BANK + 2.2], b: [READER[0] + 0.3, READER[2] - 0.6], f: ease(O.agrees - 0.05, O.agrees + 0.75, t), y: ON, w: 0.07, color: MONEY, to: MONEY, mix: 0, gain: 2.1, opacity: 1 - gone},
    ] as StripView[]).filter((s) => s.f > 0 && s.opacity > 0.01),
    tokens: [
      {key: 'reader', shape: 'reader', at: READER, tint: mixHex('#dff6ff', MONEY, yes), show: 1 - gone},
      {key: 'card', shape: 'card', at: hop([1.9, 3.5, 3.7], rest, down, 0), yaw: -0.25, tint: AMBER, show: ease(0.05, 0.45, t) * (1 - gone)},
    ],
    panes: [
      {key: 'far-bank', kind: 'frame', at: [READER[0], ON, FAR_BANK], w: 3.6, d: 4.3, show: (0.3 + 0.7 * reached) * (1 - gone), tint: mixHex('#dff6ff', MONEY, ease(O.agrees - 0.3, O.agrees, t)), gain: 1.1 + 1.3 * reached},
      {key: 'the-one', kind: 'frame', at: [FACT[0], 0.03, FACT[2]], w: 1.5, d: 1.8, show: found, tint: MONEY, gain: 2.2},
    ],
    pulses: [ring('tap', O.tap, 4.5, 1.3, '#dff6ff'), ring('yes', O.agrees + 0.75, 5.5, 1.5, MONEY)],
    surface: {far: lerp(-180, 95, ease(O.somewhere - 0.1, O.somewhere + 2.6, t)), opacity: 1},
    field: {show: 1 - past},
    machines: {reel: ease(O.start + 0.9, O.start + 1.7, t) * (1 - leaving), disk: ease(O.data + 0.2, O.data + 1.0, t) * (1 - leaving), spin, turn: 1.5 * clamp(t - O.reels + 0.6, 0, O.nobody - O.reels + 1.2)},
    texts: [...names, {key: 'ge', at: [2.3, 0, 3.5], opacity: ease(O.ge - 0.25, O.ge + 0.3, t) * (1 - ease(O.nobody - 0.2, O.nobody + 0.4, t)), style: 'name', text: 'General Electric', sub: 'early 1960s', tint: AMBER}],
    dark: 1 - ease(0, 0.7, t),
  };
}
