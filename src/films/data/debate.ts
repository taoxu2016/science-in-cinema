import {boomCamera, clamp, cueTime, ease, lerp, type CamKey, type CamPose, type Word} from '../../story/kit';
import {AMBER, BOX, CELL, CYAN, FLOOR_T, KINDS, WALL_T, type Kind, type MarkView, type ModelState, type RecordView, type RoomView, type StripView, type V3, type WalkerView} from '../../story/model';
import {CUSTOMER, ORDER, PARTS, QUESTION, SLOT, tablesCamera, tablesState, type TablesRest} from './tables';
import type {StoryTimes} from './times';

// Scene: Ann Arbor, May 1974. The two ideas side by side, and the objection shown as a race.
//   "the two ideas meet"                    a small map of rooms rises to the left of the tables
//   "Codd and ... Chris Date argue for tables / Bachman leads the case for the map"   each stands behind his model
//   "A machine choosing its own route will never be as quick as an expert who knows the way"
//       the same question to both: the expert's light goes through two doors; the machine reads every row

export type DebateTimes = Record<'start' | 'meet' | 'arbor' | 'codd' | 'bachman' | 'against' | 'machine' | 'end', number>;
export function debateTimes(words: Word[]): DebateTimes {
  const first = cueTime(words, 'In May of 1974');
  const c = (phrase: string, which = 0) => cueTime(words, phrase, first, which);
  return {
    start: first - 0.07, meet: c('the two ideas meet'), arbor: c('Ann Arbor'), codd: c('Codd and his colleague'), bachman: c('Bachman leads'),
    against: c('The case against Codd'), machine: c('A machine choosing'), end: c('So the claim is put') - 0.07,
  };
}

// ---- the small map: nine rooms, one known route, and three places where a stranger meets a wall
export const MAP_X = -11.2;
type Cell = [number, number];
const DX = [1, 0, -1, 0], DZ = [0, 1, 0, -1];
const at = ([c, r]: Cell): [number, number] => [MAP_X + (c - 1) * CELL, (r - 1) * CELL];
const idOf = ([c, r]: Cell) => r * 3 + c;
const ROUTE: Cell[] = [[0, 1], [1, 1], [1, 0]];
const DOORS: [Cell, Cell][] = [[[0, 1], [1, 1]], [[1, 1], [1, 0]], [[2, 0], [2, 1]], [[0, 2], [1, 2]]];
const LOST: {from: Cell; dir: number}[] = [{from: [2, 2], dir: 3}, {from: [0, 0], dir: 0}, {from: [1, 2], dir: 3}];
const MAP_ROOMS = (() => {
  const rooms = Array.from({length: 9}, (_, i) => ({id: 100 + i, cell: [i % 3, Math.floor(i / 3)] as Cell, doors: [false, false, false, false], kind: KINDS[(i * 2 + 1) % 3] as Kind, yaw: (((i * 29) % 7) / 7 - 0.5) * 0.36}));
  DOORS.forEach(([a, b]) => {
    const d = DX.findIndex((dx, k) => dx === b[0] - a[0] && DZ[k] === b[1] - a[1]);
    rooms[idOf(a)].doors[d] = true; rooms[idOf(b)].doors[(d + 2) % 4] = true;
  });
  ROUTE.forEach((cell, k) => { rooms[idOf(cell)].kind = KINDS[k]; });
  return rooms;
})();
function along(s: number): [number, number] {             // s in half-rooms along the known route
  const seg = Math.min(ROUTE.length - 2, Math.floor(s / 2)), u = clamp(s / 2 - seg), a = at(ROUTE[seg]), b = at(ROUTE[seg + 1]);
  return [lerp(a[0], b[0], u), lerp(a[1], b[1], u)];
}

