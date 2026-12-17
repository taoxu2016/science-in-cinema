import {boomCamera, clamp, cueTime, ease, lerp, type CamKey, type CamPose, type Word} from '../../story/kit';
import type {ModelState, NotebookCell, TextView, V3} from '../../story/model';
import {MONEY, PART, archive, between, drawerAt, machines, paneAt, partition, planPane, slotAt, yearLabels,
  type PaneLine, type PaneNode, type SheetView, type SparkState, type View} from '../../story/spark/model';
import {CODE, L, ROWS, SOURCE_HALF, SOURCE_V, STEPS, STEP_U, STEP_V, TIMES, Y2025, YEAR0, notebookText, secs, sparkModel} from './stage';
import type {Spark01Times} from './times';

// Scene 1, Cells (the style test: code beside the model). The hook, in real time. Scenes Still and Action replay it slowly.
//   "Episode 0 ended where Spark starts: with the plan."             the plan pane, alone in the dark, lights
//   "from your side of the screen: a notebook"                       a notebook slides in on the left, pinned to the screen
//   "Our archive is Episode 0's, in small"                           ten drawers light under the pane
//   "four million receipts, stored as Parquet"                       "4,000,000 receipts"; "Parquet" beside the archive
//   "Ten years, one drawer for each year"                            the years light in turn, 2016 to 2025
//   "and four columns in every drawer"                               the first drawer opens: four columns, the note nine tenths of it
//   "And one machine, with four cores."                              one machine rises; its four core lights in turn
//   "Four cells." ... "The fourth writes the result to new files."   four cells, each typed as it is described
//   "Run them. The first three ... a tenth of a second."             each runs in a blink: its edge flashes violet (it only planned),
//                                                                    a step of the plan appears on the pane; the table does not move
//   "The fourth takes most of a second."                             the write runs for its real 0.70 s: its edge burns cyan; four
//                                                                    partitions fill on the cores, cross in amber and land as four files
//   "On our small archive, all of that is a blink ... the cell you wait for."   the fourth cell is the one lit
//   "Why?"                                                           "Why?"
// Still begins by clearing the notebook's outputs and running the cells again, one at a time.

export type CellsTimes = Record<'start' | 'spark' | 'plan' | 'here' | 'side' | 'notebook' | 'archive' | 'million' | 'parquet' | 'ten' | 'each'
  | 'columns' | 'machine' | 'cores' | 'four' | 'c1' | 'c2' | 'c3' | 'c4' | 'run' | 'three' | 'tenth' | 'fourth' | 'small' | 'blink' | 'real'
  | 'quick' | 'last' | 'why' | 'end', number>;
export function cellsTimes(words: Word[], start: number, end: number): CellsTimes {
  const c = (phrase: string, which = 0) => cueTime(words, phrase, start, which);
  return {
    start, spark: c('where Spark starts', 1), plan: c('with the plan', 2), here: c('Here is what that'), side: c('your side of the screen', 1),
    notebook: c('a notebook', 1), archive: c('Our archive is'), million: c('four million receipts'), parquet: c('stored as Parquet', 2),
    ten: c('Ten years'), each: c('one drawer for each year'), columns: c('four columns in every', 1), machine: c('And one machine', 1),
    cores: c('with four cores', 1), four: c('Four cells'), c1: c('The first reads'), c2: c('The second keeps'), c3: c('The third pulls'),
    c4: c('The fourth writes'), run: c('Run them'), three: c('The first three together'), tenth: c('a tenth of a second', 1),
    fourth: c('The fourth takes', 1), small: c('On our small archive'), blink: c('is a blink', 2), real: c('On a real one'), quick: c('the first three would', 1),
    last: c('and the last would', 2), why: c('Why'), end,
  };
}

// ---- when things happen
/** When cell k (0..2) runs, after "Run them": one after another, a breath apart so the eye can follow. */
const runAt = (T: CellsTimes, k: number) => T.run + 0.2 + 0.42 * k;
/** The write: it starts on "fourth" and takes its real time (0.70 s in the run drawn). */
const writeAt = (T: CellsTimes) => T.fourth + 0.05;
const WRITE = TIMES[3];
/** A flash: up over `up`, held for `hold`, down over `down`. */
const flash = (t: number, a: number, up = 0.08, hold = 0.14, down = 0.35) => ease(a, a + up, t) * (1 - ease(a + up + hold, a + up + hold + down, t));
/** When each cell is typed, and how long it takes (its characters at about 45 a second, at most its sentence). */
const typeSpan = (T: CellsTimes, k: number): [number, number] => {
  const a = [T.c1, T.c2, T.c3, T.c4][k] + 0.25, next = [T.c2, T.c3, T.c4, T.run][k];
  return [a, Math.min(a + CODE[k].length / 45, next - 0.4)];
};

