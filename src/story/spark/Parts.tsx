import React, {useLayoutEffect, useRef} from 'react';
import * as THREE from 'three';
import {clamp} from '../kit';
import type {V3} from '../model';
import {AMBER, CYAN, FIELD_MAX, FILE_TOP, PAPER, PICK, STEEL, VIOLET, columnSpans, columnX, slotOffset,
  type ArchiveDrawerView, type DiskView, type FieldView, type MachineView, type PartView, type PlanPaneView, type SheetView, type SparkState, type WorkerView} from './model';

// Draws a SparkState. Nothing here knows about time. Every line is geometry: thin boxes, gathered by a Pen and drawn
// as two instanced meshes (one that glows, one that is solid), so a frame of thousands of dashes costs two draw calls.
const hot = (hex: string, k: number) => new THREE.Color(hex).multiplyScalar(k);
const mixc = (a: string, b: string, t: number, k = 1) => new THREE.Color(a).lerp(new THREE.Color(b), t).multiplyScalar(k);

/** A part: it gives its lines to the pen and returns its solid shapes. Called as a function (no hooks), so the pen is full before it is drawn. */
type Draw<P> = (p: P) => React.ReactElement | null;
type Box = {a: V3; b: V3; w: number; h: number; up: V3; color: THREE.Color};
const UP: V3 = [0, 1, 0];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const along = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const dist = (a: V3, b: V3) => Math.hypot(...sub(a, b));

/** Gathers the thin boxes of one picture. `glow` boxes add their light (lines); `solid` ones are lit by the lamp (strips, cards). */
class Pen {
  glow: Box[] = []; solid: Box[] = [];
  /** A line from a to b. w across, h thick (along `up`). */
  line(a: V3, b: V3, color: THREE.Color, w = 0.022, h = w, up: V3 = UP) { if (dist(a, b) > 1e-5) this.glow.push({a, b, w, h, up, color}); }
  block(a: V3, b: V3, color: THREE.Color, w: number, h: number, up: V3 = UP) { this.solid.push({a, b, w, h, up, color}); }
  /** A path drawn as far as f, dashed or whole. */
  path(pts: V3[], f: number, color: THREE.Color, o: {dash?: boolean; w?: number; h?: number; up?: V3; on?: number; off?: number} = {}) {
    const w = o.w ?? 0.026, on = o.on ?? 0.11, off = o.dash === false ? 0 : o.off ?? 0.075;
    let total = 0;
    for (let i = 0; i + 1 < pts.length; i++) total += dist(pts[i], pts[i + 1]);
    const end = total * clamp(f);
    let s = 0;
    for (let i = 0; i + 1 < pts.length && s < end; i++) {
      const len = dist(pts[i], pts[i + 1]), s1 = Math.min(s + len, end);
      if (len < 1e-6) continue;
      if (!off) this.line(pts[i], along(pts[i], pts[i + 1], (s1 - s) / len), color, w, o.h ?? w, o.up);
      else for (let k = Math.floor(s / (on + off)); k * (on + off) < s1; k++) {
        const d0 = Math.max(s, k * (on + off)), d1 = Math.min(s1, k * (on + off) + on);
        if (d1 - d0 > 0.004) this.line(along(pts[i], pts[i + 1], (d0 - s) / len), along(pts[i], pts[i + 1], (d1 - s) / len), color, w, o.h ?? w, o.up);
      }
      s += len;
    }
  }
  /** The outline of a rectangle lying flat at height y. */
  rect(x: number, y: number, z: number, w: number, d: number, color: THREE.Color, o: {dash?: boolean; w?: number; f?: number} = {}) {
    const p: V3[] = [[x - w / 2, y, z - d / 2], [x + w / 2, y, z - d / 2], [x + w / 2, y, z + d / 2], [x - w / 2, y, z + d / 2], [x - w / 2, y, z - d / 2]];
    this.path(p, o.f ?? 1, color, o);
  }
}

