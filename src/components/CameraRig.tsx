import {useThree} from '@react-three/fiber';
import React, {useLayoutEffect} from 'react';
import type {PerspectiveCamera} from 'three';
import type {Pose} from '../timeline/cameraTrack';

// The camera is DATA: a pose computed from the frame number is applied before each draw.
// near/far are fixed at canvas creation (post-processing materials copy them once).
// No useFrame deltas, no clocks, no controls. (ThreeCanvas advances with wall-clock time,
// so anything that integrates delta would differ between worker tabs.)
export const CameraRig: React.FC<{pose: Pose}> = ({pose}) => {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  useLayoutEffect(() => {
    camera.position.set(...pose.position);
    camera.fov = pose.fov;
    camera.lookAt(...pose.lookAt);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }, [camera, pose]);
  return null;
};
