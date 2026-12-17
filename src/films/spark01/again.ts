import {boomCamera, cueTime, ease, lerp, type CamKey, type CamPose, type Word} from '../../story/kit';
import type {ModelState, NotebookCell, TextView, V3} from '../../story/model';
import {PART, archive, between, drawerAt, machines, paneAt, partition, planPane, slotAt, yearLabels,
  type PaneLine, type PaneNode, type SparkState, type View} from '../../story/spark/model';
import {AGAIN_STEPS, CODE5, COLUMNS, L, PLAN_U, PLAN_V, REACH, ROWS_2025, SOURCE_V, TIMES, TIMES5, Y2025, YEAR0, fileAt, newFiles,
  notebookText, planOnPane, secs, sparkModel} from './stage';
import {DRAWER_VIEW, WIDE_VIEW} from './cells';
import {actionCamera} from './action';
import type {Spark01Times} from './times';

// Scene 4, Again: a debugging count(), a second plan, a second trip. It starts on Action's last picture and ends on the
// picture Proof starts from (stage.ts: againEndSpark, againEndCells).
//   "Now add one more cell, ... count the rows, before the write."    a cell opens above the write; clean.count() is typed
//   "It is natural to think the count does the work, and the write reuses it. It does not."   the count's cell, then the write's
//   "Spark keeps the plan, not the results."                          the plan on the pane lights; nothing is kept on the table
//   "Each action gets its own plan,"                                  the notebook runs from the top: the three transformations in
//                                                                     a blink (their steps flash), then the count, whose plan
//                                                                     appears beside the write's: read (reaching 2025 alone),
//                                                                     withColumn, count
//   "cut down to what that action needs."                             withColumn drops out of it; the count comes down to the read
//   "The count needs to know how many rows, and nothing else."        the count's plan lights
//   "Parquet stores each column on its own,"                          close on 2025's drawer as it opens: its columns light in turn
//   "so the count's plan opens the same drawer, lifts no column at all, and counts."   no column lifts, every column goes dark;
//                                                                     the count: 400,000 rows
//   "It never reads a note."                                          (the note stays down, dark)
//   "Then the write. A new plan, from the top:"                       back to the whole model; the write runs; a light down its plan
//   "the same drawer, all four columns, every note."                  its reach lights; the four columns lift; the cores read,
//                                                                     and four files are written again
//   "Two actions, two trips back to the files."                       the two action cells; the two reaches, one after the other
//   "Each read only what it needed. But neither could use what the other had read."   the two reads; then everything settles

export type AgainTimes = Record<'start' | 'now' | 'one' | 'countRows' | 'before' | 'natural' | 'countWork' | 'reuses' | 'doesNot' | 'keeps'
  | 'eachAction' | 'ownPlan' | 'cut' | 'countNeeds' | 'parquet' | 'onItsOwn' | 'opens' | 'noColumn' | 'counts' | 'never' | 'thenWrite' | 'newPlan'
  | 'sameDrawer' | 'allFour' | 'everyNote' | 'twoActions' | 'twoTrips' | 'eachRead' | 'neither' | 'end', number>;
export function againTimes(words: Word[], start: number, end: number): AgainTimes {
  const c = (phrase: string, which = 0) => cueTime(words, phrase, start, which);
  return {
    start, now: c('Now add one more cell'), one: c('Now add one more cell', 2), countRows: c('count the rows before'), before: c('before the write'),
    natural: c('It is natural to think'), countWork: c('the count does the work', 1), reuses: c('and the write reuses it'), doesNot: c('It does not'),
    keeps: c('Spark keeps the plan'), eachAction: c('Each action gets its own plan'), ownPlan: c('Each action gets its own plan', 4),
    cut: c('cut down to what'), countNeeds: c('The count needs to know'), parquet: c('Parquet stores each column'), onItsOwn: c('each column on its own'),
    opens: c("the count's plan opens the same drawer", 3), noColumn: c('lifts no column at all'), counts: c('and counts', 1), never: c('It never reads a note'),
    thenWrite: c('Then the write'), newPlan: c('A new plan from the top'), sameDrawer: c('the same drawer all four'), allFour: c('all four columns every'),
    everyNote: c('every note Two'), twoActions: c('Two actions two trips'), twoTrips: c('two trips back to the files'), eachRead: c('Each read only what'),
    neither: c('But neither could use'), end,
  };
}

// ---- when things happen
const span = (t: number, a: number, b: number, len = 0.35) => ease(a, a + len, t) * (1 - ease(b, b + len, t));
const flash = (t: number, a: number, up = 0.08, hold = 0.14, down = 0.35) => ease(a, a + up, t) * (1 - ease(a + up + hold, a + up + hold + down, t));
/** "Each action gets its own plan": the notebook runs from the top. Its outputs clear; the three transformations run in a
 *  blink each; then the count, which runs until "and counts"; the write waits until "Then the write". */
