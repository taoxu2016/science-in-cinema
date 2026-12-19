import {boomCamera, cueTime, ease, lerp, mixHex, type CamPose, type Word} from '../../story/kit';
import {CYAN, MONEY, RED, type ModelState, type NotebookCell, type TextView, type V3} from '../../story/model';
import {AMBER, PART, STEEL, between, drawerAt, machineAt, machines, paneAt, slotAt, type ArchiveDrawerView, type ChipView, type FieldItem,
  type FieldView, type PaneLine, type PaneNode, type PartLook, type PartView, type PathView, type SheetView, type SparkState, type View} from '../../story/spark/model';
import {along, arc, frame, task} from '../spark02/stages';
import {FILES25, notebookText, secs} from '../spark03/stage';
import {EXEC, KEPT_TINT, L, NEUTRAL_TINT, sparkModel, streamEndTexts, viewAt} from './stage';
import {KINDS, SHEET, TRAY, TRAY_GLOW, lineFor, type FileKind} from './shuffle';
import {COST_VIEW, costState} from './cost';
import type {Spark04Times} from './times';
import UI from '../../../public/spark04/ui.json';

// Scene 6, Dies: the files are the shuffle's memory. It starts on Cost's last picture (the squares on the pane, 2025's drawer
// open, the notebook with the totals and the two writes).
//   "Now the third question."                                       the squares and their words go, the drawer shuts, the two
//                                                                   writes' cells give way; the old files leave the trays
//   "Collect the totals into the notebook, twice."                  `rows = totals.collect()`, typed and run: the first stage (its
//                                                                   frame) runs four tasks where this run placed them, and each
//                                                                   writes its three files into its executor's tray; the driver's
//                                                                   list stands on the pane, a box for each map output with a faint
//                                                                   line to its file; the second stage's one task runs (0.46 s)
//   "The second time, the first stage is skipped, as in Episode 2: its files were already written."   the cell again: the first
//                                                                   stage's frame turns green, "skipped"; only the second stage's
//                                                                   task runs (0.16 s); the files and the list glow
//   "Not every action finds them. A count, a show or another write plans the query again, and shuffles again."   three cells,
//                                                                   each typed as it is named and run in turn: the first stage runs
//                                                                   again each time, its four tasks writing into the trays (not
//                                                                   drawn as files: they are other shuffles')
//   "So does every action through Spark Connect."                   a collect marked "Spark Connect": the first stage runs again
//   "Now we kill one executor, the way a crash would."              the four cells give way; executor 0 goes dark at once, a red
//                                                                   flash round it; its files in its tray go dim
//   "Its worker sees the process end, so the cluster manager tells the driver at once, and starts a new executor in its place."
//                                                                   a steel pulse runs from it up to the pane, which lights; the
//                                                                   bench lights again, now "executor 2" (the run's id)
//   "The dead executor's files are still on the disk, but only that executor could hand them out, so the driver crosses them off
//    its list."                                                     the dim files show; their lines flicker; their boxes are
//                                                                   crossed in red and the lines cut
//   "Collect a third time. The first stage runs again, but only two of its four tasks: the two whose files were lost."   the cell,
//                                                                   run; the crossed boxes become recipe cards; two tasks fly from
//                                                                   them to executor 1's two cores, where the run placed them
//   "Each reads its piece of 2025 again, by the recipe Spark kept, as in Episode 0, and writes its files again."   2025's drawer
//                                                                   opens, the files of their two pieces lit, a thread to each
//                                                                   task; the cards glow; the tasks write their files into executor
//                                                                   1's tray, which now holds four tasks' files; the list is whole
//   "The other two tasks' files are read as they were. The totals are exactly the same."   the second stage's task runs on
//                                                                   executor 2 and fetches all four files from executor 1, the two
//                                                                   old ones lit; the cell: 1.44 s, "exactly the same"
//   "A whole machine that dies takes its executors with it, and is noticed later, by its missing heartbeats: here, after more
//    than a minute without them. Then its files are remade the same way."   the table as at the start of a run (the run's second
//                                                                   application): each executor in a steel outline, its machine,
//                                                                   steel heartbeats running from each to the pane; machine 0 goes
//                                                                   dark with its files, and its heartbeats stop; on the pane a
//                                                                   clock fills a turn and goes on, no number; its boxes are
//                                                                   crossed, and two tasks remake its files on executor 1
//   "On clusters that run a shuffle service, which hands out the files itself, they would outlive the executor, though not its
//    machine."                                                      machine 0 again, with a shuffle service beside its tray (a steel
//                                                                   box, "shuffle service"), lines from it to the files; the
//                                                                   executor goes dark and the files stay lit; then the machine and
//                                                                   all in it go dark
// The run: ui.json deathBetween[0] (a fresh application on the same cluster: two collects, executor 0 killed with SIGKILL, a
// third collect), secondAction (the count, show and write, run as code, each running the first stage again), connect (three
// collects through a Spark Connect server, local[4], each running the first stage again), deathSilent[0] (the machine frozen).
// After its end, under Proof's UI, the table goes back to the collects' picture (machine 0 lit with its two files, executor 1's
// tray with its two, no outlines and no shuffle service), so Proof continues this scene's state and Rule starts from it.

export type DiesTimes = Record<'start' | 'nowThird' | 'collect1' | 'notebook' | 'twice' | 'second' | 'skipped' | 'ep2' | 'itsFiles' | 'written'
  | 'notEvery' | 'count' | 'show' | 'write' | 'plans' | 'soDoes' | 'connect' | 'nowKill' | 'kill' | 'processEnd' | 'clusterMgr' | 'atOnce'
  | 'startsNew' | 'inPlace' | 'deadFiles' | 'stillDisk' | 'handOut' | 'crossesOff' | 'collect3' | 'runsAgain' | 'onlyTwo' | 'whoseLost'
  | 'eachReads' | 'piece' | 'recipe' | 'writesAgain' | 'otherTwo' | 'readAsWere' | 'totalsW' | 'exactly' | 'wholeMachine' | 'diesW' | 'takes'
  | 'noticed' | 'heartbeats' | 'minute' | 'without' | 'thenFiles' | 'sameWay' | 'onClusters' | 'service' | 'handsOut' | 'outlive' | 'execW'
  | 'thoughNot' | 'machineW' | 'end', number>;
