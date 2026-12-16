import React, {useLayoutEffect, useMemo, useRef} from 'react';
import {staticFile} from 'remotion';
import * as THREE from 'three';
import {useTex} from '../components/useTex';
import {clamp, ease} from './kit';
import {AMBER, BOX, CYAN, DISK_AT, DOOR, DRAWER, FLOOR_T, KIND_TINT, RED, REEL_AT, SURFACE_Y, TABLE, WALL_H, WALL_T, benchTopY, rowZ,
  MONEY, type BeamView, type BenchView, type CardView, type ChipView, type DrawerView, type PhoneView, type FieldView, type Frame, type GateView, type MachinesView, type ModelState, type PaneView, type PulseView,
  type RecordView, type RoomView, type SlabsView, type SparkView, type StandView, type StripView, type SurfaceView, type TableView, type TilesView, type TokenView, type UprightView, type WireView} from './model';
import {padZ, workZ} from './model';
import {SparkParts} from './spark/Parts';

// Draws a ModelState. Nothing here knows about time: every number arrives from the scene files.
const hot = (hex: string, k: number) => new THREE.Color(hex).multiplyScalar(k);
const mix = (a: string, b: string, t: number, k = 1) => new THREE.Color(a).lerp(new THREE.Color(b), t).multiplyScalar(k);

const ANGLE = [0, -Math.PI / 2, Math.PI, Math.PI / 2];   // turns a wall built on the east side to the east, south, west, north
const SIDE = (BOX - DOOR) / 2;

const Room: React.FC<{room: RoomView; rim: number}> = ({room, rim}) => {
  const alpha = 1 - ease(0.45, 1, room.fall);
  if (room.rise <= 0.002 || alpha < 0.01) return null;
  const rise = Math.max(room.rise, 0.001), top = WALL_H * room.rise, see = alpha < 0.995;
  const tip = -room.fall * (Math.PI / 2) * 0.97;         // "the walls fall": each one tips outwards about its foot
  const wall = <meshLambertMaterial color="#2b414f" transparent={see} opacity={alpha} depthWrite={!see} />;
  const cap = (opacity: number) => <meshBasicMaterial color={hot(AMBER, 1.5 * rim)} toneMapped={false} transparent opacity={opacity * alpha} />;
  return (
    <group position={[room.x, room.y, room.z]}>
      <group scale={[1, rise, 1]}>
        <mesh position={[0, FLOOR_T / 2, 0]}><boxGeometry args={[BOX, FLOOR_T, BOX]} /><meshLambertMaterial color="#1b2c37" transparent={see} opacity={alpha} depthWrite={!see} /></mesh>
      </group>
      {room.doors.map((door, d) => (
        <group key={d} rotation={[0, ANGLE[d], 0]}>
          <group position={[BOX / 2 - WALL_T / 2, 0, 0]} rotation={[0, 0, tip]}>
            <group scale={[1, rise, 1]}>
              {door ? (
                <>
                  {[-1, 1].map((s) => <mesh key={s} position={[0, WALL_H / 2, s * (DOOR / 2 + SIDE / 2)]}><boxGeometry args={[WALL_T, WALL_H, SIDE]} />{wall}</mesh>)}
                  <mesh position={[0, (WALL_H * (1 - room.open)) / 2, 0]} scale={[1, Math.max(1 - room.open, 0.001), 1]}><boxGeometry args={[WALL_T, WALL_H, DOOR]} />{wall}</mesh>
                </>
              ) : (
                <mesh position={[0, WALL_H / 2, 0]}><boxGeometry args={[WALL_T, WALL_H, BOX]} />{wall}</mesh>
              )}
            </group>
            {/* the lit top edge of the wall */}
            {door ? (
              <>
                {[-1, 1].map((s) => <mesh key={s} position={[0, top + 0.006, s * (DOOR / 2 + SIDE / 2)]}><boxGeometry args={[WALL_T + 0.004, 0.012, SIDE]} />{cap(room.rise)}</mesh>)}
                {room.open < 0.98 ? <mesh position={[0, top * (1 - room.open) + 0.006, 0]}><boxGeometry args={[WALL_T + 0.004, 0.012, DOOR]} />{cap(room.rise * (1 - room.open))}</mesh> : null}
              </>
            ) : (
              <mesh position={[0, top + 0.006, 0]}><boxGeometry args={[WALL_T + 0.004, 0.012, BOX]} />{cap(room.rise)}</mesh>
            )}
          </group>
          {/* a lit step outside every door */}
          {door && room.open > 0.01 ? <mesh position={[BOX / 2 + 0.07, 0.016, 0]}><boxGeometry args={[0.14, 0.03, DOOR]} /><meshBasicMaterial color={hot(AMBER, (0.2 + room.open * 0.6) * rim)} toneMapped={false} transparent opacity={room.open * alpha} /></mesh> : null}
        </group>
      ))}
    </group>
  );
};

// One record. In a room it is a card with a coloured stripe; in a table it is a row whose first
// cell is that stripe. Every part of it moves from the one shape to the other as m goes 0 to 1.
const Rec: React.FC<{r: RecordView}> = ({r}) => {
  const m = r.m, L = (a: number, b: number) => a + (b - a) * m;
  const tint = r.keyTint ?? KIND_TINT[r.kind], y = L(0.012, 0.017);
  const bar = (key: number, x: number, z: number, w: number, d: number, color: THREE.Color, opacity: number) => (opacity > 0.01 ? (
    <mesh key={key} position={[x, y, z]} scale={[w, 1, d]}><boxGeometry args={[1, 0.004, 1]} /><meshBasicMaterial color={color} transparent={opacity < 0.995} opacity={opacity} /></mesh>
  ) : null);
  const ink = mix('#39444b', '#7b93a3', m), size = r.scale ?? 1;
  if (size < 0.01) return null;
  return (
    <group position={[r.x, r.y, r.z]} rotation={[0, r.yaw, 0]} scale={size}>
      <mesh scale={[L(0.6, TABLE.width), 1, L(0.8, TABLE.row)]}>
        <boxGeometry args={[1, 0.02, 1]} />
        <meshLambertMaterial color={mix('#a9b6bd', '#2c4353', m)} emissive={mix('#fff1dc', '#c8efff', m)} emissiveIntensity={L(0.05 + r.lit * 0.5, 0.02 + r.glow * 0.8)} />
      </mesh>
      <mesh position={[L(0, TABLE.cols[0]), 0.012, L(-0.31, 0)]} scale={[L(0.6, TABLE.colW[0] - 0.06), 1, L(0.16, TABLE.row - 0.07)]}>
        <boxGeometry args={[1, 0.006, 1]} /><meshBasicMaterial color={hot(tint, L(0.5 + r.lit * 1.3, 0.55 + r.keyGlow * 1.35 + r.glow * 0.6))} toneMapped={false} />
      </mesh>
      {r.fk && m > 0.55 ? (
        <mesh position={[TABLE.cols[1], 0.012, 0]} scale={[TABLE.colW[1] - 0.06, 1, TABLE.row - 0.07]}>
          <boxGeometry args={[1, 0.006, 1]} /><meshBasicMaterial color={hot(r.fkTint ?? KIND_TINT[r.fk], 0.3 + r.fkGlow * 1.5 + r.glow * 0.6)} toneMapped={false} transparent opacity={ease(0.55, 1, m) * (r.fkShow ?? 1)} />
        </mesh>
      ) : null}
      {bar(0, L(-0.06, TABLE.cols[1]), L(-0.08, 0), L(0.38, 0.6), L(0.045, 0.05), r.fk ? ink.clone().lerp(mix('#39444b', '#1b2830', m), r.fkShow ?? 1) : ink, 1 - r.fkText)}
      {bar(1, L(-0.06, TABLE.cols[2]), L(0.08, 0), L(0.38, 0.72), L(0.045, 0.05), ink, 1)}
      {bar(2, L(-0.06, TABLE.cols[2]), L(0.24, 0), L(0.38, 0.3), 0.045, ink, 1 - ease(0, 0.6, m))}
    </group>
  );
};

