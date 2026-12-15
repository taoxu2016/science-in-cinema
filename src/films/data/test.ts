import {boomCamera, clamp, cueTime, ease, lerp, type CamKey, type CamPose, type Word} from '../../story/kit';
import {CYAN, KINDS, rowZ, tableX, type BeamView, type ModelState, type RecordView, type V3} from '../../story/model';
import {FRONT, MAP_X, debateCamera, debateState} from './debate';
import {FK, QUESTION, SLOT} from './tables';
import type {StoryTimes} from './times';

// Scene: the claim is put to the test.
//   "a system called System R"                  back at the tables, now with a name
//   "a language for asking questions ... SQL"   the plain question is typed again, as SQL
//   "weigh the possible routes and pick the cheapest"   three routes, each with a cost; the cheapest stays
//   "At Berkeley ... another, called Ingres"    a second set of tables rises behind the first
//   "Both work."                                both light the same answer
//   "A rare expert could still out-steer the machine"   the race again: the expert's light arrives a moment sooner
//   "Almost nobody else could."                 three strangers meet walls while both systems go on answering
//   "In 1981, the Turing Award goes to Codd."   the map is cleared away; Codd's paper stands in its place

export type TestTimes = Record<'start' | 'ibm' | 'systemR' | 'chamberlin' | 'language' | 'sql' | 'selinger' | 'weigh' | 'cheapest' | 'berkeley' | 'stonebraker' | 'ingres' | 'both' | 'rare' | 'almost' | 'award' | 'end', number>;
export function testTimes(words: Word[]): TestTimes {
  const first = cueTime(words, 'So the claim is put');
  const c = (phrase: string, which = 0) => cueTime(words, phrase, first, which);
  return {
    start: first - 0.07, ibm: c('At IBM'), systemR: c('called System R', 1), chamberlin: c('Donald Chamberlin'), language: c('a language for asking', 1), sql: c('becomes SQL', 1),
    selinger: c('Patricia Selinger'), weigh: c('to weigh', 1), cheapest: c('the cheapest', 1), berkeley: c('At Berkeley'), stonebraker: c('Michael Stonebraker'), ingres: c('called Ingres', 1),
    both: c('Both work'), rare: c('A rare expert'), almost: c('Almost nobody'), award: c('In 1981'), end: c('One problem is left') - 0.07,
  };
}

const SQL = ['SELECT part_no', 'FROM   parts, orders', 'WHERE  parts.order_no = orders.order_no', 'AND    orders.customer_no = 1042'].join('\n');
const ASK: V3 = [-0.4, 0, 4.6];                             // where the question sits, in front of the tables
const INGRES: [number, number] = [1.6, -7.9];               // the second system stands behind the first
const ANSWER = [[2], [4], [1, 5]];                          // the rows of the answer, table by table
const TABLE_TOP: V3[] = [0, 1, 2].map((k) => [tableX(k), 0.06, -0.2]);
// the routes the machine could take, as hops between tables, each with what it would cost
const ROUTES = [
  {key: 'a', hops: [[2, 1], [1, 0]], lift: 2.7, cost: '512', label: [2.15, 2.7]},
  {key: 'b', hops: [[1, 0], [1, 2]], lift: 1.85, cost: '72', label: [-2.15, 1.85]},
  {key: 'c', hops: [[0, 1], [1, 2]], lift: 1.0, cost: '5', label: [-2.15, 1.0]},
];

export function testCamera(t: number, S: StoryTimes): CamPose {
  const X = S.test, from = debateCamera(X.start, S).key;
  const tables: Omit<CamKey, 't'> = {target: [0.2, 0.3, 1.5], az: -10, el: 47, dist: 23};
  const all: Omit<CamKey, 't'> = {target: [-3.3, 0.4, -3.3], az: -7, el: 40, dist: 34};
  const award: Omit<CamKey, 't'> = {target: [-3.3, 1.9, -3.3], az: -6, el: 33, dist: 34};
  return boomCamera([
    {t: X.start, ...from}, {t: X.start + 0.3, ...from},
    {t: X.ibm + 0.3, ...tables}, {t: X.berkeley - 0.2, ...tables},
    {t: X.berkeley + 1.7, ...all}, {t: X.award - 0.1, ...all},
    {t: X.award + 1.7, ...award}, {t: X.end, ...award},
  ], t);
}

