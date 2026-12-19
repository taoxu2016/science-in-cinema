import {boomCamera, cueTime, ease, type CamPose, type Word} from '../../story/kit';
import type {ModelState, TextView} from '../../story/model';
import {AMBER, machineAt, type PathView, type SparkState, type View} from '../../story/spark/model';
import {NEXT_VIEW} from '../spark03/next';
import {EP3_END, L, sparkModel, viewAt} from './stage';
import {TRAY} from './shuffle';
import type {Spark04Times} from './times';

// Scene 1, Trays: Episode 3's last picture, and its three questions asked again. It starts on Episode 3's own last picture
// (stage.ts, EP3_END: computed from Episode 3's scene Next), so the two episodes meet exactly.
//   "Episode 3 ended here,"                                         Episode 3's last picture: the trays out with two amber
//                                                                   files each, the table dimmed, the questions on the left;
//                                                                   the table comes back to full light
//   "on the executors' disks,"                                      the two trays glow
//   "with the files the first stage of our totals wrote."           the files glow
//   "In Spark, every shuffle goes through files like these."        the camera comes slowly closer to the trays, the questions'
//                                                                   column kept clear; the years' labels go (the frame would cut
//                                                                   them); on "files like these" the files glow again
//   "So what is in them? Why is moving them so expensive?
//    And what happens when a machine that holds them dies?"         each question brightens as it is asked again, the other
//                                                                   two dim
// No machine goes dark on "dies" (Episode 3's rule: nothing has died yet).

export type TraysTimes = Record<'start' | 'here' | 'disks' | 'files' | 'inSpark' | 'filesLike' | 'what' | 'why' | 'andWhat' | 'dies' | 'end', number>;
export function traysTimes(words: Word[], start: number, end: number): TraysTimes {
  const c = (phrase: string, which = 0) => cueTime(words, phrase, start, which);
  return {start, here: c('Episode 3 ended here', 3), disks: c("on the executors' disks", 2), files: c('with the files the first stage', 2),
    inSpark: c('In Spark every shuffle'), filesLike: c('through files like these', 1), what: c('So what is in them'), why: c('Why is moving them so expensive'),
    andWhat: c('And what happens when a machine'), dies: c('that holds them dies', 3), end};
}

const flash = (t: number, a: number, up = 0.15, hold = 0.6, down = 0.7) => ease(a, a + up, t) * (1 - ease(a + up + hold, a + up + hold + down, t));

// ---- the camera: from Episode 3's last view, slowly closer to the trays; the questions' column on the left stays clear
export const TRAYS_Q_VIEW: View = {target: [-1.3, 0.5, 1.15], az: 8, el: 31, dist: 7.8};
export function traysCamera(t: number, S: Spark04Times): CamPose {
  const T = S.trays, v = (time: number, view: View) => viewAt(T.start, time, view);
  return boomCamera([{t: T.start, ...NEXT_VIEW}, v(T.inSpark - 0.3, NEXT_VIEW), v(T.dies + 0.6, TRAYS_Q_VIEW), v(T.end, TRAYS_Q_VIEW)], t);
}

/** A tray's edge as a thread of light (amber: a disk), at its floor. Glow it to point at the disk. */
export function trayEdge(m: number, opacity: number, w = 0.02): PathView {
  const x = machineAt(L, m)[0], y = TRAY.floor + 0.015, z0 = TRAY.back - 0.02, z1 = TRAY.back + TRAY.deep + 0.02, hw = 0.31;
  return {key: `trayEdge${m}`, pts: [[x - hw, y, z0], [x + hw, y, z0], [x + hw, y, z1], [x - hw, y, z1], [x - hw, y, z0]], f: 1, tint: AMBER, dash: false, w, opacity, gain: 2.0};
}

/** Which question (0, 1, 2) each of Episode 3's four question lines belongs to (the third takes two lines). */
const LINE_OF: Record<string, number> = {question0: 0, question1: 1, question2: 2, question3: 2};

export function traysState(t: number, S: Spark04Times): ModelState {
  const T = S.trays, base = EP3_END.spark![0];
  // the table comes back to full light: Episode 3's rule had dimmed it
  const dim = (base.dim ?? 0) * (1 - ease(T.start + 0.5, T.disks + 0.3, t));
  const trays = flash(t, T.disks - 0.05, 0.15, 0.7, 0.7);
  const files = 0.6 * Math.max(flash(t, T.files - 0.05), flash(t, T.filesLike - 0.05));
  const spark: SparkState = {...base, dim, sheets: (base.sheets ?? []).map((s) => ({...s, glow: files})), ...(trays > 0.004 ? {paths: [trayEdge(0, trays), trayEdge(1, trays)]} : {})};
  // each question brightens as it is asked again; the other two dim
  const asking = ease(T.what - 0.1, T.what + 0.3, t);
  const asked = (q: number) => [ease(T.what - 0.1, T.what + 0.3, t) * (1 - ease(T.why - 0.15, T.why + 0.2, t)),
    ease(T.why - 0.15, T.why + 0.2, t) * (1 - ease(T.andWhat - 0.15, T.andWhat + 0.2, t)), ease(T.andWhat - 0.15, T.andWhat + 0.2, t)][q];
  // the years' labels go as the camera comes closer: the frame would cut them (they come back in Stream, out of the frame)
  const years = 1 - ease(T.inSpark - 0.3, T.inSpark + 1.2, t);
  const texts: TextView[] = EP3_END.texts.map((x) => (x.key in LINE_OF ? {...x, opacity: x.opacity * (1 - 0.65 * asking * (1 - asked(LINE_OF[x.key])))}
    : x.key.startsWith('yearText') ? {...x, opacity: x.opacity * years} : x));
  return {...sparkModel(spark, texts.filter((x) => x.opacity > 0.004 || x.key === 'notebook')), beams: []};
}

