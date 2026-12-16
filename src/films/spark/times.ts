import {cueTime, type Word} from '../../story/kit';
import {archiveTimes, type ArchiveTimes} from './archive';
import {catchTimes, type CatchTimes} from './catch';
import {lawTimes, type LawTimes} from './law';
import {memoryTimes, type MemoryTimes} from './memory';
import {objectionTimes, type ObjectionTimes} from './objection';
import {planTimes, type PlanTimes} from './plan';
import {roundsTimes, type RoundsTimes} from './rounds';
import {shrinkTimes, type ShrinkTimes} from './shrink';
import {untidyTimes, type UntidyTimes} from './untidy';

// Episode 0 of the Spark series, "Where does the time go?": where each scene starts and stops in the narration.
// Scene boundaries only. A scene's own cues (when "pruning" is said, when the directory card lands) belong in the
// scene's own file, looked up the same way, as in episode 3 (src/films/method/split.ts).
// Every boundary is the first words of a paragraph of episodes/spark/script.txt, so nothing here changes when the
// estimated timings in public/spark/words.json are replaced by the recording's.

/** The nine scenes of the treatment ("Episode 0 Spark treatment - Where does the time go"), in order, each with the
 *  phrase that opens it. */
export const SPARK_SCENES = [
  ['archive', 'Here is an archive'],                 // the drawers, the question, five machines of four cores
  ['rounds', 'In 2004 Google described'],            // MapReduce: down to disk and back up, round after round
  ['objection', 'In 2008 two database'],             // Stonebraker and DeWitt, as names and a drawn title page
  ['memory', 'At UC Berkeley'],                      // Spark 2010: piles stay; recipes kept on the plan pane
  ['plan', 'Then Spark learned'],                    // Catalyst's plan, pruning, twenty partitions (the style test)
  ['catch', 'Then comes a catch'],                   // the directory, the plain shuffle on the plan, the broadcast join
  ['shrink', 'One trip is left'],                    // five small numbers a partition, a hundred cross, five totals
  ['law', 'So where did the time go'],               // the four phrases, each on the part of the model that did it
  ['untidy', 'That is the tidy version'],            // one pile swells, one bench goes dark, the plan pane stays lit
] as const;

export type SceneKey = (typeof SPARK_SCENES)[number][0];
export type Span = {start: number; end: number};
/** Seconds the last scene holds after the last word. */
export const TAIL = 3;

/** Where each scene starts and stops. A scene starts 0.07 s before its first word (as in episode 3) and stops where
 *  the next one starts; the last stops TAIL seconds after the last word. */
export function sparkSpans(words: Word[]): Record<SceneKey, Span> {
  const starts: number[] = [];
  for (const [, phrase] of SPARK_SCENES) starts.push(cueTime(words, phrase, starts.length ? starts[starts.length - 1] : 0) - 0.07);
  const out = {} as Record<SceneKey, Span>;
  SPARK_SCENES.forEach(([key], i) => {
    out[key] = {start: starts[i], end: i + 1 < starts.length ? starts[i + 1] : words[words.length - 1].end + TAIL};
  });
  return out;
}

/** The film's table of cue times. Each scene adds its own entry (its own cues) as it is built. */
export type SparkTimes = {spans: Record<SceneKey, Span>; archive: ArchiveTimes; rounds: RoundsTimes; objection: ObjectionTimes; memory: MemoryTimes; plan: PlanTimes; catch: CatchTimes; shrink: ShrinkTimes; law: LawTimes; untidy: UntidyTimes};
export const sparkTimes = (words: Word[], _duration: number): SparkTimes => {
  const spans = sparkSpans(words);
  const of = <T,>(key: SceneKey, make: (words: Word[], start: number, end: number) => T): T => make(words, spans[key].start, spans[key].end);
  return {spans, archive: archiveTimes(words, spans.archive.start, spans.archive.end), rounds: of('rounds', roundsTimes), objection: of('objection', objectionTimes), memory: of('memory', memoryTimes), plan: planTimes(words, spans.plan.start, spans.plan.end), catch: of('catch', catchTimes), shrink: shrinkTimes(words, spans.shrink.start, spans.shrink.end), law: of('law', lawTimes), untidy: of('untidy', untidyTimes)};
};
