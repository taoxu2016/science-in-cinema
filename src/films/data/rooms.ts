import {boomCamera, clamp, cueTime, ease, lerp, type CamKey, type CamPose, type Word} from '../../story/kit';
import {AMBER, BOX, CELL, COLS, FLOOR_T, KINDS, RED, ROWS, WALL_H, WALL_T, type Kind, type ModelState} from '../../story/model';

// Scene: Bachman's linked records, staged as the script describes them.
//   "links one record to the next, like rooms joined by doors"   records, then links, then rooms rise and doors open
//   "this customer, through this door, to that order, and on to that part"   a light walks the route and draws it
//   "every question needs its own hand-written route"            more routes are drawn across the floor
//   "someone rearranges the rooms, the old routes lead nowhere"  rooms change places; the routes stay and hit walls
// This file is the choreography (plain numbers). ModelScene.tsx only draws what it says.

const DX = [1, 0, -1, 0], DZ = [0, 1, 0, -1];            // east, south (towards the viewer), west, north
type Cell = [number, number];
const idOf = ([c, r]: Cell) => r * COLS + c;
export const centre = ([c, r]: Cell): [number, number] => [(c - (COLS - 1) / 2) * CELL, (r - (ROWS - 1) / 2) * CELL];
const dirOf = (a: Cell, b: Cell) => DX.findIndex((dx, d) => dx === b[0] - a[0] && DZ[d] === b[1] - a[1]);

export const ROUTES: Cell[][] = [
  [[1, 2], [2, 2], [2, 1]],                              // the script's question: customer -> order -> part
  [[0, 3], [0, 2], [0, 1], [1, 1], [1, 0]],
  [[0, 0], [1, 0], [2, 0], [2, 1]],
  [[5, 0], [4, 0], [4, 1], [3, 1], [3, 0]],
  [[3, 3], [3, 2], [4, 2], [5, 2], [5, 3]],
];
const EXTRA_DOORS: [Cell, Cell][] = [[[4, 3], [5, 3]], [[1, 3], [2, 3]], [[1, 2], [1, 3]], [[4, 2], [4, 3]], [[5, 1], [5, 2]], [[2, 3], [3, 3]]];
// "someone rearranges the rooms": the rooms in each block move one place round
const BLOCKS: Cell[][] = [
  [[2, 1], [3, 1], [3, 2], [2, 2]],
  [[0, 0], [1, 0], [1, 1], [0, 1]],
  [[4, 0], [5, 0], [5, 1], [4, 1]],
];

export const ROOMS = (() => {
  const rooms = Array.from({length: COLS * ROWS}, (_, i) => {
    const cell: Cell = [i % COLS, Math.floor(i / COLS)];
    return {id: i, cell, dest: cell, moves: false, doors: [false, false, false, false], kind: KINDS[(i * 7 + Math.floor(i / COLS) * 2) % 3] as Kind, yaw: (((i * 37) % 11) / 11 - 0.5) * 0.36};
  });
  const link = (a: Cell, b: Cell) => { rooms[idOf(a)].doors[dirOf(a, b)] = true; rooms[idOf(b)].doors[dirOf(b, a)] = true; };
  ROUTES.forEach((r) => r.slice(1).forEach((b, k) => link(r[k], b)));
  EXTRA_DOORS.forEach(([a, b]) => link(a, b));
  BLOCKS.forEach((blk) => blk.forEach((c, k) => { rooms[idOf(c)].dest = blk[(k + 1) % blk.length]; rooms[idOf(c)].moves = true; }));
  ROUTES[0].forEach((c, k) => { rooms[idOf(c)].kind = KINDS[k]; });
  return rooms;
})();
export const LINKS: [Cell, Cell][] = ROOMS.flatMap((room) => [0, 1].flatMap((d) => (room.doors[d] ? [[room.cell, [room.cell[0] + DX[d], room.cell[1] + DZ[d]] as Cell] as [Cell, Cell]] : [])));