export function testState(t: number, S: StoryTimes, rest = 0): ModelState {
  const X = S.test, D = S.debate, keep = 1 - rest;
  const reset = ease(X.start + 0.2, X.start + 1.4, t);               // the race is put away
  const numbers = ease(X.chamberlin - 0.3, X.chamberlin + 0.5, t);   // close to the tables again, the numbers can be read
  const pick = ease(X.cheapest - 0.15, X.cheapest + 0.35, t);        // "pick the cheapest"
  // the race again: the answer goes dark, then both systems find it step by step
  const again = X.rare + 0.45, dip = ease(X.rare - 0.2, X.rare + 0.2, t);
  const relit = [ease(again + 0.2, again + 0.45, t), ease(again + 0.6, again + 0.85, t), ease(again + 1.05, again + 1.3, t)];
  const stage = relit.map((r) => pick * (1 - dip + dip * r));
  const gone = ease(X.award - 0.3, X.award + 0.9, t);                // the map leaves the table
  const base = debateState(t, S, {
    rest: reset,
    tables: {numbers: 1 - numbers * keep, answer: [1 - stage[0] * keep, 1 - stage[1] * keep, 1 - stage[2] * keep], question: 1},
    map: {riseAt: D.meet, runs: [{appear: D.against, go: D.machine + 0.2}, {appear: again - 0.6, go: again}], lost: [X.almost + 0.3, X.almost + 0.65, X.almost + 1.0], gone},
  });

  // other questions, answered one after another by both systems
  const OTHER = [{rows: [[5], [1], [3]], at: X.almost + 0.25}, {rows: [[0], [6], [6, 7]], at: X.almost + 0.8}];
  const flash = (k: number, j: number) => Math.max(0, ...OTHER.map((o) => (o.rows[k].includes(j) ? ease(o.at, o.at + 0.2, t) * (1 - ease(o.at + 0.55, o.at + 0.95, t)) * (k === 2 ? 0.9 : 0.45) : 0)));

  const works = ease(X.both - 0.15, X.both + 0.25, t);
  const ingres: RecordView[] = KINDS.flatMap((kind, k) => Array.from({length: 8}, (_, j) => {
    const mine = ANSWER[k].includes(j), delay = j * 0.05 + k * 0.15;
    const lit = mine ? works * (1 - dip + dip * relit[k]) * (k === 2 ? 1 : 0.5) : 0;
    return {id: 200 + k * 8 + j, kind, x: tableX(k) + INGRES[0], y: 0.03 + (mine && k === 2 ? lit * 0.13 : 0), z: rowZ(j) + INGRES[1], yaw: 0, lit: 0, m: 1, fk: FK[kind],
      glow: Math.max(lit, flash(k, j)), keyGlow: mine ? 0.45 * works : 0, fkGlow: mine ? 0.45 * works : 0, fkText: 0,
      scale: ease(X.berkeley + 0.5 + delay, X.berkeley + 1.0 + delay, t) * keep};
  }));
  const records = [...base.records.map((rec) => (rec.id < 100 ? {...rec, glow: Math.max(rec.glow, flash(SLOT[rec.id].table, SLOT[rec.id].row))} : rec)), ...ingres];

  // the possible routes, weighed
  const beams: BeamView[] = [...base.beams];
  const costs: ModelState['texts'] = [];
  ROUTES.forEach((route, i) => {
    const at = X.weigh - 0.35 + i * 0.65, best = i === ROUTES.length - 1;
    const opacity = best ? 1 - ease(X.cheapest + 0.35, X.cheapest + 0.95, t) : 1 - pick;
    route.hops.forEach(([a, b], h) => {
      const start = route.key === 'b' ? at : at + h * 0.25;           // route b sets out from the middle in both directions
      beams.push({key: `route-${route.key}${h}`, from: TABLE_TOP[a], to: TABLE_TOP[b], f: ease(start, start + 0.32, t), opacity, lift: route.lift, gain: best ? 1.1 + 1.2 * pick : 1.1});
    });
    costs.push({key: `cost-${route.key}`, at: [route.label[0], route.label[1] + 0.12, -0.2], dy: -26, opacity: ease(at + 0.2, at + 0.5, t) * (best ? 1 - ease(X.berkeley - 0.5, X.berkeley, t) : 1 - pick), style: 'cost', text: route.cost, tint: best && pick > 0.5 ? '#ffffff' : '#c4e9f5'});
  });

  const move = ease(X.start + 1.0, X.ibm + 0.4, t);
  const sqlIn = ease(X.language - 0.15, X.language + 0.2, t), sqlOut = 1 - ease(X.berkeley - 0.45, X.berkeley + 0.15, t);
  const typed = Math.floor(SQL.length * clamp((t - X.language) / (X.sql - 0.4 - X.language)));
  const award = ease(X.award + 0.4, X.award + 1.4, t) * keep;
  const AWARD_AT: V3 = [MAP_X + 0.6, 0, -0.4];
  const texts: ModelState['texts'] = [
    ...base.texts,
    {key: 'question-test', at: [lerp(FRONT[0], ASK[0], move), 0, lerp(FRONT[2], ASK[2], move)], opacity: reset * (1 - sqlIn), style: 'query', text: QUESTION},
    {key: 'system-r', at: [tableX(0) - 1.65, 0.05, rowZ(7) + 0.45], dy: 56, align: 'left', opacity: ease(X.systemR - 0.2, X.systemR + 0.3, t) * keep, style: 'side', text: 'System R', sub: 'IBM', tint: CYAN},
    {key: 'sql', at: ASK, opacity: sqlIn * sqlOut, style: 'code', text: SQL.slice(0, typed), full: SQL, cursor: typed < SQL.length || Math.floor(t * 2.4) % 2 === 0},
    {key: 'sql-makers', at: ASK, dx: -385, dy: lerp(-70, -136, sqlIn), align: 'left', opacity: ease(X.chamberlin - 0.1, X.chamberlin + 0.4, t) * sqlOut, style: 'credit', text: 'Donald Chamberlin · Raymond Boyce'},
    {key: 'sql-name', at: ASK, dx: 338, dy: -136, opacity: ease(X.sql - 0.05, X.sql + 0.2, t) * sqlOut, style: 'badge', text: 'SQL'},
    {key: 'selinger', at: [0, 3.7, -0.2], opacity: ease(X.selinger - 0.1, X.selinger + 0.4, t) * (1 - ease(X.berkeley - 0.5, X.berkeley, t)), style: 'name', text: 'Patricia Selinger', sub: 'weighs the routes', tint: CYAN},
    ...costs,
    {key: 'ingres-place', at: [tableX(0) - 1.65 + INGRES[0], 0.05, -2.2 + INGRES[1]], dy: -30, align: 'left', opacity: ease(X.berkeley + 0.8, X.berkeley + 1.3, t) * keep, style: 'credit', text: 'Berkeley'},
    {key: 'ingres', at: [tableX(0) - 1.65 + INGRES[0], 0.05, -2.2 + INGRES[1]], dy: -72, align: 'left', opacity: ease(X.ingres - 0.2, X.ingres + 0.25, t) * keep, style: 'side', text: 'Ingres', tint: CYAN},
    {key: 'ingres-makers', at: [tableX(1) + 1.3 + INGRES[0], 0.05, -2.2 + INGRES[1]], dy: -46, align: 'left', opacity: ease(X.stonebraker - 0.1, X.stonebraker + 0.4, t) * (1 - ease(X.rare - 0.4, X.rare, t)), style: 'credit', text: 'Michael Stonebraker · Eugene Wong'},
    {key: 'codd-award', at: AWARD_AT, dy: 74, opacity: award, style: 'name', text: 'Edgar F. Codd', sub: 'Turing Award · 1981', tint: CYAN},
  ];

  return {
    ...base, records, beams, texts,
    tables: [...base.tables, ...KINDS.map((kind, k) => ({key: `ingres-${kind}`, x: tableX(k) + INGRES[0], z: INGRES[1], show: ease(X.berkeley + 0.9 + k * 0.12, X.berkeley + 1.6 + k * 0.12, t) * keep}))],
    stands: [...base.stands, {key: 'codd-award', image: 'portraits/codd', at: [AWARD_AT[0], (award - 1) * 0.6, AWARD_AT[2]], height: 6.2, aspect: 1320 / 1720, show: award, tint: CYAN, backing: false}],
  };
}
