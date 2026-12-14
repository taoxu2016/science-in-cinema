import {Bloom, DepthOfField, EffectComposer, Vignette} from '@react-three/postprocessing';
import React, {useMemo} from 'react';
import * as THREE from 'three';
import type {Pose} from '../timeline/cameraTrack';

export type PostMode = 'none' | 'cheap' | 'bloom' | 'full';

// Only frame-pure effects. Noise/grain, glitch and anything else that reads the composer's
// time uniform must stay out: under Remotion that uniform is wall-clock driven.
export const PostFX: React.FC<{mode: PostMode; pose: Pose; resolutionScale?: number; fade?: boolean; msaa?: number; bloom?: number}> = ({mode, pose, resolutionScale = 0.5, fade, msaa = 0, bloom = 0.9}) => {
  const target = useMemo(() => new THREE.Vector3(...pose.focus), [pose.focus]);
  if (mode === 'none' || mode === 'cheap') return null;
  // fade: depth of field is switched on only around lock beats, so it must arrive from "everything
  // in focus" (huge focus range, zero bokeh) or the switch would show as a pop.
  const focusRange = 3.4 - pose.lock * 0.3 + (fade ? (1 - pose.lock) ** 2 * 60 : 0);
  const bokeh = fade ? 4 * pose.lock : pose.bokeh;
  if (mode === 'bloom') {
    return (
      <EffectComposer multisampling={msaa} enableNormalPass={false}>
        <Bloom mipmapBlur luminanceThreshold={0.9} luminanceSmoothing={0.2} intensity={bloom} radius={bloom < 0.9 ? 0.6 : 0.72} />
        <Vignette offset={0.22} darkness={0.78} />
      </EffectComposer>
    );
  }
  return (
    <EffectComposer multisampling={msaa} enableNormalPass={false}>
      {/* focusRange/bokehScale/target are live uniforms. Do NOT animate worldFocusRange, focalLength or
          resolutionScale: those are constructor arguments and rebuild the effect (shader recompile) per frame. */}
      <DepthOfField target={target} focusRange={focusRange} bokehScale={bokeh} resolutionScale={resolutionScale} />
      <Bloom mipmapBlur luminanceThreshold={0.9} luminanceSmoothing={0.2} intensity={bloom} radius={bloom < 0.9 ? 0.6 : 0.72} />
      <Vignette offset={0.22} darkness={0.78} />
    </EffectComposer>
  );
};