export function diesTimes(words: Word[], start: number, end: number): DiesTimes {
  const c = (phrase: string, which = 0) => cueTime(words, phrase, start, which);
  return {start, nowThird: c('Now the third question'), collect1: c('Collect the totals into the notebook'), notebook: c('Collect the totals into the notebook', 5),
    twice: c('into the notebook twice', 3), second: c('The second time the first stage'), skipped: c('the first stage is skipped', 4), ep2: c('as in Episode 2', 2),
    itsFiles: c('its files were already written'), written: c('its files were already written', 4), notEvery: c('Not every action finds them'),
    count: c('A count a show', 1), show: c('a show or another write', 1), write: c('or another write plans', 2), plans: c('write plans the query again', 1),
    soDoes: c('So does every action through'), connect: c('through Spark Connect', 1), nowKill: c('Now we kill one executor'), kill: c('Now we kill one executor', 2),
    processEnd: c('sees the process end', 3), clusterMgr: c('so the cluster manager tells', 2), atOnce: c('tells the driver at once', 3),
    startsNew: c('and starts a new executor', 1), inPlace: c('in its place', 2), deadFiles: c("The dead executor's files are still"),
    stillDisk: c('are still on the disk', 1), handOut: c('could hand them out', 1), crossesOff: c('the driver crosses them off', 2),
    collect3: c('Collect a third time'), runsAgain: c('The first stage runs again', 3), onlyTwo: c('but only two of its four tasks', 2),
    whoseLost: c('the two whose files were lost', 5), eachReads: c('Each reads its piece of 2025'), piece: c('Each reads its piece of 2025', 3),
    recipe: c('by the recipe Spark kept', 2), writesAgain: c('and writes its files again', 1), otherTwo: c('The other two tasks'),
    readAsWere: c('files are read as they were', 2), totalsW: c('The totals are exactly the same'), exactly: c('The totals are exactly the same', 3),
    wholeMachine: c('A whole machine that dies'), diesW: c('A whole machine that dies', 4), takes: c('takes its executors with it'),
    noticed: c('and is noticed later', 2), heartbeats: c('by its missing heartbeats', 3), minute: c('more than a minute without', 3),
    without: c('a minute without them', 2), thenFiles: c('Then its files are remade'), sameWay: c('remade the same way', 2),
    onClusters: c('On clusters that run a shuffle'), service: c('run a shuffle service', 2), handsOut: c('which hands out the files itself', 1),
    outlive: c('they would outlive the executor', 2), execW: c('outlive the executor though', 2), thoughNot: c('though not its machine'),
    machineW: c('though not its machine', 3), end};
}

const flash = (t: number, a: number, up = 0.12, hold = 0.35, down = 0.55) => ease(a, a + up, t) * (1 - ease(a + up + hold, a + up + hold + down, t));
const span = (t: number, a: number, b: number, inLen = 0.35, outLen = 0.4) => ease(a, a + inLen, t) * (1 - ease(b, b + outLen, t));

/** Beside the notebook, as Cost ends: the pane, the archive and both executors. */
export function diesCamera(t: number, S: Spark04Times): CamPose {
  const T = S.dies, v = (time: number, view: View) => viewAt(T.start, time, view);
  return boomCamera([v(T.start, COST_VIEW), v(T.end, COST_VIEW)], t);
}

// ---- the run
type RunTask = {task: number; index: number; executor: string; launch: string; runMs: number};
type Ran = {code: string; seconds: number};
type Page = {cells: Ran[]; tasks: Record<string, RunTask[]>; stages: {id: number; status: string; tasks: number}[]};
const TRIAL = UI.deathBetween[0] as unknown as {first: Page; again: Page; after: Page; killed: string; newExecutors: string[]; lostIndices: number[];
  remadeTasks: {task: number; partition: number; executor: string}[]; rowsCorrect: boolean};
const stageOf = (p: Page, n: number) => p.stages.find((s) => s.status === 'COMPLETE' && s.tasks === n)!;
const tasksIn = (p: Page, n: number) => p.tasks[`${stageOf(p, n).id}.0`].slice().sort((a, b) => a.index - b.index);
const launch = (x: RunTask) => Date.parse(x.launch.replace('GMT', 'Z'));
/** The machine an executor ran on: the new executor took the killed one's place (its worker's free cores). */
const machineOf = (e: string) => { const m = e === TRIAL.newExecutors[0] ? EXEC.indexOf(TRIAL.killed) : EXEC.indexOf(e); if (m < 0) throw new Error(`Dies: no machine for executor ${e}`); return m; };
/** [machine, core] for each task: tasks that start together take a machine's cores in index order. */
function placed(xs: RunTask[]): [number, number][] {
  const used = [0, 0], out: [number, number][] = [];
  for (const x of xs.slice().sort((a, b) => launch(a) - launch(b) || a.index - b.index)) { const m = machineOf(x.executor); out[xs.indexOf(x)] = [m, used[m]++]; }
  return out;
}
const MAP1 = tasksIn(TRIAL.first, 4), MAP1_AT = placed(MAP1);                     // the first collect's map tasks, by partition
const RED1_AT: [number, number] = [machineOf(tasksIn(TRIAL.first, 1)[0].executor), 0];
const RED2_AT: [number, number] = [machineOf(tasksIn(TRIAL.again, 1)[0].executor), 0];
const REMAKE = tasksIn(TRIAL.after, 2), REMAKE_AT = placed(REMAKE);
const REMAKE_P = REMAKE.map((x) => TRIAL.remadeTasks.find((r) => r.task === x.task)!.partition);
const RED3_AT: [number, number] = [machineOf(tasksIn(TRIAL.after, 1)[0].executor), 0];
const DEAD = EXEC.indexOf(TRIAL.killed), LIVE = 1 - DEAD;
const LOST = MAP1.map((x, p) => (MAP1_AT[p][0] === DEAD ? p : -1)).filter((p) => p >= 0);
if (LOST.join() !== TRIAL.lostIndices.join() || REMAKE_P.slice().sort().join() !== LOST.join() || REMAKE_AT.some((mc) => mc[0] !== LIVE) || !TRIAL.rowsCorrect)
  throw new Error('Dies: the run\'s lost and remade map outputs disagree with its placement');
const SECOND = UI.secondAction as unknown as {action: string; seconds: number}[];
const secondsOf = (a: string) => SECOND.find((x) => x.action === a)!.seconds;
/** The count, show and write the run timed (secondAction), as code: the demo ran them so, not as cells (the write's folder in
 *  the notebook's short form, as its other folders; its call wrapped in brackets over two lines, as the notebook's long cells). */
const ACTIONS = [{code: 'totals.count()', seconds: secondsOf('totals.count()')}, {code: 'totals.show(2)', seconds: secondsOf('totals.show()')},
  {code: '(totals.write.mode("overwrite")\n    .parquet("totals_again"))', seconds: secondsOf('totals.write again')}];
const CONNECT_SECONDS = (UI.connect as unknown as {collects: {seconds: number}[]}).collects[0].seconds;

// ---- the trays: each map output's three files, side by side; a tray holding four tasks' files draws them smaller to fit
const GROUP = SHEET.data.w + 2 * (SHEET.gap + SHEET.small.w);
const FOOT = TRAY.back + TRAY.deep - 0.24 + (SHEET.data.h / 2) * Math.cos((Math.PI / 2) * SHEET.stand);
const UPS = Math.sin((Math.PI / 2) * SHEET.stand), BACKS = Math.cos((Math.PI / 2) * SHEET.stand);
/** Where file `kind` of the k-th of n groups in machine m's tray stands, drawn at scale s. */
export function fileAt(m: number, k: number, n: number, s: number, kind: FileKind): {at: V3; w: number; h: number} {
  const total = n * GROUP * s + (n - 1) * SHEET.between * s, left = machineAt(L, m)[0] - total / 2 + k * (GROUP + SHEET.between) * s;
  const size = kind === 'data' ? SHEET.data : SHEET.small, w = size.w * s, h = size.h * s;
  const x = kind === 'data' ? left + w / 2 : left + (SHEET.data.w + SHEET.gap + SHEET.small.w / 2 + (kind === 'sum' ? SHEET.gap + SHEET.small.w : 0)) * s;
  return {at: [x, TRAY.floor + 0.004 + (h / 2) * UPS, FOOT - (h / 2) * BACKS], w, h};
}
export const FOUR = (0.59 - 3 * SHEET.between) / (4 * GROUP);                            // a group's scale when a tray holds four
export const DIM_AMBER = mixHex(AMBER, '#20160c', 0.72);