const MAX = 9000;
const Boxes: React.FC<{items: Box[]; glow?: boolean; max?: number}> = ({items, glow, max = MAX}) => {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current!, m = new THREE.Matrix4(), x = new THREE.Vector3(), y = new THREE.Vector3(), z = new THREE.Vector3();
    const n = Math.min(items.length, max);
    for (let i = 0; i < n; i++) {
      const b = items[i];
      x.set(...sub(b.b, b.a)); const len = x.length(); x.normalize();
      y.set(...b.up);
      if (Math.abs(x.dot(y)) > 0.999) y.set(0, 0, 1);
      z.crossVectors(x, y).normalize(); y.crossVectors(z, x).normalize();
      m.makeBasis(x.multiplyScalar(len), y.multiplyScalar(b.h), z.multiplyScalar(b.w)).setPosition((b.a[0] + b.b[0]) / 2, (b.a[1] + b.b[1]) / 2, (b.a[2] + b.b[2]) / 2);
      mesh.setMatrixAt(i, m); mesh.setColorAt(i, b.color);
    }
    if (!n) mesh.setColorAt(0, new THREE.Color(0, 0, 0));
    mesh.count = n; mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor!.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, max]} frustumCulled={false} renderOrder={glow ? 3 : 0}>
      <boxGeometry args={[1, 1, 1]} />
      {glow ? <meshBasicMaterial toneMapped={false} transparent depthWrite={false} blending={THREE.AdditiveBlending} /> : <meshLambertMaterial />}
    </instancedMesh>
  );
};

// ---- A machine: a bench of steel with a slot for each core. Nothing about it is coloured until work is done on it.
const Machine: Draw<{m: MachineView; pen: Pen; k: number}> = ({m, pen, k}) => {
  if (m.show < 0.01) return null;
  const dark = m.dark ?? 0, live = k * (1 - 0.9 * dark), top = m.h * m.show, [x0, , z0] = m.at;
  const edge = hot(STEEL, 0.95 * live), faint = hot(STEEL, 0.34 * live);
  if (!m.joint) pen.rect(x0, top + 0.004, z0, m.w, m.d, edge, {dash: false, w: 0.022});
  else {                  // a half of a machine parting in two: its rim, but on the joined side only as far as it has opened
    const y = top + 0.004, inner = x0 + (m.joint.side * m.w) / 2, outer = x0 - (m.joint.side * m.w) / 2, za = z0 - m.d / 2, zb = z0 + m.d / 2;
    pen.path([[inner, y, za], [outer, y, za], [outer, y, zb], [inner, y, zb]], 1, edge, {dash: false, w: 0.022});
    if (m.joint.open > 0.004) pen.line([inner, y, zb], [inner, y, za], hot(STEEL, 0.95 * live * clamp(m.joint.open)), 0.022, 0.022);
  }
  const n = m.slots.length, rows = Math.ceil(n / m.perRow), sw = m.slotW ?? (m.w - 0.27) / m.perRow - 0.08, sd = (m.d - 0.3) / rows - 0.14;
  m.slots.forEach((slot, c) => {
    const [dx0, dz] = slotOffset(m.w, m.d, m.perRow, n, c), dx = m.slotX ? m.slotX[c] : dx0, x = x0 + dx, z = z0 + dz;
    pen.rect(x, top + 0.004, z, sw, sd, faint, {dash: false, w: 0.012});
    // its core: a small light at the head of the slot
    const cz = z - sd / 2 - 0.085;
    pen.block([x - 0.07, top + 0.012, cz], [x + 0.07, top + 0.012, cz], mixc('#243542', '#0b1217', dark, k), 0.07, 0.024);
    pen.line([x - 0.05, top + 0.026, cz], [x + 0.05, top + 0.026, cz], mixc(STEEL, CYAN, clamp(slot.work * 3), (0.3 + slot.work * 2.3) * live), 0.035, 0.006);
  });
  if (m.mem !== undefined && m.mem > 0.001) {     // the memory band: a rail along the back edge, green as far as it is full (it fades in over the first sixth)
    const z = z0 - m.d / 2 + 0.075, a = x0 - m.w / 2 + 0.1, b = x0 + m.w / 2 - 0.1, on = clamp(m.mem * 6);
    pen.block([a, top + 0.02, z], [b, top + 0.02, z], mixc('#22323f', mixc('#1c2b36', '#0b1217', dark).getStyle(), on, k), 0.07, 0.04);
    pen.line([a, top + 0.043, z], [a + (b - a) * clamp(m.mem), top + 0.043, z], hot('#8df5b0', 1.5 * live * on), 0.05, 0.006);
  }
  const body = mixc('#16222b', '#070b0f', dark, k), lid = mixc('#22323f', '#0a1015', dark, k);
  // the body stands in from the lid's edges; a half that has not parted yet reaches its joined edge, so the two halves are one bench
  const bodyX = m.joint ? (m.joint.side * 0.07 * (1 - clamp(m.joint.open))) / 2 : 0, bodyW = m.joint ? m.w - 0.14 + 0.07 * (1 - clamp(m.joint.open)) : m.w - 0.14;
  return (
    <group position={[x0, 0, z0]}>
      <mesh position={[bodyX, (top - 0.05) / 2, 0]}><boxGeometry args={[bodyW, Math.max(top - 0.05, 0.001), m.d - 0.14]} /><meshLambertMaterial color={body} /></mesh>
      <mesh position={[0, top - 0.025, 0]}><boxGeometry args={[m.w, 0.05, m.d]} /><meshLambertMaterial color={lid} /></mesh>
      {m.tray !== undefined ? (      // the disk tray: a shallow drawer in its front
        <group position={[0, top * 0.45, m.d / 2 - 0.07 + 0.5 * m.tray]}>
          <mesh><boxGeometry args={[m.w - 0.5, 0.1, 0.03]} /><meshLambertMaterial color={mixc('#2a3b48', '#0b1217', dark, k)} emissive={AMBER} emissiveIntensity={0.25 * m.tray * live} /></mesh>
          {m.tray > 0.02 ? <mesh position={[0, -0.04, -0.25 * m.tray]}><boxGeometry args={[m.w - 0.56, 0.02, 0.5 * m.tray]} /><meshLambertMaterial color={mixc('#16232c', '#070b0f', dark, k)} /></mesh> : null}
        </group>
      ) : null}
    </group>
  );
};

