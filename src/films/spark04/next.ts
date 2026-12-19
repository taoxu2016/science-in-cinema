import {boomCamera, cueTime, ease, lerp, type CamPose, type Word} from '../../story/kit';
import type {ModelState, TextView, V3} from '../../story/model';
import {AMBER, broadcast, drawerAt, machines, type ArchiveDrawerView, type ChipView, type PathView, type SheetView, type SparkState,
  type View} from '../../story/spark/model';
import {along, arc} from '../spark02/stages';
import {L, sparkModel, viewAt} from './stage';
import {KINDS, SHEET, TRAY, TRAY_GLOW} from './shuffle';
import {COST_VIEW, YEAR_FILES} from './cost';
import {fileAt, trayEdgePts} from './dies';
import {ruleState} from './rule';
import type {Spark04Times} from './times';

// Scene 9, Next: joins, Episode 5's subject. It starts on Rule's last picture (the rule's lines; executor 0 dark with its
// files dim; executor 1's tray holding four tasks' files).
//   "A join must also bring rows together by a key,"               the rule's lines go; executor 0 lights again and the
//                                                                   trays empty; a second table stands left of executor 0:
//                                                                   Episode 0's directory card; on "by a key" 2025's drawer, at
//                                                                   the other end, opens with its store column lifted, and the
//                                                                   card glows
//   "so Spark usually shuffles both tables."                        amber arcs from both tables into both trays, bytes moving
//                                                                   on them; on "tables" new files stand in the trays
//   "Unless one is small enough to broadcast:"                      the arcs and the new files go; the card glows on "small"
//   "a whole copy to every executor, as in Episode 0."              a copy of the card flies to each executor (Episode 0's
//                                                                   broadcast) and lies on its bench; on "Episode 0" they glow
//   "So why is joining a small table to a huge table still slow?"   the question, in Episode 3's question style, where the
//                                                                   rule stood; on "small table" the card and its copies glow,
//                                                                   on "huge table" 2025's drawer, its files lit
//   "That is the next episode."                                     the picture holds to the end
// No word is drawn on the model: "directory" is not said here, and the card is Episode 0's, as the viewer saw it there.

export type NextTimes = Record<'start' | 'join' | 'together' | 'key' | 'so' | 'shuffles' | 'tables' | 'unless' | 'small' | 'broadcast' | 'whole'
  | 'every' | 'asIn' | 'episode0' | 'soWhy' | 'smallT' | 'to' | 'huge' | 'still' | 'that' | 'end', number>;
export function nextTimes(words: Word[], start: number, end: number): NextTimes {
  const c = (phrase: string, which = 0) => cueTime(words, phrase, start, which);
  return {start, join: c('A join must also'), together: c('bring rows together by', 2), key: c('together by a key', 3), so: c('so Spark usually shuffles'),
    shuffles: c('usually shuffles both', 1), tables: c('shuffles both tables', 2), unless: c('Unless one is small'), small: c('one is small enough', 2),
    broadcast: c('enough to broadcast', 2), whole: c('a whole copy to every', 1), every: c('copy to every executor', 2), asIn: c('as in Episode 0'),
    episode0: c('in Episode 0', 1), soWhy: c('So why is joining'), smallT: c('a small table to a huge', 1), to: c('table to a huge table', 1),
    huge: c('a huge table still', 1), still: c('huge table still slow', 2), that: c('That is the next episode'), end};
}

const span = (t: number, a: number, b: number, inLen = 0.35, outLen = 0.4) => ease(a, a + inLen, t) * (1 - ease(b, b + outLen, t));
const flash = (t: number, a: number, up = 0.12, hold = 0.45, down = 0.6) => ease(a, a + up, t) * (1 - ease(a + up + hold, a + up + hold + down, t));

// ---- the camera: Cost's view, where Rule ends, held
export function nextCamera(t: number, S: Spark04Times): CamPose {
  const T = S.next, v = (time: number, view: View) => viewAt(T.start, time, view);
  return boomCamera([{t: T.start, ...COST_VIEW}, v(T.end, COST_VIEW)], t);
}