// ---- where things are
const FILE_Z = 1.72;                                            // the new files lie in front of the machine, one in front of each core
const fileAt = (c: number): V3 => [slotAt(L, 0, c)[0], 0.02, FILE_Z];
const FRONT: V3 = [0, 0.2, 1.35];                               // where the count of receipts stands, before the machine rises

// ---- the camera: the pane alone; then the whole model on the right, the notebook on the left
const PANE_FAR: View = {target: [0.1, 2.05, -3.45], az: 1.5, el: 10.5, dist: 12.6}, PANE_VIEW: View = {target: [0.1, 2.05, -3.45], az: 3, el: 10, dist: 11.4};
/** The whole model on the right, framed into x 860..1868 of the frame; the notebook has the left. */
export const WIDE_VIEW: View = {target: [-2.23, 1.07, -0.8], az: 10, el: 18, dist: 15.64};
export const DRAWER_VIEW: View = {target: [drawerAt(L, Y2025)[0] + 0.16, 0.12, L.archiveZ + 0.66], az: 12, el: 47, dist: 4.1};   // down into 2025's drawer, opened
const NEAR_VIEW: View = {target: [-2.0, 1.02, -0.72], az: 9, el: 17.5, dist: 14.7};    // a little nearer for "Why?"
const view = (T: CellsTimes, t: number, v: View): CamKey => ({t, ...v, az: v.az - 0.22 * (t - T.start)});
export function cellsCamera(t: number, S: Spark01Times): CamPose {
  const T = S.cells;
  return boomCamera([
    {t: T.start, ...PANE_FAR},
    view(T, T.here - 0.1, PANE_VIEW), view(T, T.archive + 0.4, WIDE_VIEW),
    view(T, T.each + 0.55, WIDE_VIEW), view(T, T.columns + 0.15, DRAWER_VIEW), view(T, T.machine - 1.15, DRAWER_VIEW), view(T, T.machine + 0.1, WIDE_VIEW),
    view(T, T.real, WIDE_VIEW), view(T, T.why + 0.4, NEAR_VIEW), view(T, T.end, NEAR_VIEW),
  ], t);
}