// ---- A Python worker: a small dark box with a rim of light in its colour (Python's yellow), rising out of the table.
const Worker: Draw<{w: WorkerView; pen: Pen; k: number}> = ({w, pen, k}) => {
  if (w.show < 0.01) return null;
  const top = w.h * w.show, [x, , z] = w.at, tint = w.tint ?? '#f2e04a';
  pen.rect(x, top + 0.004, z, w.w, w.d, hot(tint, (0.55 + 1.2 * (w.lit ?? 0)) * w.show * k), {dash: false, w: 0.02});
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, top / 2, 0]}><boxGeometry args={[w.w - 0.06, Math.max(top, 0.001), w.d - 0.06]} /><meshLambertMaterial color={mixc('#1d2630', '#2a2a18', 0.35, k)} /></mesh>
    </group>
  );
};

/** A partition's footprint and height for its weight: its volume is in proportion to the weight. */
function pileSize(p: PartView): {w: number; d: number; h: number} {
  const size = p.size ?? 1, s = Math.min(1.5, Math.pow(size, 0.25));
  return {w: p.w * s, d: p.d * s, h: (p.h * size) / (s * s)};
}
// ---- A partition: a dashed violet outline while it is only planned; a pile of light once the data is there.
const Part: Draw<{p: PartView; pen: Pen; k: number; pool: THREE.Texture}> = ({p, pen, k, pool}) => {
  const live = k * (1 - 0.85 * (p.dim ?? 0)), {w, d, h} = pileSize(p), [x, y, z] = p.at, glow = p.glow ?? 0, hatch = p.hatch ?? 0;
  if (p.plan > 0.01) {                 // planned: its top edge plain to see, its sides and foot fainter, so twenty side by side stay twenty
    const c = (g: number) => hot(VIOLET, g * p.plan * live), o = {dash: true, w: 0.014, on: 0.05, off: 0.036};
    pen.rect(x, y + h, z, w, d, c(1.7), o); pen.rect(x, y + 0.006, z, w, d, c(0.6), {...o, w: 0.01});
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) pen.path([[x + (sx * w) / 2, y, z + (sz * d) / 2], [x + (sx * w) / 2, y + h, z + (sz * d) / 2]], 1, c(sz > 0 ? 1.0 : 0.5), {...o, w: 0.011});
  }
  const fh = h * clamp(p.fill);
  if (fh < 0.004) return null;
  const line = hot(p.tint, (0.85 + glow * 0.9) * live);
  pen.rect(x, y + fh + 0.003, z, w, d, line, {dash: false, w: 0.014});
  for (let s = 0.075; s < fh - 0.02; s += 0.075) pen.rect(x, y + s, z, w + 0.004, d + 0.004, hot(p.tint, 0.3 * live), {dash: false, w: 0.007});   // the pile's layers
  if (hatch > 0.01) {                  // skew: a hatch across its top and its front
    const c = hot(p.tint, 1.5 * hatch * live);
    for (let s = -d + 0.07; s < w; s += 0.085) {
      const a = Math.max(0, s), b = Math.min(w, s + d);
      if (b > a) pen.line([x - w / 2 + a, y + fh + 0.006, z + d / 2 - (a - s)], [x - w / 2 + b, y + fh + 0.006, z + d / 2 - (b - s)], c, 0.012, 0.004);
    }
    for (let s = -fh + 0.07; s < w; s += 0.085) {
      const a = Math.max(0, s), b = Math.min(w, s + fh);
      if (b > a) pen.line([x - w / 2 + a, y + (a - s), z + d / 2 + 0.004], [x - w / 2 + b, y + (b - s), z + d / 2 + 0.004], c, 0.004, 0.012);
    }
  }
  return (
    <group position={[x, y, z]}>
      <mesh position={[0, fh / 2, 0]}><boxGeometry args={[w, fh, d]} /><meshLambertMaterial color={mixc('#0c151b', p.tint, 0.2, live)} emissive={p.tint} emissiveIntensity={(0.2 + glow * 0.3) * live} /></mesh>
      <mesh position={[0, fh + 0.001, 0]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[w - 0.02, d - 0.02]} /><meshBasicMaterial color={hot(p.tint, (0.42 + glow * 0.55) * live)} toneMapped={false} /></mesh>
      {glow > 0.02 ? <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 0]} scale={[w * 3.4, d * 2.2, 1]}><planeGeometry args={[1, 1]} /><meshBasicMaterial map={pool} color={hot(p.tint, 0.8)} transparent opacity={glow * 0.5 * live} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} /></mesh> : null}
    </group>
  );
};