/** A flat strip on the table from a to b, drawn as far as f. */
const Strip: React.FC<{s: StripView}> = ({s}) => {
  const x = s.a[0] + (s.b[0] - s.a[0]) * s.f, z = s.a[1] + (s.b[1] - s.a[1]) * s.f;
  return (
    <mesh position={[(s.a[0] + x) / 2, s.y, (s.a[1] + z) / 2]} rotation={[-Math.PI / 2, 0, 0]} scale={[Math.abs(x - s.a[0]) + s.w, Math.abs(z - s.a[1]) + s.w, 1]} renderOrder={s.y > 0.5 ? 2 : 0}>
      <planeGeometry args={[1, 1]} /><meshBasicMaterial color={mix(s.color, s.to, s.mix, s.gain)} toneMapped={false} transparent opacity={s.opacity} depthWrite={false} />
    </mesh>
  );
};

// A table: a header and a thin lit outline. The rows are the records themselves.
const Table: React.FC<{tb: TableView}> = ({tb}) => {
  const head = TABLE.top - TABLE.pitch, z0 = head - TABLE.row / 2 - 0.13, z1 = rowZ(TABLE.rows - 1) + TABLE.row / 2 + 0.13, w = TABLE.width + 0.26;
  const line = <meshBasicMaterial color={hot(CYAN, 1.7)} toneMapped={false} transparent opacity={tb.show} />;
  if (tb.show < 0.01) return null;
  return (
    <group position={[tb.x, 0, tb.z ?? 0]}>
      <mesh position={[0, 0.03, head]}><boxGeometry args={[TABLE.width, 0.02, TABLE.row]} /><meshBasicMaterial color={hot('#2f6f86', 1)} toneMapped={false} transparent opacity={tb.show} /></mesh>
      {[z0, z1].map((z) => <mesh key={z} position={[0, 0.012, z]}><boxGeometry args={[w * tb.show, 0.012, 0.024]} />{line}</mesh>)}
      {[-w / 2, w / 2].map((x) => <mesh key={x} position={[x, 0.012, (z0 + z1) / 2]}><boxGeometry args={[0.024, 0.012, (z1 - z0) * tb.show]} />{line}</mesh>)}
    </group>
  );
};

// The machine's route: an arc of light from one matching number to the next.
const Beam: React.FC<{b: BeamView}> = ({b}) => {
  const SEG = 48, RAD = 8;
  const geo = useMemo(() => {
    const a = new THREE.Vector3(...b.from), c = new THREE.Vector3(...b.to), mid = a.clone().add(c).multiplyScalar(0.5);
    mid.y += b.lift !== undefined ? 2 * b.lift : 0.55 + a.distanceTo(c) * 0.14;     // the curve rises to half of this
    return new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, mid, c), SEG, 0.026, RAD, false);
  }, [b.from.join(), b.to.join(), b.lift]);       // eslint-disable-line react-hooks/exhaustive-deps
  geo.setDrawRange(0, Math.round(b.f * SEG) * RAD * 6);
  if (b.f < 0.02 || b.opacity < 0.01) return null;
  return <mesh geometry={geo}><meshBasicMaterial color={hot(b.tint ?? '#c9f3ff', b.gain ?? 2.3)} toneMapped={false} transparent opacity={b.opacity} /></mesh>;
};

// A coin of money, or a bank card held over the table.
const Token: React.FC<{k: TokenView; pool: THREE.Texture}> = ({k, pool}) => {
  if (k.show < 0.01) return null;
  if (k.shape === 'coin') return (
    <group position={k.at}>
      <mesh scale={k.show}><cylinderGeometry args={[0.17, 0.17, 0.05, 32]} /><meshBasicMaterial color={hot(k.tint, 2.1)} toneMapped={false} /></mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.04, 0]} scale={1.5}><planeGeometry args={[1, 1]} /><meshBasicMaterial map={pool} color={hot(k.tint, 1.1)} transparent opacity={k.show * 0.9} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} /></mesh>
    </group>
  );
  if (k.shape === 'reader') return (
    <group position={k.at} rotation={[0, k.yaw ?? 0, 0]} scale={k.show}>
      <mesh position={[0, 0.06, 0]}><boxGeometry args={[1.05, 0.12, 1.5]} /><meshLambertMaterial color="#27394a" /></mesh>
      <mesh position={[0, 0.125, -0.42]}><boxGeometry args={[0.72, 0.01, 0.36]} /><meshBasicMaterial color={hot(k.tint, 0.55)} toneMapped={false} /></mesh>
      <mesh position={[0, 0.127, 0.22]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={2}><ringGeometry args={[0.24, 0.31, 48]} /><meshBasicMaterial color={hot(k.tint, 2.2)} toneMapped={false} transparent opacity={0.95} /></mesh>
    </group>
  );
  return (
    <group position={k.at} rotation={[0, k.yaw ?? 0, 0]} scale={k.show * 1.45}>
      <group rotation={[0.85, 0, 0]}>
        <mesh><boxGeometry args={[0.78, 0.03, 0.5]} /><meshLambertMaterial color={mix(k.tint, '#ffffff', 0.15)} emissive={k.tint} emissiveIntensity={0.55} /></mesh>
        <mesh position={[0, 0.017, -0.12]}><boxGeometry args={[0.78, 0.004, 0.09]} /><meshBasicMaterial color="#1b2830" /></mesh>
        <mesh position={[-0.22, 0.017, 0.1]}><boxGeometry args={[0.16, 0.004, 0.12]} /><meshBasicMaterial color={hot('#fff6dc', 1.6)} toneMapped={false} /></mesh>
      </group>
    </group>
  );
};

