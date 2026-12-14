import React, {useLayoutEffect, useMemo, useRef} from 'react';
// (year numbers are DOM labels: see yearLabels)
import {staticFile} from 'remotion';
import * as THREE from 'three';
import {START_YEAR, yearToZ} from '../timeline/cameraTrack';
import {useTex} from './useTex';
import type {WorldLabel} from './WorldLabels';

export function yearLabels(camYear: number, endYear: number, accent: string): WorldLabel[] {
  const out: WorldLabel[] = [];
  for (let y = Math.max(START_YEAR, Math.floor(camYear) - 2); y <= Math.min(endYear, Math.floor(camYear) + 14); y++) {
    const decade = y % 10 === 0;
    out.push({
      key: `year-${y}`, at: [0.66, 0.1, yearToZ(y)], unit: 1 / 400, minScale: decade ? 0.14 : 0.2, align: 'center', size: [150, 70], maxScale: 0.8,
      children: <div style={{font: `${decade ? 600 : 400} ${decade ? 64 : 44}px "DM Sans", sans-serif`, color: decade ? accent : '#8d98ad', fontVariantNumeric: 'tabular-nums'}}>{y}</div>,
    });
  }
  return out;
}

// The rail itself: one emissive line, instanced year ticks.
export const TimelineRail: React.FC<{endYear: number; accent: string; glow: 'none' | 'sprite'}> = ({endYear, accent, glow}) => {
  const n = endYear - START_YEAR + 1;
  const ticks = useRef<THREE.InstancedMesh>(null);
  const length = -yearToZ(endYear) + 30;
  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    for (let i = 0; i < n; i++) {
      const decade = (START_YEAR + i) % 10 === 0;
      m.makeScale(decade ? 1.6 : 1, 1, 1).setPosition(0, 0.01, yearToZ(START_YEAR + i));
      ticks.current!.setMatrixAt(i, m);
    }
    ticks.current!.instanceMatrix.needsUpdate = true;
  }, [n]);
  const glowTex = useTex(staticFile('glow.png'));
  const hdr = useMemo(() => new THREE.Color(accent).multiplyScalar(2.2), [accent]);

  return (
    <group>
      <mesh position={[0, 0, -length / 2 + 15]}>
        <boxGeometry args={[0.035, 0.012, length]} />
        <meshBasicMaterial color={hdr} toneMapped={false} />
      </mesh>
      <instancedMesh ref={ticks} args={[undefined, undefined, n]} frustumCulled={false}>
        <boxGeometry args={[0.5, 0.01, 0.025]} />
        <meshBasicMaterial color={hdr} toneMapped={false} />
      </instancedMesh>
      {glow === 'sprite' && glowTex ? (
        <mesh position={[0, 0.005, -length / 2 + 15]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[1.1, length]} />
          <meshBasicMaterial map={glowTex} color={accent} transparent opacity={0.35} blending={THREE.AdditiveBlending} depthWrite={false} />
        </mesh>
      ) : null}
    </group>
  );
};