const RUN = (T: AgainTimes) => T.eachAction - 0.1;
const rerun = (T: AgainTimes, k: number) => RUN(T) + 0.2 + 0.22 * k;
const countGo = (T: AgainTimes) => rerun(T, 2) + 0.3;
const countDone = (T: AgainTimes) => T.counts + 0.15;
const writeGo = (T: AgainTimes) => T.thenWrite + 0.05;
const writeDone = (T: AgainTimes) => T.twoActions + 0.75;
/** The write's work, after "every note": the cores read, the pieces cross in amber, the four files are written again. */
const work = (T: AgainTimes) => T.everyNote + 0.45;
/** 2025's drawer: open for the count's trip and the write's, shut after. */
const opened = (T: AgainTimes, t: number) => ease(T.parquet - 0.1, T.parquet + 0.9, t) * (1 - ease(writeDone(T) + 0.1, writeDone(T) + 1.1, t));

// ---- the camera: the whole model; close on 2025's drawer for the count's trip (Cells' view down into it); back for the write
const view = (T: AgainTimes, t: number, v: View): CamKey => ({t, ...v, az: v.az - 0.22 * (t - T.start)});
export function againCamera(t: number, S: Spark01Times): CamPose {
  const T = S.again;
  return boomCamera([
    {t: T.start, ...actionCamera(S.action.end, S).key},
    view(T, T.parquet - 0.8, WIDE_VIEW), view(T, T.parquet + 0.9, DRAWER_VIEW), view(T, T.thenWrite - 0.6, DRAWER_VIEW),
    view(T, T.thenWrite + 1.1, WIDE_VIEW), view(T, T.end, WIDE_VIEW),
  ], t);
}

// ---- the two plans
function againPlans(t: number, T: AgainTimes): {lines: PaneLine[]; nodes: PaneNode[]; labels: TextView[]} {
  // the write's plan (Action's), lit as it is talked about and while it runs again
  const keeps = span(t, T.keeps + 0.4, T.eachAction - 0.4, 0.4);
  const again = (k: number) => 0.8 * flash(t, rerun(T, k) + 0.04, 0.06, 0.1, 0.4);       // its steps written again, in a blink
  const topDown = (k: number) => span(t, T.newPlan + 0.1 + 0.35 * (2 - k), T.sameDrawer - 0.2, 0.25);
  const wLit = (k: number) => Math.max(keeps, topDown(k), k === 0 ? Math.max(again(0), again(1)) : k === 1 ? again(2) : 0,
    span(t, work(T) - 0.1, writeDone(T) - 0.15, 0.3), k === 0 ? span(t, T.eachRead - 0.1, T.neither + 0.4) : 0, k === 2 ? span(t, T.twoActions - 0.1, T.eachRead - 0.4) : 0);
  const wTie = Math.max(keeps, span(t, T.sameDrawer - 0.1, T.allFour - 0.2), flash(t, T.twoTrips + 0.45, 0.15, 0.35, 0.5), span(t, work(T) - 0.1, writeDone(T) - 0.15, 0.3));
  const write = planOnPane('write', 1);
  const wNodes = write.nodes.map((n, k) => ({...n, lit: wLit(k)}));
  const wLines = write.lines.map((l) => ({...l, gain: 1.7 + 0.9 * (l.key === 'writeFoot' || l.key === 'writeReach' ? wTie : Math.max(keeps, topDown(1), topDown(2)))}));
  // the count's plan: it appears with the count (read, reaching 2025's drawer alone; withColumn; count), then is cut down
  const u = PLAN_U.count, appear = (k: number) => ease(countGo(T) + 0.05 + 0.15 * k, countGo(T) + 0.4 + 0.15 * k, t);
  const tie = ease(countGo(T) + 0.05, countGo(T) + 0.6, t), reach = ease(countGo(T) + 0.45, countGo(T) + 0.8, t);
  const cutW = 1 - ease(T.cut + 0.05, T.cut + 0.55, t), down = ease(T.cut + 0.5, T.cut + 1.35, t);
  const vC = lerp(PLAN_V[2], PLAN_V[1], down);
  const needs = span(t, T.countNeeds - 0.1, T.parquet - 0.3);
  const cLit = (k: number) => Math.max(needs, span(t, T.twoActions - 0.1, T.eachRead - 0.4) * (k === 1 ? 1 : 0), k === 0 ? span(t, T.eachRead - 0.1, T.neither + 0.4) : 0);
  const cTie = Math.max(needs, flash(t, T.twoTrips + 0.05, 0.15, 0.35, 0.5));
  const dot: [number, number] = [u, PLAN_V[0] - 0.08], foot: [number, number] = [REACH[0], SOURCE_V];
  const lines: PaneLine[] = [
    ...wLines,
    ...(tie > 0.004 ? [{key: 'countFoot', pts: [[lerp(dot[0], foot[0], tie), lerp(dot[1], foot[1], tie)], dot] as [number, number][], f: 1, gain: 1.7 + 0.9 * cTie}] : []),
    ...(reach > 0.004 ? [{key: 'countReach', pts: [[REACH[0], SOURCE_V], [REACH[1], SOURCE_V]] as [number, number][], f: reach, w: 0.024, gain: 1.7 + 0.9 * cTie}] : []),
    ...(appear(1) > 0.004 ? [{key: 'countStem1', pts: [[u, PLAN_V[0] + 0.08], [u, PLAN_V[1] - 0.08]] as [number, number][], f: appear(1), gain: 1.7 + 0.9 * needs}] : []),
    ...(appear(2) > 0.004 && vC - 0.08 > PLAN_V[1] + 0.09 ? [{key: 'countStemW', pts: [[u, PLAN_V[1] + 0.08], [u, vC - 0.08]] as [number, number][], f: appear(2), gain: 1.7}] : []),
  ];
  const nodes: PaneNode[] = [
    ...wNodes,
    {key: 'countStep0', at: [u, PLAN_V[0]], shape: 'dot', show: appear(0), lit: cLit(0)},
    {key: 'countStepW', at: [u, PLAN_V[1]], shape: 'dot', show: appear(1) * cutW},
    {key: 'countStep1', at: [u, vC], shape: 'dot', show: appear(2), lit: cLit(1)},
  ].filter((n) => n.show > 0.004) as PaneNode[];
  const label = (key: string, v: number, text: string, opacity: number): TextView =>
    ({key, at: paneAt(L, u + 0.2, v, 0.03), style: 'count', align: 'left', text, tint: '#e9e2ff', opacity});
  const labels: TextView[] = [
    ...AGAIN_STEPS.write.map((name, k): TextView => ({key: `writeStepText${k}`, at: paneAt(L, PLAN_U.write + 0.2, PLAN_V[k], 0.03), style: 'count', align: 'left',
      text: name, tint: '#e9e2ff', opacity: 1})),
    label('countStepText0', PLAN_V[0], AGAIN_STEPS.count[0], appear(0)),
    label('countStepTextW', PLAN_V[1], 'withColumn', appear(1) * (1 - ease(T.cut - 0.05, T.cut + 0.3, t))),
    label('countStepText1', vC, AGAIN_STEPS.count[1], appear(2)),
  ].filter((x) => x.opacity > 0.004);
  return {lines, nodes, labels};
}

