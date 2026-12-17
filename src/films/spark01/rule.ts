import {boomCamera, cueTime, ease, type CamPose, type Word} from '../../story/kit';
import type {ModelState, NotebookCell, TextView} from '../../story/model';
import {COLUMNS, L, Y2025, sparkModel} from './stage';
import {WIDE_VIEW} from './cells';
import {fixCamera, fixState} from './fix';
import type {Spark01Times} from './times';

// Scene 7, Rule: the rule in three lines, under the notebook, each lit with what it names. It starts on Fix's last picture.
//   "So why is a notebook fast until the last cell?"         the first three cells' times light, then the last's
//   "A transformation adds a step to the plan."               the line, in the plan's pale violet; the three cells and the
//                                                             plan's steps light
//   "An action runs the plan."                                the line, in the work's pale cyan; the write's cell burns, the
//                                                             plan burns, the cores light
//   "And every action runs it again, from the files, reading only what it needs."   the line, in the cost's pale amber;
//                                                             the read's reach lights, 2025's drawer opens, the other nine
//                                                             dim; its four columns lift; then all settles

export type RuleTimes = Record<'start' | 'fast' | 'last' | 'transformation' | 'step' | 'action' | 'runs' | 'every' | 'again' | 'files' | 'reading'
  | 'needs' | 'end', number>;
export function ruleTimes(words: Word[], start: number, end: number): RuleTimes {
  const c = (phrase: string, which = 0) => cueTime(words, phrase, start, which);
  return {
    start, fast: c('So why is a notebook fast', 5), last: c('until the last cell', 2), transformation: c('A transformation adds a step'),
    step: c('A transformation adds a step', 4), action: c('An action runs the plan'), runs: c('An action runs the plan', 2),
    every: c('And every action runs it again'), again: c('And every action runs it again', 5), files: c('from the files reading', 2),
    reading: c('reading only what it needs'), needs: c('reading only what it needs', 4), end,
  };
}

const span = (t: number, a: number, b: number, len = 0.35) => ease(a, a + len, t) * (1 - ease(b, b + len, t));
const flash = (t: number, a: number, up = 0.08, hold = 0.14, down = 0.35) => ease(a, a + up, t) * (1 - ease(a + up + hold, a + up + hold + down, t));

// ---- the camera holds on the whole model
export const ruleCamera = (t: number, S: Spark01Times): CamPose =>
  boomCamera([{t: S.rule.start, ...fixCamera(S.fix.end, S).key}, {t: S.rule.end, ...WIDE_VIEW, az: WIDE_VIEW.az - 0.22 * (S.rule.end - S.rule.start)}], t);

/** The rule's lines, under the notebook (the third sentence in two lines), and the tint of what each names. */
export const RULE = [
  {text: 'A transformation adds a step to the plan.', tint: '#e9e2ff'},
  {text: 'An action runs the plan.', tint: '#c9f3ff'},
  {text: 'And every action runs it again, from the files,', tint: '#ffe0b8'},
  {text: 'reading only what it needs.', tint: '#ffe0b8'},
];
export const ruleLine = (k: number, opacity: number): TextView =>
  ({key: `rule${k}`, at: [0, 0, 0], screen: [112, 878 + 42 * k], style: 'line', align: 'left', text: RULE[k].text, tint: RULE[k].tint, opacity});

export function ruleState(t: number, S: Spark01Times): ModelState {
  const T = S.rule, F = fixState(S.fix.end, S), base = F.spark![0];
  const on = [T.transformation, T.action, T.every, T.reading].map((a) => ease(a - 0.1, a + 0.45, t));
  // the plan: its steps for the first line; it burns for the second; its reach for the third
  const steps = span(t, T.transformation + 0.1, T.action - 0.5, 0.4), burn = span(t, T.runs - 0.1, T.every - 0.4, 0.3);
  const reach = span(t, T.again - 0.1, T.needs + 0.6, 0.4);
  const pane = {...base.pane!, lit: (base.pane!.lit ?? 0.34) + 0.3 * burn,
    lines: base.pane!.lines.map((l) => ({...l, gain: (l.gain ?? 1.7) + 0.9 * (l.key === 'writeFoot' || l.key === 'writeReach' ? Math.max(burn, reach) : burn)})),
    nodes: base.pane!.nodes.map((n, k) => ({...n, lit: Math.max(n.lit ?? 0, k < 2 ? steps : 0, burn)}))};
  // the third line: 2025's drawer opens, the other nine dim, its four columns lift; all settles before Next
  const open = ease(T.files - 0.2, T.files + 0.6, t) * (1 - ease(T.needs + 0.7, T.end - 0.3, t));
  const lifted = ease(T.reading, T.reading + 0.6, t) * (1 - ease(T.needs + 0.5, T.needs + 1.0, t));
  const pruned = ease(T.files, T.files + 0.8, t) * (1 - ease(T.needs + 0.7, T.end - 0.3, t));
  const spark = {...base, pane,
    machines: base.machines.map((m) => ({...m, slots: m.slots.map((s) => ({...s, work: Math.max(s.work, 0.8 * span(t, T.runs + 0.05, T.every - 0.5, 0.25))}))})),
    archive: base.archive.map((d, i) => (i === Y2025 ? {...d, pull: L.drawer.pull * open, ...(lifted > 0.004 ? {picks: COLUMNS.map((_, k) => ({i: k, out: lifted}))} : {})}
      : {...d, dim: Math.max(d.dim, pruned)})),
  };
  const texts: TextView[] = F.texts.filter((x) => x.opacity > 0.004 || x.key === 'notebook').map((x): TextView => {
    if (x.key === 'notebook') return {...x, cells: x.cells!.map((c, k): NotebookCell => {
      if (c.show < 0.004) return c;
      const quick = k < 3, write = c.code.startsWith('clean.write');
      const outLit = quick ? flash(t, T.fast - 0.1, 0.25, 0.9, 0.8) : write ? span(t, T.last - 0.1, T.transformation - 0.6, 0.3) : 0;
      const focus = quick ? span(t, T.transformation + 0.1, T.action - 0.5) : write ? span(t, T.action - 0.05, T.every - 0.4) : 0;
      const run = write ? 0.9 * span(t, T.runs - 0.05, T.every - 0.5, 0.2) : 0;
      return {...c, outLit: Math.max(c.outLit ?? 0, outLit), focus: Math.max(c.focus ?? 0, focus), ...(run > 0.004 ? {run} : {})};
    })};
    if (x.key.startsWith('yearText')) {                            // a pruned year's name dims with its drawer, and 2025's moves with it
      const i = Number(x.key.slice(8));
      return i === Y2025 ? {...x, at: [x.at[0], x.at[1], x.at[2] + L.drawer.pull * open]} : {...x, opacity: x.opacity * (1 - 0.6 * pruned)};
    }
    return x;
  });
  texts.push(...RULE.map((_, k) => ruleLine(k, on[k])));
  return sparkModel(spark, texts.filter((x) => x.opacity > 0.004 || x.key === 'notebook'));
}