// A veil over rows that are mid-change, or a lit frame around what belongs to one change.
const Pane: React.FC<{p: PaneView}> = ({p}) => {
  if (p.show < 0.01) return null;
  const line = <meshBasicMaterial color={hot(p.tint ?? '#dff6ff', p.gain ?? 1.8)} toneMapped={false} transparent opacity={p.kind === 'veil' ? p.show * 0.5 : p.show} />;
  const grow = p.kind === 'frame' ? p.show : 1;
  return (
    <group position={p.at}>
      {p.kind === 'veil' ? <mesh rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[p.w, p.d]} /><meshBasicMaterial color="#07141c" transparent opacity={p.show * 0.86} depthWrite={false} /></mesh> : null}
      {[-p.d / 2, p.d / 2].map((z) => <mesh key={z} position={[0, 0.004, z]}><boxGeometry args={[p.w * grow, 0.012, 0.026]} />{line}</mesh>)}
      {[-p.w / 2, p.w / 2].map((x) => <mesh key={x} position={[x, 0.004, 0]}><boxGeometry args={[0.026, 0.012, p.d * grow]} />{line}</mesh>)}
    </group>
  );
};

// The plain surface. Things on it draw after it (renderOrder 2), things under it before.
const Surface: React.FC<{s: SurfaceView}> = ({s}) => {
  const near = 90, len = near - s.far, solid = s.opacity > 0.99;
  if (s.opacity < 0.01 || len < 0.5) return null;
  return (
    <group position={[0, SURFACE_Y, 0]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, (near + s.far) / 2]} renderOrder={1}><planeGeometry args={[500, len]} /><meshBasicMaterial color="#060a10" transparent={!solid} opacity={s.opacity} depthWrite={solid} /></mesh>
      <mesh position={[0, 0.008, s.far]} renderOrder={2}><boxGeometry args={[500, 0.012, 0.07]} /><meshBasicMaterial color={hot(CYAN, 1.3)} toneMapped={false} transparent opacity={0.9} /></mesh>
    </group>
  );
};
const Pulse: React.FC<{p: PulseView}> = ({p}) => (p.show < 0.01 ? null : (
  <mesh position={p.at} rotation={[-Math.PI / 2, 0, 0]} scale={Math.max(p.r, 0.001)} renderOrder={1.5}><ringGeometry args={[0.965, 1, 128]} /><meshBasicMaterial color={hot(p.tint, 1.9)} toneMapped={false} transparent opacity={p.show} depthWrite={false} /></mesh>
));

function rand(seed: number) { let a = seed; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; }

// Facts beyond counting: small cards lying as far as the eye can see.
const Field: React.FC<{f: FieldView}> = ({f}) => {
  const ref = useRef<THREE.InstancedMesh>(null), N = 9000;
  useLayoutEffect(() => {
    const r = rand(11), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
    for (let i = 0; i < N; i++) {
      p.set((r() - 0.5) * 190, 0.02, 14 - r() ** 1.35 * 150);
      q.setFromEuler(e.set(-Math.PI / 2, 0, (r() - 0.5) * 1.2, 'YXZ'));
      ref.current!.setMatrixAt(i, m.compose(p, q, one));
    }
    ref.current!.instanceMatrix.needsUpdate = true;
  }, []);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, N]} visible={f.show > 0.01} frustumCulled={false}>
      <planeGeometry args={[0.34, 0.44]} /><meshBasicMaterial color={hot('#8fa6b3', 0.62)} transparent opacity={f.show} depthWrite={false} />
    </instancedMesh>
  );
};

// A whole table drawn as one picture, for the copies that spread across the world.
function slabTexture() {
  const n = 64, data = new Uint8Array(n * n * 4), put = (x: number, y: number, c: number[]) => data.set(c, (y * n + x) * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const v = (n - 1 - y) / n, row = Math.floor(v * 9), gap = (v * 9) % 1 > 0.8 || x < 1 || x > n - 2;   // v = 0 at the back, where the header is
    put(x, y, gap ? [0, 0, 0, 0] : row === 0 ? [47, 111, 134, 255] : x < n * 0.27 ? [111, 182, 204, 255] : [44, 67, 83, 255]);
  }
  const t = new THREE.DataTexture(data, n, n, THREE.RGBAFormat); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}
const SLABS = (() => {
  const out: {x: number; z: number; d: number}[] = [];
  for (let j = -3; j < 20; j++) for (let i = -16; i <= 16; i++) {
    const x = i * 5.0 + (j % 2 ? 2.5 : 0), z = 0.3 - j * 5.6;
    if (Math.abs(x) < 6.2 && Math.abs(z) < 4) continue;                      // where the first tables stand
    out.push({x, z, d: Math.hypot(x, z)});
  }
  return out;
})();
const Slabs: React.FC<{s: SlabsView}> = ({s}) => {
  const ref = useRef<THREE.InstancedMesh>(null), tex = useMemo(slabTexture, []);
  const tools = useMemo(() => ({m: new THREE.Matrix4(), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)), p: new THREE.Vector3(), k: new THREE.Vector3()}), []);
  useLayoutEffect(() => {
    SLABS.forEach((slab, i) => {
      const size = ease(slab.d, slab.d + 5, s.wave);
      ref.current!.setMatrixAt(i, tools.m.compose(tools.p.set(slab.x, 0.04 + (1 - size) * 0.8, slab.z), tools.q, tools.k.set(3.3 * size, 3.9 * size, 1)));
    });
    ref.current!.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, SLABS.length]} visible={s.show > 0.01} frustumCulled={false}>
      <planeGeometry args={[1, 1]} /><meshBasicMaterial map={tex} color={hot('#ffffff', 0.72)} toneMapped={false} transparent opacity={s.show} depthWrite={false} />
    </instancedMesh>
  );
};

