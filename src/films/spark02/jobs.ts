import {boomCamera, cueTime, ease, type CamPose, type Word} from '../../story/kit';
import type {BeamView, ModelState, TextView, V3} from '../../story/model';
import {AMBER, CYAN, MAGENTA, MONEY, PART, VIOLET, archive, between, chip, chipAt, machines, paneAt, planPane, yearLabels,
  type ChipView, type PaneLine, type PartLook, type PartView, type PathView, type SheetView, type View} from '../../story/spark/model';
import {ADD_AT, BOX_V, CUT_HALF, CUT_V, L, MAP_AT, PLAN_U, WRITE_AT, YEAR0, Y2025, countPlan, driverEndCells, driverTag, executorTags, fileAt,
  notebookText, planLabels, sparkModel, viewAt, writeLabels, writePlan} from './stage';
import {ADD_SLOT, FRAME1, FRAMES, FRAME_Y, NEUTRAL, along, arc, frame2, slot, task} from './stages';
import type {Spark02Times} from './times';

// Scene 5, Jobs: why one count is two jobs. It starts on Stages' last picture: the pane and the table, both stage frames, the
// green number, "stage" on the plan's two parts, no notebook.
//   "Now, why two jobs?"                                          the table clears: the green number and "4 tasks" go
//   "By default, Spark uses adaptive query execution."            "adaptive query execution" on the pane, in AQE's magenta
//   "It runs a plan up to each shuffle,"                          the plan above the cut fades (not planned yet), and the
//                                                                 second frame with it; the first stage runs, and leaves its
//                                                                 four numbers, amber: written down
//   "checks what came out,"                                       a magenta light passes over the four numbers
//   "and only then plans the rest, with real sizes instead of guesses."   the plan above the cut comes back; the second
//                                                                 frame comes back dashed (planned); the numbers light
//   "So the count's first stage ran as a job of its own."          a bracket beside the plan's lower part: "job"
//   "The driver checked what that stage had written, planned the second stage, and ran it as the second job."
//                                                                 the magenta light again; the second frame lights; a second
//                                                                 bracket, the whole plan: "job"; the second stage runs: copies
//                                                                 of the numbers cross (the four stay where they were written),
//                                                                 and one task adds them into a green number
//   "That job lists the first stage too, because it needs that stage's numbers. They were already written, so the stage
//    is skipped."                                                 the second bracket's lower part, then the four numbers, light;
//                                                                 on "skipped" that part turns green and dashed, "skipped", and
//                                                                 the first stage's frame on the table turns green (kept, reused)
//   "Two jobs, one trip to the files."                            both brackets; the read's tie to 2025, once
//   "Turn adaptive query execution off, and the same count is one job, with the same two stages."
//                                                                 the setting, as Spark lists it: spark.sql.adaptive.enabled,
//                                                                 false; the first bracket goes and the second is whole again;
//                                                                 the two stages light
//   "And the write needs no shuffle at all: one job, one stage, four tasks, and four new files."
//                                                                 the count's picture goes; the write's plan, uncut; one
//                                                                 bracket, "job"; the frame round the four cores, "stage";
//                                                                 four tasks fill (2025's drawer opens); four files in front
// The jobs and stages are the run's (public/spark02/ui.json): the count's jobs 25 and 26, stage 32 skipped; with AQE off, one
// job of the same two stages; the write's job 27, one stage of four tasks, placed on the executors as the run placed them.

export type JobsTimes = Record<'start' | 'why' | 'aqe' | 'runs' | 'checks' | 'plansRest' | 'real' | 'jobOwn' | 'checked' | 'planned' | 'secondJob'
  | 'lists' | 'needs' | 'already' | 'skipped' | 'twoJobs' | 'oneTrip' | 'turnOff' | 'oneJob' | 'twoStages' | 'write' | 'noShuffle' | 'wJob'
  | 'wStage' | 'wTasks' | 'wFiles' | 'end', number>;
export function jobsTimes(words: Word[], start: number, end: number): JobsTimes {
  const c = (phrase: string, which = 0) => cueTime(words, phrase, start, which);
  return {
    start, why: c('Now why two jobs'), aqe: c('Spark uses adaptive query execution', 2), runs: c('It runs a plan up to each shuffle', 1),
    checks: c('checks what came out'), plansRest: c('and only then plans the rest', 3), real: c('with real sizes instead of guesses', 1),
    jobOwn: c('ran as a job of its own', 3), checked: c('The driver checked what that stage', 2), planned: c('planned the second stage'),
    secondJob: c('and ran it as the second job', 5), lists: c('That job lists the first stage too', 2), needs: c("because it needs that stage's numbers", 2),
    already: c('They were already written', 2), skipped: c('so the stage is skipped', 4), twoJobs: c('Two jobs one trip to the files'),
    oneTrip: c('one trip to the files'), turnOff: c('Turn adaptive query execution off'), oneJob: c('the same count is one job', 4),
    twoStages: c('with the same two stages', 3), write: c('And the write needs no shuffle', 2), noShuffle: c('needs no shuffle at all', 1),
    wJob: c('one job one stage four tasks'), wStage: c('one job one stage four tasks', 2), wTasks: c('one stage four tasks', 2), wFiles: c('and four new files', 1), end,
  };
}

