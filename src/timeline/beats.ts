// Audio-first pacing: the beat sheet names WHAT happens and WHICH spoken phrase starts it.
// Frame numbers are never typed by hand; they are resolved from word-level timestamps.
export type Word = {word: string; start: number; end: number};
export type Gear = 'glide' | 'lock' | 'reset';
export type Phase = 'problem' | 'idea' | 'consequence';

export type BeatSpec = {
  id: string;
  gear: Gear;
  cue: string;        // phrase in the narration that starts this beat
  year: number;       // where on the rail the camera should be when the beat ENDS
  hero?: string;      // hero stop id (lock beats)
  phase?: Phase;      // Problem -> Idea -> Consequence
  caption?: string;
  heroT?: [number, number];   // hero-stop progress over this beat (0-1 problem, 1-2 idea, 2-3 consequence)
  spotlight?: string;         // dataset name of a card to light up while this beat plays
  markers?: {cue: string; label: string}[];   // on-screen items that land on a spoken word
  markerStyle?: 'chips' | 'title';
};
export type Beat = BeatSpec & {startFrame: number; endFrame: number; markerFrames?: {frame: number; label: string}[]};

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, '').trim();

export function findCue(words: Word[], cue: string, from = 0): number {
  const target = norm(cue).split(/\s+/);
  for (let i = from; i <= words.length - target.length; i++) {
    if (target.every((t, k) => norm(words[i + k].word) === t)) return i;
  }
  throw new Error(`Cue phrase not found in narration: "${cue}"`);
}

export function resolveBeats(specs: BeatSpec[], words: Word[], fps: number, totalSeconds: number): Beat[] {
  let cursor = 0;
  const cueIndex: number[] = [];
  const starts = specs.map((s, i) => {
    const idx = findCue(words, s.cue, cursor);
    cursor = idx;
    cueIndex[i] = idx;
    if (i === 0) return 0;
    // lead the picture slightly ahead of the word so the cut lands on the consonant
    return Math.max(0, Math.round((words[idx].start - 0.12) * fps));
  });
  const total = Math.round(totalSeconds * fps);
  return specs.map((s, i) => {
    let from = cueIndex[i];
    const markerFrames = s.markers?.map((m) => {
      from = findCue(words, m.cue, from);
      return {frame: Math.round(words[from].start * fps), label: m.label};
    });
    return {...s, startFrame: starts[i], endFrame: i + 1 < specs.length ? starts[i + 1] : total, markerFrames};
  });
}