// About 1962: data on reels of tape, and the new spinning disk.
const Machines: React.FC<{m: MachinesView}> = ({m}) => (
  <>
    {m.reel > 0.01 ? (
      <group position={REEL_AT} scale={m.reel}>
        {[-1.25, 1.25].map((x, i) => (
          <group key={x} position={[x, 0, 0]} rotation={[0, m.turn * (i ? 1.6 : 1), 0]}>
            <mesh position={[0, 0.07, 0]}><cylinderGeometry args={[1.1, 1.1, 0.14, 48]} /><meshLambertMaterial color="#22313c" /></mesh>
            <mesh position={[0, 0.15, 0]}><cylinderGeometry args={[i ? 0.62 : 0.95, i ? 0.62 : 0.95, 0.03, 48]} /><meshLambertMaterial color="#7a5a3c" /></mesh>
            <mesh position={[0, 0.17, 0]}><cylinderGeometry args={[0.3, 0.3, 0.04, 24]} /><meshLambertMaterial color="#9fb2bd" /></mesh>
            {[0, 1, 2].map((k) => <mesh key={k} position={[Math.cos((k * 2 * Math.PI) / 3) * 0.17, 0.195, Math.sin((k * 2 * Math.PI) / 3) * 0.17]}><cylinderGeometry args={[0.055, 0.055, 0.02, 12]} /><meshBasicMaterial color="#0c1218" /></mesh>)}
          </group>
        ))}
        <mesh position={[0, 0.15, -0.92]}><boxGeometry args={[2.5, 0.02, 0.07]} /><meshLambertMaterial color="#7a5a3c" /></mesh>
        <mesh position={[0, 0.02, 0]}><boxGeometry args={[5.2, 0.04, 2.7]} /><meshLambertMaterial color="#141f28" /></mesh>
      </group>
    ) : null}
    {m.disk > 0.01 ? (
      <group position={DISK_AT} scale={m.disk}>
        <group rotation={[0, m.spin, 0]}>
          <mesh position={[0, 0.05, 0]}><cylinderGeometry args={[2.6, 2.6, 0.1, 96]} /><meshLambertMaterial color="#1d2b36" /></mesh>
          {[0.7, 1.3, 1.9, 2.5].map((r) => <mesh key={r} position={[0, 0.104, 0]} rotation={[-Math.PI / 2, 0, 0]}><ringGeometry args={[r - 0.012, r + 0.012, 96]} /><meshBasicMaterial color={hot(AMBER, 0.9)} toneMapped={false} /></mesh>)}
          <mesh position={[1.3, 0.104, 0]}><boxGeometry args={[2.5, 0.006, 0.03]} /><meshBasicMaterial color={hot(AMBER, 0.6)} toneMapped={false} /></mesh>
          <mesh position={[0, 0.12, 0]}><cylinderGeometry args={[0.28, 0.28, 0.08, 32]} /><meshLambertMaterial color="#9fb2bd" /></mesh>
        </group>
        <mesh position={[2.2, 0.22, 2.0]} rotation={[0, 0.8, 0]}><boxGeometry args={[2.3, 0.05, 0.12]} /><meshLambertMaterial color="#9fb2bd" /></mesh>
      </group>
    ) : null}
  </>
);

// ---- The workshop (episode 2): cards, drawers, the bench, the tangle of wires.
const Framed: React.FC<{frame?: Frame; children: React.ReactNode}> = ({frame, children}) => (frame ? <group position={frame.at} scale={frame.s}>{children}</group> : <>{children}</>);

/** The dots that say which instruction this is. Drawn on a face w wide whose top edge is at y = top (x right, y up, facing +z). */
const Pips: React.FC<{n: number; w: number; top: number; color: THREE.Color; opacity: number}> = ({n, w, top, color, opacity}) => (
  <>
    {Array.from({length: n}, (_, i) => (
      <mesh key={i} position={[-w / 2 + 0.085 + (i % 3) * 0.095, top - 0.075 - Math.floor(i / 3) * 0.095, 0]}>
        <circleGeometry args={[0.034, 20]} /><meshBasicMaterial color={color} toneMapped={false} transparent={opacity < 0.995} opacity={opacity} />
      </mesh>
    ))}
  </>
);

// One instruction. It lies flat while it travels and is worked on; standing upright it is the front of a drawer.
const Card: React.FC<{c: CardView}> = ({c}) => {
  if (c.show < 0.01) return null;
  const see = c.show < 0.995, bar = c.len - 0.12;
  return (
    <group position={c.at} rotation={[-(Math.PI / 2) * (1 - (c.tilt ?? 0)), 0, 0]}>
      <mesh><boxGeometry args={[c.len, c.d, 0.02]} /><meshLambertMaterial color="#a9b6bd" emissive="#fff1dc" emissiveIntensity={0.06 + c.glow * 0.55} transparent={see} opacity={c.show} /></mesh>
      <group position={[0, 0, 0.0115]}>
        <Pips n={c.pips} w={c.len} top={c.d / 2} color={new THREE.Color('#2a343b')} opacity={c.show} />
        <mesh position={[0, -c.d / 2 + 0.085, 0]}><planeGeometry args={[bar, 0.05]} /><meshBasicMaterial color="#59666e" transparent={see} opacity={c.show} /></mesh>
        {c.done > 0.004 ? <mesh position={[-bar / 2 + (bar * c.done) / 2, -c.d / 2 + 0.085, 0.001]}><planeGeometry args={[bar * c.done, 0.05]} /><meshBasicMaterial color={hot('#ffcf8a', 2.1)} toneMapped={false} transparent={see} opacity={c.show} /></mesh> : null}
        {(c.marks ?? 0) > 0.01 ? Array.from({length: (c.markN ?? 5) - 1}, (_, k) => <mesh key={k} position={[-bar / 2 + (bar * (k + 1)) / (c.markN ?? 5), -c.d / 2 + 0.085, 0.002]}><planeGeometry args={[0.022, 0.085]} /><meshBasicMaterial color="#a9b6bd" transparent opacity={c.show * (c.marks ?? 0)} /></mesh>) : null}
      </group>
    </group>
  );
};

