import type {Beat} from './beats';

// Monotone cubic (PCHIP) interpolation: smooth velocity, never overshoots a stop.
export function pchip(xs: number[], ys: number[]) {
  const n = xs.length;
  const h: number[] = [], d: number[] = [];
  for (let i = 0; i < n - 1; i++) { h[i] = xs[i + 1] - xs[i]; d[i] = (ys[i + 1] - ys[i]) / h[i]; }
  const m = new Array(n).fill(0);
  for (let i = 1; i < n - 1; i++) {
    if (d[i - 1] * d[i] > 0) {
      const w1 = 2 * h[i] + h[i - 1], w2 = h[i] + 2 * h[i - 1];
      m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]);
    }
  }
  return (x: number) => {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0;
    while (x > xs[i + 1]) i++;
    const t = (x - xs[i]) / h[i], t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h[i] * m[i]
      + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h[i] * m[i + 1];
  };
}

export const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export const START_YEAR = 1966;
export const SPACING = 2.4;                     // world units per year along -Z
export const yearToZ = (year: number) => -(year - START_YEAR) * SPACING;

export type Pose = {
  year: number;                                  // fractional "current year" under the camera
  position: [number, number, number];
  lookAt: [number, number, number];
  fov: number;
  focus: [number, number, number];               // depth-of-field target
  bokeh: number;
  lock: number;                                  // 0 glide .. 1 locked on a hero
  heroT: number;                                 // 0..3 = problem / idea / consequence progress of the hero in play
  heroTs: Record<string, number>;                // the same, for every hero stop by id
  hero?: string;
  beat: Beat;
};

// A stop is a run of consecutive lock beats about one hero. An episode can have several.
type Stop = {hero: string; x: number; start: number; end: number};

// Pure function of (frame, beats). No clocks, no state: any frame renders identically in any order.
// heroX: which side of the rail each hero's visualisation opens on (a number = same for all).
export function buildTrack(beats: Beat[], heroX: number | Record<string, number> = 1.15, startYear = START_YEAR - 1.2) {
  const xs = [beats[0].startFrame, ...beats.map((b) => b.endFrame)];
  const ys = [startYear, ...beats.map((b) => b.year)];
  const yearAt = pchip(xs, ys);
  const xOf = (id: string) => (typeof heroX === 'number' ? heroX : heroX[id] ?? 1.15);
  const stops: Stop[] = [];
  for (const b of beats) {
    if (b.gear !== 'lock') continue;
    const id = b.hero ?? 'hero', last = stops[stops.length - 1];
    if (last && last.hero === id && last.end === b.startFrame) last.end = b.endFrame;
    else stops.push({hero: id, x: xOf(id), start: b.startFrame, end: b.endFrame});
  }
  const reset = beats.find((b) => b.gear === 'reset');

  return (frame: number): Pose => {
    const beat = beats.find((b) => frame >= b.startFrame && frame < b.endFrame) ?? beats[beats.length - 1];
    const year = yearAt(frame);
    let lock = 0, stop: Stop | undefined;
    for (const s of stops) {
      const l = smooth(s.start - 18, s.start + 30, frame) * (1 - smooth(s.end - 6, s.end + 14, frame));
      if (l > lock) { lock = l; stop = s; }
    }
    const wide = reset ? smooth(reset.startFrame, reset.endFrame, frame) : 0;
    // the hero in play: the stop we are locked on, or the one the current beat is approaching
    const hero = stop?.hero ?? beat.hero;
    const hx = hero ? xOf(hero) : 1.15;

    // every hero stop keeps its own progress, so one that has played stays as it was left
    const heroTs: Record<string, number> = {};
    for (const b of beats) {
      if (!b.heroT) continue;
      const id = b.hero ?? 'hero';
      if (frame >= b.endFrame) heroTs[id] = b.heroT[1];
      else if (frame >= b.startFrame) heroTs[id] = lerp(b.heroT[0], b.heroT[1], (frame - b.startFrame) / (b.endFrame - b.startFrame));
    }
    const heroT = heroTs[hero ?? 'hero'] ?? 0;

    const zNow = yearToZ(year);
    const drift = Math.sin(frame * 0.021) * 0.06;  // slow breathing, still a pure function of frame
    const push = stop ? lock * smooth(stop.start, stop.end, frame) * 0.6 : 0;
    const position: [number, number, number] = [
      lerp(0, 0.25 * Math.sign(hx), lock) + drift,
      lerp(1.55, 1.7, lock) + wide * 3.4,
      zNow + lerp(6.2, 6.7, lock) - push + wide * 7,
    ];
    const ahead: [number, number, number] = [0, 1.25 - wide * 0.4, zNow - 9];
    // frame the pair: portrait on one side of the rail, its idea on the other
    const pair: [number, number, number] = [-hx * 0.42, 1.6, zNow - 0.8];
    const lookAt = ahead.map((v, i) => lerp(v, pair[i], lock)) as [number, number, number];
    const focusGlide: [number, number, number] = [0, 1.3, zNow - 1.5];
    return {
      year, position, lookAt, beat, lock, heroT, heroTs, hero,
      fov: lerp(50, 40, lock) + wide * 6,
      // at a lock, hold focus between the portrait and its idea so both read; a rack focus can be a beat option later
      focus: focusGlide.map((v, i) => lerp(v, pair[i], lock)) as [number, number, number],
      bokeh: lerp(2.0, 4.0, lock),
    };
  };
}