export type MapPlan = {
  riseAt: number;
  runs: {appear: number; go: number}[];                   // the expert walks the known route: when the light appears, when it sets off
  lost?: number[];                                        // when each stranger meets a wall
  gone?: number;                                          // 0..1: the map is cleared away
};
export const RUN = 0.9;                                    // seconds the expert needs
export function mapView(t: number, plan: MapPlan) {
  const gone = plan.gone ?? 0;
  const progress = (go: number) => 2 * ease(go, go + RUN / 2, t) + 2 * ease(go + RUN / 2, go + RUN, t);
  const drawn = Math.max(...plan.runs.map((r) => progress(r.go)));
  const rooms: RoomView[] = [], records: RecordView[] = [];
  MAP_ROOMS.forEach((room) => {
    const [x, z] = at(room.cell), d = Math.hypot(room.cell[0] - 1, room.cell[1] - 1);
    const rise = ease(plan.riseAt - 0.2 + d * 0.14, plan.riseAt + 0.7 + d * 0.14, t);
    const step = ROUTE.findIndex((c) => idOf(c) === room.id - 100);
    const lit = step < 0 ? 0 : step === 0 ? ease(plan.runs[0].appear, plan.runs[0].appear + 0.3, t) : ease(2 * step - 0.5, 2 * step, drawn);
    rooms.push({id: room.id, x, y: 0, z, doors: room.doors, rise, open: ease(plan.riseAt + 0.7 + d * 0.1, plan.riseAt + 1.4 + d * 0.1, t), fall: gone});
    records.push({id: room.id, kind: room.kind, x, y: FLOOR_T * rise + 0.012, z, yaw: room.yaw, lit, m: 0, fk: null, glow: 0, keyGlow: 0, fkGlow: 0, fkText: 0,
      scale: ease(plan.riseAt - 0.5 + d * 0.1, plan.riseAt - 0.1 + d * 0.1, t) * (1 - gone)});
  });
  const strips: StripView[] = Array.from({length: 4}, (_, h) => ({key: `map${h}`, a: along(h), b: along(h + 1), f: clamp(drawn - h), y: 0.105, w: 0.08, color: '#ffd9a0', to: '#ffd9a0', mix: 0, gain: 2.2, opacity: 1 - gone})).filter((s) => s.f > 0);

  const walkers: WalkerView[] = [];
  const k = plan.runs.reduce((last, r, i) => (t >= r.appear ? i : last), 0), run = plan.runs[k], next = plan.runs[k + 1];
  const [wx, wz] = along(progress(run.go));
  walkers.push({key: 'expert', x: wx, z: wz, y: 0.34, red: 0, show: ease(run.appear, run.appear + 0.3, t) * (next ? 1 - ease(next.appear - 0.35, next.appear - 0.05, t) : 1) * (1 - gone)});
  const marks: MarkView[] = [];
  (plan.lost ?? []).forEach((hit, j) => {
    const {from, dir} = LOST[j], [x, z] = at(from), reach = BOX / 2 - WALL_T - 0.13;
    const push = reach * (ease(hit - 0.5, hit, t) - 0.18 * ease(hit, hit + 0.3, t)), red = ease(hit - 0.1, hit, t) * (1 - ease(hit + 0.1, hit + 0.7, t));
    walkers.push({key: `lost${j}`, x: x + DX[dir] * push, z: z + DZ[dir] * push, y: 0.34, red, show: ease(hit - 1.0, hit - 0.7, t) * (1 - gone)});
    marks.push({key: `wall${j}`, x: x + DX[dir] * (BOX / 2 - WALL_T / 2), z: z + DZ[dir] * (BOX / 2 - WALL_T / 2), alongX: DZ[dir] !== 0, show: ease(hit - 0.05, hit + 0.1, t) * (1 - gone)});
  });
  return {rooms, records, strips, walkers, marks};
}

const STORY_ROWS = [CUSTOMER, ORDER, ...PARTS];
export const PAIR_X = (MAP_X + 0) / 2 + 1.5;               // the middle of the two models, where shared words sit
export const FRONT: V3 = [PAIR_X, 0, 4.5];
const CODD_AT: V3 = [-1.1, 0, -5.6], BACHMAN_AT: V3 = [MAP_X, 0, -5.9];

export function debateCamera(t: number, S: StoryTimes): CamPose {
  const D = S.debate, from = tablesCamera(D.start, S.rooms, S.tables).key;
  const wide: Omit<CamKey, 't'> = {target: [PAIR_X - 0.3, 1.35, -1.5], az: -7, el: 31, dist: 31};
  const race: Omit<CamKey, 't'> = {target: [PAIR_X - 0.3, 1.0, -0.8], az: -6, el: 37, dist: 30};
  return boomCamera([
    {t: D.start, ...from}, {t: D.start + 0.3, ...from},
    {t: D.meet + 1.7, ...wide}, {t: D.against - 0.1, ...wide},
    {t: D.machine - 0.1, ...race}, {t: D.end, ...race},
  ], t);
}