// ---- the model
export function cellsSpark(t: number, S: Spark01Times): SparkState {
  const T = S.cells;
  // the pane: its frame draws itself through "where Spark starts: with the plan"; the glass comes, dim (as Episode 0's pane
  // before it holds a whole plan); it brightens a little while the write runs the plan
  const paneShow = ease(T.start, T.start + 0.5, t), draw = ease(T.start + 0.1, T.plan + 0.55, t);
  // the plan: a step for each cell as it runs (the write's on top as it runs); while the write runs, the plan's lines burn
  const stepOn = (k: number) => (k < 3 ? ease(runAt(T, k) + 0.08, runAt(T, k) + 0.5, t) : ease(writeAt(T), writeAt(T) + 0.35, t));
  const running = flash(t, writeAt(T), 0.1, WRITE - 0.1, 0.6);
  const paneLit = 0.34 * ease(T.plan + 0.2, T.plan + 1.3, t) + 0.3 * running;
  const lines: PaneLine[] = [
    {key: 'sourceL', pts: [[STEP_U, SOURCE_V], [-SOURCE_HALF, SOURCE_V]], f: ease(runAt(T, 0) + 0.1, runAt(T, 0) + 0.75, t), w: 0.024, gain: 1.7 + 0.9 * running},
    {key: 'sourceR', pts: [[STEP_U, SOURCE_V], [SOURCE_HALF, SOURCE_V]], f: ease(runAt(T, 0) + 0.1, runAt(T, 0) + 0.75, t), w: 0.024, gain: 1.7 + 0.9 * running},
    {key: 'stem0', pts: [[STEP_U, SOURCE_V], [STEP_U, STEP_V[0] - 0.08]], f: stepOn(0), gain: 1.7 + 0.9 * running},
    ...[1, 2, 3].map((k) => ({key: `stem${k}`, pts: [[STEP_U, STEP_V[k - 1] + 0.08], [STEP_U, STEP_V[k] - 0.08]] as [number, number][], f: stepOn(k), gain: 1.7 + 0.9 * running})),
  ];
  const nodes: PaneNode[] = STEPS.map((_, k) => ({key: `step${k}`, at: [STEP_U, STEP_V[k]] as [number, number], shape: 'dot' as const, show: stepOn(k), lit: running}));
  // the archive: ten drawers light under the pane; the years in turn; the first drawer opens to show its four columns
  const there = ease(T.here + 0.3, T.notebook + 0.6, t);           // in the dark under the pane, as the camera pulls back
  const drawerOn = (i: number) => ease(T.archive + 0.15 + 0.07 * i, T.archive + 1.15 + 0.07 * i, t);
  const yearLit = (i: number) => ease(T.ten + 0.05 + 0.21 * i, T.ten + 0.35 + 0.21 * i, t);
  const shown = L.drawer.pull * ease(T.columns - 0.2, T.columns + 0.85, t) * (1 - ease(T.machine - 1.0, T.machine - 0.2, t));   // 2025's, to show four columns
  // the write, in a blink: 2025's drawer gives a little; four partitions fill on the cores, cross in amber, land as files
  const w0 = writeAt(T), fillUp = ease(w0 + 0.04, w0 + 0.3, t), go = ease(w0 + 0.3, w0 + 0.78, t), land = ease(w0 + 0.62, w0 + 0.95, t);
  const give = 0.32 * ease(w0, w0 + 0.16, t) * (1 - ease(w0 + 0.26, w0 + 0.7, t));
  const parts = t < w0 || land > 0.999 ? [] : [0, 1, 2, 3].map((c) => {
    const from = slotAt(L, 0, c), to = fileAt(c), e = go, lift = Math.sin(Math.PI * e) * 0.35;
    const at: V3 = [lerp(from[0], to[0], e), lerp(from[1], to[1], e) + lift, lerp(from[2], to[2], e)];
    const look = go < 0.02 ? {...PART.working, fill: fillUp} : between(PART.working, PART.moving, ease(0, 0.35, go));
    return partition(L, 0, c, {...look, fill: (look.fill ?? 1) * (1 - 0.6 * go) * (1 - land)}, at);
  });
  const files: SheetView[] = [0, 1, 2, 3].map((c) => ({key: `file${c}`, at: fileAt(c), w: 0.36, h: 0.46, show: land, stand: 0.22, tint: MONEY, glow: 0.8 * (1 - ease(w0 + 1.0, w0 + 2.2, t))}));
  // the machine: up on "one machine"; its cores light in turn on "four cores", then at work only while the write runs
  const up = ease(T.machine, T.machine + 1.0, t);
  const coreBlink = (c: number) => flash(t, T.cores + 0.45 + 0.2 * c, 0.08, 0.1, 0.3);
  const tinyJob = (c: number) => (c === 0 ? 0.4 * flash(t, runAt(T, 0) + 0.05, 0.05, 0.06, 0.25) : 0);   // the read's one small task
  const working = ease(w0 + 0.04, w0 + 0.2, t) * (1 - ease(w0 + WRITE - 0.05, w0 + WRITE + 0.45, t));
  return {
    machines: machines(L, {show: up, work: (_m, c) => Math.max(coreBlink(c), tinyJob(c), working)}),
    parts,
    archive: archive(L, {
      show: there,
      dim: (i) => 1 - drawerOn(i) * (0.55 + 0.45 * yearLit(i)),
      pull: (i) => (i === Y2025 ? Math.max(shown, give) : 0),
      sweep: lerp(0, L.cols, clamp((t - T.columns - 0.25) / 1.1)),
    }),
    pane: {...planPane(L, paneLit, lines, nodes, paneShow), draw},
    sheets: land > 0.004 ? files : [],
  };
}

