import {boomCamera, cueTime, ease, lerp, mixHex, type CamPose, type Word} from '../../story/kit';
import {MONEY, type ModelState, type TextView} from '../../story/model';
import {MAGENTA, PAPER, PART, VIOLET, broadcast, machines, type PaneLine, type PaneNode, type PartView, type PathView, type SheetView, type SparkState,
  type View} from '../../story/spark/model';
import {task} from '../spark02/stages';
import {trayEdgePts} from '../spark04/dies';
import {COST_TINT, KEPT_TINT, NEUTRAL_TINT} from '../spark04/stage';
import {AQE, BLOCK, BLOCK_W, BOX, CAST, COPY, PANE_CARD, castLines, castNode, caseWord, dbCase, dirFile, drawerEdge, fileTop, flash, gaugeH,
  gaugeLines, outputFiles, span, type TraySlot} from './parts';
import {DB_OUT} from './places';
import {DIR_BYTES, DIR_REAL, DIR_TASK, FILE_ESTIMATE, RECEIPT_BYTES, RECEIPT_TASKS} from './run';
import {COST_VIEW, DB_ESTIMATE, EP4_END, L, sparkModel, viewAt} from './stage';
import {gaugeFrame} from './hint';
import {PROOF_DIM, proofState} from './proof';
import type {Spark05Times} from './times';

// Scene 9, Rule: the rule, in lines where the notebook stood, each in the tint of what it names, each lighting its part of the
// model. It starts on Proof's last picture (the UI open beside the notebook over the dimmed table, which Proof put back: the card
// plain, the file under it, the gauge's 8.7 KB hairline, the trays empty).
//   "So why is joining a small table to a huge table still slow?"   the UI closes and the table comes back to full light as the
//                                                  notebook steps away; then the question returns where it stood at the start
//   "Because Spark plans the join before it runs, from the sizes it can know."   the question goes; the lines begin; the plan's
//                                                  place glows on "plans", the gauge on "the sizes it can know"
//   "A small table it can size goes whole to every executor, and the huge table stays where it is."   the file and its hairline
//                                                  glow; the broadcast line is drawn, the lookup table forms and a copy comes down
//                                                  to each bench; 2025's drawer glows and the trays glow, empty
//   "A small table it can't see as small is shuffled with the huge one."   the copies and the line go; the case rises round the
//                                                  card and the bar runs off the pane; the directory's file and the receipts'
//                                                  stacks sink into the trays (Late's run, as placed)
//   "Adaptive query execution switches when it sees the real size, but by then the huge table's shuffle is under way."   magenta
//                                                  round the pane, and the broadcast line drawn magenta; the bar falls to its
//                                                  hairline on "the real size"; the stacks glow on "under way"
//   "So let Spark see the size, or ask for the broadcast."   the stacks go; the case sinks and the file's hairline glows; the
//                                                  broadcast line glows on "ask for the broadcast"
//   "And a join on a key that keeps every row of the small table can't copy it."   the line goes; the card turns green on "keeps
//                                                  every row"; on "can't copy it" a dashed copy leaves the pane and is wiped
// No figure is said here, so no figure is added (the gauge keeps its "10 MB", and "8.7 KB" while the file's hairline stands).

export type RuleTimes = Record<'start' | 'so' | 'slow' | 'because' | 'plans' | 'fromSizes' | 'know' | 'small1' | 'canSize' | 'whole' | 'toEvery' | 'huge1'
  | 'stays' | 'small2' | 'cantSee' | 'isShuffled' | 'hugeOne' | 'adaptive' | 'switches' | 'whenSees' | 'realSize' | 'hugeShuffle' | 'underWay' | 'so2'
  | 'letSee' | 'seeSize' | 'orAsk' | 'broadcast' | 'and' | 'keeps' | 'everyRow' | 'ofSmall' | 'cantCopy' | 'end', number>;