// One drawer: its housing, its front, and (pulled out) its list of steps standing like index cards.
const Drawer: React.FC<{d: DrawerView}> = ({d}) => {
  if (d.show < 0.01) return null;
  const {w, h, deep, gap, lead, tab} = DRAWER, heat = d.heat ?? 0, cool = d.cool ?? 0, tally = clamp(d.tally ?? 0, 0, 0.999), line = mix(AMBER, CYAN, cool), face = ease(0.5, 1, d.show), out = d.pull > 0.01;
  const tabs = out ? Array.from({length: d.steps}, (_, k) => ({k, z: d.pull - lead - k * gap})).filter((x) => x.z > 0.03) : [];
  return (
    <Framed frame={d.frame}>
      <group position={d.at}>
        <mesh position={[0, 0, -0.02 - (deep * d.show) / 2]} scale={[1, 1, d.show]}><boxGeometry args={[DRAWER.pitchX - 0.012, DRAWER.pitchY - 0.012, deep]} /><meshLambertMaterial color="#1a2833" /></mesh>
        <group position={[0, 0, d.pull]}>
          <mesh position={[(tally * (w - 0.05)) / 2, 0, 0.015]}><boxGeometry args={[(w - 0.05) * (1 - tally), h - 0.05, 0.03]} /><meshLambertMaterial color={mix('#30424f', '#6a4420', heat)} emissive={line} emissiveIntensity={0.05 + heat * 0.85 + cool * 0.1} transparent={face < 0.995} opacity={face} /></mesh>
          {tally > 0.004 ? <mesh position={[-((1 - tally) * (w - 0.05)) / 2, 0, 0.015]}><boxGeometry args={[(w - 0.05) * tally, h - 0.05, 0.03]} /><meshBasicMaterial color={hot(MONEY, 0.62 + heat * 0.5)} toneMapped={false} transparent={face < 0.995} opacity={face} /></mesh> : null}
          <mesh position={[0, h / 2 - 0.032, 0.036]}><boxGeometry args={[w - 0.05, 0.014, 0.014]} /><meshBasicMaterial color={line.clone().multiplyScalar(0.95 + heat * 1.5 + cool * 0.5)} toneMapped={false} transparent opacity={face} /></mesh>
          <mesh position={[0, -0.07, 0.045]}><boxGeometry args={[0.26, 0.04, 0.03]} /><meshBasicMaterial color={hot('#ffe2b8', 0.95 + heat * 1.1)} toneMapped={false} transparent opacity={face} /></mesh>
          {d.pips ? <group position={[0, 0, 0.0315]}><Pips n={d.pips} w={w - 0.05} top={(h - 0.05) / 2} color={mix('#ffe9cc', '#0d2a1b', clamp(tally * 3), 1.05)} opacity={face} /></group> : null}
        </group>
        {out ? (
          <>
            <mesh position={[0, -h / 2 + 0.04, d.pull / 2]}><boxGeometry args={[w - 0.1, 0.02, d.pull]} /><meshLambertMaterial color="#1b2c37" /></mesh>
            {[-1, 1].map((sx) => <mesh key={sx} position={[sx * (w / 2 - 0.06), -h / 2 + 0.05 + tab * 0.35, d.pull / 2]}><boxGeometry args={[0.02, tab * 0.7, d.pull]} /><meshLambertMaterial color="#1b2c37" /></mesh>)}
            {tabs.map(({k, z}) => {
              const on = d.active < -0.5 ? 0 : Math.max(0, 1 - Math.abs(d.active - k)), past = d.active - k > 0.5 ? 1 : 0, bad = k === d.bad ? d.badShow ?? 0 : 0;
              const lit = mix(cool > 0.5 ? CYAN : AMBER, cool > 0.5 ? '#e6fbff' : '#ffe6bf', on, 0.5 + 0.4 * past + 1.05 * on);
              return <mesh key={k} position={[0, -h / 2 + 0.05 + tab / 2, z]}><boxGeometry args={[w - 0.22, tab, 0.024]} /><meshBasicMaterial color={bad > 0.01 ? lit.lerp(hot(RED, 2.4), bad) : lit} toneMapped={false} /></mesh>;
            })}
          </>
        ) : null}
      </group>
    </Framed>
  );
};

const VALVES: [number, number][] = [[-0.07, -0.06], [0.08, -0.03], [-0.01, 0.08]];
// The machine: a chassis of valve units lying on the table, or (risen) a bench whose pads do the steps.
const Bench: React.FC<{b: BenchView; pool: THREE.Texture}> = ({b, pool}) => {
  if (b.show < 0.01) return null;
  const top = benchTopY(b.h, b.rise), body = top - 0.05, mz = workZ(b.d), MW = 1.3, MD = 0.66;
  const tint = mix(AMBER, CYAN, b.cool ?? 0);
  const edge = <meshBasicMaterial color={tint.clone().multiplyScalar(1.5 + (b.glow ?? 0))} toneMapped={false} transparent opacity={b.show} />;
  const mat = <meshBasicMaterial color={tint.clone().multiplyScalar(0.55)} toneMapped={false} transparent opacity={b.show * b.rise} />;
  return (
    <Framed frame={b.frame}>
      <group position={b.at} scale={b.show}>
        <mesh position={[0, body / 2, 0]}><boxGeometry args={[b.w - 0.16, body, b.d - 0.16]} /><meshLambertMaterial color="#16232c" /></mesh>
        <mesh position={[0, top - 0.025, 0]}><boxGeometry args={[b.w, 0.05, b.d]} /><meshLambertMaterial color="#223545" /></mesh>
        {[-b.d / 2, b.d / 2].map((z) => <mesh key={z} position={[0, top + 0.002, z]}><boxGeometry args={[b.w, 0.014, 0.024]} />{edge}</mesh>)}
        {[-b.w / 2, b.w / 2].map((x) => <mesh key={x} position={[x, top + 0.002, 0]}><boxGeometry args={[0.024, 0.014, b.d]} />{edge}</mesh>)}
        {/* where a card lies while it is worked on */}
        {b.rise > 0.02 && !b.plain && !b.mats ? (
          <>
            {[-MD / 2, MD / 2].map((z) => <mesh key={z} position={[0, top + 0.003, mz + z]}><boxGeometry args={[MW, 0.006, 0.014]} />{mat}</mesh>)}
            {[-MW / 2, MW / 2].map((x) => <mesh key={x} position={[x, top + 0.003, mz]}><boxGeometry args={[0.014, 0.006, MD]} />{mat}</mesh>)}
          </>
        ) : null}
        {(b.mats ?? []).filter((m) => m.show > 0.01).map((m, k) => {
          const line = <meshBasicMaterial color={tint.clone().multiplyScalar(0.55)} toneMapped={false} transparent opacity={b.show * b.rise * m.show} />;
          return (
            <group key={k} position={[m.x, top + 0.003, mz]}>
              {[-MD / 2, MD / 2].map((z) => <mesh key={z} position={[0, 0, z]}><boxGeometry args={[m.w, 0.006, 0.014]} />{line}</mesh>)}
              {[-m.w / 2, m.w / 2].map((x) => <mesh key={x} position={[x, 0, 0]}><boxGeometry args={[0.014, 0.006, MD]} />{line}</mesh>)}
            </group>
          );
        })}
        {b.pads.map((pad, i) => {
          const base = 0.07 + 0.1 * pad.valve;
          return (
            <group key={i} position={[pad.x, top, padZ(b.d)]}>
              <mesh position={[0, base / 2, 0]}><cylinderGeometry args={[0.165, 0.165, base, 32]} /><meshLambertMaterial color="#1e2e3a" /></mesh>
              <mesh position={[0, base + 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]}><ringGeometry args={[0.1, 0.14, 40]} /><meshBasicMaterial color={tint.clone().multiplyScalar(0.6 + pad.fire * 2.4)} toneMapped={false} /></mesh>
              {pad.fire > 0.02 && pad.valve < 0.5 ? <mesh position={[0, base + 0.003, 0]} rotation={[-Math.PI / 2, 0, 0]}><circleGeometry args={[0.085, 28]} /><meshBasicMaterial color={mix('#ffe9c4', '#e6fbff', b.cool ?? 0, 2.6)} toneMapped={false} transparent opacity={pad.fire * (1 - pad.valve * 2)} /></mesh> : null}
              {pad.valve > 0.02 ? VALVES.map(([x, z], k) => <mesh key={k} position={[x, base + 0.13 * pad.valve, z]} scale={[1, pad.valve, 1]}><cylinderGeometry args={[0.042, 0.042, 0.26, 16]} /><meshBasicMaterial color={hot('#ffc98a', 0.7 + pad.fire * 2.2)} toneMapped={false} /></mesh>) : null}
              {pad.fire > 0.02 ? <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, base + 0.02 + 0.26 * pad.valve, 0]} scale={1.15}><planeGeometry args={[1, 1]} /><meshBasicMaterial map={pool} color={tint.clone().multiplyScalar(1.1)} transparent opacity={pad.fire * 0.75} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} /></mesh> : null}
            </group>
          );
        })}
      </group>
    </Framed>
  );
};