// ---- the notebook and the words
function cellsNotebook(t: number, T: CellsTimes): NotebookCell[] {
  const blink = (a: number) => (Math.floor((t - a) / 0.53) % 2 === 0 ? 1 : 0.15);
  return CODE.map((code, k) => {
    const [ta, tb] = typeSpan(T, k);
    const show = k === 0 ? ease(T.notebook - 0.1, T.notebook + 0.45, t) : ease(T.four - 0.05 + 0.13 * k, T.four + 0.4 + 0.13 * k, t);
    const type = ease(ta, tb, t) ** 0.85;
    const next = k < 3 ? typeSpan(T, k + 1)[0] : T.run;
    // the cursor waits in the first cell from "a notebook", then rides along each cell as it is typed
    const cursorOn = (k === 0 ? t >= T.notebook + 0.2 : t >= ta) && t < next - 0.05 ? (t >= ta && t < tb ? 1 : blink(k === 0 && t < ta ? T.notebook : tb)) : 0;
    const said = [T.c1, T.c2, T.c3, T.c4][k], focus = ease(said - 0.1, said + 0.35, t) * (1 - ease(next - 0.25, next + 0.3, t));
    if (k < 3) {
      const r = runAt(T, k);
      return {code, show, type, cursor: cursorOn, focus, kind: 'plan' as const, run: flash(t, r, 0.06, 0.1, 0.45), done: ease(r + 0.08, r + 0.3, t), out: secs(TIMES[k]),
        outLit: Math.max(flash(t, T.tenth - 0.15, 0.25, 0.7, 0.8), flash(t, T.quick - 0.1, 0.3, 0.9, 0.8))};
    }
    // the write: counted up in real time while it runs
    const w0 = writeAt(T), ran = clamp(t - w0, 0, WRITE);
    return {code, show, type, cursor: cursorOn, kind: 'work' as const, run: flash(t, w0, 0.06, WRITE - 0.06, 0.6), done: ease(w0 - 0.01, w0 + 0.04, t), out: secs(ran),
      outLit: Math.max((t < w0 + WRITE ? 1 : 0) * ease(w0 - 0.01, w0 + 0.04, t) + (1 - ease(w0 + WRITE, w0 + WRITE + 0.8, t)) * (t >= w0 + WRITE ? 1 : 0), ease(T.last + 0.1, T.last + 0.6, t)),
      focus: Math.max(focus, ease(T.last - 0.05, T.last + 0.5, t))};
  });
}

export function cellsState(t: number, S: Spark01Times): ModelState {
  const T = S.cells, spark = cellsSpark(t, S);
  const yearOn = (i: number) => ease(T.ten + 0.05 + 0.21 * i, T.ten + 0.35 + 0.21 * i, t);      // "Ten years, one drawer for each year": in turn
  // the notebook slides in from your side; it steps back while the camera looks over the table (it is empty yet), and
  // comes forward on "Four cells"
  const slide = ease(T.side - 0.2, T.notebook + 0.3, t);
  const away = ease(T.archive + 0.2, T.archive + 1.4, t), close = ease(T.each + 0.45, T.columns + 0.1, t) * (1 - ease(T.machine - 0.3, T.machine + 0.9, t));
  const level = lerp(1 - 0.58 * away - 0.42 * close, 1, ease(T.four - 0.55, T.four + 0.1, t));
  const nb = {...notebookText(cellsNotebook(t, T), slide * level), dx: -70 * (1 - slide)};
  const stepLabels: TextView[] = STEPS.map((name, k) => ({key: `stepText${k}`, at: paneAt(L, STEP_U + 0.2, STEP_V[k], 0.03), style: 'count', align: 'left', text: name, tint: '#e9e2ff',
    opacity: spark.pane!.nodes[k].show}));
  const texts: TextView[] = [
    nb,
    ...yearLabels(L, YEAR0, {pull: (i) => spark.archive[i].pull, opacity: (i) => yearOn(i) * (spark.archive[i].show ?? 1)}),
    {key: 'rows', at: FRONT, style: 'tally', text: ROWS.toLocaleString('en-US'), sub: 'receipts', tint: '#d7e3ea',
      opacity: ease(T.million - 0.05, T.million + 0.45, t) * (1 - ease(T.ten + 0.9, T.ten + 1.7, t))},
    {key: 'parquet', at: FRONT, dy: 92, style: 'tag', text: 'Parquet', tint: '#c9d8e0',
      opacity: ease(T.parquet - 0.1, T.parquet + 0.45, t) * (1 - ease(T.ten + 0.9, T.ten + 1.7, t))},
    ...stepLabels,
    {key: 'why', at: [0, 0, 0], screen: [112, 880], style: 'quote', align: 'left', text: 'Why?', opacity: ease(T.why - 0.05, T.why + 0.6, t)},
  ];
  return sparkModel(spark, texts);
}