// ---- the table
export function againSpark(t: number, S: Spark01Times): SparkState {
  const T = S.again, plans = againPlans(t, T), open = opened(T, t);
  const pruned = ease(T.parquet + 0.2, T.parquet + 1.1, t) * (1 - ease(writeDone(T) + 0.3, writeDone(T) + 1.3, t));
  // "each column on its own": the columns light in turn; "lifts no column at all": they all go dark; the write lifts all four
  const sweep = t < T.onItsOwn ? 0 : Math.min(COLUMNS.length, (t - T.onItsOwn) / 0.25);
  const none = ease(T.noColumn - 0.05, T.noColumn + 0.6, t) * (1 - ease(T.thenWrite, T.thenWrite + 0.8, t));
  const up = ease(T.allFour - 0.1, T.allFour + 0.55, t) * (1 - ease(writeDone(T) - 0.2, writeDone(T) + 0.5, t));
  // the write's pieces: fill on the cores, cross in amber, and are written into the four files again (they flash)
  const w0 = work(T), go = ease(w0 + 0.75, w0 + 1.5, t), land = ease(w0 + 1.3, w0 + 1.75, t);
  const parts = t < w0 || land > 0.999 ? [] : [0, 1, 2, 3].map((c) => {
    const fill = ease(w0 + 0.05 + 0.08 * c, w0 + 0.6 + 0.08 * c, t);
    const from = slotAt(L, 0, c), to = fileAt(c), lift = Math.sin(Math.PI * go) * 0.35;
    const at: V3 = [lerp(from[0], to[0], go), lerp(from[1], to[1], go) + lift, lerp(from[2], to[2], go)];
    const look = go < 0.02 ? {...PART.working, fill} : between(PART.working, PART.moving, ease(0, 0.35, go));
    return partition(L, 0, c, {...look, fill: (look.fill ?? 0) * (1 - 0.6 * go) * (1 - land)}, go > 0.004 ? at : undefined);
  }).filter((x) => x.fill > 0.004);
  const rewritten = 0.8 * flash(t, w0 + 1.6, 0.15, 0.3, 1.0);
  const draw = t < RUN(T) ? {draw: 1} : {};                       // Action's pane carries draw: 1; the same picture without it
  return {
    machines: machines(L, {work: () => span(t, w0, w0 + 1.45, 0.25)}),
    parts,
    archive: archive(L, {
      pull: (i) => (i === Y2025 ? L.drawer.pull * open : 0),
      dim: (i) => (i === Y2025 ? 0 : pruned),
      sweep: (i) => (i === Y2025 && t < T.allFour ? sweep : L.cols),
      rest: (i) => (i === Y2025 ? none : 0),
      picks: (i) => (i === Y2025 && up > 0.004 ? COLUMNS.map((_, k) => ({i: k, out: up})) : undefined),
    }),
    pane: {...planPane(L, 0.34, plans.lines, plans.nodes, 1), ...draw},
    sheets: newFiles(1).map((f) => ({...f, glow: rewritten})),
  };
}

