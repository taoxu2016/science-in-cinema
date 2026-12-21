import {boomCamera, cueTime, ease, lerp, type CamPose, type Word} from '../../story/kit';
import {type ModelState, type TextView, type V3} from '../../story/model';
import {AMBER, STEEL, VIOLET, drawerAt, paneAt, type ChipView, type PaneLine, type PathView, type SheetView, type SparkState} from '../../story/spark/model';
import {along, arc} from '../spark02/stages';
import {NEUTRAL_TINT} from '../spark04/stage';
import {CARD, CARD_AT, COPY, PANE_CARD, flash, gaugeLines} from './parts';
import {EP4_END, L, sparkModel, viewAt} from './stage';
import {WIDE_VIEW, twiceState} from './twice';
import type {Spark05Times} from './times';

// Scene 2, Guesses: the two wrong guesses. It starts on Twice's last picture (the whole table, WIDE_VIEW: the stacks in the
// trays, the five totals on the pane, the card).
//   "It is natural to blame the copy:"                              the stacks and the totals go; the copies are back on the
//                                                                   benches, as the first time left them; on "blame the copy"
//                                                                   they flash
//   "the directory, sent whole to every executor."                  the wrong picture: dashed amber arcs from the card to both
//                                                                   benches, each carrying a large dashed sheet (only supposed)
//   "But the copy is small."                                        they wipe away
//   "Two thousand rows reached each executor as one compressed piece of about thirty-three kilobytes."   a small amber piece
//                                                                   comes down from the pane to each bench and lies there as its
//                                                                   copy: "2,000 rows", then "about 33 KB"
//   "It is just as natural to think that Spark looks at a table before it chooses how to join it."   on "looks at a table" a
//                                                                   dashed steel thread from the pane to the card, which glows
//   "It doesn't."                                                   it wipes
//   "It plans the join before anything runs, from what it can know about each table."   the pane brightens on "plans the
//                                                                   join"; the copies go on "before anything runs" (nothing has
//                                                                   run yet); on "what it can know about each table" faint steel
//                                                                   threads from the pane to the card and to the drawer, and the
//                                                                   gauge's empty frame at the pane's lower left
// The camera holds the whole table (Twice's WIDE_VIEW). The plan says Cost's view; held here, the table stays in the frame's
// middle while no notebook stands beside it, and Known moves to Cost's view as the notebook comes.

export type GuessesTimes = Record<'start' | 'blame' | 'copy' | 'directory' | 'sent' | 'whole' | 'every' | 'but' | 'small' | 'two' | 'rows' | 'reached' | 'piece' | 'about'
  | 'kilobytes' | 'natural2' | 'looks' | 'chooses' | 'doesnt' | 'plans' | 'join' | 'before' | 'runs' | 'what' | 'know' | 'eachTable' | 'end', number>;
export function guessesTimes(words: Word[], start: number, end: number): GuessesTimes {
  const c = (phrase: string, which = 0) => cueTime(words, phrase, start, which);
  return {start, blame: c('to blame the copy', 1), copy: c('blame the copy', 2), directory: c('the directory sent whole', 1), sent: c('directory sent whole', 1),
    whole: c('sent whole to every', 1), every: c('to every executor', 1), but: c('But the copy is small'), small: c('the copy is small', 3), two: c('Two thousand rows reached'),
    rows: c('thousand rows reached', 1), reached: c('rows reached each executor', 1), piece: c('one compressed piece', 2), about: c('about thirty-three kilobytes'),
    kilobytes: c('thirty-three kilobytes', 1), natural2: c('It is just as natural'), looks: c('Spark looks at a table', 1), chooses: c('before it chooses how', 2),
    doesnt: c("It doesn't"), plans: c('It plans the join', 1), join: c('plans the join before', 2), before: c('join before anything runs', 1), runs: c('before anything runs', 2),
    what: c('from what it can know'), know: c('it can know about', 2), eachTable: c('about each table', 1), end};
}

export function guessesCamera(t: number, S: Spark05Times): CamPose {
  const T = S.guesses, v = (time: number, view: typeof WIDE_VIEW) => viewAt(T.start, time, view);
  return boomCamera([v(T.start, WIDE_VIEW), v(T.end, WIDE_VIEW)], t);
}