// ---- the driver's list on the pane: a box for each map output, in partition order, over the executors
const LIST = {v: 0.4, w: 0.26, d: 0.15, u: [-0.75, -0.25, 0.25, 0.75]};
const ON_PANE = 0.02;

/** Cost's last picture, where Dies starts (computed once for a table of times). */
let memo: {S: Spark04Times; state: ModelState} | null = null;
const costEnd = (S: Spark04Times) => (memo && memo.S === S ? memo.state : (memo = {S, state: costState(S.cost.end, S)}).state);

export function diesState(t: number, S: Spark04Times): ModelState {
  const T = S.dies, before = costEnd(S), base = before.spark![0], lw = lineFor(diesCamera(t, S).key.dist);
  const parts: PartView[] = [], paths: PathView[] = [], chips: ChipView[] = [], fields: FieldView[] = [], lines: PaneLine[] = [], nodes: PaneNode[] = [];
  const work = [[0, 0], [0, 0]];
  const slot = (mc: [number, number]) => slotAt(L, mc[0], mc[1]);

  // -- Cost's picture goes: its squares, the drawer, the old files
  const clear = ease(T.nowThird - 0.05, T.nowThird + 0.7, t);
  if (clear < 0.999) for (const f of base.fields ?? []) fields.push({...f, items: f.items.map((it) => ({...it, gain: it.gain * (1 - clear),
    ...(it.blocks ? {blocks: it.blocks.map((b) => ({...b, gain: b.gain * (1 - clear)}))} : {})}))});
  const oldFiles = 1 - ease(T.nowThird + 0.3, T.nowThird + 0.9, t);

  // ---- phases of the run
  // the first collect: four map tasks, then the second stage's one
  const C1 = {run: T.collect1 + 0.6, fill: [T.collect1 + 0.7, T.notebook + 0.25], amber: T.notebook + 0.25, sink: T.notebook + 0.45, land: T.twice - 0.05,
    red: [T.twice - 0.05, T.twice + 0.45], done: T.twice + 0.5};
  const C2 = {run: T.second + 0.65, red: [T.ep2, T.ep2 + 0.45], done: T.ep2 + 0.5};
  const ACT = ACTIONS.map((_, k) => { const a = T.plans - 0.1 + 0.75 * k; return {a, amber: a + 0.4, sink: a + 0.5, done: a + 0.75}; });
  const CON = {a: T.connect - 0.15, amber: T.connect + 0.25, sink: T.connect + 0.35, done: T.connect + 0.65};
  const KILL = T.kill - 0.05;
  const C3 = {run: T.runsAgain - 0.1, cards: T.runsAgain, fly: [T.onlyTwo, T.onlyTwo + 1.3], fill: [T.whoseLost - 0.4, T.whoseLost + 0.8], amber: T.writesAgain - 0.1,
    sink: T.writesAgain + 0.15, land: T.writesAgain + 0.75, red: [T.otherTwo - 0.1, T.readAsWere + 0.7], done: T.totalsW};
  const M7 = {reset: T.wholeMachine, dies: T.diesW - 0.05, cross: T.thenFiles, cards: T.thenFiles + 0.35, fly: [T.thenFiles + 0.45, T.thenFiles + 1.05],
    amber: T.thenFiles + 1.45, sink: T.thenFiles + 1.6, land: T.thenFiles + 2.0};
  const SVC = {on: T.onClusters, box: T.service - 0.1, serve: T.handsOut, exec: T.outlive, machine: T.thoughNot};
  // after the scene, under Proof's UI (which hides the model, dimmed): the table as the collects left it, for Rule
  const after = ease(T.end + 1.6, T.end + 2.6, t), still = 1 - after;

  // ---- the trays' files: the old ones leave; each map output's files land when its task writes them
  const sheets: SheetView[] = [];
  if (oldFiles > 0.001) for (const s of base.sheets ?? []) sheets.push(oldFiles < 0.999 ? {...s, show: s.show * oldFiles, w: s.w * lerp(0.6, 1, oldFiles), h: s.h * lerp(0.6, 1, oldFiles)} : s);
  // machine LIVE's tray holds four groups once the remade files land, until the whole-machine run starts afresh; and again after
  // it, until the shuffle service's story starts afresh too (machine 0 lit again with its own two, so LIVE holds its own two)
  const fourA = (ease(C3.land - 0.5, C3.land + 0.1, t) * (1 - ease(M7.reset + 0.1, M7.reset + 0.7, t))
    + ease(M7.land - 0.45, M7.land + 0.05, t) * (1 - ease(SVC.on + 0.1, SVC.on + 0.7, t))) * still;
  const scaleLive = lerp(1, FOUR, fourA);
  const deadDim = (ease(KILL, KILL + 0.3, t) * (1 - ease(M7.reset + 0.1, M7.reset + 0.6, t)) + ease(M7.dies, M7.dies + 0.25, t) * (1 - ease(SVC.on, SVC.on + 0.6, t))
    + ease(SVC.machine - 0.05, SVC.machine + 0.4, t)) * still;
  const groupGlow = (p: number) => TRAY_GLOW + 0.7 * flash(t, C1.land + 0.03 * p, 0.08, 0.3, 0.5) + 0.5 * span(t, T.itsFiles - 0.1, T.written + 0.4, 0.3, 0.5)
    + 0.35 * flash(t, T.stillDisk - 0.1, 0.15, 0.6, 0.7) * (MAP1_AT[p][0] === DEAD ? 1 : 0) + 0.6 * flash(t, T.readAsWere - 0.1, 0.15, 0.6, 0.6) * (MAP1_AT[p][0] === LIVE ? 1 : 0)
    + 0.6 * flash(t, SVC.serve, 0.15, 0.5, 0.6) * (MAP1_AT[p][0] === DEAD ? 1 : 0);
  const originals = [0, 1].map((m) => MAP1.map((_, p) => p).filter((p) => MAP1_AT[p][0] === m));
  const origAt = (p: number, kind: FileKind) => {
    const m = MAP1_AT[p][0], k = originals[m].indexOf(p), s = m === LIVE ? scaleLive : 1;
    const two = fileAt(m, k, 2, 1, kind), four = fileAt(m, k, 4, FOUR, kind);
    return m === LIVE && fourA > 0.001 ? {at: [lerp(two.at[0], four.at[0], fourA), lerp(two.at[1], four.at[1], fourA), lerp(two.at[2], four.at[2], fourA)] as V3, w: lerp(two.w, four.w, fourA), h: lerp(two.h, four.h, fourA), s} : {...two, s};
  };
  const landed = (p: number) => ease(C1.land + 0.03 * p, C1.land + 0.18 + 0.03 * p, t);
  for (const p of MAP1.map((_, q) => q)) {
    const on = landed(p);
    if (on < 0.004) continue;
    const dead = MAP1_AT[p][0] === DEAD ? deadDim : 0, served = MAP1_AT[p][0] === DEAD ? span(t, SVC.serve - 0.1, SVC.machine - 0.05, 0.3, 0.3) : 0;
    for (const kind of KINDS) {
      const f = origAt(p, kind);
      sheets.push({key: `diesfile${kind}${p}`, at: f.at, w: f.w, h: f.h, show: on, stand: SHEET.stand, tint: mixHex(AMBER, DIM_AMBER, dead * (1 - served)),
        glow: (1 - dead) * groupGlow(p) + served * 0.6});
    }
  }
  // the remade files (the third collect's two tasks, and the whole-machine run's): in machine LIVE's tray, after its two
  const remadeOn = (p: number, landAt: number) => ease(landAt + 0.06 * REMAKE_P.indexOf(p), landAt + 0.2 + 0.06 * REMAKE_P.indexOf(p), t);
  const remadeShow = (p: number) => (remadeOn(p, C3.land) * (1 - ease(M7.reset + 0.1, M7.reset + 0.6, t))
    + remadeOn(p, M7.land) * (1 - ease(SVC.on + 0.1, SVC.on + 0.6, t))) * still;
  REMAKE_P.forEach((p, j) => {
    const on = remadeShow(p);
    if (on < 0.004) return;
    for (const kind of KINDS) {
      const f = fileAt(LIVE, 2 + j, 4, FOUR, kind);
      sheets.push({key: `diesnew${kind}${p}`, at: f.at, w: f.w, h: f.h, show: on, stand: SHEET.stand, tint: AMBER,
        glow: TRAY_GLOW + 0.7 * Math.max(flash(t, C3.land + 0.06 * j, 0.08, 0.3, 0.5), flash(t, M7.land + 0.06 * j, 0.08, 0.3, 0.5))});
    }
  });
  const fileTop = (key: 'orig' | 'new', p: number): V3 => {
    const f = key === 'orig' ? origAt(p, 'data') : fileAt(LIVE, 2 + REMAKE_P.indexOf(p), 4, FOUR, 'data');
    return [f.at[0], f.at[1] + (f.h / 2) * UPS, f.at[2] - (f.h / 2) * BACKS];
  };

  // ---- the frames of the two stages (Episode 2's): the first's round the four cores; the second's round its one core
  const FR1 = frame([slot([0, 0]), slot([0, 1]), slot([1, 0]), slot([1, 1])], L.bench.h + 0.03);
  const fr2 = (mc: [number, number]) => frame([slot(mc)], L.bench.h + 0.06, [0.16, 0.33]);
  const frameOn = ease(C1.run - 0.1, C1.run + 0.3, t) * (1 - ease(T.nowKill, T.nowKill + 0.5, t)) + ease(C3.run - 0.2, C3.run + 0.2, t) * (1 - ease(M7.reset, M7.reset + 0.5, t));
  const running1 = Math.max(span(t, C1.run, C1.amber + 0.2, 0.2, 0.3), ...ACT.map((r) => span(t, r.a, r.sink + 0.2, 0.15, 0.25)), span(t, CON.a, CON.sink + 0.2, 0.15, 0.25),
    span(t, C3.fly[1], C3.sink + 0.2, 0.2, 0.3));
  const green = span(t, T.skipped - 0.1, T.notEvery, 0.4, 0.5);
  if (frameOn > 0.004) paths.push({key: 'frame1', pts: FR1, f: 1, tint: running1 > 0.5 ? CYAN : green > 0.5 ? MONEY : NEUTRAL_TINT, dash: false, w: 0.018,
    gain: 1.05 + 0.6 * running1 + 0.5 * green, ...(frameOn < 0.999 ? {opacity: frameOn} : {})});
  const reds: {at: [number, number]; from: number; to: number}[] = [{at: RED1_AT, from: C1.red[0], to: C1.red[1]}, {at: RED2_AT, from: C2.red[0], to: C2.red[1]},
    {at: RED3_AT, from: C3.red[0], to: C3.red[1]}];
  reds.forEach((r, k) => {
    const on = span(t, r.from - 0.35, r.to + 0.2, 0.25, 0.4), run = span(t, r.from, r.to, 0.15, 0.2);
    if (on > 0.004) paths.push({key: `frame2-${k}`, pts: fr2(r.at), f: 1, tint: run > 0.5 ? CYAN : NEUTRAL_TINT, dash: false, w: 0.018, gain: 1.05 + 0.6 * run, opacity: on});
    // its task: planned, then at work, then gone
    const look: PartLook = t < r.from ? {...PART.planned, plan: on} : {...between(PART.planned, PART.working, ease(r.from, r.from + 0.2, t)), fill: ease(r.from, r.to, t), glow: 1};
    const g = 1 - ease(r.to, r.to + 0.3, t);
    if (on > 0.004 && g > 0.004) parts.push(task(`reduce${k}`, slot(r.at), {...look, plan: (look.plan ?? 0) * g, fill: look.fill * g}));
    work[r.at[0]][r.at[1]] += run;
  });

  // ---- the first stage's runs: the first collect's (whose files land), the three actions' and Spark Connect's (into the trays)
  type Run = {a: number; fillTo: number; amber: number; sink: number; key: string; land: (p: number) => {to: V3; s: number}};
  const intoTray = (p: number): {to: V3; s: number} => {
    const m = MAP1_AT[p][0], x = machineAt(L, m)[0] + (MAP1_AT[p][1] - 0.5) * 0.24;
    return {to: [x, TRAY.floor - 0.02, TRAY.back + TRAY.deep * 0.45], s: 0.35};
  };
  const runs: Run[] = [
    {a: C1.run, fillTo: C1.fill[1], amber: C1.amber, sink: C1.sink, key: 'collect', land: (p) => ({to: [origAt(p, 'data').at[0], origAt(p, 'data').at[1] - 0.05, origAt(p, 'data').at[2]], s: 0.4})},
    ...ACT.map((r, k) => ({a: r.a, fillTo: r.a + 0.35, amber: r.amber, sink: r.sink, key: `act${k}`, land: intoTray})),
    {a: CON.a, fillTo: CON.a + 0.35, amber: CON.amber, sink: CON.sink, key: 'connect', land: intoTray},
  ];
  const trayLit = [0, 0];
  for (const r of runs) MAP1.forEach((_, p) => {
    const mc = MAP1_AT[p], born = ease(r.a - 0.1 + 0.04 * p, r.a + 0.15 + 0.04 * p, t), sinkU = ease(r.sink, r.sink + (r.key === 'collect' ? 0.5 : 0.25), t);
    if (born < 0.004 || sinkU > 0.999) return;
    const fill = ease(r.a + 0.05, r.fillTo, t), amber = ease(r.amber, r.amber + 0.12, t);
    const look: PartLook = amber > 0.004 ? {...between(PART.working, PART.moving, amber), fill: 1, glow: 0.5 * (1 - amber)}
      : fill < 0.004 ? {...PART.planned, plan: born} : {...between(PART.planned, PART.working, Math.min(1, fill * 3)), fill, glow: 1};
    const dest = r.land(p), at = sinkU > 0.001 ? along(arc(slot(mc), dest.to, 0.25), sinkU) : slot(mc);
    parts.push(task(`${r.key}Map${p}`, at, look, lerp(1, dest.s, sinkU)));
    work[mc[0]][mc[1]] += span(t, r.a, r.amber, 0.15, 0.2);
    if (r.key !== 'collect') trayLit[mc[0]] = Math.max(trayLit[mc[0]], flash(t, r.sink + 0.2, 0.08, 0.25, 0.4));
  });
  trayLit.forEach((o, m) => { if (o > 0.004) paths.push({key: `trayEdge${m}`, ...trayEdgePts(m), opacity: o}); });

  // ---- the kill, the news, the new executor
  const dark0 = (ease(KILL, KILL + 0.15, t) * (1 - ease(T.startsNew + 0.2, T.inPlace + 0.3, t)) + ease(M7.dies, M7.dies + 0.15, t) * (1 - ease(SVC.on, SVC.on + 0.6, t))
    + ease(SVC.exec - 0.05, SVC.exec + 0.25, t)) * still;
  const redFlash = flash(t, KILL, 0.06, 0.25, 0.6) + flash(t, M7.dies, 0.06, 0.25, 0.6);
  if (redFlash > 0.004) paths.push({key: 'deadEdge', pts: benchEdge(DEAD), f: 1, tint: RED, dash: false, w: 0.022, opacity: redFlash, gain: 1.8});
  const sees = flash(t, T.processEnd - 0.1, 0.12, 0.35, 0.5);
  if (sees > 0.004) paths.push({key: 'seesEdge', pts: benchEdge(DEAD), f: 1, tint: STEEL, dash: false, w: 0.016, opacity: sees, gain: 1.6});
  const newsU = ease(T.clusterMgr, T.atOnce, t), newsOn = span(t, T.clusterMgr - 0.1, T.atOnce + 0.1, 0.15, 0.3);
  const NEWS = [[machineAt(L, DEAD)[0], L.bench.h + 0.05, L.benchZ - L.bench.d / 2 + 0.05], [machineAt(L, DEAD)[0] - 0.3, 1.55, -1.6],
    paneAt(L, LIST.u[0] - 0.4, 0.12, ON_PANE)] as V3[];
  if (newsOn > 0.004) {
    paths.push({key: 'news', pts: NEWS, f: newsU, tint: STEEL, dash: true, w: 0.012, opacity: newsOn, gain: 1.2});
    chips.push({key: 'newsPulse', at: along(NEWS, newsU), w: 0.07, d: 0.07, tint: STEEL, show: newsOn, lit: 1});
  }
  const paneWake = flash(t, T.atOnce - 0.05, 0.12, 0.45, 0.7);

  // ---- the driver's list: four boxes, a line from each to its file; two crossed off; recipe cards; whole again
  const listOn = ease(C1.land + 0.15, C1.land + 0.6, t) * (1 - ease(SVC.on, SVC.on + 0.6, t));
  const crossA = ease(T.crossesOff - 0.05, T.crossesOff + 0.3, t) * (1 - ease(C3.cards, C3.cards + 0.4, t))
    + ease(M7.cross, M7.cross + 0.2, t) * (1 - ease(M7.cards, M7.cards + 0.3, t));
  const cardsA = ease(C3.cards, C3.cards + 0.4, t) * (1 - ease(C3.land + 0.2, C3.land + 0.6, t)) + ease(M7.cards, M7.cards + 0.3, t) * (1 - ease(M7.land + 0.15, M7.land + 0.5, t));
  const boxGone = (p: number) => (LOST.includes(p) ? Math.max(cardsA, 0) : 0);
  const pointsNew = (p: number) => LOST.includes(p) && (ease(C3.land, C3.land + 0.3, t) * (1 - ease(M7.reset + 0.1, M7.reset + 0.5, t)) + ease(M7.land, M7.land + 0.3, t)) > 0.5;
  const handOut = flash(t, T.handOut - 0.1, 0.1, 0.5, 0.5);
  const cut = (p: number) => (LOST.includes(p) ? ease(T.crossesOff + 0.1, T.crossesOff + 0.5, t) * (1 - ease(C3.land, C3.land + 0.3, t))
    + ease(M7.cross + 0.1, M7.cross + 0.4, t) * (1 - ease(M7.land, M7.land + 0.3, t)) + ease(M7.dies, M7.dies + 0.3, t) * (1 - ease(M7.cross + 0.1, M7.cross + 0.4, t)) * 0.6 : 0);
  if (listOn > 0.004) {
    const items: FieldItem[] = [];
    LIST.u.forEach((u, p) => {
      const crossed = LOST.includes(p) ? crossA : 0, gone = boxGone(p), lit = 0.6 * span(t, T.itsFiles - 0.1, T.written + 0.4, 0.3, 0.5) + 0.5 * paneWake;
      if (gone < 0.999) items.push({at: [u, LIST.v], w: LIST.w, d: LIST.d, gain: listOn * (1 - gone) * (1.4 + lit), tint: mixHex(AMBER, RED, crossed),
        blocks: [{at: [0, 0], w: LIST.w * 0.86, d: LIST.d * 0.7, h: 0.002, tint: mixHex(AMBER, RED, crossed), gain: listOn * (1 - gone) * (0.35 + 0.3 * lit)}]});
      if (crossed > 0.004) {
        const a: [number, number] = [u - LIST.w / 2 - 0.02, LIST.v - LIST.d / 2 - 0.02], b: [number, number] = [u + LIST.w / 2 + 0.02, LIST.v + LIST.d / 2 + 0.02];
        lines.push({key: `cross${p}a`, pts: [a, b], f: crossed, tint: RED, dash: false, w: 0.022, opacity: listOn, gain: 1.8},
          {key: `cross${p}b`, pts: [[a[0], b[1]], [b[0], a[1]]], f: crossed, tint: RED, dash: false, w: 0.022, opacity: listOn, gain: 1.8});
      }
      if (gone > 0.004) nodes.push({key: `recipe${p}`, at: [u, LIST.v], shape: 'card', show: listOn * gone, size: 0.24,
        lit: flash(t, T.recipe - 0.1, 0.15, 0.7, 0.6) + flash(t, C3.fly[0] - 0.1, 0.1, 0.3, 0.4)});
      // its line to its file
      const toNew = pointsNew(p), there = toNew ? remadeShow(p) : landed(p);
      const lineOn = listOn * there * (1 - cut(p)) * (1 - 0.5 * handOut * (LOST.includes(p) ? 1 : 0)) * (1 - ease(M7.reset + 0.1, M7.reset + 0.6, t));
      if (lineOn > 0.004) paths.push({key: `listLine${p}`, pts: [paneAt(L, u, LIST.v - LIST.d / 2, ON_PANE), fileTop(toNew ? 'new' : 'orig', p)], f: 1, tint: STEEL, dash: true,
        w: 0.008, opacity: lineOn * 0.85, gain: 0.9});
    });
    fields.push({key: 'driverList', on: 'pane', items, line: 0.008});
  }

  // ---- the third collect: two tasks fly from the recipe cards to executor 1's cores, read their pieces, write their files again
  const flyTasks = (fly: [number, number], fillAt: [number, number], amberAt: number, sinkAt: number, key: string, lead = 0) => REMAKE_P.forEach((p, j) => {
    const u = ease(fly[0] + 0.1 * j, fly[1] + 0.1 * j, t);
    const sinkU = ease(sinkAt + 0.06 * j, sinkAt + 0.5 + 0.06 * j, t);
    if (u < 0.004 || sinkU > 0.999) return;
    const from = paneAt(L, LIST.u[p], LIST.v, ON_PANE), to = slot(REMAKE_AT[j]), path = arc(from, to, 0.4);
    const fill = ease(fillAt[0], fillAt[1], t), amber = ease(amberAt, amberAt + 0.15, t);
    const look: PartLook = amber > 0.004 ? {...between(PART.working, PART.moving, amber), fill: 1, glow: 0.5 * (1 - amber)}
      : fill < 0.004 ? {...PART.planned, plan: 1} : {...between(PART.planned, PART.working, Math.min(1, fill * 3)), fill, glow: 1};
    const dest = fileAt(LIVE, 2 + j, 4, FOUR, 'data').at;
    const at = sinkU > 0.001 ? along(arc(to, [dest[0], dest[1] - 0.05, dest[2]], 0.25), sinkU) : u < 0.999 ? along(path, u) : to;
    parts.push(task(`${key}${p}`, at, look, sinkU > 0.001 ? lerp(1, 0.4, sinkU) : lerp(0.6, 1, u)));
    work[REMAKE_AT[j][0]][REMAKE_AT[j][1]] += u > 0.999 ? span(t, fillAt[0], amberAt, 0.2, 0.2) : 0;
    void lead;
  });
  flyTasks(C3.fly as [number, number], C3.fill as [number, number], C3.amber, C3.sink, 'remake');
  flyTasks(M7.fly as [number, number], [M7.fly[1] + 0.05, M7.amber - 0.05], M7.amber, M7.sink, 'remakeAgain');

  // 2025's drawer: the files of the two lost pieces lit, a thread from it to each task
  const Y = base.archive.length - 1;
  const openY = ease(T.eachReads - 0.1, T.piece + 0.3, t) * (1 - ease(T.otherTwo, T.otherTwo + 0.8, t));
  const pieceLit = ease(T.piece - 0.1, T.piece + 0.4, t) * (1 - ease(T.otherTwo, T.otherTwo + 0.6, t));
  const closeCost = ease(T.nowThird, T.nowThird + 0.8, t);
  const archive: ArchiveDrawerView[] = base.archive.map((d, i) => {
    if (i !== Y) return closeCost > 0.001 ? {...d, dim: lerp(d.dim, 0.55, closeCost)} : d;
    if (closeCost < 0.001) return d;
    const pull = lerp(d.pull, 0, closeCost) + L.drawer.pull * openY, keepCost = 1 - closeCost;
    const lit = Array.from({length: FILES25.length}, (_, s) => (LOST.includes(FILES25[s].piece) ? 0.9 : 0.12) * pieceLit);
    const picks = d.picks && keepCost > 0.004 ? {picks: d.picks.map((x) => ({...x, out: x.out * keepCost}))} : {};
    const {picks: _p, files: _f, rest: _r, ...plain} = d;
    void _p; void _f; void _r;
    return {...plain, pull, ...picks, ...((d.rest ?? 0) * keepCost > 0.004 ? {rest: (d.rest ?? 0) * keepCost} : {}),
      ...(pull > 0.004 ? {files: {n: FILES25.length, show: Math.max(d.files ? d.files.show * keepCost : 0, openY), lit: openY > 0.004 ? lit : (d.files?.lit ?? []).map((x) => x * keepCost)}} : {})};
  });
  const threadOn = span(t, T.piece, T.recipe + 0.3, 0.4, 0.5);
  if (threadOn > 0.004) REMAKE_P.forEach((p, j) => {
    const a: V3 = [drawerAt(L, Y)[0], 0.42, drawerAt(L, Y)[2] + L.drawer.pull * 0.55], b = slot(REMAKE_AT[j]);
    paths.push({key: `readPiece${p}`, pts: arc(a, [b[0], b[1] + 0.12, b[2]], 0.5), f: threadOn, tint: CYAN, dash: true, w: 0.012, gain: 1.2});
  });

  // the second stage on executor 2: it fetches all four files from executor 1's tray, the two old ones lit
  const fetchOn = span(t, C3.red[0] + 0.2, C3.red[1] - 0.1, 0.5, 0.5);
  if (fetchOn > 0.004) {
    const to = slot(RED3_AT), srcs: V3[] = [...originals[LIVE].map((p) => fileTop('orig', p)), ...REMAKE_P.map((p) => fileTop('new', p))];
    srcs.forEach((from, k) => {
      const pts = arc([from[0], from[1] + 0.05, from[2]], [to[0], to[1] + 0.06, to[2]], 0.55);
      paths.push({key: `fetch${k}`, pts, f: fetchOn, tint: AMBER, dash: false, w: 0.016, gain: 1.5});
      const flow = ease(C3.red[0] + 0.6, C3.red[0] + 0.9, t) * (1 - ease(C3.red[1] - 0.2, C3.red[1] + 0.2, t));
      if (flow > 0.004) for (let n = 0; n < 2; n++) {
        const u = (((t - C3.red[0]) * 0.5 + n / 2 + 0.13 * k) % 1 + 1) % 1;
        chips.push({key: `fetchBytes${k}-${n}`, at: along(pts, u), w: 0.08, d: 0.04, tint: AMBER, show: flow * Math.min(1, u * 8, (1 - u) * 8), lit: 0.6});
      }
    });
  }

  // ---- the whole machine: each executor in a steel outline (its machine); heartbeats to the pane; one goes silent; a clock
  const outlinesOn = ease(M7.reset + 0.2, M7.reset + 0.9, t) * still;
  const machineDark = (m: number) => (m === DEAD ? ease(M7.dies, M7.dies + 0.2, t) * (1 - ease(SVC.on, SVC.on + 0.6, t)) + ease(SVC.machine - 0.05, SVC.machine + 0.4, t) : 0);
  if (outlinesOn > 0.004) [0, 1].forEach((m) => {
    const dk = machineDark(m);
    paths.push({key: `machineEdge${m}`, pts: machineEdge(m), f: outlinesOn, tint: mixHex(STEEL, '#1d2830', 0.75 * dk), dash: false, w: 0.016, gain: 1.4 * (1 - 0.6 * dk)});
  });
  const beatsOn = ease(M7.reset + 0.5, M7.reset + 1.0, t) * (1 - ease(SVC.on - 0.4, SVC.on + 0.2, t));
  if (beatsOn > 0.004) [0, 1].forEach((m) => {
    const pts = beatPath(m), alive = m === DEAD ? 1 - ease(M7.dies - 0.05, M7.dies + 0.1, t) : 1;
    paths.push({key: `beatLine${m}`, pts, f: beatsOn, tint: STEEL, dash: true, w: 0.008, opacity: 0.6 * (0.35 + 0.65 * alive), gain: 0.9});
    for (let n = 0; n < 3; n++) {
      const t0 = M7.reset + 0.6 + n * 0.45 + 0.2 * m, period = 1.35, k = Math.floor((t - t0) / period);
      const emitted = t0 + k * period, u = (t - emitted) / 1.1;
      if (k < 0 || u > 1 || (m === DEAD && emitted > M7.dies)) continue;
      chips.push({key: `beat${m}-${n}`, at: along(pts, u), w: 0.05, d: 0.05, tint: STEEL, show: beatsOn * Math.min(1, u * 6, (1 - u) * 6), lit: 1});
    }
  });
  const clockOn = ease(T.noticed - 0.1, T.noticed + 0.4, t) * (1 - ease(M7.cross + 0.3, M7.cross + 0.8, t));
  if (clockOn > 0.004) {
    const turn = ease(T.heartbeats, T.minute + 0.35, t) + 0.15 * ease(T.minute + 0.35, T.without + 0.3, t);
    const c: [number, number] = [CLOCK.u, CLOCK.v], ring = (a0: number, a1: number, n = 48): [number, number][] =>
      Array.from({length: n + 1}, (_, k) => { const a = a0 + ((a1 - a0) * k) / n; return [c[0] + CLOCK.r * Math.sin(a), c[1] + CLOCK.r * Math.cos(a)]; });
    lines.push({key: 'clockFace', pts: ring(0, 2 * Math.PI), f: 1, tint: STEEL, dash: false, w: 0.01, opacity: clockOn * 0.45, gain: 0.9});
    if (turn > 0.004) lines.push({key: 'clockHand', pts: ring(0, 2 * Math.PI * Math.min(1, turn)), f: 1, tint: STEEL, dash: false, w: 0.03, opacity: clockOn, gain: 1.8});
    if (turn > 1.001) lines.push({key: 'clockMore', pts: ring(0, 2 * Math.PI * (turn - 1), 12), f: 1, tint: '#e8f4fb', dash: false, w: 0.045, opacity: clockOn, gain: 2.0});
  }

  // ---- the shuffle service: a steel box beside machine 0's tray that hands out its files
  const svcOn = ease(SVC.box, SVC.box + 0.5, t) * still, svcDark = ease(SVC.machine - 0.05, SVC.machine + 0.4, t);
  if (svcOn > 0.004) {
    const bx = SERVICE.x, bz = SERVICE.z;
    fields.push({key: 'shuffleService', on: 'table', line: lw, y: 0.02, items: [{at: [bx, bz], w: SERVICE.w, d: SERVICE.d, gain: svcOn * lerp(1.6, 0.35, svcDark), tint: STEEL,
      floor: 0.6 * svcOn, blocks: [{at: [0, 0], w: SERVICE.w * 0.6, d: SERVICE.d * 0.6, h: 0.004, tint: STEEL, gain: svcOn * lerp(0.9, 0.1, svcDark) * (1 + flash(t, SVC.serve, 0.12, 0.5, 0.6))}]}]});
    const serve = span(t, SVC.serve - 0.1, SVC.machine, 0.4, 0.4);
    if (serve > 0.004) originals[DEAD].forEach((p) => {
      const to = fileTop('orig', p);
      paths.push({key: `serve${p}`, pts: [[bx + SERVICE.w / 2, 0.05, bz], [to[0], 0.05, to[2] + 0.06], to], f: serve, tint: STEEL, dash: false, w: 0.01, gain: 1.3});
    });
  }

  // ---- the notebook
  const notebook = before.texts.find((x) => x.key === 'notebook')!;
  const cells = diesCells(t, T, notebook.cells ?? [], {c1: C1.done, c2: C2.done, act: ACT.map((r) => r.done), con: CON.done, c3: C3.done});

  // ---- the words
  const label = (key: string, text: string, opacity: number, at: V3, tint = NEUTRAL_TINT): TextView => ({key, at, style: 'count', align: 'center', text, tint, opacity});
  const tagDead = streamEndTexts().find((x) => x.key === `executorTag${DEAD}`)!;
  // executor 0's name: dim at the kill; "executor 2" once the new executor starts; "executor 0" again for the whole-machine run
  const name0 = (1 - 0.65 * ease(KILL, KILL + 0.2, t)) * (1 - ease(T.startsNew, T.startsNew + 0.3, t)) + ease(M7.reset + 0.35, M7.reset + 0.7, t) * (1 - 0.65 * ease(M7.dies, M7.dies + 0.2, t))
    * (1 - ease(SVC.on - 0.2, SVC.on, t)) + ease(SVC.on + 0.2, SVC.on + 0.6, t) * (1 - 0.65 * ease(SVC.exec, SVC.exec + 0.3, t)) * (1 - 0.5 * svcDark);
  const name2 = ease(T.inPlace - 0.2, T.inPlace + 0.2, t) * (1 - ease(M7.reset, M7.reset + 0.3, t));
  const nameDead = lerp(name0, 1, after);
  const texts: TextView[] = [
    {...notebook, cells},
    ...before.texts.filter((x) => x.key !== 'notebook' && !['kb170', 'mb34', 'mb30', 'times200'].includes(x.key) && x.key !== `executorTag${DEAD}`).map((x) => {
      if (x.key === `yearText${Y}`) { const z = drawerAt(L, Y)[2] + 0.04; return closeCost > 0.001 || openY > 0.001 ? {...x, at: [x.at[0], x.at[1], lerp(x.at[2], z, closeCost) + L.drawer.pull * openY] as V3} : x; }
      if (x.key.startsWith('yearText')) return closeCost > 0.001 ? {...x, opacity: lerp(x.opacity, 0.67, closeCost)} : x;
      return x;
    }),
    ...(clear < 0.999 ? before.texts.filter((x) => ['kb170', 'mb34', 'mb30', 'times200'].includes(x.key)).map((x) => ({...x, opacity: x.opacity * (1 - clear)})) : []),
    {...tagDead, opacity: tagDead.opacity * nameDead},
    {...tagDead, key: 'executorTagNew', text: `executor ${TRIAL.newExecutors[0]}`, opacity: tagDead.opacity * name2},
    label('skipped', 'skipped', span(t, T.skipped - 0.1, T.notEvery - 0.2, 0.3, 0.4), [0, 0.9, 0.3], KEPT_TINT),
    {key: 'serviceName', at: [SERVICE.x - SERVICE.w / 2, 0.02, SERVICE.z - SERVICE.d / 2] as V3, dx: -14, dy: -26, style: 'tag', align: 'right', text: 'shuffle service', tint: NEUTRAL_TINT,
      opacity: ease(SVC.box, SVC.box + 0.5, t) * (1 - 0.6 * svcDark) * still},
  ];

  const pane = {...base.pane!, lit: Math.min(1, base.pane!.lit + 0.45 * paneWake), lines: [...base.pane!.lines, ...lines], nodes: [...base.pane!.nodes, ...nodes]};
  const spark: SparkState = {...base, pane, archive, sheets, parts,
    machines: machines(L, {tray: () => 1, work: (m, c) => Math.min(1, work[m][c]), dark: (m) => (m === DEAD ? Math.min(1, dark0) * 0.85 : 0)}),
    ...(fields.length ? {fields} : {}), ...(paths.length ? {paths} : {}), ...(chips.length ? {chips} : {})};
  if (!fields.length) delete spark.fields;
  if (!paths.length) delete spark.paths;
  if (!chips.length) delete spark.chips;
  return sparkModel(spark, texts.filter((x) => x.opacity > 0.004 || x.key === 'notebook'));
}