// One wire of the tangle: a curve through four points, drawn as far as f.
const Wire: React.FC<{w: WireView}> = ({w}) => {
  const SEG = 40, RAD = 6;
  const geo = useMemo(() => new THREE.TubeGeometry(new THREE.CubicBezierCurve3(...(w.pts.map((p) => new THREE.Vector3(...p)) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3])), SEG, 0.017, RAD, false),
    [w.pts.map((p) => p.join()).join()]);       // eslint-disable-line react-hooks/exhaustive-deps
  geo.setDrawRange(0, Math.round(w.f * SEG) * RAD * 6);
  if (w.f < 0.02 || w.opacity < 0.01) return null;
  return <Framed frame={w.frame}><mesh geometry={geo}><meshBasicMaterial color={hot(AMBER, 0.5 + w.lit * 2.2)} toneMapped={false} transparent opacity={w.opacity} /></mesh></Framed>;
};

const Gate: React.FC<{g: GateView}> = ({g}) => {
  if (g.show < 0.01) return null;
  const tint = g.tint ?? CYAN, glow = g.glow ?? 0, {w, d, h} = g;
  const bar = <meshBasicMaterial color={hot(tint, 1.25 + glow * 1.6)} toneMapped={false} transparent opacity={g.show} />;
  return (
    <group position={g.at} scale={[1, g.show, 1]}>
      <mesh position={[0, h / 2 + 0.03, 0]}><boxGeometry args={[w - 0.03, h - 0.06, d - 0.03]} /><meshLambertMaterial color="#132029" emissive={tint} emissiveIntensity={0.04 + glow * 0.5} transparent opacity={0.96 * g.show} /></mesh>
      {[-d / 2, d / 2].flatMap((z) => [0.012, h].map((y) => <mesh key={`x${z}${y}`} position={[0, y, z]}><boxGeometry args={[w, 0.022, 0.022]} />{bar}</mesh>))}
      {[-w / 2, w / 2].flatMap((x) => [0.012, h].map((y) => <mesh key={`z${x}${y}`} position={[x, y, 0]}><boxGeometry args={[0.022, 0.022, d]} />{bar}</mesh>))}
      {[-w / 2, w / 2].flatMap((x) => [-d / 2, d / 2].map((z) => <mesh key={`y${x}${z}`} position={[x, h / 2, z]}><boxGeometry args={[0.022, h, 0.022]} />{bar}</mesh>))}
    </group>
  );
};

