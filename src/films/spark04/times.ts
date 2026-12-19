import {cueTime, type Word} from '../../story/kit';
import {costTimes, type CostTimes} from './cost';
import {diesTimes, type DiesTimes} from './dies';
import {proofTimes, type ProofTimes} from './proof';
import {insideTimes, type InsideTimes} from './inside';
import {pullTimes, type PullTimes} from './pull';
import {nextTimes, type NextTimes} from './next';
import {ruleTimes, type RuleTimes} from './rule';
import {streamTimes, type StreamTimes} from './stream';
import {traysTimes, type TraysTimes} from './trays';

// Spark series, Episode 4, "Why does Spark shuffle data, and why is it so expensive?": where each scene starts and stops in
// the narration. Every boundary is the first words of a paragraph of episodes/spark04/script.txt (locked and recorded
// 18 December 2026; public/spark04/words.json is the recording's). A scene's own cues live in the scene's file.

/** The nine scenes ("Episode 4 Spark narration - locked script"), with the phrase that opens each. */
export const SPARK04_SCENES = [
  ['trays', 'Episode 3 ended here'],                  // the hook: Episode 3's last picture; every shuffle goes through files
  ['stream', 'It is natural to picture'],             // the wrong picture (a stream), then the write as it ran: twelve files
  ['inside', 'The data file holds everything'],       // inside the files: segments, stores, hash, index, checksum (the style test)
  ['pull', 'Then the second stage reads'],            // the second stage pulls its segment from every file
  ['cost', 'Why is that expensive'],                  // one row's journey; 170 KB against 34 MB
  ['dies', 'Now the third question'],                 // the files are the shuffle's memory: skipped stages, a killed executor
  ['proof', 'You can see all of this'],               // the Spark UI close-up
  ['rule', 'So why does Spark shuffle'],              // the rule
  ['next', 'A join must also'],                       // what comes next: joins (episode 05)
] as const;

export type SceneKey = (typeof SPARK04_SCENES)[number][0];
export type Span = {start: number; end: number};
/** Seconds the last scene holds after the last word. */
export const TAIL = 3;

/** A scene starts 0.07 s before its first word and stops where the next one starts; the last stops TAIL after the last word. */
export function spark04Spans(words: Word[]): Record<SceneKey, Span> {
  const starts: number[] = [];
  for (const [, phrase] of SPARK04_SCENES) starts.push(cueTime(words, phrase, starts.length ? starts[starts.length - 1] : 0) - 0.07);
  const out = {} as Record<SceneKey, Span>;
  SPARK04_SCENES.forEach(([key], i) => { out[key] = {start: starts[i], end: i + 1 < starts.length ? starts[i + 1] : words[words.length - 1].end + TAIL}; });
  return out;
}

/** The film's table of cue times. Each scene adds its own entry as it is built. */
export type Spark04Times = {spans: Record<SceneKey, Span>; trays: TraysTimes; stream: StreamTimes; inside: InsideTimes; pull: PullTimes; cost: CostTimes; dies: DiesTimes; proof: ProofTimes;
  rule: RuleTimes; next: NextTimes};
export const spark04Times = (words: Word[], _duration: number): Spark04Times => {
  const spans = spark04Spans(words);
  return {spans, trays: traysTimes(words, spans.trays.start, spans.trays.end), stream: streamTimes(words, spans.stream.start, spans.stream.end),
    inside: insideTimes(words, spans.inside.start, spans.inside.end), pull: pullTimes(words, spans.pull.start, spans.pull.end),
    cost: costTimes(words, spans.cost.start, spans.cost.end), dies: diesTimes(words, spans.dies.start, spans.dies.end),
    proof: proofTimes(words, spans.proof.start, spans.proof.end), rule: ruleTimes(words, spans.rule.start, spans.rule.end),
    next: nextTimes(words, spans.next.start, spans.next.end)};
};
