// Small tools shared by every scene of the story film. Everything here is a pure function of
// narration time (seconds), so any frame can be drawn on its own.
export type Word = {word: string; start: number; end: number};

export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** 0 before a, 1 after b, a soft S-curve between (no sudden starts or stops). */
export const ease = (a: number, b: number, x: number) => {
  if (b <= a) return x >= b ? 1 : 0;
  const t = clamp((x - a) / (b - a));
  return t * t * t * (t * (6 * t - 15) + 10);
};

/** A colour between two hex colours. */
export const mixHex = (a: string, b: string, t: number) => {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const x = p(a), y = p(b);
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * clamp(t)).toString(16).padStart(2, '0')).join('');
};

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, '').split(' ').filter(Boolean);

/** When a phrase of the narration is spoken: the start of its `which`-th word, first time at or after `after`. */
export function cueTime(words: Word[], phrase: string, after = 0, which = 0): number {
  const p = norm(phrase);
  for (let i = 0; i + p.length <= words.length; i++) {
    if (words[i].start < after) continue;
    if (p.every((w, k) => norm(words[i + k].word).join('') === w)) return words[i + which].start;
  }
  throw new Error(`The narration never says "${phrase}" after ${after.toFixed(1)} s`);
}

export type CamPose = {position: [number, number, number]; lookAt: [number, number, number]; fov: number; az: number;
  key: Omit<CamKey, 't'>};        // this pose as a key, so the next scene can start exactly here
export type CamKey = {t: number; target: [number, number, number]; az: number; el: number; dist: number};

/** Camera on a boom around the model: keys are held, and eased between. Angles in degrees. */
export function boomCamera(keys: CamKey[], t: number, fov = 24, drift = 0.22): CamPose {
  let k = keys.length - 2;
  for (let i = 0; i < keys.length - 1; i++) if (t < keys[i + 1].t) { k = i; break; }
  const a = keys[Math.max(0, k)], b = keys[Math.min(keys.length - 1, k + 1)];
  const u = ease(a.t, b.t, t);
  const target = [0, 1, 2].map((i) => lerp(a.target[i], b.target[i], u)) as [number, number, number];
  const azDeg = lerp(a.az, b.az, u) + drift * (t - keys[0].t), elDeg = lerp(a.el, b.el, u), d = lerp(a.dist, b.dist, u);
  const az = (azDeg * Math.PI) / 180, el = (elDeg * Math.PI) / 180;
  return {
    position: [target[0] + d * Math.sin(az) * Math.cos(el), target[1] + d * Math.sin(el), target[2] + d * Math.cos(az) * Math.cos(el)],
    lookAt: target, fov, az, key: {target, az: azDeg, el: elDeg, dist: d},
  };
}
