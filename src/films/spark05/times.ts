import {cueTime, type Word} from '../../story/kit';
import {guessesTimes, type GuessesTimes} from './guesses';
import {hintTimes, type HintTimes} from './hint';
import {keptTimes, type KeptTimes} from './kept';
import {proofTimes, type ProofTimes} from './proof';
import {ruleTimes, type RuleTimes} from './rule';
import {nextTimes, type NextTimes} from './next';
import {knownTimes, type KnownTimes} from './known';
import {lateTimes, type LateTimes} from './late';
import {twiceTimes, type TwiceTimes} from './twice';
import {unknownTimes, type UnknownTimes} from './unknown';

// Spark series, Episode 5, "Why is joining a small table to a huge table still slow?": where each scene starts and stops in the
// narration. Every boundary is the first words of a paragraph of episodes/spark05/script.txt (locked and recorded 19 December
// 2026; public/spark05/words.json is the recording's, with Proof's first sentence recorded again). A scene's own cues live in
// the scene's file.

/** The ten scenes ("Episode 5 Spark narration - locked script"), with the phrase that opens each. */
export const SPARK05_SCENES = [
  ['twice', 'Episode 4 ended on this question'],         // the hook: the same join twice; no receipt written, then all of them
  ['guesses', 'It is natural to blame the copy'],        // the wrong guesses: the copy is heavy; Spark looks at a table first
  ['known', 'First, the directory read from its file'],  // a size Spark knows: 8.7 KB, under 10 MB; the broadcast planned and run
  ['unknown', 'Now the same directory'],                 // a size Spark can't know: 8 EiB; the sort-merge plan
  ['late', 'But adaptive query execution can change'],   // the switch, too late for the receipts' shuffle (the style test)
  ['hint', 'So tell Spark before it plans'],             // the hint; files; Episode 4's totals estimated from ten years
  ['kept', 'One more join stays slow'],                  // a left join keeps every store: both tables shuffled; adding up first
  ['proof', 'You can see all of this'],                  // the Spark UI close-up
  ['rule', 'So why is joining a small table'],           // the rule
  ['next', 'Here every store has exactly'],              // what comes next: skew (episode 06)
] as const;

export type SceneKey = (typeof SPARK05_SCENES)[number][0];
export type Span = {start: number; end: number};
/** Seconds the last scene holds after the last word. */
export const TAIL = 3;

/** A scene starts 0.07 s before its first word and stops where the next one starts; the last stops TAIL after the last word. */
export function spark05Spans(words: Word[]): Record<SceneKey, Span> {
  const starts: number[] = [];
  for (const [, phrase] of SPARK05_SCENES) starts.push(cueTime(words, phrase, starts.length ? starts[starts.length - 1] : 0) - 0.07);
  const out = {} as Record<SceneKey, Span>;
  SPARK05_SCENES.forEach(([key], i) => { out[key] = {start: starts[i], end: i + 1 < starts.length ? starts[i + 1] : words[words.length - 1].end + TAIL}; });
  return out;
}

/** The film's table of cue times. Each scene adds its own entry as it is built: Late first (the style test), then Twice to Unknown, then Hint onwards. */
export type Spark05Times = {spans: Record<SceneKey, Span>; twice: TwiceTimes; guesses: GuessesTimes; known: KnownTimes; unknown: UnknownTimes; late: LateTimes; hint: HintTimes; kept: KeptTimes; proof: ProofTimes; rule: RuleTimes; next: NextTimes};
export const spark05Times = (words: Word[], _duration: number): Spark05Times => {
  const spans = spark05Spans(words);
  return {
    spans,
    twice: twiceTimes(words, spans.twice.start, spans.twice.end),
    guesses: guessesTimes(words, spans.guesses.start, spans.guesses.end),
    known: knownTimes(words, spans.known.start, spans.known.end),
    unknown: unknownTimes(words, spans.unknown.start, spans.unknown.end),
    late: lateTimes(words, spans.late.start, spans.late.end),
    hint: hintTimes(words, spans.hint.start, spans.hint.end),
    kept: keptTimes(words, spans.kept.start, spans.kept.end),
    proof: proofTimes(words, spans.proof.start, spans.proof.end),
    rule: ruleTimes(words, spans.rule.start, spans.rule.end),
    next: nextTimes(words, spans.next.start, spans.next.end),
  };
};