// ---- small geometry
const CLOCK = {u: -1.75, v: 1.25, r: 0.2};
const SERVICE = {x: machineAt(L, 0)[0] - 0.52, z: TRAY.back + TRAY.deep * 0.42, w: 0.22, d: 0.22};
export function trayEdgePts(m: number): Pick<PathView, 'pts' | 'f' | 'tint' | 'dash' | 'w' | 'gain'> {
  const x = machineAt(L, m)[0], y = TRAY.floor + 0.015, z0 = TRAY.back - 0.02, z1 = TRAY.back + TRAY.deep + 0.02, hw = 0.31;
  return {pts: [[x - hw, y, z0], [x + hw, y, z0], [x + hw, y, z1], [x - hw, y, z1], [x - hw, y, z0]], f: 1, tint: AMBER, dash: false, w: 0.02, gain: 2.0};
}
/** A line round a bench's top. */
export function benchEdge(m: number): V3[] {
  const x = machineAt(L, m)[0], hw = L.bench.w / 2 + 0.03, z0 = L.benchZ - L.bench.d / 2 - 0.03, z1 = L.benchZ + L.bench.d / 2 + 0.03, y = L.bench.h + 0.01;
  return [[x - hw, y, z0], [x + hw, y, z0], [x + hw, y, z1], [x - hw, y, z1], [x - hw, y, z0]];
}
/** A machine's outline on the table: its bench, its tray and its name. */
function machineEdge(m: number): V3[] {
  const x = machineAt(L, m)[0], hw = L.bench.w / 2 + 0.1, z0 = L.benchZ - L.bench.d / 2 - 0.12, z1 = 2.05, y = 0.015;   // in front of the executors' names
  return [[x - hw, y, z1], [x - hw, y, z0], [x + hw, y, z0], [x + hw, y, z1], [x - hw, y, z1]];
}
/** A heartbeat's way: from the back of a machine up to the pane's foot, over it. */
function beatPath(m: number): V3[] {
  const x = machineAt(L, m)[0], a: V3 = [x, L.bench.h + 0.05, L.benchZ - L.bench.d / 2 + 0.06], b = paneAt(L, x * 1.6, 0.06, ON_PANE);
  return [a, [lerp(a[0], b[0], 0.5), 1.25, lerp(a[2], b[2], 0.45)], b];
}