// ---- One drawer of the archive. Shut, it is a front with a year on it. Pulled out, its columns stand in it side by side.
const ArchiveDrawer: Draw<{d: ArchiveDrawerView; pen: Pen; k: number}> = ({d, pen, k}) => {
  const show = d.show ?? 1;
  if (show < 0.01) return null;
  const live = k * (1 - 0.72 * d.dim) * show, [x, , z] = d.at, zf = z + d.pull, out = d.pull > 0.02;   // show: it comes out of the dark
  pen.line([x - d.w / 2 + 0.03, d.h - 0.035, zf + 0.034], [x + d.w / 2 - 0.03, d.h - 0.035, zf + 0.034], hot(STEEL, 0.85 * live), 0.012, 0.012);
  pen.block([x - 0.13, d.h * 0.25, zf + 0.04], [x + 0.13, d.h * 0.25, zf + 0.04], hot('#93a8b5', 0.9 * live), 0.03, 0.035);
  if (out && d.colw) {                 // columns of different widths, side by side (their shares measured)
    const z0 = z + 0.1, z1 = zf - 0.06, rest = d.rest ?? 0, sweep = d.sweep ?? d.cols;
    columnSpans(d.w, d.colw).forEach((s, i) => {
      const pick = d.picks?.find((p) => p.i === i), o = pick?.out ?? 0, lit = clamp(sweep - i);
      const cx = x + s.x, y = 0.21 + PICK.up * o, dz = PICK.fwd * o;
      const tone = (0.42 + 0.58 * lit) * (1 - 0.8 * rest * (1 - o)) * live;
      pen.block([cx, y, z0 + dz], [cx, y, z1 + dz], mixc(i % 2 ? '#6a8396' : '#7891a4', '#7c6fd6', o * 0.55, tone * (1 + 0.5 * o)), s.w, 0.3);
      const edge = hot(STEEL, (0.35 + 0.75 * lit) * (1 - 0.8 * rest * (1 - o)) * live);       // its top edges, so a thin column still reads as one
      pen.line([cx - s.w / 2, y + 0.152, z1 + dz + 0.002], [cx + s.w / 2, y + 0.152, z1 + dz + 0.002], edge, 0.008, 0.008);
      for (const sx of [-1, 1]) pen.line([cx + (sx * s.w) / 2, y + 0.152, z0 + dz], [cx + (sx * s.w) / 2, y + 0.152, z1 + dz], edge, 0.006, 0.006);
      if (o > 0.02 && s.w <= 0.04) pen.path([[cx, y + 0.158, z0 + dz], [cx, y + 0.158, z1 + dz]], 1, hot(VIOLET, 1.5 * o * live), {dash: true, w: s.w + 0.004, h: 0.008, on: 0.09, off: 0.06});
      else if (o > 0.02) {               // a wide column: a dashed violet edge round its top (a band as wide as it would read as stripes)
        const yt = y + 0.158, a = cx - s.w / 2, b = cx + s.w / 2, c = hot(VIOLET, 1.5 * o * live), dash = {dash: true, w: 0.01, h: 0.008, on: 0.09, off: 0.06};
        pen.path([[a, yt, z1 + dz], [a, yt, z0 + dz], [b, yt, z0 + dz], [b, yt, z1 + dz], [a, yt, z1 + dz]], 1, c, dash);
      }
    });
  } else if (out) {
    const z0 = z + 0.1, z1 = zf - 0.06, rest = d.rest ?? 0, sweep = d.sweep ?? d.cols, cw = Math.min(0.016, ((d.w - 0.14) / d.cols) * 0.62);
    for (let i = 0; i < d.cols; i++) {
      const pick = d.picks?.find((p) => p.i === i), o = pick?.out ?? 0, lit = clamp(sweep - i);
      const cx = x + columnX(d.w, d.cols, i), y = 0.21 + PICK.up * o, dz = PICK.fwd * o;
      const tone = (0.42 + 0.58 * lit) * (1 - 0.8 * rest * (1 - o)) * live;
      pen.block([cx, y, z0 + dz], [cx, y, z1 + dz], mixc(i % 2 ? '#51677a' : '#5d7487', '#7c6fd6', o * 0.55, tone * (1 + 0.5 * o)), cw, 0.3);
      if (o > 0.02) pen.path([[cx, y + 0.158, z0 + dz], [cx, y + 0.158, z1 + dz]], 1, hot(VIOLET, 1.5 * o * live), {dash: true, w: cw + 0.004, h: 0.008, on: 0.09, off: 0.06});
    }
  }
  if (out && d.files && d.files.show > 0.004) {   // its files: slabs across the columns, the first at the front
    const f = d.files, z0 = z + 0.1, z1 = zf - 0.06, deep = (z1 - z0) / f.n, y = FILE_TOP, x0 = x - d.w / 2 + 0.045, x1 = x + d.w / 2 - 0.045;
    const lit = (s: number) => clamp(f.lit?.[s] ?? 0);
    for (let s = 0; s <= f.n; s++) {             // the lines between them (and at both ends), bright beside a lit file
      const zl = z1 - s * deep, g = Math.max(s > 0 ? lit(s - 1) : 0, s < f.n ? lit(s) : 0);
      pen.line([x0, y, zl], [x1, y, zl], hot(STEEL, (0.55 + 1.1 * g) * f.show * live), 0.009, 0.006);
    }
    for (let s = 0; s < f.n; s++) {
      const g = lit(s);
      if (g < 0.01) continue;
      const zc = z1 - (s + 0.5) * deep;
      pen.line([x0 + 0.01, y - 0.002, zc], [x1 - 0.01, y - 0.002, zc], hot(CYAN, 0.45 * g * f.show * live), deep - 0.016, 0.004);
      for (const sx of [x0, x1]) pen.line([sx, y, zc - deep / 2], [sx, y, zc + deep / 2], hot(STEEL, 1.4 * g * f.show * live), 0.009, 0.006);
    }
  }
  const wood = (c: string) => mixc(c, '#06090c', 0, live);
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, d.h / 2, -0.02 - d.deep / 2]}><boxGeometry args={[d.w + 0.1, d.h + 0.04, d.deep]} /><meshLambertMaterial color={wood('#111b23')} /></mesh>
      <mesh position={[0, d.h / 2, d.pull + 0.012]}><boxGeometry args={[d.w, d.h - 0.04, 0.035]} /><meshLambertMaterial color={wood('#2a3a47')} /></mesh>
      {out ? (
        <>
          <mesh position={[0, 0.045, d.pull / 2]}><boxGeometry args={[d.w - 0.06, 0.02, d.pull]} /><meshLambertMaterial color={wood('#16222b')} /></mesh>
          {[-1, 1].map((s) => <mesh key={s} position={[s * (d.w / 2 - 0.035), 0.17, d.pull / 2]}><boxGeometry args={[0.02, 0.26, d.pull]} /><meshLambertMaterial color={wood('#1c2a35')} /></mesh>)}
        </>
      ) : null}
    </group>
  );
};

