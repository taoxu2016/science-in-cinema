import {boomCamera, cueTime, ease, type CamPose, type Word} from '../../story/kit';
import type {ModelState, TextView} from '../../story/model';
import {AMBER, machines, planPane, type FieldView, type PartView, type SheetView, type SparkState, type View} from '../../story/spark/model';
import {EXEC, L, ON_MAP, sparkModel, viewAt} from './stage';
import {RULE_VIEW, onePartition, partitionsField, ruleState} from './rule';
import type {Spark03Times} from './times';

// Scene 9, Next: where AQE's partitions were, and the next episode's questions. It starts on Rule's last picture.
//   "Adaptive query execution could merge those two hundred partitions"   the rule's lines and the folders go; the two hundred
//                                                                   partitions come back in front of the executors, are checked
//                                                                   in magenta, and fold into AQE's one
//   "because the first stage had already written them,"             the one partition goes; the camera comes down to the
//                                                                   executors, and each one's disk tray pulls out: in it, the
//                                                                   files the first stage's tasks wrote there, in amber (two
//                                                                   tasks ran on each executor). The executors' names step
//                                                                   forward with the trays
//   "on the executors' disks."                                      the files glow
//   "What is in those files?" …                                     the three questions, where the rule stood, each on its
//                                                                   words; on "files" the files glow again
//   "That is the next episode."                                     the picture holds to the end

export type NextTimes = Record<'start' | 'merge' | 'partitions' | 'first' | 'written' | 'disks' | 'what' | 'files' | 'why' | 'andWhat' | 'end', number>;
export function nextTimes(words: Word[], start: number, end: number): NextTimes {
  const c = (phrase: string, which = 0) => cueTime(words, phrase, start, which);
  return {start, merge: c('could merge those two hundred', 1), partitions: c('those two hundred partitions', 3), first: c('because the first stage had', 2),
    written: c('had already written them', 2), disks: c("on the executors' disks", 3), what: c('What is in those files'), files: c('What is in those files', 4),
    why: c('Why is moving them so expensive'), andWhat: c('And what happens when a machine'), end};
}

const flash = (t: number, a: number, up = 0.12, hold = 0.45, down = 0.6) => ease(a, a + up, t) * (1 - ease(a + up + hold, a + up + hold + down, t));

// ---- the camera: Rule's view for the fold, then down to the executors, the questions' column left clear
export const NEXT_VIEW: View = {target: [-1.3, 0.75, 1.0], az: 8, el: 27, dist: 10};
const MOVE = (T: NextTimes) => [T.first + 0.45, T.written + 0.5] as const;
export function nextCamera(t: number, S: Spark03Times): CamPose {
  const T = S.next, v = (time: number, view: View) => viewAt(T.start, time, view), [m0, m1] = MOVE(T);
  return boomCamera([{t: T.start, ...RULE_VIEW}, v(m0, RULE_VIEW), v(m1, NEXT_VIEW), v(T.end, NEXT_VIEW)], t);
}

// ---- the trays: each executor's disk, pulled out, with the files the first stage's tasks wrote there. The kit's tray: its
// floor lies at y 0.15 to 0.16 and reaches from z 1.11 to 1.11 + 0.5 x pull (Parts.tsx); its front is 0.1 high.
const TRAY_FLOOR = 0.16, TRAY_BACK = 1.11, TRAY_DEEP = 0.5;
const FILE = {w: 0.2, h: 0.26, stand: 0.55};
/** The map tasks' files on each executor (two tasks ran on each: indices 0 and 2 on executor 0, 1 and 3 on executor 1). */
const FILES_ON = EXEC.map((id) => ON_MAP.filter((x) => x.executor === id).length);
function trayFiles(pull: number, glow: number): SheetView[] {
  if (pull < 0.02) return [];
  const out: SheetView[] = [], lean = Math.sin((Math.PI / 2) * FILE.stand), z = TRAY_BACK + TRAY_DEEP * pull - 0.24;
  FILES_ON.forEach((n, m) => {
    const x0 = (m === 0 ? -1 : 1) * 0.74;
    for (let k = 0; k < n; k++) out.push({key: `trayFile${m}${k}`, at: [x0 + (k - (n - 1) / 2) * 0.25, TRAY_FLOOR + 0.004 + (FILE.h / 2) * lean, z],
      w: FILE.w, h: FILE.h, show: Math.min(1, pull * 1.6), stand: FILE.stand, tint: AMBER, glow});
  });
  return out;
}