export function ruleTimes(words: Word[], start: number, end: number): RuleTimes {
  const c = (phrase: string, which = 0) => cueTime(words, phrase, start, which);
  return {start, so: c('So why is joining a small table'), slow: c('table still slow', 2), because: c('Because Spark plans the join'), plans: c('Spark plans the join', 1),
    fromSizes: c('from the sizes it can know'), know: c('it can know', 2), small1: c('A small table it can size goes whole'), canSize: c('it can size goes', 2),
    whole: c('goes whole to every', 1), toEvery: c('to every executor and'), huge1: c('and the huge table stays', 2), stays: c('table stays where it is', 1),
    small2: c("A small table it can't see as small"), cantSee: c("it can't see as small", 1), isShuffled: c('is shuffled with the huge one'),
    hugeOne: c('with the huge one', 2), adaptive: c('Adaptive query execution switches'), switches: c('execution switches when', 1),
    whenSees: c('when it sees the real size'), realSize: c('sees the real size', 2), hugeShuffle: c("the huge table's shuffle is under way"),
    underWay: c('is under way', 1), so2: c('So let Spark see the size'), letSee: c('let Spark see the size'), seeSize: c('see the size or', 2),
    orAsk: c('or ask for the broadcast'), broadcast: c('ask for the broadcast', 3), and: c('And a join on a key that keeps'), keeps: c('that keeps every row', 1),
    everyRow: c('keeps every row of', 1), ofSmall: c("of the small table can't copy it"), cantCopy: c("table can't copy it", 1), end};
}

// ---- the camera holds Cost's view (the lines stand where the notebook stood)
export function ruleCamera(t: number, S: Spark05Times): CamPose {
  const T = S.rule, v = (time: number, view: View) => viewAt(T.start, time, view);
  return boomCamera([v(T.start, COST_VIEW), v(T.end, COST_VIEW)], t);
}

// ---- Proof's last picture, computed once for a table of times
let memo: {S: Spark05Times; state: ModelState} | null = null;
export const proofEnd = (S: Spark05Times) => (memo && memo.S === S ? memo.state : (memo = {S, state: proofState(S.proof.end, S)}).state);

// ---- the rule's lines, where the notebook stood, each in the tint of what it names; sentences set apart by a small gap. They are
// Rule's sentences after the question, word for word (episodes/spark05/script.txt).
const PLAN_TINT = mixHex(VIOLET, '#ffffff', 0.6), COPY_TINT = '#c9f3ff', AQE_TINT = mixHex(MAGENTA, '#ffffff', 0.6);
export const RULE = [
  {text: 'Because Spark plans the join before it runs,', tint: PLAN_TINT, s: 0},
  {text: 'from the sizes it can know.', tint: PLAN_TINT, s: 0},
  {text: 'A small table it can size goes whole', tint: COPY_TINT, s: 1},
  {text: 'to every executor, and the huge table', tint: COPY_TINT, s: 1},
  {text: 'stays where it is.', tint: COPY_TINT, s: 1},
  {text: "A small table it can't see as small", tint: COST_TINT, s: 2},
  {text: 'is shuffled with the huge one.', tint: COST_TINT, s: 2},
  {text: 'Adaptive query execution switches', tint: AQE_TINT, s: 3},
  {text: 'when it sees the real size, but by then', tint: AQE_TINT, s: 3},
  {text: "the huge table's shuffle is under way.", tint: COST_TINT, s: 3},
  {text: 'So let Spark see the size,', tint: NEUTRAL_TINT, s: 4},
  {text: 'or ask for the broadcast.', tint: PLAN_TINT, s: 4},
  {text: 'And a join on a key that keeps every row', tint: KEPT_TINT, s: 5},
  {text: "of the small table can't copy it.", tint: KEPT_TINT, s: 5},
];
const LINE_Y0 = 228, LINE_H = 46, GAP = 16;
export const ruleLine = (k: number, opacity: number, lit = 0): TextView =>
  ({key: `rule${k}`, at: [0, 0, 0], screen: [112, LINE_Y0 + LINE_H * k + GAP * RULE[k].s], style: 'line', align: 'left', text: RULE[k].text,
    tint: lit > 0.02 ? `rgba(255,255,255,${(0.75 + 0.25 * lit).toFixed(3)})` : RULE[k].tint, opacity});
/** When each line comes: as its first words are said. */
const lineAt = (T: RuleTimes) => [T.because, T.fromSizes, T.small1, T.toEvery, T.stays, T.small2, T.isShuffled, T.adaptive, T.whenSees, T.hugeShuffle,
  T.so2, T.orAsk, T.and, T.ofSmall];

// ---- Late's files, as that run placed them: the directory's (one sheet) first in executor 0's tray, the receipts' stacks
const FILES: {id: string; s: TraySlot; bytes: number; m: number}[] = [{id: 'dir', s: DB_OUT.dir, bytes: DIR_BYTES, m: DIR_TASK.m},
  ...RECEIPT_TASKS.map((r, p) => ({id: `r${p}`, s: DB_OUT[`r${p}`], bytes: RECEIPT_BYTES[p], m: r.m}))];