// ---- the second table: Episode 0's directory card, standing left of executor 0, in front of the archive's other end: the two
// tables at the two ends of the table, the trays between them
const CARD_AT: V3 = [-2.2, 0.25, -0.8], CARD = {w: 0.6, h: 0.42}, COPY = {w: 0.36, h: 0.25};
const Y = L.drawers - 1;                                              // 2025's drawer
/** Where the shuffle's bytes leave a table: the open drawer's front, the card's foot. */
const drawerFront = (pull: number): V3 => { const d = drawerAt(L, Y); return [d[0], 0.3, d[2] + pull + 0.05]; };
const CARD_FOOT: V3 = [CARD_AT[0], 0.12, CARD_AT[2] + 0.05];
const trayMid = (m: number): V3 => [fileAt(m, 0, 2, 1, 'data').at[0] / 2 + fileAt(m, 1, 2, 1, 'data').at[0] / 2, TRAY.floor + 0.05, TRAY.back + TRAY.deep * 0.5];

// ---- the rest of Rule: its last picture, computed once for a table of times
let memo: {S: Spark04Times; state: ModelState} | null = null;
const ruleEnd = (S: Spark04Times) => (memo && memo.S === S ? memo.state : (memo = {S, state: ruleState(S.rule.end, S)}).state);