/** What the next scene changes about this one. */
export type DebateOpts = {rest?: number; tables?: TablesRest; map?: MapPlan};
export const READ = 3.4;                                   // seconds the machine needs to read every row

export function debateState(t: number, S: StoryTimes, o: DebateOpts = {}): ModelState {
  const D = S.debate, rest = o.rest ?? 0;
  const clear = ease(D.start + 0.1, D.start + 1.2, t);     // the last scene's answer is put away
  const base = tablesState(t, S.rooms, S.tables, o.tables ?? {numbers: clear, answer: clear, question: clear});
  const go = D.machine + 0.2;
  const map = mapView(t, o.map ?? {riseAt: D.meet, runs: [{appear: D.against, go}]});

  // the machine, with no way yet to choose a route, reads every row of every table
  const read = 24 * clamp((t - go) / READ);
  const records = base.records.map((rec) => {
    const {table, row} = SLOT[rec.id], n = table * 8 + row;
    const cursor = read > 0 && read < 24 ? clamp(1.3 - Math.abs(read - (n + 0.5)) * 1.7) : 0;
    const kept = STORY_ROWS.includes(rec.id) && read > n + 0.5 ? 0.75 : 0;
    return {...rec, glow: Math.max(rec.glow, (1 - rest) * Math.max(cursor * 0.6, kept))};
  });

  const codd = ease(D.codd - 0.2, D.codd + 0.7, t) * (1 - rest), bachman = ease(D.bachman - 0.2, D.bachman + 0.7, t) * (1 - rest);
  const place = ease(D.arbor - 0.4, D.arbor + 0.2, t) * (1 - ease(D.against - 0.5, D.against - 0.1, t));
  const asked = ease(D.against, D.against + 0.4, t) * (1 - rest);
  const side = (key: string, p: V3, w: number, h: number, text: string, sub: string, tint: string, opacity: number) =>
    ({key, at: [p[0] + w / 2 + 0.35, h * 0.62, p[2]] as V3, align: 'left' as const, opacity, style: 'side' as const, text, sub, tint});
  return {
    rim: lerp(base.rim, 1, clear),
    rooms: [...base.rooms, ...map.rooms],
    records: [...records, ...map.records],
    strips: [...base.strips, ...map.strips],
    walkers: [...base.walkers, ...map.walkers],
    marks: [...base.marks, ...map.marks],
    tables: base.tables, beams: base.beams,
    stands: [
      ...base.stands,
      {key: 'codd-debate', image: 'portraits/codd', at: [CODD_AT[0], (codd - 1) * 0.5, CODD_AT[2]], height: 4.6, aspect: 1320 / 1720, show: codd, tint: CYAN, backing: false},
      {key: 'bachman-debate', image: 'portraits/bachman', at: [BACHMAN_AT[0], (bachman - 1) * 0.5, BACHMAN_AT[2]], height: 4.9, aspect: 918 / 1400, show: bachman, tint: AMBER, backing: true},
    ],
    texts: [
      ...base.texts,
      {key: 'place', at: FRONT, opacity: place, style: 'name', text: 'Ann Arbor, Michigan', sub: 'May 1974', tint: '#c9d6df'},
      side('codd-debate', CODD_AT, 4.6 * (1320 / 1720), 4.6, 'Edgar F. Codd · Chris Date', 'for tables', CYAN, codd),
      side('bachman-debate', BACHMAN_AT, 4.9 * (918 / 1400), 4.9, 'Charles W. Bachman', 'for the map', AMBER, bachman),
      {key: 'race-question', at: FRONT, opacity: asked, style: 'query', text: QUESTION},
      {key: 'race-doors', at: [MAP_X, 0, 3.4], dy: 34, opacity: ease(go + RUN, go + RUN + 0.3, t) * (1 - rest), style: 'count', text: '2 doors', tint: '#ffd9a0'},
      {key: 'race-rows', at: [0, 0, 2.2], dy: 34, opacity: ease(go, go + 0.3, t) * (1 - rest), style: 'count', text: `${Math.floor(read)} rows`, tint: '#bfeeff'},
    ],
  };
}