// ---- the questions, in Episode 2's question style, where the rule stood; the third in two lines
const QUESTIONS: {text: string; y: number; q: number}[] = [
  {text: 'What is in those files?', y: 470, q: 0},
  {text: 'Why is moving them so expensive?', y: 562, q: 1},
  {text: 'And what happens when a machine', y: 654, q: 2},
  {text: 'that holds them dies?', y: 726, q: 2},
];
const question = (k: number, opacity: number): TextView =>
  ({key: `question${k}`, at: [0, 0, 0], screen: [112, QUESTIONS[k].y], style: 'serif', align: 'left', text: QUESTIONS[k].text, opacity});

// ---- a field fading out with the rest of Rule's picture
const fadeField = (f: FieldView, k: number): FieldView =>
  ({...f, items: f.items.map((x) => ({...x, gain: x.gain * k, ...(x.floor !== undefined ? {floor: x.floor * k} : {}), ...(x.blocks ? {blocks: x.blocks.map((b) => ({...b, gain: b.gain * k}))} : {})}))});

let memo: {S: Spark03Times; state: ModelState} | null = null;
const ruleEnd = (S: Spark03Times) => (memo && memo.S === S ? memo.state : (memo = {S, state: ruleState(S.rule.end, S)}).state);

export function nextState(t: number, S: Spark03Times): ModelState {
  const T = S.next, before = ruleEnd(S), base = before.spark![0];
  const gone = ease(T.start + 0.05, T.start + 0.6, t);                      // the rule's lines and the folders go
  // the two hundred partitions come back, are checked, and fold into AQE's one, which goes as the trays come out
  const parts200 = ease(T.start + 0.3, T.start + 0.9, t), check = ease(T.merge - 0.1, T.merge + 0.7, t);
  const fold = ease(T.partitions + 0.1, T.partitions + 0.9, t), folded = ease(T.partitions + 0.6, T.partitions + 0.95, t);
  const one = ease(T.partitions + 0.5, T.partitions + 0.95, t) * (1 - ease(T.first + 0.35, T.first + 0.85, t));
  const parts: PartView[] = [];
  if (one > 0.004) parts.push(onePartition('nextOne', one, 0.4 * flash(t, T.partitions + 0.9, 0.15, 0.5, 0.6)));
  const fields: FieldView[] = [];
  for (const f of base.fields ?? []) if (1 - gone > 0.004) fields.push(fadeField(f, 1 - gone));
  const ps = partitionsField(parts200 * (1 - folded), check, fold, 'nextParts');
  if (ps) fields.push(ps);
  // the trays pull out with the files in them; the files glow on "disks" and on "files"
  const pull = ease(T.written - 0.05, T.disks - 0.1, t), glow = 0.6 * Math.max(flash(t, T.disks - 0.05, 0.15, 0.6, 0.7), flash(t, T.files - 0.05, 0.15, 0.6, 0.7));
  const spark: SparkState = {
    ...base,
    machines: machines(L, pull > 0.001 ? {tray: () => pull} : {}),
    parts,
    pane: planPane(L, base.pane!.lit, [], [], base.pane!.show ?? 1),
    sheets: trayFiles(pull, glow),
  };
  if (fields.length) spark.fields = fields; else delete spark.fields;
  const on = (a: number) => ease(a - 0.1, a + 0.45, t);
  const texts: TextView[] = [
    ...before.texts.filter((x) => !x.key.startsWith('rule') && !x.key.startsWith('executorTag')),
    // the executors' names step forward with the trays, so that they stay in front of them
    ...before.texts.filter((x) => x.key.startsWith('executorTag')).map((x) => ({...x, at: [x.at[0], x.at[1], x.at[2] + 0.35 * pull] as typeof x.at})),
    ...before.texts.filter((x) => x.key.startsWith('rule')).map((x) => ({...x, opacity: x.opacity * (1 - gone)})),
    ...QUESTIONS.map((q, k) => question(k, on([T.what, T.why, T.andWhat][q.q]))),
  ];
  return {...sparkModel(spark, texts.filter((x) => x.opacity > 0.004 || x.key === 'notebook')), beams: []};
}
