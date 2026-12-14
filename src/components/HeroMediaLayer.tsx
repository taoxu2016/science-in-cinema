import {useThree} from '@react-three/fiber';
import {Video} from '@remotion/media';
import React, {useCallback, useState} from 'react';
import * as THREE from 'three';

// AI-generated dark-field clip placed INSIDE the 3D world: it parallaxes with the camera,
// sits in fog and feeds bloom/DOF like everything else. Additive blending means black = empty
// space, so clips need no alpha channel - only a true-black background.
export const HeroMediaLayer: React.FC<{src: string; position: [number, number, number]; height: number; opacity: number; videoSize?: [number, number]}> = ({src, position, height, opacity, videoSize = [1920, 1080]}) => {
  const [vw, vh] = videoSize;
  const [store] = useState(() => {
    const canvas = new OffscreenCanvas(vw, vh);
    const ctx = canvas.getContext('2d')!;
    const texture = new THREE.CanvasTexture(canvas as unknown as HTMLCanvasElement);
    texture.colorSpace = THREE.SRGBColorSpace;
    return {ctx, texture};
  });
  const invalidate = useThree((s) => s.invalidate);
  const onVideoFrame = useCallback((frame: CanvasImageSource) => {
    store.ctx.drawImage(frame, 0, 0, vw, vh);
    store.texture.needsUpdate = true;
    invalidate();
  }, [store, invalidate, vw, vh]);

  return (
    <>
      <Video src={src} onVideoFrame={onVideoFrame} muted headless />
      <mesh position={position}>
        <planeGeometry args={[(vw / vh) * height, height]} />
        <meshBasicMaterial map={store.texture} transparent opacity={opacity} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </mesh>
    </>
  );
};
