import React, {useMemo} from 'react';
import {staticFile} from 'remotion';
import * as THREE from 'three';
import {SPACING} from '../timeline/cameraTrack';
import {useTex} from './useTex';

export const DARK = '#030408';

function mulberry32(a: number) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// Obsidian background, exponential distance fog, seeded dust for depth cues.
export const DarkFieldStage: React.FC<{length: number; dust?: number; children: React.ReactNode}> = ({length, dust = 3500, children}) => {
  const geo = useMemo(() => {
    const r = mulberry32(42);
    const pos = new Float32Array(dust * 3);
    for (let i = 0; i < dust; i++) {
      pos[i * 3] = (r() - 0.5) * 22;
      pos[i * 3 + 1] = r() * 7 - 0.5;
      pos[i * 3 + 2] = 14 - r() * (length * SPACING + 40);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return g;
  }, [dust, length]);

  const disc = useTex(staticFile('glow.png'));   // soft round motes; untextured points are hard squares

  return (
    <>
      <color attach="background" args={[DARK]} />
      <fogExp2 attach="fog" args={[DARK, 0.05]} />
      {disc ? (
        <points geometry={geo} frustumCulled={false}>
          <pointsMaterial size={0.07} map={disc} color="#9fb4d8" transparent opacity={0.7} depthWrite={false} sizeAttenuation blending={THREE.AdditiveBlending} />
        </points>
      ) : null}
      {children}
    </>
  );
};
