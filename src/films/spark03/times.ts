import {cueTime, type Word} from '../../story/kit';
import {piecesTimes, type PiecesTimes} from './pieces';

// Spark series, Episode 3, "Why do partitions make or break Spark performance?": where each scene starts and stops in the
// narration. Every boundary is the first words of a paragraph of episodes/spark03/script.txt (locked and recorded
// 17 December 2026; public/spark03/words.json is the recording's). A scene's own cues live in the scene's file.

/** The nine scenes ("Episode 3 Spark narration - locked script"), with the phrase that opens each. */
export const SPARK03_SCENES = [
  ['four', 'Episode 2 ended here'],                   // the hook: Episode 2's last picture; who chose four?
  ['guesses', 'It is natural to think'],              // two wrong guesses: a piece is a file; a piece is 128 MB
  ['pieces', 'Spark chose four from'],                // the rule: bytes, opening cost, cores, packing (the style test)
  ['few', 'So too few pieces'],                       // coalesce(1) and repartition(1)
  ['files', 'The other way to lose'],                 // partitionBy("store"): 2,000 folders, 8,000 files, 250 pieces
  ['merge', 'Too many pieces can also'],              // 200 shuffle partitions; AQE folds them into one
  ['proof', 'You can see all of this'],               // the Spark UI close-up
  ['rule', 'So why do partitions'],                   // the rule
  ['next', 'Adaptive query execution could merge'],   // what AQE cannot fix: episode 04
] as const;

export type SceneKey = (typeof SPARK03_SCENES)[number][0];
export type Span = {start: number; end: number};
/** Seconds the last scene holds after the last word. */
export const TAIL = 3;

/** A scene starts 0.07 s before its first word and stops where the next one starts; the last stops TAIL after the last word. */
export function spark03Spans(words: Word[]): Record<SceneKey, Span> {
  const starts: number[] = [];
  for (const [, phrase] of SPARK03_SCENES) starts.push(cueTime(words, phrase, starts.length ? starts[starts.length - 1] : 0) - 0.07);
  const out = {} as Record<SceneKey, Span>;
  SPARK03_SCENES.forEach(([key], i) => { out[key] = {start: starts[i], end: i + 1 < starts.length ? starts[i + 1] : words[words.length - 1].end + TAIL}; });
  return out;
}

/** The film's table of cue times. Each scene adds its own entry as it is built. */
export type Spark03Times = {spans: Record<SceneKey, Span>; pieces: PiecesTimes};
export const spark03Times = (words: Word[], _duration: number): Spark03Times => {
  const spans = spark03Spans(words);
  return {spans, pieces: piecesTimes(words, spans.pieces.start, spans.pieces.end)};
};