// ---- The plan pane: glass over the back of the table. Its frame is steel; what is drawn on it is the plan.
const PlanPane: Draw<{p: PlanPaneView; pen: Pen}> = ({p, pen}) => {
  if (p.show < 0.01) return null;
  const a = (p.tilt * Math.PI) / 180, nrm: V3 = [0, Math.sin(a), Math.cos(a)];
  const at = (u: number, v: number, n = 0.012): V3 => [p.at[0] + u, p.at[1] + v * Math.cos(a) + n * nrm[1], p.at[2] - v * Math.sin(a) + n * nrm[2]];
  const frame = mixc(STEEL, '#dcecf7', p.lit, (0.4 + 0.5 * p.lit) * p.show), W = p.w / 2, H = p.h, flat = {w: 0.024, h: 0.008, up: nrm};
  const drawn = p.draw ?? 1, glass = p.draw === undefined ? 1 : clamp((drawn - 0.6) / 0.4), feet = p.draw === undefined ? 1 : clamp((drawn - 0.85) / 0.15);
  pen.path([at(-W, 0), at(W, 0), at(W, H), at(-W, H), at(-W, 0)], drawn, frame, {dash: false, ...flat});
  for (const sx of [-1, 1]) {          // the feet it stands on
    if (feet > 0.004) pen.line(at(sx * (W - 0.5), 0), [p.at[0] + sx * (W - 0.5), 0, p.at[2] + 0.05], hot(STEEL, 0.4 * p.show * feet), 0.02, 0.02, [0, 0, 1]);
  }
  for (const l of p.lines) {
    if (l.f < 0.004 || (l.opacity ?? 1) < 0.01) continue;
    let pts = l.pts;
    if (l.bow && pts.length === 2) pts = Array.from({length: 25}, (_, i) => { const t = i / 24; return [pts[0][0] + (pts[1][0] - pts[0][0]) * t, pts[0][1] + (pts[1][1] - pts[0][1]) * t + 4 * l.bow! * t * (1 - t)] as [number, number]; });
    pen.path(pts.map(([u, v]) => at(u, v, 0.016)), l.f, hot(l.tint ?? VIOLET, (l.gain ?? 1.7) * (l.opacity ?? 1) * p.show), {dash: l.dash !== false, w: l.w ?? 0.03, h: 0.008, up: nrm, on: l.on ?? 0.12, off: l.off ?? 0.085});
  }
  for (const n of p.nodes) if (n.shape === 'box' && n.show > 0.01) {
    const [u, v] = n.at, s = n.size ?? 0.22, c = hot(n.tint ?? VIOLET, (1.3 + 0.9 * (n.lit ?? 0)) * n.show * p.show);
    pen.path([at(u - s * 0.42, v - s / 2, 0.016), at(u + s * 0.42, v - s / 2, 0.016), at(u + s * 0.42, v + s / 2, 0.016), at(u - s * 0.42, v + s / 2, 0.016), at(u - s * 0.42, v - s / 2, 0.016)], 1, c, {dash: true, w: 0.018, h: 0.008, up: nrm, on: 0.05, off: 0.036});
  }
  return (
    <group position={p.at} rotation={[-a, 0, 0]}>
      <mesh position={[0, H / 2, 0]} renderOrder={1}><planeGeometry args={[p.w, H]} /><meshBasicMaterial color="#0a1822" transparent opacity={(0.34 + 0.2 * p.lit) * p.show * glass} depthWrite={false} /></mesh>
      <mesh position={[0, H / 2, 0.004]} renderOrder={2}><planeGeometry args={[p.w, H]} /><meshBasicMaterial color={hot(VIOLET, 0.5)} transparent opacity={0.07 * p.lit * p.show * glass} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} /></mesh>
      {p.nodes.filter((n) => n.show > 0.01 && n.shape !== 'box').map((n) => {
        const s = n.size ?? (n.shape === 'dot' ? 0.1 : 0.26), o = n.show * p.show, lit = n.lit ?? 0;
        if (n.shape === 'dot') return (
          <group key={n.key} position={[n.at[0], n.at[1], 0.018]} scale={n.show}>
            <mesh renderOrder={4}><ringGeometry args={[s * 0.62, s, 40]} /><meshBasicMaterial color={hot(n.tint ?? VIOLET, 1.7 + lit)} toneMapped={false} transparent opacity={o} depthWrite={false} /></mesh>
            <mesh renderOrder={4}><circleGeometry args={[s * 0.3, 24]} /><meshBasicMaterial color={hot(n.tint ?? VIOLET, 2.0 + lit)} toneMapped={false} transparent opacity={o} depthWrite={false} /></mesh>
          </group>
        );
        // a recipe: a small card with the steps written on it
        return (
          <group key={n.key} position={[n.at[0], n.at[1], 0.018]} scale={0.6 + 0.4 * n.show}>
            <mesh renderOrder={4}><planeGeometry args={[s, s * 0.72]} /><meshBasicMaterial color={hot(n.tint ?? PAPER, 0.5 + 0.35 * lit)} toneMapped={false} transparent opacity={o} depthWrite={false} /></mesh>
            {[0.17, -0.02, -0.2].map((y, i) => <mesh key={i} position={[i === 2 ? -s * 0.14 : 0, y * s, 0.002]} renderOrder={5}><planeGeometry args={[i === 2 ? s * 0.5 : s * 0.78, s * 0.07]} /><meshBasicMaterial color={i ? '#33414b' : hot(VIOLET, 0.75)} toneMapped={false} transparent opacity={o} depthWrite={false} /></mesh>)}
          </group>
        );
      })}
    </group>
  );
};

