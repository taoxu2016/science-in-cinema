import {boomCamera, cueTime, ease, mixHex, type CamPose, type Word} from '../../story/kit';
import {CYAN, MONEY, type ModelState, type TextView} from '../../story/model';
import {PAPER, VIOLET, type FieldItem, type FieldView, type PaneLine, type PathView, type SparkState, type View} from '../../story/spark/model';
import {drawerEdge, flash, gaugeH, gaugeLines} from './parts';
import {FILE_ESTIMATE} from './run';
import {COST_VIEW, paneWord, sparkModel, viewAt} from './stage';
import {ruleState} from './rule';
import UI from '../../../public/spark05/ui.json';
import type {Spark05Times} from './times';

// Scene 10, Next: what comes next, skew (Episode 06). It starts on Rule's last picture (the rule's lines where the notebook stood,
// the card green, the file under it, the gauge's 8.7 KB hairline).
//   "Here every store has exactly two hundred receipts in twenty twenty-five."   the rule's lines go, the card is plain again and
//                                                  the gauge goes; on the pane, 2,000 thin bars stand side by side, one for each
//                                                  store's receipts in 2025, all the same height: "200 receipts"; 2025's drawer
//                                                  glows on "twenty twenty-five"
//   "What if one store had far more than all the rest?"   on "far more than all the rest" one bar rises far above the others and
//                                                  off the pane, dashed violet: only supposed (nothing in the run has it)
//   "Why is one Spark task taking forever?"        the question, in the question style, where the rule stood
//   "That is the next episode."                    the picture holds to the end

export type NextTimes = Record<'start' | 'here' | 'every' | 'twoHundred' | 'receipts' | 'y2025' | 'whatIf' | 'far' | 'rest' | 'why' | 'taking' | 'next' | 'end', number>;
export function nextTimes(words: Word[], start: number, end: number): NextTimes {
  const c = (phrase: string, which = 0) => cueTime(words, phrase, start, which);
  return {start, here: c('Here every store has exactly'), every: c('every store has exactly'), twoHundred: c('exactly two hundred receipts', 1),
    receipts: c('two hundred receipts in', 2), y2025: c('receipts in twenty twenty-five', 2), whatIf: c('What if one store had far more'),
    far: c('had far more than all the rest', 1), rest: c('than all the rest', 3), why: c('Why is one Spark task taking forever'),
    taking: c('task taking forever', 1), next: c('That is the next episode'), end};
}

// ---- the camera holds Cost's view
export function nextCamera(t: number, S: Spark05Times): CamPose {
  const T = S.next, v = (time: number, view: View) => viewAt(T.start, time, view);
  return boomCamera([v(T.start, COST_VIEW), v(T.end, COST_VIEW)], t);
}

// ---- Rule's last picture, computed once for a table of times
let memo: {S: Spark05Times; state: ModelState} | null = null;
export const ruleEnd = (S: Spark05Times) => (memo && memo.S === S ? memo.state : (memo = {S, state: ruleState(S.rule.end, S)}).state);

// ---- the receipts per store in 2025 (the demo counted them: every one of the 2,000 stores has exactly 200), one thin bar each,
// side by side on the pane, in a band across its lower half
const PER_STORE = (UI.directory as unknown as {receiptsPerStore2025: {min: number; max: number; stores: number}}).receiptsPerStore2025;
if (PER_STORE.min !== 200 || PER_STORE.max !== 200 || PER_STORE.stores !== 2000) throw new Error('Episode 5, Next: not every store has exactly 200 receipts in 2025');
export const BARS = {n: PER_STORE.stores, u0: -2.45, u1: 2.45, v0: 0.42, h: 0.36, w: 0.0019};
const PITCH = (BARS.u1 - BARS.u0) / BARS.n;
const barU = (g: number) => BARS.u0 + (g + 0.5) * PITCH;
/** The store that, only supposed, has far more: one bar right of the middle (any would do; none in the run is). */
const TALL = 1270, TALL_TOP = 3.6, TALL_W = 0.05;
/** The band: each bar a thin block of light standing on the band's foot, `grown` 0..1 (they rise left to right). */
function bars(grown: (g: number) => number): FieldView | null {
  const items: FieldItem[] = [];
  for (let g = 0; g < BARS.n; g++) {
    const f = grown(g);
    if (f < 0.004) continue;
    const h = BARS.h * f;
    items.push({at: [barU(g), BARS.v0 + h / 2], w: BARS.w, d: h, gain: 0, blocks: [{at: [0, 0], w: BARS.w, d: h, h: 0.002, tint: CYAN, gain: 0.42}]});
  }
  return items.length ? {key: 'storeBars', on: 'pane', items} : null;
}