// ---- the notebook: the totals' definitions; the collects, the three actions and Spark Connect's collect; the third collect
const COLLECT = TRIAL.first.cells[0].code;
function diesCells(t: number, T: DiesTimes, before: NotebookCell[], done: {c1: number; c2: number; act: number[]; con: number; c3: number}): NotebookCell[] {
  const typing = (from: number, to: number) => { const ty = ease(from, to, t); return {type: ty, ...(ty > 0.004 && ty < 0.999 ? {cursor: 1} : {})}; };
  const grow = (a: number) => { const g = ease(a, a + 0.4, t); return {show: g, ...(g < 0.999 ? {grow: g} : {})}; };
  const away = ease(T.nowThird + 0.1, T.nowThird + 0.7, t), unfocus = 1 - ease(T.nowThird - 0.05, T.nowThird + 0.4, t);
  // the totals' cell stays; the read and the filter above it and the two writes below it give way (the notebook must hold seven)
  const cells: NotebookCell[] = [];
  before.forEach((c, k) => {
    const keep = c.code.startsWith('totals = ');
    if (!keep && away > 0.999) return;
    cells.push({...c, ...(keep ? {} : {show: c.show * (1 - away), ...(away > 0.001 ? {grow: 1 - away} : {})}), ...(c.focus !== undefined ? {focus: c.focus * unfocus} : {})});
    void k;
  });
  const run = (a: number, b: number) => ({run: span(t, a, b, 0.15), done: ease(b, b + 0.25, t)});
  if (t > T.collect1 - 0.06) cells.push({code: COLLECT, ...grow(T.collect1 - 0.05), ...typing(T.collect1 + 0.1, T.collect1 + 0.55), kind: 'work',
    ...run(T.collect1 + 0.6, done.c1), out: secs(TRIAL.first.cells[0].seconds), focus: span(t, T.collect1, T.second - 0.2, 0.3)});
  if (t > T.second - 0.06) cells.push({code: COLLECT, ...grow(T.second - 0.05), ...typing(T.second + 0.1, T.second + 0.55), kind: 'work',
    ...run(T.second + 0.6, done.c2), out: secs(TRIAL.again.cells[0].seconds), focus: span(t, T.second, T.notEvery - 0.2, 0.3)});
  const gone = ease(T.nowKill + 0.1, T.nowKill + 0.7, t);
  const lateCell = (c: NotebookCell): NotebookCell => (gone > 0.001 ? {...c, show: c.show * (1 - gone), grow: Math.min(c.grow ?? 1, 1 - gone)} : c);
  if (gone < 0.999) {
    const at = [T.count - 0.1, T.show - 0.1, T.write - 0.15], typed = [0.35, 0.35, 0.7];
    ACTIONS.forEach((a, k) => {
      if (t > at[k] - 0.01) cells.push(lateCell({code: a.code, ...grow(at[k]), ...typing(at[k] + 0.05, at[k] + 0.05 + typed[k]), kind: 'work',
        ...run(done.act[k] - 0.7, done.act[k]), out: secs(a.seconds), focus: span(t, at[k], T.soDoes - 0.2, 0.3)}));
    });
    if (t > T.soDoes - 0.06) cells.push(lateCell({code: 'totals.collect()', ...grow(T.soDoes - 0.05), ...typing(T.soDoes + 0.1, T.soDoes + 0.5), kind: 'work',
      ...run(done.con - 0.6, done.con), out: secs(CONNECT_SECONDS), note: {text: 'Spark Connect', tint: NEUTRAL_TINT, on: ease(T.connect - 0.15, T.connect + 0.2, t)},
      focus: span(t, T.soDoes, T.nowKill, 0.3)}));
  }
  if (t > T.collect3 - 0.06) cells.push({code: COLLECT, ...grow(T.collect3 - 0.05), ...typing(T.collect3 + 0.1, T.collect3 + 0.55), kind: 'work',
    ...run(T.runsAgain - 0.1, done.c3), out: secs(TRIAL.after.cells[0].seconds), focus: span(t, T.collect3, T.wholeMachine - 0.2, 0.3),
    ...(t > T.exactly - 0.1 ? {note: {text: 'exactly the same', tint: KEPT_TINT, on: ease(T.exactly - 0.05, T.exactly + 0.3, t)}} : {})});
  return cells;
}