const span = (t: number, a: number, b: number, len = 0.35) => ease(a, a + len, t) * (1 - ease(b, b + len, t));
const flash = (t: number, a: number, up = 0.12, hold = 0.4, down = 0.6) => ease(a, a + up, t) * (1 - ease(a + up + hold, a + up + hold + down, t));
/** A line on the pane faded to k (kept exactly as it was while whole, so the scene starts on Stages' last picture). */
const fade = (l: PaneLine, k: number): PaneLine => (k >= 0.999 ? l : {...l, opacity: (l.opacity ?? 1) * k});

// ---- when things happen
/** The first stage runs once more, up to the shuffle, as "It runs a plan up to each shuffle" is said. */
const run1At = (T: JobsTimes) => T.runs + 0.3;
/** The second stage runs as "the second job". */
const run2At = (T: JobsTimes) => T.secondJob - 0.05;
/** The count's picture goes as the write comes. */
const goneAt = (T: JobsTimes) => T.write - 0.1;

// ---- the jobs, as brackets on the pane: a line beside the part of the plan each job ran, ticks pointing at the plan
const JOB_U = {first: -0.4, second: 0.2}, LOW: [number, number] = [0.22, 1.24], WHOLE_TOP = 2.02;
const bracket = (key: string, u: number, v0: number, v1: number, f: number, o: Partial<PaneLine> = {}): PaneLine =>
  ({key, pts: [[u + 0.12, v1], [u, v1], [u, v0], [u + 0.12, v0]], f, tint: NEUTRAL, dash: false, w: 0.022, gain: 1.25, ...o});
const AQE_AT = paneAt(L, -0.35, 2.06, 0.03);

// ---- the camera: the pane and the table (Stages' last view); a little further back for the write's files
const WRITE_VIEW: View = {target: [0.35, 0.95, -0.75], az: 5, el: 25, dist: 14.4};
export function jobsCamera(t: number, S: Spark02Times): CamPose {
  const T = S.jobs, v = (time: number, view: View) => viewAt(T.start, time, view);
  return boomCamera([{t: T.start, ...FRAMES}, v(T.write - 0.2, FRAMES), v(T.wTasks, WRITE_VIEW), v(T.end, WRITE_VIEW)], t);
}

