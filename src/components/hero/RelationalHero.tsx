import React, {useLayoutEffect, useMemo, useRef} from 'react';
import * as THREE from 'three';
import {smooth} from '../../timeline/cameraTrack';
import {useThree} from '@react-three/fiber';
import {LineMaterial} from 'three/addons/lines/LineMaterial.js';
import {LineSegments2} from 'three/addons/lines/LineSegments2.js';
import {LineSegmentsGeometry} from 'three/addons/lines/LineSegmentsGeometry.js';
import type {WorldLabel} from '../WorldLabels';

// Codd hero stop. t: 0..1 problem (pointer maze), 1..2 idea (maze dissolves into relations),
// 2..3 consequence (a query pulse travels the shared keys). Everything is a function of t.
const TABLES = ['CUSTOMERS', 'ORDERS', 'PRODUCTS'];
const ROWS = 5, COLS = 4, CW = 0.3, CH = 0.15, TW = COLS * CW, GAP = 0.34;

// Table headers as 2D labels (sharp type), fading in as the maze resolves into relations.
export function relationalLabels(t: number, position: [number, number, number]): WorldLabel[] {
  const o = smooth(0.7, 1, smooth(1.05, 1.85, t));
  if (o <= 0) return [];
  return TABLES.map((name, i) => ({
    key: `rel-${name}`, at: [position[0] + (i - 1) * (TW + GAP) - TW / 2, position[1] + 0.69, position[2]] as [number, number, number],
    unit: 0.88 / 512, minScale: 0.08, opacity: o, size: [330, 64],
    children: <div style={{font: '600 54px "DM Sans", sans-serif', color: '#d9f6ff', letterSpacing: 3, whiteSpace: 'nowrap'}}>{name}</div>,
  }));
}

function rand(seed: number) { let a = seed; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; }

