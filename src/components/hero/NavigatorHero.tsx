import {useThree} from '@react-three/fiber';
import React, {useLayoutEffect, useMemo, useRef} from 'react';
import * as THREE from 'three';
import {LineMaterial} from 'three/addons/lines/LineMaterial.js';
import {LineSegments2} from 'three/addons/lines/LineSegments2.js';
import {LineSegmentsGeometry} from 'three/addons/lines/LineSegmentsGeometry.js';
import {smooth} from '../../timeline/cameraTrack';
import type {WorldLabel} from '../WorldLabels';

// Bachman hero stop: "the programmer as navigator".
// t 0..1  records appear, then links join them like rooms joined by doors
// t 1..2  a cursor walks one hand-written route: customer -> order -> part
// t 2..3  the records are rearranged; the old route now leads nowhere
const N = 30;
function rand(seed: number) { let a = seed; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; }
const NAV = (() => {
  const r = rand(23);
  const spot = () => new THREE.Vector3((r() - 0.5) * 3.9, (r() - 0.5) * 1.9, (r() - 0.5) * 1.1);
  const A = Array.from({length: N}, spot), B = Array.from({length: N}, spot);
  const byX = [...Array(N).keys()].sort((i, j) => A[i].x - A[j].x);
  const route = [byX[2], byX[9], byX[15], byX[21], byX[27]];
  const edges: [number, number][] = [];
  for (let i = 0; i < N; i++) {
    const near = A.map((p, j) => [p.distanceTo(A[i]), j] as [number, number]).sort((a, b) => a[0] - b[0]);
    edges.push([i, near[1][1]]);
    if (r() > 0.5) edges.push([i, near[2][1]]);
  }
  for (let k = 0; k < route.length - 1; k++) edges.push([route[k], route[k + 1]]);
  return {A, B, route, edges};
})();
const STOPS = ['customer', '', 'order', '', 'part'];

const shuffle = (t: number) => smooth(2.15, 2.75, t);
const walk = (t: number) => Math.min(NAV.route.length - 1, Math.max(0, (t - 1) * (NAV.route.length - 1)));   // 0..4 along the route
const lost = (t: number) => smooth(2.78, 3, t);

export function navigatorLabels(t: number, position: [number, number, number]): WorldLabel[] {
  const out: WorldLabel[] = [];
  const at = (p: THREE.Vector3, dy = 0.2): [number, number, number] => [position[0] + p.x, position[1] + p.y + dy, position[2] + p.z];
  const style = {font: '500 46px "DM Sans", sans-serif', letterSpacing: 2, whiteSpace: 'nowrap' as const, textShadow: '0 0 12px #030408'};
  STOPS.forEach((name, k) => {
    const o = name ? smooth(k - 0.15, k + 0.1, walk(t)) * (t >= 1 ? 1 : 0) * (1 - smooth(2.1, 2.4, t)) : 0;
    if (o > 0) out.push({key: `nav-${name}`, at: at(NAV.A[NAV.route[k]]), unit: 0.3 / 100, minScale: 0.05, align: 'center', opacity: o, size: [240, 60], children: <div style={{...style, color: '#ffe2b8'}}>{name}</div>});
  });
  if (lost(t) > 0.5) out.push({key: 'nav-lost', at: at(NAV.A[NAV.route[1]], 0.22), unit: 0.3 / 100, minScale: 0.05, align: 'center', opacity: smooth(0.5, 0.9, lost(t)), size: [300, 60], children: <div style={{...style, color: '#ff6a5a'}}>nothing here</div>});
  return out;
}

export const NavigatorHero: React.FC<{t: number; position: [number, number, number]}> = ({t, position}) => {
  const size = useThree((s) => s.size);
  const nodes = useRef<THREE.InstancedMesh>(null);
  const {links, path} = useMemo(() => {
    const mk = (w: number) => new LineSegments2(new LineSegmentsGeometry(), new LineMaterial({linewidth: w, transparent: true, toneMapped: false}));
    return {links: mk(2.2), path: mk(4.5)};
  }, []);
  const m = shuffle(t), p = walk(t), q = lost(t);
  const {A, B, route, edges} = NAV;
  const cursor = useMemo(() => new THREE.Vector3(), []);
  if (t < 2.75) { const k = Math.min(route.length - 2, Math.floor(p)); cursor.copy(A[route[k]]).lerp(A[route[k + 1]], p - k); }
  else cursor.copy(B[route[0]]).lerp(A[route[1]], q);          // sets off for where the next record used to be

  useLayoutEffect(() => {
    const mat = new THREE.Matrix4(), v = new THREE.Vector3(), s = new THREE.Vector3(), quat = new THREE.Quaternion(), col = new THREE.Color();
    const cur: THREE.Vector3[] = [];
    for (let i = 0; i < N; i++) {
      v.copy(A[i]).lerp(B[i], smooth(0, 1, m * 1.4 - (i / N) * 0.4));
      cur.push(v.clone());
      const k = route.indexOf(i), seen = k >= 0 && t >= 1 && p >= k - 0.05 && m < 0.2;
      s.setScalar(0.085 * smooth(0, 0.45, t * 1.3 - (i / N) * 0.5) * (seen ? 1.5 : 1));
      nodes.current!.setMatrixAt(i, mat.compose(v, quat, s));
      nodes.current!.setColorAt(i, col.set(seen ? '#fff0d0' : '#ff9d3c').multiplyScalar(seen ? 2.2 : 0.95));
    }
    nodes.current!.instanceMatrix.needsUpdate = true;
    if (nodes.current!.instanceColor) nodes.current!.instanceColor.needsUpdate = true;
    const lp = new Float32Array(edges.length * 6);
    edges.forEach(([a, b], k) => { cur[a].toArray(lp, k * 6); cur[b].toArray(lp, k * 6 + 3); });
    links.geometry.setPositions(lp);
    // the route is drawn where the records WERE: it does not follow them when they move
    const segs: number[] = [];
    for (let k = 0; k < route.length - 1; k++) {
      const f = Math.min(1, Math.max(0, p - k));
      if (f <= 0) break;
      const a = A[route[k]], b = v.copy(A[route[k]]).lerp(A[route[k + 1]], f);
      segs.push(a.x, a.y, a.z, b.x, b.y, b.z);
    }
    path.geometry.setPositions(new Float32Array(segs.length ? segs : [0, 0, 0, 0, 0, 0]));
  }, [t, m, p, A, B, route, edges, links, path]);

  for (const l of [links, path]) { l.frustumCulled = false; l.material.resolution.set(size.width, size.height); }
  links.material.color.set('#ff8a2a').multiplyScalar(1.1);
  links.material.opacity = smooth(0.5, 1, t) * 0.75;
  links.visible = t > 0.5;
  path.material.color.set('#fff2d6').lerp(new THREE.Color('#ff4030'), m).multiplyScalar(1.8);
  path.material.opacity = t >= 1 ? 1 - m * 0.45 : 0;
  path.visible = t > 1.001;

  return (
    <group position={position}>
      <instancedMesh ref={nodes} args={[undefined, undefined, N]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
      <primitive object={links} />
      <primitive object={path} />
      {t >= 1 ? (
        <mesh position={cursor}>
          <sphereGeometry args={[0.055, 16, 12]} />
          <meshBasicMaterial color={new THREE.Color(m > 0.5 ? '#ff5040' : '#ffffff').multiplyScalar(3)} toneMapped={false} />
        </mesh>
      ) : null}
    </group>
  );
};
