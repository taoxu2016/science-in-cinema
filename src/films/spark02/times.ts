import {cueTime, type Word} from '../../story/kit';
import {stagesTimes, type StagesTimes} from './stages';
import {twoTimes, type TwoTimes} from './two';
import {twiceTimes, type TwiceTimes} from './twice';
import {driverTimes, type DriverTimes} from './driver';
import {jobsTimes, type JobsTimes} from './jobs';
import {pythonTimes, type PythonTimes} from './python';
import {proofTimes, type ProofTimes} from './proof';
import {ruleTimes, type RuleTimes} from './rule';
import {nextTimes, type NextTimes} from './next';

// Spark series, Episode 2, "What actually happens when Spark executes your code?": where each scene starts and stops in
// the narration. Every boundary is the first words of a paragraph of episodes/spark02/script.txt (locked and recorded
// 17 December 2026; public/spark02/words.json is the recording's). A scene's own cues live in the scene's file.

/** The nine scenes ("Episode 2 Spark narration - locked script"), with the phrase that opens each. */
export const SPARK02_SCENES = [
  ['two', 'Episode 1 ended here'],                    // the hook: Episode 1's Jobs tab, one count shown as two jobs
  ['twice', 'It is natural to read'],                 // the wrong assumption: two jobs, two runs? One trip to the files
  ['driver', 'Start with who'],                       // the driver and the executors; the machine splits into two
  ['stages', 'Now what the driver hands out'],        // tasks, the shuffle, the cut: the count in two stages (the style test)
  ['jobs', 'Now why two jobs'],                       // adaptive query execution runs each stage as its own job; skipped
  ['python', 'Your cells are Python'],                // a Python UDF: workers beside the executors, a round trip
  ['proof', 'You can check all of this'],             // the Spark UI close-up: Executors, a job's page, a stage's page, the UDF
  ['rule', 'So what actually happens'],               // the rule
  ['next', 'The counts first stage ran'],             // four tasks because four pieces: who chose four? (episode 03)
] as const;

export type SceneKey = (typeof SPARK02_SCENES)[number][0];
export type Span = {start: number; end: number};
/** Seconds the last scene holds after the last word. */
export const TAIL = 3;

/** A scene starts 0.07 s before its first word and stops where the next one starts; the last stops TAIL after the last word. */
export function spark02Spans(words: Word[]): Record<SceneKey, Span> {
  const starts: number[] = [];
  for (const [, phrase] of SPARK02_SCENES) starts.push(cueTime(words, phrase, starts.length ? starts[starts.length - 1] : 0) - 0.07);
  const out = {} as Record<SceneKey, Span>;
  SPARK02_SCENES.forEach(([key], i) => { out[key] = {start: starts[i], end: i + 1 < starts.length ? starts[i + 1] : words[words.length - 1].end + TAIL}; });
  return out;
}

/** The film's table of cue times. Each scene adds its own entry as it is built. */
export type Spark02Times = {spans: Record<SceneKey, Span>; two: TwoTimes; twice: TwiceTimes; driver: DriverTimes; stages: StagesTimes; jobs: JobsTimes; python: PythonTimes; proof: ProofTimes; rule: RuleTimes; next: NextTimes};
export const spark02Times = (words: Word[], _duration: number): Spark02Times => {
  const spans = spark02Spans(words);
  return {spans, two: twoTimes(words, spans.two.start, spans.two.end), twice: twiceTimes(words, spans.twice.start, spans.twice.end), driver: driverTimes(words, spans.driver.start, spans.driver.end), stages: stagesTimes(words, spans.stages.start, spans.stages.end), jobs: jobsTimes(words, spans.jobs.start, spans.jobs.end), python: pythonTimes(words, spans.python.start, spans.python.end),
    proof: proofTimes(words, spans.proof.start, spans.proof.end), rule: ruleTimes(words, spans.rule.start, spans.rule.end),
    next: nextTimes(words, spans.next.start, spans.next.end)};
};