// After the move: which room stands in each place, and where each old route first meets a wall.
const OCCUPANT = (() => { const o: number[] = []; ROOMS.forEach((room) => { o[idOf(room.dest)] = room.id; }); return o; })();
export const BREAKS = ROUTES.map((route) => {
  for (let k = 0; k + 1 < route.length; k++) {
    const a = route[k], b = route[k + 1], ra = ROOMS[OCCUPANT[idOf(a)]], rb = ROOMS[OCCUPANT[idOf(b)]];
    const outOk = ra.doors[dirOf(a, b)], inOk = rb.doors[dirOf(b, a)];
    if (outOk && inOk) continue;
    const d = dirOf(a, b), [ax, az] = centre(a), [bx, bz] = centre(b);
    const wall: [number, number] = outOk ? [bx - DX[d] * (BOX / 2 - WALL_T / 2), bz - DZ[d] * (BOX / 2 - WALL_T / 2)] : [ax + DX[d] * (BOX / 2 - WALL_T / 2), az + DZ[d] * (BOX / 2 - WALL_T / 2)];
    return {half: 2 * k + 1, wall, alongX: DZ[d] !== 0};
  }
  return null;
});

export type Times = Record<'start' | 'build' | 'links' | 'rooms' | 'doors' | 'customer' | 'door' | 'order' | 'part' | 'name' | 'navigator' | 'works' | 'award' | 'but' | 'hand' | 'rearr' | 'nowhere' | 'lead' | 'end', number>;
export function roomsTimes(words: Word[]): Times {
  const build = cueTime(words, 'Charles Bachman builds');
  const c = (phrase: string, which = 0) => cueTime(words, phrase, build, which);
  return {
    start: build - 0.28,
    build, links: c('links one record'), rooms: c('like rooms', 1), doors: c('joined by doors', 2),
    customer: c('this customer'), door: c('through this door'), order: c('to that order', 2), part: c('to that part', 2),
    name: c('Bachman has a name'), navigator: c('The programmer as navigator'), works: c('It works'), award: c('In 1973'),
    but: c('But every question'), hand: c('hand-written'), rearr: c('rearranges'), nowhere: c('the old routes'), lead: c('lead nowhere'),
    end: c('Three years before'),
  };
}

export function roomsCamera(t: number, T: Times): CamPose {
  const wide: Omit<CamKey, 't'> = {target: [0.2, 0.1, 0.2], az: -33, el: 35, dist: 23.5};
  const walk: Omit<CamKey, 't'> = {target: [-0.9, 0.2, 0.7], az: -22, el: 37, dist: 10.5};
  const high: Omit<CamKey, 't'> = {target: [0, 0, 0.5], az: -14, el: 55, dist: 23.5};
  const keys: CamKey[] = [
    {t: T.build - 0.4, target: [-0.6, 0.15, 0.6], az: -27, el: 24, dist: 14.5},
    {t: T.rooms - 0.6, target: [-0.6, 0.15, 0.6], az: -29, el: 26, dist: 15.5},
    {t: T.doors + 0.9, ...wide},
    {t: T.customer - 1.9, ...wide},
    {t: T.customer - 0.1, ...walk},
    {t: T.name + 0.2, ...walk},
    {t: T.navigator - 0.2, ...wide, az: -38, el: 40, dist: 22},
    {t: T.works + 0.1, ...wide, az: -38, el: 40, dist: 22},
    {t: T.award + 0.6, target: [2.9, 1.3, 1.4], az: -29, el: 27, dist: 27},
    {t: T.but + 0.1, target: [2.9, 1.3, 1.4], az: -29, el: 27, dist: 27},
    {t: T.rearr - 0.5, ...high},
    {t: T.end, ...high},
  ];
  return boomCamera(keys, t);
}

const OFFSET = [0, -0.13, 0.13, -0.13, 0.13];          // routes that share a room run side by side
const point = (k: number, c: Cell): [number, number] => { const [x, z] = centre(c); return [x + OFFSET[k], z + OFFSET[k]]; };
/** Position at distance s (in half-rooms) along route k. */
function along(k: number, s: number): [number, number] {
  const route = ROUTES[k], seg = Math.min(route.length - 2, Math.floor(s / 2)), u = clamp(s / 2 - seg);
  const a = point(k, route[seg]), b = point(k, route[seg + 1]);
  return [lerp(a[0], b[0], u), lerp(a[1], b[1], u)];
}