export const RelationalHero: React.FC<{t: number; position: [number, number, number]; stress?: number}> = ({t, position, stress = 0}) => {
  const N = TABLES.length * ROWS * COLS;
  const {maze, grid, edges} = useMemo(() => {
    const r = rand(11);
    const maze: THREE.Vector3[] = [], grid: THREE.Vector3[] = [];
    for (let tb = 0; tb < 3; tb++) for (let row = 0; row < ROWS; row++) for (let c = 0; c < COLS; c++) {
      const x0 = (tb - 1) * (TW + GAP) - TW / 2 + CW / 2;
      grid.push(new THREE.Vector3(x0 + c * CW, 0.38 - row * CH, 0));
      maze.push(new THREE.Vector3((r() - 0.5) * 3.9, (r() - 0.5) * 1.9, (r() - 0.5) * 1.6));
    }
    const edges: [number, number][] = [];
    for (let i = 0; i < N; i++) {                       // each record points at 1-2 near neighbours
      const d = maze.map((p, j) => [p.distanceTo(maze[i]), j] as [number, number]).sort((a, b) => a[0] - b[0]);
      edges.push([i, d[1][1]]); if (r() > 0.45) edges.push([i, d[3][1]]);
    }
    return {maze, grid, edges};
  }, [N]);

  const m = smooth(1.05, 1.85, t);
  const cells = useRef<THREE.InstancedMesh>(null);
  // Screen-space "fat" lines: a constant 2.4 px wide at any distance, antialiased by the shader.
  // WebGL's native lines are 1 px hairlines that shimmer and smear once encoded.
  const size = useThree((st) => st.size);
  const lines = useMemo(() => {
    const mat = new LineMaterial({color: new THREE.Color('#ff8a2a').multiplyScalar(1.25).getHex(), linewidth: 2.4, transparent: true, toneMapped: false});
    return new LineSegments2(new LineSegmentsGeometry(), mat);
  }, []);
  lines.frustumCulled = false;
  lines.material.resolution.set(size.width, size.height);
  lines.material.opacity = (1 - m) * 0.9 * smooth(0, 0.25, t);
  lines.visible = lines.material.opacity > 0.005;
  const pulse = smooth(2.05, 2.95, t);
  // join path: customers.id(row2) -> orders.customer_id(row1) -> orders.product_id -> products.id(row3)
  const path = useMemo(() => [grid[2 * COLS + 0], grid[20 + 1 * COLS + 1], grid[20 + 1 * COLS + 3], grid[40 + 3 * COLS + 0]], [grid]);
  const joinGeo = useMemo(() => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i < path.length - 1; i++) {
      const a = path[i], b = path[i + 1], mid = a.clone().lerp(b, 0.5).add(new THREE.Vector3(0, 0, 0.5));
      pts.push(...new THREE.QuadraticBezierCurve3(a, mid, b).getPoints(24));
    }
    return {curve: new THREE.CatmullRomCurve3(pts), tube: new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 160, 0.014, 8)};
  }, [path]);

  useLayoutEffect(() => {
    const mat = new THREE.Matrix4(), p = new THREE.Vector3(), s = new THREE.Vector3(), q = new THREE.Quaternion(), col = new THREE.Color();
    const pulsePos = joinGeo.curve.getPoint(pulse);
    const pos = new Float32Array(edges.length * 6);
    const cur: THREE.Vector3[] = [];
    for (let i = 0; i < N; i++) {
      const stagger = smooth(0, 1, m * 1.5 - (i / N) * 0.5);
      const wob = (1 - stagger) * 0.05;
      p.copy(maze[i]).lerp(grid[i], stagger);
      p.x += Math.sin(t * 2.1 + i) * wob; p.y += Math.cos(t * 1.7 + i * 1.3) * wob;
      cur.push(p.clone());
      s.set(THREE.MathUtils.lerp(0.07, CW * 0.92, stagger), THREE.MathUtils.lerp(0.07, CH * 0.82, stagger), THREE.MathUtils.lerp(0.07, 0.012, stagger));
      mat.compose(p, q, s);
      cells.current!.setMatrixAt(i, mat);
      const header = i % (ROWS * COLS) < COLS;
      const hit = pulse > 0 && pulse < 1 ? Math.max(0, 1 - grid[i].distanceTo(pulsePos) / 0.42) : 0;
      col.set('#ff9d3c').multiplyScalar(0.9).lerp(new THREE.Color(header ? '#7fe3ff' : '#1d5466').multiplyScalar(header ? 1.5 : 1), stagger);
      col.lerp(new THREE.Color('#ffffff').multiplyScalar(2.6), hit);
      cells.current!.setColorAt(i, col);
    }
    edges.forEach(([a, b], k) => { cur[a].toArray(pos, k * 6); cur[b].toArray(pos, k * 6 + 3); });
    cells.current!.instanceMatrix.needsUpdate = true;
    if (cells.current!.instanceColor) cells.current!.instanceColor.needsUpdate = true;
    lines.geometry.setPositions(pos);
  }, [t, m, pulse, N, maze, grid, edges, joinGeo, lines]);

  // optional load multiplier for the stress tier: extra instanced "records" + links around the hero
  const stressGeo = useMemo(() => {
    if (!stress) return null;
    const r = rand(5), n = stress, pos = new Float32Array(n * 6);
    for (let i = 0; i < n * 6; i += 3) { pos[i] = (r() - 0.5) * 9; pos[i + 1] = (r() - 0.5) * 4.5; pos[i + 2] = -1 - r() * 6; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); return g;
  }, [stress]);

  return (
    <group position={position}>
      <instancedMesh ref={cells} args={[undefined, undefined, N]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
      <primitive object={lines} />
      <mesh geometry={joinGeo.tube}>
        <meshBasicMaterial color={new THREE.Color('#9af0ff').multiplyScalar(2.4)} transparent opacity={smooth(1.9, 2.15, t) * 0.9} toneMapped={false} />
      </mesh>
      {pulse > 0 && pulse < 1 ? (
        <mesh position={joinGeo.curve.getPoint(pulse)}>
          <sphereGeometry args={[0.045, 16, 12]} />
          <meshBasicMaterial color={new THREE.Color('#ffffff').multiplyScalar(4)} toneMapped={false} />
        </mesh>
      ) : null}
      {stressGeo ? (
        <lineSegments geometry={stressGeo} frustumCulled={false}>
          <lineBasicMaterial color={new THREE.Color('#3fb8d8')} transparent opacity={0.16} blending={THREE.AdditiveBlending} depthWrite={false} />
        </lineSegments>
      ) : null}
    </group>
  );
};