// ---- The disk: a dark slab let into the table, with an amber rim (going to disk is a cost).
const Disk: Draw<{d: DiskView; pen: Pen; k: number}> = ({d, pen, k}) => {
  if (d.show < 0.01) return null;
  const [x, , z] = d.at, g = d.glow ?? 0;
  pen.rect(x, 0.012, z, d.w * d.show, d.d, mixc(STEEL, AMBER, clamp(0.35 + g), (0.55 + 1.3 * g) * k * d.show), {dash: false, w: 0.022});
  for (const s of [-0.25, 0, 0.25]) pen.line([x - (d.w / 2 - 0.2) * d.show, 0.012, z + s * d.d], [x + (d.w / 2 - 0.2) * d.show, 0.012, z + s * d.d], hot(AMBER, (0.12 + 0.5 * g) * k * d.show), 0.01, 0.004);
  return <mesh position={[x, 0.004, z]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[d.w * d.show, d.d]} /><meshBasicMaterial color={mixc('#010204', '#1a0f04', g)} /></mesh>;
};

// ---- A sheet with a list on it (the directory). Its lines fade out down the page: a long list, not a number of rows.
const Sheet: React.FC<{s: SheetView; k: number}> = ({s, k}) => {
  if (s.show < 0.01) return null;
  const stand = s.stand ?? 0, g = s.glow ?? 0;
  return (
    <group position={s.at} rotation={[-(Math.PI / 2) * (1 - stand), 0, 0]} scale={s.show}>
      <mesh><planeGeometry args={[s.w, s.h]} /><meshBasicMaterial color={hot(s.tint ?? PAPER, (0.62 + 0.5 * g) * k)} toneMapped={false} side={THREE.DoubleSide} /></mesh>
      <mesh position={[0, s.h * 0.36, 0.002]}><planeGeometry args={[s.w * 0.84, s.h * 0.1]} /><meshBasicMaterial color="#24323c" /></mesh>
      {[0.16, 0.02, -0.12, -0.26, -0.4].map((y, i) => (
        <mesh key={i} position={[0, s.h * y, 0.002]}><planeGeometry args={[s.w * 0.84, s.h * 0.045]} /><meshBasicMaterial color="#52626d" transparent opacity={1 - i * 0.2} /></mesh>
      ))}
    </group>
  );
};