export function nextState(t: number, S: Spark05Times): ModelState {
  const T = S.next, before = ruleEnd(S), base = before.spark![0];
  const paths: PathView[] = [], paneLines: PaneLine[] = [], fields: FieldView[] = [];

  // -- the rule's picture goes: the card is plain again; the gauge goes
  const clear = ease(T.start + 0.1, T.start + 0.8, t);
  const sheets = (base.sheets ?? []).map((s) => {
    if (s.key !== 'card' || clear < 0.0005) return s;
    const {tint: _tint, glow: _glow, ...plain} = s;
    void _tint; void _glow;
    return clear > 0.999 ? plain : {...s, tint: mixHex(s.tint ?? MONEY, PAPER, clear)};
  });
  if (clear < 0.999) paneLines.push(...gaugeLines({level: 1, h: gaugeH(FILE_ESTIMATE), bar: 1, barLit: 0.6}).map((x) => (clear > 0.0005 ? {...x, opacity: (x.opacity ?? 1) * (1 - clear)} : x)));

  // -- 2,000 bars, all the same height, rising left to right on "every store has exactly"; 2025's drawer glows on "twenty twenty-five"
  const band = bars((g) => ease(T.every - 0.1 + 0.7 * (g / BARS.n), T.every + 0.25 + 0.7 * (g / BARS.n), t));
  if (band) fields.push(band);
  // their tops, all at one height: a line of light along them, drawn as they stand
  const tops = ease(T.every + 0.15, T.every + 0.95, t);
  if (tops > 0.004) paneLines.push({key: 'barTops', pts: [[BARS.u0, BARS.v0 + BARS.h], [BARS.u1, BARS.v0 + BARS.h]], f: tops, tint: CYAN, dash: false, w: 0.012, gain: 1.5});
  const year = flash(t, T.y2025 - 0.1, 0.15, 0.9, 0.6);
  if (year > 0.004) paths.push(drawerEdge(year));

  // -- "far more than all the rest": one bar rises far above the others and off the pane, dashed violet (only supposed)
  const rise = ease(T.far - 0.1, T.rest + 0.2, t);
  if (rise > 0.004) {
    const u = barU(TALL), top = BARS.v0 + BARS.h + (TALL_TOP - BARS.v0 - BARS.h) * rise, a = u - TALL_W / 2, b = u + TALL_W / 2;
    paneLines.push({key: 'tallBar', pts: [[a, BARS.v0], [a, top], [b, top], [b, BARS.v0]], f: 1, tint: VIOLET, dash: true, w: 0.012, gain: 1.8, on: 0.05, off: 0.035});
  }

  // -- the words: the rule's lines go; "200 receipts"; the question where the rule stood
  const on = (a: number) => ease(a - 0.1, a + 0.45, t);
  const texts: TextView[] = [
    ...before.texts.filter((x) => !x.key.startsWith('rule') && !['gaugeLimit', 'estimateFile'].includes(x.key)),
    ...before.texts.filter((x) => x.key.startsWith('rule') || ['gaugeLimit', 'estimateFile'].includes(x.key)).map((x) => ({...x, opacity: x.opacity * (1 - clear)})),
    paneWord('receiptsEach', BARS.u0, BARS.v0 + BARS.h + 0.13, '200 receipts', on(T.receipts), {align: 'left'}),
    question(0, on(T.why)),
    question(1, on(T.taking)),
  ];

  const spark: SparkState = {
    ...base,
    sheets,
    pane: {...base.pane!, lines: paneLines, nodes: []},
    ...(fields.length ? {fields} : {}),
    ...(paths.length ? {paths} : {}),
  };
  if (!fields.length) delete spark.fields;
  if (!paths.length) delete spark.paths;
  return sparkModel(spark, texts.filter((x) => x.opacity > 0.004 || x.key === 'notebook'));
}

// ---- the question, in the question style (the serif), where the rule stood, in two lines (Episode 4's)
const QUESTION = [{text: 'Why is one Spark task', y: 470}, {text: 'taking forever?', y: 542}];
const question = (k: number, opacity: number): TextView =>
  ({key: `question${k}`, at: [0, 0, 0], screen: [112, QUESTION[k].y], style: 'serif', align: 'left', text: QUESTION[k].text, opacity});