const THIN = DIR_TASK.task.shuffleWrite / RECEIPT_TASKS[0].task.records;
const MAG = (x: number) => mixHex(VIOLET, AQE, x);
/** A gauge bar's height between two sizes, along a log scale (exact at both ends). */
const between2 = (a: number, b: number, f: number) => (f < 1e-9 ? gaugeH(a) : f > 1 - 1e-9 ? gaugeH(b) : Math.exp(lerp(Math.log(gaugeH(a)), Math.log(gaugeH(b)), f)));
/** A copy that is only supposed (Kept's): a dashed violet outline of a copy, standing as a sheet stands. */
function dashedCopy(key: string, at: [number, number, number], stand: number, f: number, opacity: number): PathView {
  const a = (Math.PI / 2) * (1 - stand), hw = COPY.w / 2, hh = COPY.h / 2, c = Math.cos(a), s = Math.sin(a);
  const p = (x: number, y: number): [number, number, number] => [at[0] + x, at[1] + y * c, at[2] - y * s];
  return {key, pts: [p(-hw, -hh), p(hw, -hh), p(hw, hh), p(-hw, hh), p(-hw, -hh)], f, tint: VIOLET, dash: true, w: 0.009, gain: 1.7, opacity};
}

export function ruleState(t: number, S: Spark05Times): ModelState {
  const T = S.rule, before = proofEnd(S), base = before.spark![0];
  const parts: PartView[] = [], paths: PathView[] = [], sheets: SheetView[] = [];
  const paneLines: PaneLine[] = [], paneNodes: PaneNode[] = [];
  const trayLit = [0, 0];

  // -- the question: the UI closes and the table comes back to full light as the notebook steps away; the question returns only once
  // the notebook has gone, so that its words never stand over the cells'
  const close = ease(T.so + 0.2, T.so + 0.8, t), away = ease(T.so + 0.2, T.so + 0.7, t), lift = 1 - PROOF_DIM * (1 - close);

  // -- s0: the plan's place on "plans", the gauge on "the sizes it can know"
  const place = span(t, T.plans - 0.1, T.small1 - 0.3, 0.35, 0.5);
  if (place > 0.004) {
    const u0 = CAST.u0 - 0.14, u1 = BLOCK.receipts + BLOCK_W + 0.07, v0 = BOX.v0 - 0.05, v1 = CAST.v + 0.14;
    paneLines.push({key: 'planPlace', pts: [[u0, v0], [u1, v0], [u1, v1], [u0, v1], [u0, v0]], f: place, tint: VIOLET, dash: true, w: 0.012, gain: 1.6});
  }
  const sizes = span(t, T.fromSizes + 0.2, T.small1 - 0.2, 0.3, 0.5);
  if (sizes > 0.004) paneLines.push(gaugeFrame(sizes));

  // -- the gauge: the file's 8.7 KB; the database's 8 EiB (s2); the real 78 KB (s3); the file's again (s4)
  const up = ease(T.cantSee - 0.1, T.cantSee + 0.6, t), down = ease(T.realSize - 0.1, T.realSize + 0.7, t), back = ease(T.letSee, T.seeSize, t);
  const h = back > 0.999 ? gaugeH(FILE_ESTIMATE) : down > 0 ? between2(DB_ESTIMATE, DIR_REAL, down) : up > 0 ? between2(FILE_ESTIMATE, DB_ESTIMATE, up) : gaugeH(FILE_ESTIMATE);
  const hairLit = Math.max(flash(t, T.canSize - 0.1, 0.15, 0.6, 0.6), flash(t, T.seeSize - 0.1, 0.15, 0.7, 0.6));
  paneLines.push(...gaugeLines({level: 1, h, bar: 1, barLit: 0.6 + 0.9 * hairLit}));

  // -- the broadcast line: drawn on "goes whole" (s1); gone with the copies (s2); drawn magenta on "switches" and settling (s3); lit on
  // "ask for the broadcast" (s4); gone on "And a join on a key" (s5)
  const first = ease(T.whole - 0.15, T.whole + 0.6, t) * (1 - ease(T.small2 - 0.2, T.small2 + 0.4, t));
  const second = ease(T.switches - 0.1, T.switches + 1.0, t), settle = ease(T.switches + 0.8, T.switches + 2.0, t), gone = ease(T.and - 0.1, T.and + 0.5, t);
  const askLit = 0.9 * flash(t, T.broadcast - 0.1, 0.15, 0.7, 0.6);
  if (first > 0.004 && second < 0.004) {
    paneLines.push(...castLines(ease(T.whole - 0.15, T.whole + 0.6, t)).map((x) => (first < 0.999 && t > T.small2 - 0.2 ? {...x, opacity: first} : x)));
    paneNodes.push(...castNode(first));
  } else if (second > 0.004 && gone < 0.999) {
    paneLines.push(...castLines(second, {...(settle < 0.999 ? {tint: MAG(1 - settle)} : {}), ...(askLit > 0.004 ? {gain: 1.7 + askLit} : {})})
      .map((x) => (gone > 0.0005 ? {...x, opacity: 1 - gone} : x)));
    paneNodes.push(...castNode(ease(T.switches - 0.2, T.switches + 0.3, t) * (1 - gone)));
  }
  // adaptive query execution: a magenta light round the pane's frame on "switches"
  const frame = ease(T.adaptive - 0.05, T.switches + 0.3, t), frameOff = ease(T.realSize, T.realSize + 0.8, t);
  if (frame > 0.004 && frameOff < 0.999) {
    const hw = L.pane.w / 2 - 0.05, top = L.pane.h - 0.05;
    paneLines.push({key: 'aqeFrame', pts: [[-hw, 0.05], [hw, 0.05], [hw, top], [-hw, top], [-hw, 0.05]], f: frame, tint: AQE, dash: false, w: 0.02, gain: 1.8,
      opacity: 1 - frameOff});
  }

  // -- s1: the file glows; the lookup table and a copy coming down to each bench; the drawer and the trays glow, empty
  const fileGlow = Math.max(flash(t, T.canSize - 0.1, 0.15, 0.6, 0.6), 0.9 * flash(t, T.seeSize - 0.1, 0.15, 0.7, 0.6));
  const copiesGone = ease(T.small2 - 0.2, T.small2 + 0.4, t);
  for (const s of base.sheets ?? []) {
    if (s.key === 'card') {
      const green = ease(T.keeps - 0.1, T.everyRow + 0.3, t), glow = 0.8 * flash(t, T.everyRow - 0.05, 0.15, 0.6, 0.6);
      sheets.push({...s, ...(green > 0.0005 ? {tint: mixHex(PAPER, MONEY, green)} : {}), ...(glow > 0.0005 ? {glow} : {})});
    } else if (s.key === 'dirFile') sheets.push(fileGlow > 0.0005 ? dirFile(1, fileGlow)[0] : s);
    else sheets.push(s);
  }
  const cardOn = ease(T.whole - 0.1, T.whole + 0.3, t) * (1 - copiesGone);
  if (cardOn > 0.004) sheets.push({key: 'rulePaneCard', at: PANE_CARD, ...COPY, show: cardOn, stand: 1});
  const flown = (m: number) => ease(T.whole + 0.2 + 0.15 * m, T.whole + 1.1 + 0.15 * m, t);
  if (flown(0) > 0.001 && copiesGone < 0.999) sheets.push(...broadcast(L, PANE_CARD, flown, COPY).map((c) => ({...c, key: `rule${c.key}`, show: c.show * (1 - copiesGone)})));
  const stays = flash(t, T.huge1 - 0.05, 0.15, 1.0, 0.6);
  if (stays > 0.004) paths.push(drawerEdge(stays));
  const empty = flash(t, T.stays - 0.05, 0.15, 0.7, 0.6);
  trayLit[0] = Math.max(trayLit[0], empty); trayLit[1] = Math.max(trayLit[1], empty);

  // -- s2: the case rises round the card; the directory's file and the receipts' stacks sink into the trays; s4: the case sinks
  const caseOn = ease(T.cantSee - 0.15, T.cantSee + 0.45, t) * (1 - ease(T.letSee + 0.1, T.letSee + 0.9, t));
  const stacksGone = ease(T.so2 - 0.05, T.so2 + 0.55, t), underWay = 0.9 * flash(t, T.underWay - 0.1, 0.15, 0.8, 0.6);
  FILES.forEach((x, k) => {
    const at = T.isShuffled - 0.1 + 0.12 * k, come = ease(at, at + 0.2, t), go = ease(at + 0.15, at + 0.7, t), land = at + 0.7, to = fileTop(x.s, x.bytes);
    if (come > 0.004 && go < 0.999) parts.push(task(`ruleSink${x.id}`, [to[0], lerp(to[1] + 0.55, to[1] - 0.04, go), to[2]],
      {...PART.moving, fill: x.id === 'dir' ? THIN : 1, glow: 0.3}, lerp(1, 0.4, go) * come));
    const grow = ease(land - 0.2, land + (x.id === 'dir' ? 0.35 : 0.65), t);
    if (grow > 0.004 && stacksGone < 0.999) sheets.push(...outputFiles(`ruleOut${x.id}`, x.s, x.bytes, {grow, show: 1 - stacksGone,
      glow: 0.2 + 0.8 * flash(t, land, 0.1, 0.4, 0.6) + underWay}));
    trayLit[x.m] = Math.max(trayLit[x.m], flash(t, land - 0.1, 0.1, 0.35, 0.6));
  });

  // -- s5: on "can't copy it" a dashed copy leaves the pane for the benches and is wiped before it lands
  {
    const at = T.cantCopy, onPane = span(t, at - 0.25, at + 0.55, 0.2, 0.3);
    if (onPane > 0.004) paths.push(dashedCopy('refusedCard', PANE_CARD, 1, 1, onPane));
    const fly = (m: number) => ease(at + 0.05 + 0.12 * m, at + 0.95 + 0.12 * m, t);
    broadcast(L, PANE_CARD, fly, COPY).forEach((c, m) => {
      const u = fly(m), wipe = ease(0.5, 0.72, u);
      if (u < 0.001 || wipe > 0.999) return;
      paths.push(dashedCopy(`refused${m}`, c.at as [number, number, number], c.stand ?? 1, 1 - wipe, 1));
    });
  }
  trayLit.forEach((x, m) => { if (x > 0.004) paths.push({key: `trayEdge${m}`, ...trayEdgePts(m), opacity: x}); });

  // -- the words
  const on = lineAt(T).map((a) => ease(a - 0.1, a + 0.45, t));
  const lit = (k: number) => {
    const s = RULE[k].s;
    return s === 0 ? flash(t, T.know - 0.1, 0.15, 0.6, 0.6) : s === 1 ? flash(t, T.stays - 0.1, 0.15, 0.7, 0.6) : s === 2 ? flash(t, T.hugeOne - 0.1, 0.15, 0.7, 0.6)
      : s === 3 ? flash(t, T.underWay - 0.1, 0.15, 0.7, 0.6) : s === 4 ? flash(t, T.broadcast - 0.1, 0.15, 0.7, 0.6) : flash(t, T.cantCopy - 0.1, 0.15, 0.8, 0.6);
  };
  const nb = before.texts.find((x) => x.key === 'notebook')!;
  const ui = before.texts.find((x) => x.key === 'ui');
  const question = (1 - ease(T.because - 0.1, T.because + 0.35, t)) * ease(T.so + 0.8, T.so + 1.3, t);
  const fileWord = 1 - ease(T.cantSee - 0.1, T.cantSee + 0.3, t) + ease(T.seeSize - 0.2, T.seeSize + 0.2, t);
  const texts: TextView[] = [
    {...nb, opacity: 1 - away},
    // the model's words come back with it (Proof left them at its dim)
    ...before.texts.filter((x) => !['notebook', 'ui', 'estimateFile'].includes(x.key)).map((x) => ({...x, opacity: (x.opacity / (1 - PROOF_DIM)) * lift})),
    ...before.texts.filter((x) => x.key === 'estimateFile').map((x) => ({...x, opacity: (x.opacity / (1 - PROOF_DIM)) * lift * Math.min(1, fileWord)})),
    ...(caseOn > 0.004 ? [caseWord(caseOn)] : []),
    ...EP4_END.texts.filter((x) => x.key.startsWith('question')).map((x) => ({...x, opacity: x.opacity * question})),
    ...RULE.map((_, k) => ruleLine(k, on[k] * away, lit(k))),
    ...(ui ? [{...ui, opacity: ui.opacity * (1 - close)}] : []),
  ];

  const spark: SparkState = {
    ...base,
    machines: machines(L, {tray: () => 1, work: () => 0}),
    parts, sheets,
    ...(caseOn > 0.004 ? {workers: dbCase(caseOn)} : {}),
    pane: {...base.pane!, lines: paneLines, nodes: paneNodes, show: lift},
    ...(close < 0.999 ? {dim: PROOF_DIM * (1 - close)} : {}),
    ...(paths.length ? {paths} : {}),
  };
  if (close >= 0.999) delete spark.dim;
  if (!paths.length) delete spark.paths;
  if (!(caseOn > 0.004)) delete spark.workers;
  return sparkModel(spark, texts.filter((x) => x.opacity > 0.004 || x.key === 'notebook'));
}

// The pictures are the earlier scenes' own, at their places and sizes: the gauge and its sizes (Known, Unknown, Late), the
// broadcast and its copies (Known), Late's files as that run placed them, and Kept's refused copy.
