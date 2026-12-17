import {cueTime, type Word} from '../../story/kit';
import {actionTimes, type ActionTimes} from './action';
import {againTimes, type AgainTimes} from './again';
import {cellsTimes, type CellsTimes} from './cells';
import {fixTimes, type FixTimes} from './fix';
import {nextTimes, type NextTimes} from './next';
import {proofTimes, type ProofTimes} from './proof';
import {ruleTimes, type RuleTimes} from './rule';
import {stillTimes, type StillTimes} from './still';

// Spark series, Episode 1, "Why is my Spark notebook fast until the last cell?": where each scene starts and stops in
// the narration. Every boundary is the first words of a paragraph of episodes/spark01/script.txt (locked and recorded
// 16 December 2026; public/spark01/words.json is the recording's). A scene's own cues live in the scene's file.

/** The eight scenes of the treatment ("Episode 1 Spark treatment - Fast until the last cell"), with the phrase that opens each. */
export const SPARK01_SCENES = [
  ['cells', 'Episode 0 ended'],                       // the hook: a notebook of four cells, run in real time
  ['still', 'It is natural to read'],                 // the wrong assumption; the table has not moved; the plan grew
  ['action', 'Spark sorts what you write'],           // transformations and actions; the write runs the plan, slowly
  ['again', 'Now add one more cell'],                 // a debugging count(): a new plan, a second trip
  ['proof', 'You can check all of this'],             // the Spark UI close-up
  ['fix', 'So the fix is simple'],                    // drop the debugging actions; two cautions
  ['rule', 'So why is a notebook fast'],              // the rule, in three lines
  ['next', 'One more thing in the UI'],               // one count, two jobs: the hand-off to episode 02
] as const;

export type SceneKey = (typeof SPARK01_SCENES)[number][0];
export type Span = {start: number; end: number};
/** Seconds the last scene holds after the last word. */
export const TAIL = 3;

/** A scene starts 0.07 s before its first word and stops where the next one starts; the last stops TAIL after the last word. */
export function spark01Spans(words: Word[]): Record<SceneKey, Span> {
  const starts: number[] = [];
  for (const [, phrase] of SPARK01_SCENES) starts.push(cueTime(words, phrase, starts.length ? starts[starts.length - 1] : 0) - 0.07);
  const out = {} as Record<SceneKey, Span>;
  SPARK01_SCENES.forEach(([key], i) => { out[key] = {start: starts[i], end: i + 1 < starts.length ? starts[i + 1] : words[words.length - 1].end + TAIL}; });
  return out;
}

/** The film's table of cue times. Each scene adds its own entry as it is built. */
export type Spark01Times = {spans: Record<SceneKey, Span>; cells: CellsTimes; still: StillTimes; action: ActionTimes; again: AgainTimes; proof: ProofTimes; fix: FixTimes; rule: RuleTimes; next: NextTimes};
export const spark01Times = (words: Word[], _duration: number): Spark01Times => {
  const spans = spark01Spans(words);
  return {spans, cells: cellsTimes(words, spans.cells.start, spans.cells.end), still: stillTimes(words, spans.still.start, spans.still.end),
    action: actionTimes(words, spans.action.start, spans.action.end), again: againTimes(words, spans.again.start, spans.again.end),
    proof: proofTimes(words, spans.proof.start, spans.proof.end), fix: fixTimes(words, spans.fix.start, spans.fix.end),
    rule: ruleTimes(words, spans.rule.start, spans.rule.end), next: nextTimes(words, spans.next.start, spans.next.end)};
};