export function nextState(t: number, S: Spark04Times): ModelState {
  const T = S.next, before = ruleEnd(S), base = before.spark![0];
  const paths: PathView[] = [], chips: ChipView[] = [], sheets: SheetView[] = [];

  // -- Rule's picture goes: its lines; executor 0 lights again; the trays empty
  const gone = ease(T.start + 0.05, T.start + 0.6, t), relight = ease(T.start + 0.2, T.start + 0.9, t), empty = ease(T.start + 0.4, T.start + 1.2, t);
  if (empty < 0.999) for (const s of base.sheets ?? []) sheets.push(empty > 0.001 ? {...s, show: s.show * (1 - empty), w: s.w * lerp(1, 0.6, empty), h: s.h * lerp(1, 0.6, empty)} : s);
  const dark0 = (base.machines[0].dark ?? 0) * (1 - relight);

  // -- the card: it stands on "A join"; glows on "by a key", on "small", on "Episode 0" and on "small table"
  const cardOn = ease(T.join - 0.1, T.join + 0.5, t);
  const cardGlow = Math.max(0.8 * flash(t, T.key - 0.05, 0.15, 0.6, 0.6), flash(t, T.small - 0.05, 0.15, 0.7, 0.6), 0.8 * flash(t, T.episode0 - 0.1, 0.15, 0.6, 0.6),
    flash(t, T.smallT - 0.05, 0.15, 0.8, 0.7));
  if (cardOn > 0.004) sheets.push({key: 'card', at: CARD_AT, ...CARD, show: cardOn, stand: 1, glow: cardGlow});
  // its copies: one to each executor, on "a whole copy to every executor"; they lie on the benches to the end
  const flown = (m: number) => ease(T.whole + 0.1 + 0.25 * m, T.whole + 1.3 + 0.25 * m, t);
  if (flown(0) > 0.001) sheets.push(...broadcast(L, CARD_AT, flown, COPY).map((c) => ({...c, glow: cardGlow})));

  // -- 2025's drawer: it opens on "by a key" with its store column lifted; its files light on "huge table"
  const open = ease(T.together - 0.1, T.key + 0.4, t), pick = ease(T.key - 0.1, T.key + 0.4, t) * (1 - ease(T.unless, T.unless + 0.6, t));
  const hugeLit = span(t, T.huge - 0.1, T.end + 5, 0.35, 0.4);
  const archive: ArchiveDrawerView[] = base.archive.map((d, i) => (i !== Y || open < 0.001 ? d : {...d, pull: L.drawer.pull * open,
    files: {n: YEAR_FILES, show: open, lit: Array.from({length: YEAR_FILES}, () => hugeLit)}, ...(pick > 0.001 ? {picks: [{i: 1, out: pick}]} : {})}));

  // -- "shuffles both tables": an arc from each table into each tray, bytes moving on them; new files stand in the trays
  const arcsOn = ease(T.shuffles - 0.1, T.shuffles + 0.5, t) * (1 - ease(T.unless - 0.1, T.unless + 0.5, t));
  const from = [drawerFront(L.drawer.pull * open), CARD_FOOT];
  if (arcsOn > 0.004) from.forEach((a, s) => [0, 1].forEach((m) => {
    const pts = arc(a, trayMid(m), 0.55 + 0.1 * s), k = 2 * s + m;
    paths.push({key: `join${s}${m}`, pts, f: Math.min(1, ease(T.shuffles - 0.1 + 0.08 * k, T.shuffles + 0.5 + 0.08 * k, t)), tint: AMBER, dash: false, w: 0.016, gain: 1.6, opacity: arcsOn});
    const flow = ease(T.shuffles + 0.4, T.shuffles + 0.8, t) * arcsOn;
    if (flow > 0.004) for (let n = 0; n < 3; n++) {
      const u = (((t - T.shuffles) * 0.5 + n / 3 + 0.21 * k) % 1 + 1) % 1;
      chips.push({key: `joinBytes${k}-${n}`, at: along(pts, u), w: 0.09, d: 0.04, tint: AMBER, show: flow * Math.min(1, u * 8, (1 - u) * 8), lit: 0.6});
    }
  }));
  // the new files: two tasks' a tray, as each table's map tasks write them; they go on "Unless"
  const newGone = ease(T.unless + 0.2, T.unless + 0.9, t);
  if (newGone < 0.999) [0, 1].forEach((m) => [0, 1].forEach((g) => {
    const at = T.tables - 0.05 + 0.1 * (2 * m + g), on = ease(at, at + 0.2, t) * (1 - newGone);
    if (on < 0.004) return;
    for (const kind of KINDS) {
      const f = fileAt(m, g, 2, 1, kind);
      sheets.push({key: `joinfile${kind}${m}${g}`, at: f.at, w: f.w * lerp(1, 0.6, newGone), h: f.h * lerp(1, 0.6, newGone), show: on, stand: SHEET.stand, tint: AMBER,
        glow: TRAY_GLOW + 0.7 * flash(t, at, 0.08, 0.3, 0.5)});
    }
  }));
  const trayLit = flash(t, T.tables - 0.05, 0.1, 0.4, 0.6);
  if (trayLit > 0.004) [0, 1].forEach((m) => paths.push({key: `joinTray${m}`, ...trayEdgePts(m), opacity: trayLit}));

  const spark: SparkState = {
    ...base,
    machines: machines(L, {tray: () => 1, work: () => 0, dark: (m) => (m === 0 ? dark0 : 0)}),
    parts: [], archive, sheets,
    ...(paths.length ? {paths} : {}), ...(chips.length ? {chips} : {}),
  };
  if (!paths.length) delete spark.paths;
  if (!chips.length) delete spark.chips;
  delete spark.fields;

  // -- the words: the rule's lines go; the model's come back to full (executor 0's name too); the question where they stood
  const on = (a: number) => ease(a - 0.1, a + 0.45, t);
  const texts: TextView[] = [
    ...before.texts.filter((x) => !x.key.startsWith('rule')).map((x) => (x.key === 'executorTag0' ? {...x, opacity: lerp(x.opacity, 1, relight)}
      : x.key === `yearText${Y}` && open > 0.001 ? {...x, at: [x.at[0], x.at[1], x.at[2] + L.drawer.pull * open] as V3} : x)),   // 2025's name goes with its drawer
    ...before.texts.filter((x) => x.key.startsWith('rule')).map((x) => ({...x, opacity: x.opacity * (1 - gone)})),
    question(0, on(T.soWhy)),
    question(1, on(T.to)),
  ];
  return sparkModel(spark, texts.filter((x) => x.opacity > 0.004 || x.key === 'notebook'));
}

// ---- the question, in Episode 3's question style (the serif), where the rule stood, in two lines
const QUESTION = [{text: 'So why is joining a small table', y: 470}, {text: 'to a huge table still slow?', y: 542}];
const question = (k: number, opacity: number): TextView =>
  ({key: `question${k}`, at: [0, 0, 0], screen: [112, QUESTION[k].y], style: 'serif', align: 'left', text: QUESTION[k].text, opacity});
