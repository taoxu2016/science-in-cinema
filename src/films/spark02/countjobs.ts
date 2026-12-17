import type {TextView, V3} from '../../story/model';
import {MONEY, paneAt, type PaneLine, type PathView} from '../../story/spark/model';
import {BOX_V, CUT_HALF, CUT_V, L, PLAN_U, countPlan} from './stage';
import {FRAME1, NEUTRAL, frame2} from './stages';

// Spark series, Episode 2: the count's picture that Proof makes ready behind the UI and Rule lights, part by part.
// The count as Jobs left it, before the write: the plan with its exchange, cut; the two stages; the two jobs, the second
// with its lower part skipped. Proof makes this ready behind the UI; Rule lights its parts.
const JOB_U = {first: -0.4, second: 0.2}, LOW: [number, number] = [0.22, 1.24], WHOLE_TOP = 2.02;
export type CountJobsLight = {plan: number; cut: number; exchange: number; frames: number; jobs: number};
export function countJobsTable(l: CountJobsLight = {plan: 0, cut: 0, exchange: 0, frames: 0, jobs: 0}, k = 1): {lines: PaneLine[]; nodes: ReturnType<typeof countPlan>['nodes']; paths: PathView[]} {
  const op = (x: Partial<PaneLine>) => (k < 0.999 ? {...x, opacity: (x.opacity ?? 1) * k} : x);
  const cp = countPlan({ex: 1, lit: (s) => Math.max(l.plan, s === 'exchange' ? l.exchange : 0)});
  const lines: PaneLine[] = [
    ...cp.lines.map((x) => op(x) as PaneLine),
    op({key: 'cut', pts: [[-CUT_HALF, CUT_V], [PLAN_U - 0.1, CUT_V]], f: 1, tint: NEUTRAL, dash: false, w: 0.02, gain: 1.25 + 0.8 * l.cut}) as PaneLine,
    op({key: 'job1', pts: [[JOB_U.first + 0.12, LOW[1]], [JOB_U.first, LOW[1]], [JOB_U.first, LOW[0]], [JOB_U.first + 0.12, LOW[0]]], f: 1, tint: NEUTRAL, dash: false, w: 0.022, gain: 1.25 + 0.9 * l.jobs}) as PaneLine,
    op({key: 'job2top', pts: [[JOB_U.second + 0.12, WHOLE_TOP], [JOB_U.second, WHOLE_TOP], [JOB_U.second, LOW[1]]], f: 1, tint: NEUTRAL, dash: false, w: 0.022, gain: 1.25 + 0.9 * l.jobs}) as PaneLine,
    op({key: 'job2low', pts: [[JOB_U.second, LOW[1]], [JOB_U.second, LOW[0]], [JOB_U.second + 0.12, LOW[0]]], f: 1, tint: MONEY, dash: true, w: 0.022, gain: 1.65 + 0.9 * l.jobs}) as PaneLine,
  ];
  const nodes = k < 0.999 ? cp.nodes.map((n) => ({...n, show: n.show * k})) : cp.nodes;
  const paths: PathView[] = [
    {key: 'frame1', pts: FRAME1, f: 1, tint: NEUTRAL, dash: false, w: 0.018, gain: 1.05 + 0.9 * l.frames, ...(k < 0.999 ? {opacity: k} : {})},
    {key: 'frame2', pts: frame2(L.bench.h + 0.06), f: 1, tint: NEUTRAL, dash: false, w: 0.018, gain: 1.05 + 0.9 * l.frames, ...(k < 0.999 ? {opacity: k} : {})},
  ];
  return {lines, nodes, paths};
}
/** The words on the pane that go with it: the stages, the two jobs, "skipped". */
export function countJobsWords(k = 1, lit: {cut?: number; jobs?: number} = {}): TextView[] {
  const w = (key: string, at: V3, text: string, tint: string, opacity: number, align: 'left' | 'center' = 'center'): TextView => ({key, at, style: 'tag', align, text, tint, opacity});
  const bright = (base: string, x = 0) => (x > 0.004 ? '#ffffff' : base);
  return [
    w('stageLower', paneAt(L, -2.3, BOX_V.map - 0.06, 0.03), 'stage', bright(NEUTRAL, lit.cut), k, 'left'),
    w('stageUpper', paneAt(L, -2.3, BOX_V.add - 0.06, 0.03), 'stage', bright(NEUTRAL, lit.cut), k, 'left'),
    w('job1Word', paneAt(L, JOB_U.first - 0.42, 0.73, 0.03), 'job', bright(NEUTRAL, lit.jobs), k),
    w('job2Word', paneAt(L, JOB_U.second - 0.42, 1.66, 0.03), 'job', bright(NEUTRAL, lit.jobs), k),
    w('skipped', paneAt(L, JOB_U.second + 0.6, 0.73, 0.03), 'skipped', '#c9f7da', k),
  ];
}