const PINS = [-0.36, -0.24, -0.12, 0, 0.12, 0.24, 0.36];
const Chip: React.FC<{c: ChipView}> = ({c}) => {
  if (c.show < 0.01) return null;
  const tint = c.tint ?? CYAN, S = c.size, lit = c.lit ?? 0, run = c.run ?? -1, see = c.show < 0.995;
  const edge = <meshBasicMaterial color={hot(tint, 1.3)} toneMapped={false} transparent opacity={c.show} />, pin = <meshBasicMaterial color={hot('#dfe9ee', 0.75)} toneMapped={false} transparent opacity={c.show} />;
  return (
    <group position={[c.at[0], c.at[1] + (c.show - 1) * 0.25, c.at[2]]}>
      <mesh position={[0, 0.05, 0]}><boxGeometry args={[S, 0.1, S]} /><meshLambertMaterial color="#15232d" emissive={tint} emissiveIntensity={0.03 + 0.1 * lit} transparent={see} opacity={c.show} /></mesh>
      {[-S / 2, S / 2].map((z) => <mesh key={`a${z}`} position={[0, 0.102, z]}><boxGeometry args={[S, 0.014, 0.022]} />{edge}</mesh>)}
      {[-S / 2, S / 2].map((x) => <mesh key={`b${x}`} position={[x, 0.102, 0]}><boxGeometry args={[0.022, 0.014, S]} />{edge}</mesh>)}
      {PINS.flatMap((u) => [-1, 1].flatMap((side) => [
        <mesh key={`x${u}${side}`} position={[u * S, 0.03, side * (S / 2 + 0.07)]}><boxGeometry args={[0.05 * S, 0.02, 0.14]} />{pin}</mesh>,
        <mesh key={`z${u}${side}`} position={[side * (S / 2 + 0.07), 0.03, u * S]}><boxGeometry args={[0.14, 0.02, 0.05 * S]} />{pin}</mesh>,
      ]))}
      {c.grid !== undefined ? [Math.floor(c.grid), Math.floor(c.grid) + 1].map((level) => {
        const n = 2 ** level, w = Math.max(0, 1 - Math.abs(c.grid! - level)), U = S * 0.86;
        if (w < 0.02 || level < 1) return null;
        const rule = <meshBasicMaterial color={hot(tint, 0.75)} toneMapped={false} transparent opacity={c.show * w * (level > 4 ? 0.7 : 1)} />, thick = Math.max(0.004, 0.02 / level);
        return (
          <group key={level} position={[0, 0.104, 0]}>
            {Array.from({length: n + 1}, (_, k) => <mesh key={`a${k}`} position={[-U / 2 + (k * U) / n, 0, 0]}><boxGeometry args={[thick, 0.004, U]} />{rule}</mesh>)}
            {Array.from({length: n + 1}, (_, k) => <mesh key={`b${k}`} position={[0, 0, -U / 2 + (k * U) / n]}><boxGeometry args={[U, 0.004, thick]} />{rule}</mesh>)}
          </group>
        );
      }) : null}
      {lit > 0.01 ? (() => {
        // the line, drawn as one unbroken track with a light running along it: no number of stations is claimed for any real chip
        const L = S * 0.74 * lit, H = S * 0.2, at = run < 0 ? -1 : (((run % 5) + 5) % 5) / 5;
        return (
          <group position={[0, 0.104, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <mesh><planeGeometry args={[L, H]} /><meshBasicMaterial color={hot(tint, 0.5)} toneMapped={false} transparent opacity={c.show} /></mesh>
            {[-H / 2, H / 2].map((y) => <mesh key={y} position={[0, y, 0.001]}><planeGeometry args={[L, S * 0.014]} /><meshBasicMaterial color={hot(tint, 1.0)} toneMapped={false} transparent opacity={c.show} /></mesh>)}
            {at >= 0 ? <mesh position={[(at - 0.5) * (L - S * 0.14), 0, 0.002]}><planeGeometry args={[S * 0.14, H]} /><meshBasicMaterial color={mix(tint, '#f2fdff', 0.8, 2.6)} toneMapped={false} transparent opacity={c.show * Math.min(1, Math.sin(Math.PI * at) * 2.5)} /></mesh> : null}
          </group>
        );
      })() : null}
    </group>
  );
};

const Phone: React.FC<{p: PhoneView}> = ({p}) => {
  if (p.show < 0.01) return null;
  const L = p.size, W = L * 0.48, T = L * 0.035, lit = p.lit ?? 0, lift = p.lift ?? 0, see = p.see ?? 0, solid = (1 - 0.88 * see) * p.show;
  const edge = <meshBasicMaterial color={hot('#dfe9ee', 0.8 + 0.5 * see)} toneMapped={false} transparent opacity={p.show} />;
  return (
    <group position={[p.at[0], p.at[1] + lift * L * 0.3, p.at[2]]} rotation={[lift * 0.8, 0, 0]}>
      <mesh position={[0, T / 2, 0]}><boxGeometry args={[W, T, L]} /><meshLambertMaterial color="#101a22" transparent opacity={solid} depthWrite={see < 0.5} /></mesh>
      <mesh position={[0, T + 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[W * 0.9, L * 0.93]} /><meshBasicMaterial color={mix('#0c1a22', '#8fcfe8', lit, 0.4 + 0.45 * lit)} toneMapped={false} transparent opacity={(1 - see) * p.show} depthWrite={see < 0.5} /></mesh>
      {lit > 0.02 && see < 0.98 ? (
        <group position={[0, T + 0.004, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <mesh position={[0, L * 0.3, 0]}><planeGeometry args={[W * 0.42, L * 0.05]} /><meshBasicMaterial color={hot('#eafaff', 1.25)} toneMapped={false} transparent opacity={lit * (1 - see) * p.show} /></mesh>
          <mesh position={[0, L * 0.215, 0]}><planeGeometry args={[W * 0.26, L * 0.018]} /><meshBasicMaterial color={hot('#eafaff', 1.0)} toneMapped={false} transparent opacity={0.8 * lit * (1 - see) * p.show} /></mesh>
          <mesh position={[0, -L * 0.36, 0]}><ringGeometry args={[W * 0.085, W * 0.11, 32]} /><meshBasicMaterial color={hot('#eafaff', 1.1)} toneMapped={false} transparent opacity={0.9 * lit * (1 - see) * p.show} /></mesh>
        </group>
      ) : null}
      {[-L / 2, L / 2].map((z) => <mesh key={`a${z}`} position={[0, T + 0.004, z]}><boxGeometry args={[W, 0.012, 0.018]} />{edge}</mesh>)}
      {[-W / 2, W / 2].map((x) => <mesh key={`b${x}`} position={[x, T + 0.004, 0]}><boxGeometry args={[0.018, 0.012, L]} />{edge}</mesh>)}
    </group>
  );
};

const Spark: React.FC<{s: SparkView; pool: THREE.Texture}> = ({s, pool}) => (s.show < 0.01 ? null : (
  <group position={s.at}>
    <mesh scale={s.show}><sphereGeometry args={[s.r ?? 0.055, 20, 14]} /><meshBasicMaterial color={hot(s.tint ?? '#fff3e0', 3)} toneMapped={false} /></mesh>
    {s.orb
      ? <sprite scale={s.pool ?? 0.9}><spriteMaterial map={pool} color={hot(s.tint ?? AMBER, 1.2)} transparent opacity={s.show * 0.9} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} /></sprite>
      : <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.03, 0]} scale={s.pool ?? 0.9}><planeGeometry args={[1, 1]} /><meshBasicMaterial map={pool} color={hot(s.tint ?? AMBER, 1.2)} transparent opacity={s.show * 0.9} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} /></mesh>}
  </group>
));

// ---- The row (episode 3): a card standing upright, and the tiles its checks leave on the table.
// A card is dark at its foot and pale at its top, so a row of them reads by where the tops are.
const SLAB = (() => {
  const g = new THREE.BoxGeometry(1, 1, 1), y = g.getAttribute('position'), c = new Float32Array(y.count * 3), low = new THREE.Color('#22323d'), high = new THREE.Color('#8fa3ae'), v = new THREE.Color();
  for (let i = 0; i < y.count; i++) { v.copy(low).lerp(high, (y.getY(i) + 0.5) ** 1.4); c.set([v.r, v.g, v.b], i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
})();
const Upright: React.FC<{u: UprightView}> = ({u}) => {
  if (u.show < 0.01) return null;
  const h = Math.max(u.h * u.show, 0.002), edge = u.edge ?? 0;
  return (
    <group position={u.at}>
      <mesh position={[0, h / 2, 0]} scale={[u.w, h, 0.05]} geometry={SLAB}><meshLambertMaterial vertexColors emissive="#ffe9cc" emissiveIntensity={0.02 + u.glow * 0.5} /></mesh>
      <mesh position={[0, h + 0.014, 0]}><boxGeometry args={[u.w + 0.012, 0.028, 0.062]} /><meshBasicMaterial color={hot(u.tint ?? '#ffe9cc', 0.62 + 1.0 * edge + 1.0 * u.glow)} toneMapped={false} /></mesh>
    </group>
  );
};
// A tile: a lit rim round a dimmer middle. All the tiles of one colour are drawn as one mesh however many there are:
// a place and a brightness for each.
function tileTexture() {
  const n = 64, data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const d = Math.min(x, y, n - 1 - x, n - 1 - y), v = d < 4 ? 255 : 118;
    data.set([v, v, v, 255], (y * n + x) * 4);
  }
  const t = new THREE.DataTexture(data, n, n, THREE.RGBAFormat); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}
const Tiles: React.FC<{g: TilesView}> = ({g}) => {
  const ref = useRef<THREE.InstancedMesh>(null), room = Math.max(64, 2 ** Math.ceil(Math.log2(Math.max(1, g.tiles.length)))), tex = useMemo(tileTexture, []);
  const tools = useMemo(() => ({m: new THREE.Matrix4(), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)), p: new THREE.Vector3(), k: new THREE.Vector3(), c: new THREE.Color()}), []);
  useLayoutEffect(() => {
    const mesh = ref.current!;
    g.tiles.forEach((tile, i) => {
      const s = g.size * tile.show;                                         // a tile grows from nothing where it is laid
      mesh.setMatrixAt(i, tools.m.compose(tools.p.set(tile.x, g.y ?? 0.012, tile.z), tools.q, tools.k.set(s, s, 1)));
      mesh.setColorAt(i, tools.c.set(g.tint).multiplyScalar(0.12 + 1.5 * tile.lit));
    });
    mesh.count = g.tiles.length;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });
  return (
    <instancedMesh key={room} ref={ref} args={[undefined, undefined, room]} frustumCulled={false}>
      <planeGeometry args={[1, 1]} /><meshBasicMaterial map={tex} toneMapped={false} />
    </instancedMesh>
  );
};