// ---- A field: many small things, each a rectangle with an outline of light, perhaps a dark floor, and blocks of light in it.
// It gives its boxes to a pen of its own. A field on the pane is not dimmed with the table (the pane never is).
function drawField(f: FieldView, pen: Pen, pane: PlanPaneView | undefined, k: number) {
  const lw = f.line ?? 0.006, [on, off] = f.dash ?? [0.02, 0.014];
  let at: (x: number, z: number, h?: number) => V3, up: V3 = UP, live = k;
  if (f.on === 'pane') {
    if (!pane || pane.show < 0.01) return;
    const a = (pane.tilt * Math.PI) / 180, nrm: V3 = [0, Math.sin(a), Math.cos(a)];
    at = (u, v, n = 0) => [pane.at[0] + u, pane.at[1] + v * Math.cos(a) + (0.016 + n) * nrm[1], pane.at[2] - v * Math.sin(a) + (0.016 + n) * nrm[2]];
    up = nrm; live = pane.show;
  } else {
    const y = f.y ?? 0.012;
    at = (x, z, h = 0) => [x, y + h, z];
  }
  for (const it of f.items) {
    const [cx, cz] = it.at, hw = it.w / 2, hd = it.d / 2;
    if (f.on === 'table' && (it.floor ?? 0) > 0.004) pen.block(at(cx - hw, cz, -0.004), at(cx + hw, cz, -0.004), mixc('#03070a', '#1b2a35', clamp(it.floor ?? 0), k), it.d, 0.008);
    if (it.gain > 0.004) pen.path([at(cx - hw, cz - hd), at(cx + hw, cz - hd), at(cx + hw, cz + hd), at(cx - hw, cz + hd), at(cx - hw, cz - hd)], 1,
      hot(it.tint ?? STEEL, it.gain * live), {dash: !!it.dash, w: lw, h: lw * 0.6, up, on, off});
    for (const b of it.blocks ?? []) if (b.gain > 0.004 && b.w > 1e-4) {
      const x = cx + b.at[0], z = cz + b.at[1];
      pen.line(at(x - b.w / 2, z, b.h / 2), at(x + b.w / 2, z, b.h / 2), hot(b.tint, b.gain * live), b.d, b.h, up);
    }
  }
}