/** A sheet's outline, dashed, w by h, its middle at `c`, standing as much as `stand` (1: upright, 0: lying), as the kit stands a sheet. */
function sheetOutline(key: string, c: V3, w: number, h: number, stand: number, o: Partial<PathView>): PathView {
  const th = (Math.PI / 2) * (1 - stand), up: V3 = [0, Math.cos(th), -Math.sin(th)];
  const p = (x: number, y: number): V3 => [c[0] + x, c[1] + up[1] * y, c[2] + up[2] * y];
  return {key, pts: [p(-w / 2, -h / 2), p(w / 2, -h / 2), p(w / 2, h / 2), p(-w / 2, h / 2), p(-w / 2, -h / 2)], f: 1, tint: VIOLET, dash: true, w: 0.012, gain: 1.6, ...o};
}

// ---- Twice's last picture, computed once for a table of times
let memo: {S: Spark05Times; state: ModelState} | null = null;
export const twiceEnd = (S: Spark05Times) => (memo && memo.S === S ? memo.state : (memo = {S, state: twiceState(S.twice.end, S)}).state);

const CARD_TOP: V3 = [CARD_AT[0], CARD_AT[1] + CARD.h / 2 + 0.04, CARD_AT[2]];
/** Where each copy lies on its bench (Episode 4's broadcast left them there). */
const COPY_AT = (m: number): V3 => (EP4_END.spark![0].sheets ?? []).find((s) => s.key === `copy${m}`)!.at;
/** The large sheet of the wrong picture: the directory as a heavy thing, carried whole. */
const BIG = {w: 0.92, h: 0.62};