function poolTexture() {
  const n = 256, data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const r = Math.hypot(x - n / 2 + 0.5, y - n / 2 + 0.5) / (n / 2), a = Math.max(0, 1 - r) ** 2.2;
    data.set([255, 255, 255, Math.round(a * 255)], (y * n + x) * 4);
  }
  const t = new THREE.DataTexture(data, n, n, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}

// A person, or their paper, standing beside the model.
const Stand: React.FC<{s: StandView; az: number; pool: THREE.Texture; order: number}> = ({s, az, pool, order}) => {
  const cut = useTex(staticFile(`${s.image}_cutout.png`)), rim = useTex(staticFile(`${s.image}_rim.png`));
  const H = s.height, W = H * s.aspect, p = s.show;
  if (p < 0.01 || !cut) return null;
  return (
    <group position={s.at} rotation={[0, az, 0]}>
      {s.backing
        ? <mesh position={[0, H / 2 + 0.12, -0.03]} renderOrder={order}><planeGeometry args={[W + 0.16, H + 0.16]} /><meshBasicMaterial color="#0b1118" transparent opacity={p} /></mesh>
        : <mesh position={[0, H / 2 + 0.12, -0.05]} scale={[W * 1.9, H * 1.5, 1]} renderOrder={order}><planeGeometry args={[1, 1]} /><meshBasicMaterial map={pool} color={hot(s.tint, 0.3)} transparent opacity={p} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} /></mesh>}
      {rim && s.backing ? <mesh position={[0, H / 2 + 0.12, -0.01]} renderOrder={order}><planeGeometry args={[W, H]} /><meshBasicMaterial map={rim} color={hot(s.tint, 1.2)} transparent opacity={p * 0.8} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} /></mesh> : null}
      <mesh position={[0, H / 2 + 0.12, 0]} renderOrder={order}><planeGeometry args={[W, H]} /><meshBasicMaterial map={cut} color={hot('#ffffff', 0.92)} transparent opacity={p} depthWrite={false} /></mesh>
      <mesh position={[0, 0.05, 0]} renderOrder={order}><boxGeometry args={[W + 0.16, 0.02, 0.05]} /><meshBasicMaterial color={hot(s.tint, 1.6)} toneMapped={false} transparent opacity={p} /></mesh>
    </group>
  );
};

export const ModelScene: React.FC<{state: ModelState; az: number}> = ({state, az}) => {
  const pool = useMemo(poolTexture, []);
  return (
    <>
      <ambientLight intensity={1.5} color="#cfe0ff" />
      <directionalLight position={[-7, 12, 6]} intensity={3.1} color="#fff0dc" />
      {/* the table, and the light that falls on it */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]}><planeGeometry args={[200, 200]} /><meshBasicMaterial color="#05070b" /></mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.005, 0]} scale={[30, 24, 1]}><planeGeometry args={[1, 1]} /><meshBasicMaterial map={pool} color="#1c3140" transparent depthWrite={false} /></mesh>

      {state.field ? <Field f={state.field} /> : null}
      {state.slabs ? <Slabs s={state.slabs} /> : null}
      {state.machines ? <Machines m={state.machines} /> : null}
      {state.surface ? <Surface s={state.surface} /> : null}
      {(state.pulses ?? []).map((p) => <Pulse key={p.key} p={p} />)}
      {state.strips.filter((s) => s.y < 0.05).map((s) => <Strip key={s.key} s={s} />)}
      {state.rooms.map((room) => <Room key={room.id} room={room} rim={state.rim} />)}
      {state.tables.map((tb) => <Table key={tb.key} tb={tb} />)}
      {state.records.map((r) => <Rec key={r.id} r={r} />)}
      {state.strips.filter((s) => s.y >= 0.05).map((s) => <Strip key={s.key} s={s} />)}
      {state.marks.map((d) => (d.show > 0.01 ? (
        <mesh key={d.key} position={[d.x, WALL_H + 0.016, d.z]} rotation={[0, d.alongX ? 0 : Math.PI / 2, 0]}>
          <boxGeometry args={[DOOR, 0.02, WALL_T + 0.02]} /><meshBasicMaterial color={hot(RED, 2.6)} toneMapped={false} transparent opacity={d.show} />
        </mesh>
      ) : null))}
      {state.walkers.map((w) => (w.show > 0.01 ? (
        <group key={w.key} position={[w.x, 0, w.z]}>
          <mesh position={[0, w.y, 0]} scale={w.show}><sphereGeometry args={[0.085, 24, 16]} /><meshBasicMaterial color={mix('#fff3e0', RED, w.red, 3)} toneMapped={false} /></mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.11, 0]} scale={1.5}><planeGeometry args={[1, 1]} /><meshBasicMaterial map={pool} color={mix(AMBER, RED, w.red, 1.2)} transparent opacity={w.show * 0.9} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} /></mesh>
        </group>
      ) : null))}
      {(state.spark ?? []).map((s, i) => <SparkParts key={i} s={s} pool={pool} />)}
      {(state.benches ?? []).map((b) => <Bench key={b.key} b={b} pool={pool} />)}
      {(state.drawers ?? []).map((d) => <Drawer key={d.key} d={d} />)}
      {(state.wires ?? []).map((w) => <Wire key={w.key} w={w} />)}
      {(state.cards ?? []).map((c) => <Card key={c.key} c={c} />)}
      {(state.gates ?? []).map((g) => <Gate key={g.key} g={g} />)}
      {(state.phones ?? []).map((p) => <Phone key={p.key} p={p} />)}
      {(state.chips ?? []).map((c) => <Chip key={c.key} c={c} />)}
      {(state.tiles ?? []).map((g) => <Tiles key={g.key} g={g} />)}
      {(state.uprights ?? []).map((u) => <Upright key={u.key} u={u} />)}
      {(state.sparks ?? []).map((k) => <Spark key={k.key} s={k} pool={pool} />)}
      {state.beams.map((b) => <Beam key={b.key} b={b} />)}
      {(state.panes ?? []).map((p) => <Pane key={p.key} p={p} />)}
      {(state.tokens ?? []).map((k) => <Token key={k.key} k={k} pool={pool} />)}
      {state.stands.map((s) => <Stand key={s.key} s={s} az={az} pool={pool} order={state.surface ? 2 : 0} />)}
    </>
  );
};