/** One table of the Spark model. */
export const SparkParts: React.FC<{s: SparkState; pool: THREE.Texture}> = ({s, pool}) => {
  const pen = new Pen(), k = 1 - 0.8 * (s.dim ?? 0);
  // each part gives its lines to the pen as it is made, so the pen is drawn last
  const parts = (
    <>
      {(s.disks ?? []).map((d) => <React.Fragment key={d.key}>{Disk({d, pen, k})}</React.Fragment>)}
      {s.archive.map((d) => <React.Fragment key={d.key}>{ArchiveDrawer({d, pen, k})}</React.Fragment>)}
      {s.machines.map((m) => <React.Fragment key={m.key}>{Machine({m, pen, k})}</React.Fragment>)}
      {s.parts.map((p) => <React.Fragment key={p.key}>{Part({p, pen, k, pool})}</React.Fragment>)}
      {(s.sheets ?? []).map((x) => <Sheet key={x.key} s={x} k={k} />)}
      {(s.workers ?? []).map((w) => <React.Fragment key={w.key}>{Worker({w, pen, k})}</React.Fragment>)}
      {s.pane ? PlanPane({p: s.pane, pen}) : null}
    </>
  );
  for (const c of s.chips ?? []) if (c.show > 0.01) pen.line([c.at[0] - c.w / 2, c.at[1], c.at[2]], [c.at[0] + c.w / 2, c.at[1], c.at[2]], hot(c.tint, (0.8 + 1.1 * (c.lit ?? 0)) * c.show * k), c.d, 0.016);
  for (const p of s.paths ?? []) if (p.f > 0.004) pen.path(p.pts, p.f, hot(p.tint ?? VIOLET, (p.gain ?? 1.6) * (p.opacity ?? 1)), {dash: p.dash !== false, w: p.w ?? 0.024});
  let field: React.ReactElement | null = null;
  if (s.fields?.length) {
    const fp = new Pen();
    for (const f of s.fields) drawField(f, fp, s.pane, k);
    field = <><Boxes items={fp.solid} max={FIELD_MAX} /><Boxes items={fp.glow} glow max={FIELD_MAX} /></>;
  }
  return (
    <group position={s.origin ?? [0, 0, 0]} scale={s.scale ?? 1}>
      {parts}
      <Boxes items={pen.solid} />
      <Boxes items={pen.glow} glow />
      {field}
    </group>
  );
};