export function guessesState(t: number, S: Spark05Times): ModelState {
  const T = S.guesses, before = twiceEnd(S), base = before.spark![0];
  const paths: PathView[] = [], chips: ChipView[] = [], sheets: SheetView[] = [], paneLines: PaneLine[] = [];

  // -- the stacks and the totals go
  const gone = ease(T.start + 0.1, T.start + 0.8, t);
  for (const s of base.sheets ?? []) {
    if (s.key === 'card') continue;
    if (gone < 0.999) sheets.push(gone > 0 ? {...s, show: s.show * (1 - gone), w: s.w * lerp(1, 0.6, gone), h: s.h * lerp(1, 0.6, gone)} : s);
  }
  for (const l of base.pane?.lines ?? []) if (gone < 0.999) paneLines.push(gone > 0 ? {...l, opacity: (l.opacity ?? 1) * (1 - gone)} : l);

  // -- the card: it glows on "looks at a table"
  const cardGlow = flash(t, T.chooses - 0.1, 0.15, 0.9, 0.6);
  const card = (base.sheets ?? []).find((s) => s.key === 'card')!;
  sheets.unshift(cardGlow > 0.0005 ? {...card, glow: cardGlow} : card);

  // -- the copies, back on the benches as the first time left them; they flash on "blame the copy" and glow as the small piece
  // lands on each; they go on "before anything runs"
  const back = ease(T.start + 0.2, T.start + 0.8, t) * (1 - ease(T.before - 0.05, T.before + 0.5, t));
  const landAt = (m: number) => T.reached + 0.1 + 0.2 * m + 0.95;
  if (back > 0.004) for (let m = 0; m < L.machines; m++) {
    const glow = Math.max(flash(t, T.blame - 0.05, 0.15, 0.6, 0.6), 0.8 * flash(t, landAt(m) - 0.05, 0.12, 0.5, 0.6));
    sheets.push({key: `copy${m}`, at: COPY_AT(m), ...COPY, show: back, stand: 0, ...(glow > 0.0005 ? {glow} : {})});
  }

  // -- the wrong picture: dashed amber arcs from the card to both benches, each carrying a large dashed sheet
  const wrong = ease(T.sent - 0.1, T.sent + 0.4, t) * (1 - ease(T.but - 0.05, T.but + 0.6, t));
  if (wrong > 0.004) for (let m = 0; m < L.machines; m++) {
    const to = COPY_AT(m), pts = arc(CARD_TOP, [to[0], to[1] + 0.03, to[2]], 0.75 + 0.15 * m);
    paths.push({key: `heavyArc${m}`, pts, f: ease(T.sent - 0.1 + 0.15 * m, T.whole + 0.5 + 0.15 * m, t), tint: AMBER, dash: true, w: 0.014, gain: 1.5, opacity: wrong});
    const u = ease(T.whole - 0.05 + 0.15 * m, T.every + 0.55 + 0.15 * m, t), e = u * u * (3 - 2 * u);
    if (u > 0.004) paths.push(sheetOutline(`heavySheet${m}`, along(pts, u), lerp(CARD.w, BIG.w, Math.min(1, u * 1.5)), lerp(CARD.h, BIG.h, Math.min(1, u * 1.5)),
      1 - e, {opacity: wrong * Math.min(1, u * 6)}));
  }

  // -- the copy is small: one small amber piece comes down from the pane to each bench and lies there as its copy
  for (let m = 0; m < L.machines; m++) {
    const go = T.reached + 0.1 + 0.2 * m, u = ease(go, go + 0.95, t);
    if (u < 0.001 || u > 0.999) continue;
    const to = COPY_AT(m), pts = arc([PANE_CARD[0], PANE_CARD[1] - 0.1, PANE_CARD[2]], [to[0], to[1] + 0.02, to[2]], 0.35);
    chips.push({key: `piece${m}`, at: along(pts, u), w: 0.1, d: 0.06, tint: AMBER, show: Math.min(1, u * 8, (1 - u) * 6), lit: 0.8});
  }

  // -- "looks at a table before it chooses": a dashed steel thread from the pane to the card; it wipes on "It doesn't"
  const paneFoot = (u: number): V3 => paneAt(L, u, 0.1, 0.03);
  const look = ease(T.looks - 0.1, T.chooses, t), wiped = ease(T.doesnt - 0.05, T.doesnt + 0.45, t);
  if (look > 0.004 && wiped < 0.999) paths.push({key: 'looksAt', pts: arc(paneFoot(CARD_AT[0]), CARD_TOP, 0.12), f: look * (1 - wiped), tint: STEEL, dash: true, w: 0.012,
    gain: 1.5});

  // -- "plans the join": the pane brightens; "what it can know about each table": faint steel threads to the two tables, and the
  // gauge's empty frame
  const paneLit = 0.35 * flash(t, T.plans - 0.05, 0.2, 0.8, 0.8);
  const know = ease(T.what - 0.05, T.eachTable + 0.3, t) * (1 - ease(T.end - 1.1, T.end - 0.3, t));
  if (know > 0.004) {
    const d = drawerAt(L, L.drawers - 1);
    paths.push({key: 'knowCard', pts: arc(paneFoot(CARD_AT[0] + 0.25), [CARD_TOP[0] + 0.1, CARD_TOP[1], CARD_TOP[2]], 0.1), f: know, tint: STEEL, dash: false, w: 0.008, gain: 0.8});
    paths.push({key: 'knowDrawer', pts: arc(paneFoot(d[0] - 0.35), [d[0], 0.42, d[2] + 0.4], 0.1), f: ease(T.what + 0.15, T.eachTable + 0.5, t) * (1 - ease(T.end - 1.1, T.end - 0.3, t)),
      tint: STEEL, dash: false, w: 0.008, gain: 0.8});
  }
  paneLines.push(...gaugeLines({level: ease(T.eachTable - 0.2, T.eachTable + 0.6, t)}));

  // -- the words: "2,000 rows", then "about 33 KB", by the copies
  const copyWord = (key: string, text: string, dy: number, op: number): TextView =>
    ({key, at: [0, 0.78, COPY_AT(0)[2]], style: 'count', align: 'center', text, tint: NEUTRAL_TINT, dy, opacity: op});
  const words = 1 - ease(T.natural2 - 0.2, T.natural2 + 0.3, t);
  const texts: TextView[] = [
    ...before.texts.filter((x) => !['receiptsWord', 'storesWord', 'regionsWord', 'writtenWord'].includes(x.key)),
    copyWord('rowsWord', '2,000 rows', -18, ease(T.rows - 0.05, T.rows + 0.3, t) * words),
    copyWord('kbWord', 'about 33 KB', 16, ease(T.kilobytes - 0.15, T.kilobytes + 0.25, t) * words),
  ];

  const spark: SparkState = {
    ...base,
    parts: [], sheets,
    pane: {...base.pane!, lines: paneLines, ...(paneLit > 0.0005 ? {lit: base.pane!.lit! + paneLit} : {})},
    ...(paths.length ? {paths} : {}), ...(chips.length ? {chips} : {}),
  };
  if (!paths.length) delete spark.paths;
  if (!chips.length) delete spark.chips;
  return sparkModel(spark, texts.filter((x) => x.opacity > 0.004 || x.key === 'notebook'));
}