const ROUTE_TINT = ['#ffd9a0', '#ff9a4a', '#ffc46a', '#ff8f5c', '#ffb07a'];
export const PORTRAIT_AT: [number, number, number] = [9.4, 0, 4.4];

export function roomsState(t: number, T: Times): ModelState {
  const moved = ease(T.rearr - 0.05, T.rearr + 1.3, t);
  const broken = ease(T.nowhere - 0.1, T.nowhere + 0.6, t);
  const first = ROUTES[0][0];

  // how far each route has been drawn, in half-rooms
  const starts = [0, T.works + 0.15, T.award + 0.3, T.but + 0.2, T.hand - 0.35];
  const drawn = ROUTES.map((route, k) => {
    if (k === 0) return 2 * ease(T.door, T.order + 0.15, t) + 2 * ease(T.part - 0.8, T.part + 0.1, t);
    return 2 * (route.length - 1) * ease(starts[k], starts[k] + 0.55 * (route.length - 1), t);
  });

  const rooms = ROOMS.map((room) => {
    const d = Math.hypot(room.cell[0] - first[0], room.cell[1] - first[1]);
    const [x0, z0] = centre(room.cell), [x1, z1] = centre(room.dest);
    let lit = 0;
    ROUTES.forEach((route, k) => route.forEach((c, j) => {
      if (idOf(c) !== room.id) return;
      const on = k === 0 && j === 0 ? ease(T.customer - 0.1, T.customer + 0.3, t) : ease(2 * j - 0.5, 2 * j, drawn[k]);
      lit = Math.max(lit, on * (k === 0 ? 1 : 0.5));
    }));
    return {
      ...room, lit,
      x: lerp(x0, x1, moved), z: lerp(z0, z1, moved), y: room.moves ? Math.sin(Math.PI * moved) * 0.55 : 0,
      rise: ease(T.rooms - 0.25 + d * 0.11, T.rooms + 0.65 + d * 0.11, t),
      open: ease(T.doors - 0.25 + d * 0.08, T.doors + 0.45 + d * 0.08, t),
    };
  });

  // the first links, before there are rooms: a line from one record to the next
  const links = LINKS.map(([a, b], i) => ({a: centre(a), b: centre(b), grow: ease(T.links - 0.1 + i * 0.035, T.links + 0.5 + i * 0.035, t), fade: 1 - ease(T.rooms + 0.5, T.rooms + 1.5, t)}));

  // every route as short straight pieces, each half a room long
  const pieces = ROUTES.flatMap((route, k) => Array.from({length: 2 * (route.length - 1)}, (_, h) => {
    const a = along(k, h), b = along(k, h + 1), f = clamp(drawn[k] - h);
    const dead = BREAKS[k] !== null && h >= BREAKS[k]!.half ? broken : 0;
    return {key: `${k}-${h}`, route: k, a, b, f, dead};
  })).filter((p) => p.f > 0);

  // the lights that do the walking
  const walkers: {key: string; x: number; z: number; y: number; show: number; red: number}[] = [];
  const [mx, mz] = along(0, drawn[0]);
  walkers.push({key: 'main', x: mx, z: mz, y: 0.34 + Math.sin(t * 2.2) * 0.025, show: ease(T.customer - 0.3, T.customer + 0.05, t) * (1 - ease(T.but + 1.9, T.but + 2.5, t)), red: 0});
  ROUTES.forEach((route, k) => {
    if (k === 0) return;
    const end = starts[k] + 0.55 * (route.length - 1), [x, z] = along(k, drawn[k]);
    walkers.push({key: `w${k}`, x, z, y: 0.3, show: ease(starts[k] - 0.15, starts[k] + 0.1, t) * (1 - ease(end + 0.1, end + 0.6, t)) * 0.85, red: 0});
  });
  // after the move, the same question is asked again: the light sets off east and meets a wall
  const [cx, cz] = centre(first), reach = CELL - BOX / 2 - WALL_T - 0.13;
  const push = reach * (ease(T.lead - 0.75, T.lead - 0.05, t) - 0.2 * ease(T.lead, T.lead + 0.3, t) + 0.2 * ease(T.lead + 0.35, T.lead + 0.6, t) - 0.12 * ease(T.lead + 0.65, T.lead + 1.0, t));
  const hit = Math.max(ease(T.lead - 0.12, T.lead, t) * (1 - ease(T.lead, T.lead + 0.45, t)), ease(T.lead + 0.5, T.lead + 0.6, t) * (1 - ease(T.lead + 0.6, T.lead + 1.1, t)));
  walkers.push({key: 'again', x: cx + push, z: cz, y: 0.34, show: ease(T.nowhere - 0.45, T.nowhere - 0.1, t), red: hit});

  const dead = BREAKS.map((b) => (b ? {...b, show: broken} : null));

  // words on screen: only words the narration says
  const room = (kind: Kind) => rooms[idOf(ROUTES[0][KINDS.indexOf(kind)])];
  const seen = {customer: ease(T.customer, T.customer + 0.3, t), order: ease(T.order, T.order + 0.3, t), part: ease(T.part, T.part + 0.3, t)};
  const away = 1 - ease(T.name + 0.2, T.name + 0.9, t), back = ease(T.nowhere + 0.5, T.nowhere + 1.1, t) * 0.8;
  const names = KINDS.map((kind) => ({kind, x: room(kind).x, y: room(kind).y, z: room(kind).z, show: Math.max(seen[kind] * away, back)}));
  const navigator = {x: mx, z: mz, show: ease(T.navigator, T.navigator + 0.5, t) * (1 - ease(T.works - 0.15, T.works + 0.35, t))};
  const portrait = ease(T.award - 0.5, T.award + 0.5, t) * (1 - ease(T.but + 0.6, T.but + 1.6, t));

  const rim = 1 - 0.5 * ease(T.but - 0.2, T.but + 1.2, t);     // the walls step back so the routes can be read
  return {
    rim,
    rooms: rooms.map((r) => ({id: r.id, x: r.x, y: r.y, z: r.z, doors: r.doors, rise: r.rise, open: r.open, fall: 0})),
    records: rooms.map((r) => ({id: r.id, kind: r.kind, x: r.x, y: r.y + FLOOR_T * r.rise + 0.012, z: r.z, yaw: r.yaw, lit: r.lit, m: 0, fk: null, glow: 0, keyGlow: 0, fkGlow: 0, fkText: 0})),
    strips: [
      ...links.filter((l) => l.grow * l.fade > 0.01).map((l, i) => ({key: `link${i}`, a: l.a, b: l.b, f: l.grow, y: 0.006, w: 0.035, color: AMBER, to: AMBER, mix: 0, gain: 1.1, opacity: l.fade})),
      ...pieces.map((s) => ({key: s.key, a: s.a, b: s.b, f: s.f, y: 0.105 + s.route * 0.002, w: s.route === 0 ? 0.08 : 0.065, color: ROUTE_TINT[s.route], to: RED, mix: s.dead, gain: s.route === 0 ? 2.2 : 1.9, opacity: 1 - s.dead * 0.45})),
    ],
    walkers: walkers.map((w) => ({...w, y: w.y})),
    marks: dead.flatMap((d, i) => (d ? [{key: `dead${i}`, x: d.wall[0], z: d.wall[1], alongX: d.alongX, show: d.show}] : [])),
    stands: [{key: 'bachman', image: 'portraits/bachman', at: PORTRAIT_AT, height: 5.4, aspect: 918 / 1400, show: portrait, tint: AMBER, backing: true}],
    tables: [], beams: [],
    texts: [
      ...names.map((n) => ({key: n.kind, at: [n.x, n.y + WALL_H, n.z] as [number, number, number], dy: -82, leader: true, opacity: n.show, style: 'tag' as const, text: n.kind})),
      {key: 'navigator', at: [navigator.x, 0.45, navigator.z], dx: -250, dy: -330, leader: true, opacity: navigator.show, style: 'serif', text: 'the programmer as navigator'},
      {key: 'bachman', at: [PORTRAIT_AT[0], 0, PORTRAIT_AT[2]], dy: 70, opacity: portrait, style: 'name', text: 'Charles W. Bachman', sub: 'Turing Award · 1973', tint: AMBER},
    ],
  };
}
