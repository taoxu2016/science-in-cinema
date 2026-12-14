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
  heroT: number;                                 // 0..3 = problem / idea / consequence progress
  hero?: string;
  beat: Beat;
};

// Pure function of (frame, beats). No clocks, no state: any frame renders identically in any order.
export function buildTrack(beats: Beat[], heroX = 1.15, startYear = START_YEAR - 1.2) {
  const xs = [beats[0].startFrame, ...beats.map((b) => b.endFrame)];
  const ys = [startYear, ...beats.map((b) => b.year)];
  const yearAt = pchip(xs, ys);
  const locks = beats.filter((b) => b.gear === 'lock');
  const lockStart = locks.length ? locks[0].startFrame : Infinity;
  const lockEnd = locks.length ? locks[locks.length - 1].endFrame : Infinity;
  const reset = beats.find((b) => b.gear === 'reset');

  return (frame: number): Pose => {
    const beat = beats.find((b) => frame >= b.startFrame && frame < b.endFrame) ?? beats[beats.length - 1];
    const year = yearAt(frame);
    // no lock beats at all (a pure glide): stay unlocked instead of dividing infinities
    const lock = locks.length ? smooth(lockStart - 18, lockStart + 30, frame) * (1 - smooth(lockEnd - 6, lockEnd + 14, frame)) : 0;
    const wide = reset ? smooth(reset.startFrame, reset.endFrame, frame) : 0;

    let heroT = 0;
    for (const b of beats) {
      if (!b.heroT) continue;
      if (frame >= b.endFrame) heroT = b.heroT[1];
      else if (frame >= b.startFrame) heroT = lerp(b.heroT[0], b.heroT[1], (frame - b.startFrame) / (b.endFrame - b.startFrame));
    }

    const zNow = yearToZ(year);
    const heroCenter: [number, number, number] = [heroX, 1.75, zNow - 1.2];
    const drift = Math.sin(frame * 0.021) * 0.06;  // slow breathing, still a pure function of frame
    const position: [number, number, number] = [
      lerp(0, 0.25 * Math.sign(heroX), lock) + drift,
      lerp(1.55, 1.7, lock) + wide * 3.4,
      zNow + lerp(6.2, 6.7, lock) - (locks.length ? lock * smooth(lockStart, lockEnd, frame) * 0.6 : 0) + wide * 7,
    ];
    const ahead: [number, number, number] = [0, 1.25 - wide * 0.4, zNow - 9];
    // frame the pair: portrait on one side of the rail, its idea on the other
    const pair: [number, number, number] = [-heroX * 0.42, 1.6, zNow - 0.8];
    const lookAt = ahead.map((v, i) => lerp(v, pair[i], lock)) as [number, number, number];
    const focusGlide: [number, number, number] = [0, 1.3, zNow - 1.5];
    return {
      year, position, lookAt, beat, lock, heroT,
      hero: locks[0]?.hero,
      fov: lerp(50, 40, lock) + wide * 6,
      // at a lock, hold focus between the portrait and its idea so both read; a rack focus can be a beat option later
      focus: focusGlide.map((v, i) => lerp(v, pair[i], lock)) as [number, number, number],
      bokeh: lerp(2.0, 4.0, lock),
    };
  };
}