// ---- the notebook: a cell for the count opens above the write; then the notebook runs from the top
function againCells(t: number, T: AgainTimes): NotebookCell[] {
  const clear = ease(RUN(T) - 0.05, RUN(T) + 0.25, t);
  const blink = (a: number) => (Math.floor((t - a) / 0.53) % 2 === 0 ? 1 : 0.15);
  const two = span(t, T.twoActions - 0.1, T.eachRead - 0.3);
  return CODE5.map((code, k): NotebookCell => {
    if (k < 3) {                                                   // the transformations: run again in a blink each
      const r = rerun(T, k), wasOut = t < r;
      return {code, show: 1, type: 1, kind: 'plan', run: flash(t, r, 0.06, 0.1, 0.4), done: wasOut ? 1 - clear : ease(r + 0.08, r + 0.3, t),
        out: secs(wasOut ? TIMES[k] : TIMES5[k])};
    }
    if (k === 3) {                                                 // the count: opened, typed, run
      const grow = ease(T.one - 0.1, T.one + 0.6, t), typed = ease(T.countRows + 0.05, T.countRows + 0.05 + code.length / 45, t);
      const cursor = t >= T.one + 0.4 && t < RUN(T) ? (t < T.countRows + 0.05 + code.length / 45 && t > T.countRows ? 1 : blink(T.one + 0.4)) : 0;
      const focus = Math.max(span(t, T.one - 0.1, T.natural - 0.4), span(t, T.countWork - 0.1, T.reuses - 0.2), span(t, T.countNeeds - 0.1, T.parquet - 0.4), two);
      return {code, show: ease(T.one, T.one + 0.5, t), type: typed, kind: 'work', ...(grow < 0.999 ? {grow} : {}), ...(cursor > 0.004 ? {cursor} : {}),
        run: 0.85 * span(t, countGo(T), countDone(T) - 0.1, 0.25), done: ease(countDone(T), countDone(T) + 0.3, t), out: secs(TIMES5[3]),
        outLit: flash(t, countDone(T), 0.2, 0.6, 0.8), focus};
    }
    const old = t < RUN(T) + 0.3;                                  // the write: its old output clears with the rest; it runs last
    const focus = Math.max(span(t, T.before - 0.1, T.natural - 0.4), span(t, T.reuses - 0.1, T.doesNot + 0.2), span(t, T.thenWrite - 0.1, T.sameDrawer - 0.2), two);
    return {code, show: 1, type: 1, kind: 'work', run: 0.85 * span(t, writeGo(T), writeDone(T) - 0.1, 0.25),
      done: old ? 1 - clear : ease(writeDone(T), writeDone(T) + 0.3, t), out: secs(old ? TIMES[3] : TIMES5[4]), outLit: flash(t, writeDone(T), 0.2, 0.6, 0.8), focus};
  });
}

export function againState(t: number, S: Spark01Times): ModelState {
  const T = S.again, spark = againSpark(t, S), plans = againPlans(t, T);
  // the notebook steps away while the camera is close on the drawer
  const level = 1 - ease(T.parquet - 0.8, T.parquet + 0.4, t) * (1 - ease(T.thenWrite - 0.4, T.thenWrite + 0.6, t));
  const tally = ease(T.counts - 0.05, T.counts + 0.4, t) * (1 - ease(T.thenWrite - 0.6, T.thenWrite, t));
  const texts: TextView[] = [
    notebookText(againCells(t, T), level),
    ...yearLabels(L, YEAR0, {pull: (i) => spark.archive[i].pull, opacity: (i) => 1 - 0.6 * spark.archive[i].dim}),
    ...plans.labels,
    // "and counts": what the count found, beside the open drawer (the run's own figure)
    {key: 'counted', at: [drawerAt(L, Y2025)[0] + 0.95, 0.42, L.archiveZ + 0.55], style: 'tally', text: ROWS_2025.toLocaleString('en-US'), sub: 'rows',
      tint: '#d7e3ea', opacity: tally},
  ];
  return sparkModel(spark, texts.filter((x) => x.opacity > 0.004 || x.key === 'notebook'));
}