export function jobsState(t: number, S: Spark02Times): ModelState {
  const T = S.jobs;
  const parts: PartView[] = [], chips: ChipView[] = [], paths: PathView[] = [], beams: BeamView[] = [], sheets: SheetView[] = [];
  const work = [[0, 0], [0, 0]];
  const busy = (mc: [number, number], x: number) => { work[mc[0]][mc[1]] = Math.max(work[mc[0]][mc[1]], x); };
  const gone = ease(goneAt(T), goneAt(T) + 0.7, t), count = 1 - gone, clear0 = ease(T.why - 0.1, T.why + 0.6, t);

  // the count's plan: the part above the cut fades while it is "not planned yet"
  const notYet = ease(T.runs - 0.1, T.runs + 0.45, t) * (1 - ease(T.plansRest - 0.1, T.plansRest + 0.55, t)), upper = 1 - 0.8 * notYet;
  const r1 = run1At(T), r2 = run2At(T);
  const lit = (s: 'read' | 'count' | 'exchange' | 'add') => Math.max(
    s === 'read' ? flash(t, T.oneTrip - 0.1, 0.12, 0.5, 0.7) : 0,
    s === 'read' || s === 'count' ? span(t, r1 - 0.1, r1 + 1.0, 0.25) : 0,
    s === 'add' ? Math.max(span(t, r2, r2 + 1.4, 0.25), 0.6 * flash(t, T.planned - 0.1, 0.15, 0.6, 0.6)) : 0);
  const cp = countPlan({lit, ex: 1});
  const lines: PaneLine[] = cp.lines.map((l) => fade(l, (l.key === 'countStem2b' ? upper : 1) * count));
  const nodes = cp.nodes.map((n) => {
    const k = (n.key === 'stepAdd' ? upper : 1) * count;
    return k >= 0.999 ? n : {...n, show: n.show * k};
  });
  lines.push(fade({key: 'cut', pts: [[-CUT_HALF, CUT_V], [PLAN_U - 0.1, CUT_V]], f: 1, tint: NEUTRAL, dash: false, w: 0.02, gain: 1.25 + 0.7 * flash(t, T.twoStages - 0.1, 0.15, 0.5, 0.6)}, count));

  // the jobs: the first (its lower part), the second (the whole plan; its lower part skipped)
  const firstJob = ease(T.jobOwn - 0.15, T.jobOwn + 0.55, t), secondJob = ease(T.secondJob - 0.15, T.secondJob + 0.6, t);
  const firstGoes = ease(T.oneJob - 0.15, T.oneJob + 0.45, t), skip = ease(T.skipped - 0.1, T.skipped + 0.4, t) * (1 - firstGoes);
  const both = flash(t, T.twoJobs - 0.1, 0.12, 0.5, 0.6);
  if (firstJob > 0.004) lines.push(bracket('job1', JOB_U.first, LOW[0], LOW[1], firstJob, {gain: 1.25 + 0.9 * both, ...((1 - firstGoes) * count < 0.999 ? {opacity: (1 - firstGoes) * count} : {})}));
  if (secondJob > 0.004) {
    const lists = flash(t, T.lists - 0.1, 0.15, 0.7, 0.6), op = count < 0.999 ? {opacity: count} : {};
    lines.push({key: 'job2top', pts: [[JOB_U.second + 0.12, WHOLE_TOP], [JOB_U.second, WHOLE_TOP], [JOB_U.second, LOW[1]]], f: secondJob, tint: NEUTRAL, dash: false, w: 0.022, gain: 1.25 + 0.9 * both, ...op});
    lines.push({key: 'job2low', pts: [[JOB_U.second, LOW[1]], [JOB_U.second, LOW[0]], [JOB_U.second + 0.12, LOW[0]]], f: secondJob, tint: skip > 0.5 ? MONEY : NEUTRAL, dash: skip > 0.5,
      w: 0.022, gain: 1.25 + 0.9 * Math.max(both, lists) + 0.4 * skip, ...op});
  }

  // the table: the first stage runs once more, up to the shuffle, and leaves four numbers, written down (amber), which stay
  const run1 = span(t, r1, r1 + 1.0, 0.15), checkAt = [T.checks, T.checked];
  [0, 1, 2, 3].forEach((k) => {
    const mc = MAP_AT[k], fill = ease(r1 + 0.05 * k, r1 + 0.6 + 0.05 * k, t), sink = ease(r1 + 0.7 + 0.05 * k, r1 + 1.05 + 0.05 * k, t);
    if (fill > 0.004 && sink < 0.999) {
      const look: PartLook = {...between(PART.planned, PART.working, Math.min(1, fill * 3)), fill: fill * (1 - sink), glow: 1 - sink};
      parts.push(task(`run${k}`, slot(mc), look));
    }
    busy(mc, span(t, r1 + 0.05 * k, r1 + 0.95, 0.15));
    const made = ease(r1 + 0.85 + 0.05 * k, r1 + 1.2 + 0.05 * k, t) * count;
    const checked = Math.max(...checkAt.map((a) => flash(t, a + 0.15 * k, 0.08, 0.25, 0.4)));
    if (made > 0.004) chips.push({...chip(L, mc[0], mc[1], 1, 3, {show: made, tint: AMBER,
      lit: 0.5 * checked + 0.6 * flash(t, T.real - 0.1 + 0.06 * k, 0.1, 0.3, 0.5) + 0.6 * flash(t, T.needs - 0.1, 0.12, 0.6, 0.6) + 0.4 * span(t, T.already - 0.1, T.skipped + 0.6, 0.3)}), key: `written${k}`});
    // the driver checks what was written: a magenta light round each number in turn
    checkAt.forEach((a, j) => {
      const on = flash(t, a + 0.15 * k, 0.08, 0.25, 0.4) * made;
      if (on > 0.004) {
        const c = chipAt(L, mc[0], mc[1], 1, 3), y = FRAME_Y + 0.01, w = 0.22, d = 0.16;
        paths.push({key: `check${j}-${k}`, pts: [[c[0] - w, y, c[2] - d], [c[0] + w, y, c[2] - d], [c[0] + w, y, c[2] + d], [c[0] - w, y, c[2] + d], [c[0] - w, y, c[2] - d]],
          f: 1, tint: MAGENTA, dash: false, w: 0.02, opacity: on, gain: 1.6});
      }
    });
    // the second stage: a copy of each number crosses to the adding task; the number itself stays where it was written
    const local = mc[0] === ADD_AT[0] && mc[1] === ADD_AT[1];
    if (!local) {
      const go = ease(r2 + 0.1 + 0.08 * k, r2 + 0.9 + 0.08 * k, t), path = arc(slot(mc), ADD_SLOT, 0.42);
      if (go > 0.004 && go < 0.999) { const at = along(path, go); chips.push({...chip(L, mc[0], mc[1], 1, 3, {show: 1, tint: AMBER, lit: 0.5, at: [at[0], at[1] + 0.012, at[2]]}), key: `copy${k}`}); }
      if (go > 0.004) beams.push({key: `cross${k}`, from: [slot(mc)[0], L.bench.h + 0.03, slot(mc)[2]], to: [ADD_SLOT[0], L.bench.h + 0.03, ADD_SLOT[2]], f: go,
        opacity: 0.9 * (1 - ease(r2 + 1.2, r2 + 2.0, t)) * count, lift: 0.42, gain: 1.7, tint: AMBER});
    }
  });
  // the adding task, and its green number (in front of the written one on its core)
  const addFill = ease(r2 + 0.85, r2 + 1.15, t), addDone = ease(r2 + 1.2, r2 + 1.5, t);
  if (addFill > 0.004 && addDone < 0.999) parts.push(task('add', ADD_SLOT, {...PART.working, fill: addFill * (1 - addDone), glow: 1 - addDone}));
  busy(ADD_AT, span(t, r2 + 0.85, r2 + 1.4, 0.15));
  const total = ease(r2 + 1.3, r2 + 1.65, t) * count;
  if (total > 0.004) chips.push({...chip(L, ADD_AT[0], ADD_AT[1], 2, 3, {show: total, tint: MONEY, lit: 0.6 * flash(t, r2 + 1.35, 0.15, 0.4, 0.7)}), key: 'total3'});
  // Stages' green number goes as the question is asked
  if (clear0 < 0.999) chips.push({...chip(L, ADD_AT[0], ADD_AT[1], 1, 3, {show: 1 - clear0, tint: MONEY, lit: 0}), key: 'total2'});

  // the frames: the first stage's (cyan as it runs; green while it is the skipped stage; the write's stage at the end), the
  // second's (faded while not planned yet; dashed violet once planned; cyan as it runs)
  const twoStages = flash(t, T.twoStages - 0.1, 0.15, 0.5, 0.6), wRun = span(t, T.wTasks - 0.1, T.wFiles + 0.3, 0.2);
  const green = skip * (1 - gone);
  paths.push({key: 'frame1', pts: FRAME1, f: 1, tint: run1 > 0.5 || wRun > 0.5 ? CYAN : green > 0.5 ? MONEY : NEUTRAL, dash: false, w: 0.018,
    gain: 1.05 + 0.9 * Math.max(twoStages, flash(t, T.wStage - 0.1, 0.15, 0.6, 0.6), 0.5 * run1, 0.5 * wRun) + 0.35 * green});
  const planned = t >= T.plansRest - 0.1 && t < r2, running2 = span(t, r2, r2 + 1.3, 0.15);
  const f2 = (1 - 0.85 * notYet) * count;
  if (f2 > 0.004) paths.push({key: 'frame2', pts: frame2(L.bench.h + 0.06), f: 1, tint: planned ? VIOLET : running2 > 0.5 ? CYAN : NEUTRAL, dash: planned, w: 0.018,
    gain: (planned ? 1.3 : 1.05) + 0.9 * Math.max(twoStages, 0.5 * running2, 0.7 * flash(t, T.planned - 0.1, 0.15, 0.6, 0.6)), ...(f2 < 0.999 ? {opacity: f2} : {})});

  // the write: its plan, uncut; one job; one stage; four tasks on the cores the run used; four files in front of them
  const wf = ease(T.noShuffle - 0.1, T.noShuffle + 0.8, t);
  let wNodes: typeof nodes = [];
  if (wf > 0.004) {
    const wp = writePlan({f: wf, lit: (s) => (s === 'read' ? span(t, T.wTasks - 0.1, T.wFiles - 0.2, 0.25) : s === 'write' ? span(t, T.wFiles - 0.2, T.wFiles + 0.8, 0.25) : 0)});
    lines.push(...wp.lines); wNodes = wp.nodes;
    const wj = ease(T.wJob - 0.15, T.wJob + 0.55, t);
    if (wj > 0.004) lines.push(bracket('jobW', JOB_U.second, LOW[0], 1.5, wj));
  }
  [0, 1, 2, 3].forEach((k) => {
    const mc = WRITE_AT[k], fill = ease(T.wTasks - 0.1 + 0.08 * k, T.wTasks + 0.55 + 0.08 * k, t), file = ease(T.wFiles - 0.1 + 0.1 * k, T.wFiles + 0.45 + 0.1 * k, t);
    if (fill > 0.004 && file < 0.999) parts.push(task(`write${k}`, slot(mc), {...between(PART.planned, PART.working, Math.min(1, fill * 3)), fill: fill * (1 - file), glow: 1 - file}));
    busy(mc, span(t, T.wTasks - 0.1 + 0.08 * k, T.wFiles + 0.2 + 0.1 * k, 0.15));
    if (file > 0.004) sheets.push({key: `file${k}`, at: fileAt(mc), w: 0.36, h: 0.46, show: file, stand: 0.22, tint: MONEY, glow: 0.5 * flash(t, T.wFiles + 0.1 * k, 0.12, 0.3, 0.6)});
  });

  // 2025's drawer: a little open while the first stage reads it again, and while the write reads it
  const open = Math.max(0.55 * span(t, r1 - 0.15, r1 + 0.8, 0.3), 0.6 * span(t, T.wTasks - 0.2, T.wFiles - 0.1, 0.35));
  const spark = {
    machines: machines(L, {work: (m, c) => work[m][c]}), parts,
    archive: archive(L, {pull: (i) => (i === Y2025 ? L.drawer.pull * open : 0), dim: (i) => (i === Y2025 ? 0 : 0.55 * open), rest: (i) => (i === Y2025 && open > 0.004 ? 1 : 0)}),
    pane: planPane(L, 0.34, lines, [...nodes, ...wNodes]), chips, paths, sheets,
  };

  // the words
  const word = (key: string, at: V3, text: string, tint: string, opacity: number, o: Partial<TextView> = {}): TextView => ({key, at, style: 'tag', text, tint, opacity, ...o});
  const aqe = ease(T.aqe - 0.08, T.aqe + 0.45, t) * (1 - ease(T.turnOff - 0.25, T.turnOff + 0.1, t));
  const pill = ease(T.turnOff + 0.15, T.turnOff + 0.55, t) * (1 - ease(T.write - 0.2, T.write + 0.4, t));
  const stageWord = (key: string, v: number, opacity: number): TextView => ({key, at: paneAt(L, -2.3, v, 0.03), style: 'tag', align: 'left', text: 'stage', tint: NEUTRAL, opacity});
  const texts: TextView[] = [
    notebookText(driverEndCells(), 0),
    ...yearLabels(L, YEAR0, {pull: (i) => spark.archive[i].pull, opacity: (i) => 1 - 0.6 * spark.archive[i].dim}),
    ...planLabels({ex: 1}).map((x) => ({...x, opacity: x.opacity * (x.key === 'step_add' ? upper : 1) * count})),
    ...(wf > 0.004 ? writeLabels(wf) : []),
    driverTag(1), ...executorTags(1),
    stageWord('stageLower', BOX_V.map - 0.06, 1),
    stageWord('stageUpper', BOX_V.add - 0.06, (1 - 0.75 * notYet) * count),
    {key: 'fourTasks', at: [FRAME1[2][0] + 0.24, FRAME_Y + 0.02, slot(MAP_AT[0])[2]], style: 'tag', align: 'left', text: '4 tasks', tint: '#d7e3ea', opacity: 1 - clear0},
    word('aqe', AQE_AT, 'adaptive query execution', MAGENTA, aqe),
    {key: 'aqePill', at: AQE_AT, style: 'pill', text: 'spark.sql.adaptive.enabled', sub: 'false', tint: MAGENTA, opacity: pill},
    word('job1Word', paneAt(L, JOB_U.first - 0.42, 0.73, 0.03), 'job', NEUTRAL, firstJob * (1 - firstGoes) * count),
    word('job2Word', paneAt(L, JOB_U.second - 0.42, 1.66, 0.03), 'job', NEUTRAL, secondJob * count),
    word('skipped', paneAt(L, JOB_U.second + 0.6, 0.73, 0.03), 'skipped', '#c9f7da', skip * count),
    word('jobWWord', paneAt(L, JOB_U.second - 0.42, 0.86, 0.03), 'job', NEUTRAL, ease(T.wJob - 0.1, T.wJob + 0.4, t)),
  ];
  return {...sparkModel(spark, texts.filter((x) => x.opacity > 0.004 || x.key === 'notebook')), beams};
}
