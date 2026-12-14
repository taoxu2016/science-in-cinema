import React, {useMemo} from 'react';
import {AbsoluteFill, useVideoConfig} from 'remotion';
import * as THREE from 'three';
import type {Pose} from '../timeline/cameraTrack';

export type WorldLabel = {
  key: string;
  at: [number, number, number];   // world position of the label's anchor
  unit: number;                   // world units per CSS pixel of the label's design size
  align?: 'left' | 'center';
  opacity?: number;
  minScale?: number;              // below this on-screen scale the label fades out (too small to read)
  maxScale?: number;              // above this the label is too close to the lens and fades out
  size?: [number, number];        // design size in CSS px, used to hide the label behind nearer objects
  children: React.ReactNode;
};

const FOG_DENSITY = 0.05;

// Every word in the 3D world is drawn here, by the browser's text engine, at final pixel size.
// The label is anchored to a world position and sized by perspective, so it travels with the
// scene, but it is never a texture: no mip-map blur, no depth-of-field blur, no bloom.
// A flat thing in the world that can hide labels behind it (a portrait card, a table).
export type Occluder = {at: [number, number, number]; w: number; h: number};

export const WorldLabels: React.FC<{pose: Pose; labels: WorldLabel[]; occluders?: Occluder[]}> = ({pose, labels, occluders = []}) => {
  const {width, height} = useVideoConfig();
  const cam = useMemo(() => new THREE.PerspectiveCamera(50, width / height, 0.1, 120), [width, height]);
  cam.position.set(...pose.position);
  cam.fov = pose.fov;
  cam.lookAt(...pose.lookAt);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
  const pxPerUnitAt1 = height / 2 / Math.tan(THREE.MathUtils.degToRad(pose.fov) / 2);
  const v = new THREE.Vector3();
  // DOM labels are drawn over the canvas, so "behind" has to be worked out here: project each
  // occluder to a screen rectangle with a depth, and fade any label that sits behind one.
  const rects = occluders.flatMap((o) => {
    v.set(...o.at).applyMatrix4(cam.matrixWorldInverse);
    const depth = -v.z;
    if (depth < 0.5) return [];
    v.applyMatrix4(cam.projectionMatrix);
    const cx = ((v.x + 1) / 2) * width, cy = ((1 - v.y) / 2) * height, k = pxPerUnitAt1 / depth;
    return [{x0: cx - (o.w * k) / 2, x1: cx + (o.w * k) / 2, y0: cy - (o.h * k) / 2, y1: cy + (o.h * k) / 2, depth}];
  });

  return (
    <AbsoluteFill style={{pointerEvents: 'none', overflow: 'hidden'}}>
      {labels.map((l) => {
        v.set(...l.at).applyMatrix4(cam.matrixWorldInverse);
        const depth = -v.z;
        if (depth < 0.8) return null;
        v.applyMatrix4(cam.projectionMatrix);
        const x = ((v.x + 1) / 2) * width, y = ((1 - v.y) / 2) * height;
        if (x < -600 || x > width + 600 || y < -300 || y > height + 300) return null;
        const s = l.unit * (pxPerUnitAt1 / depth);
        const fog = Math.exp(-((FOG_DENSITY * depth) ** 2));
        const min = l.minScale ?? 0.1;
        const max = l.maxScale ?? 0.62;
        const readable = Math.min(1, Math.max(0, (s - min) / (min * 0.5))) * Math.min(1, Math.max(0, (max * 1.25 - s) / (max * 0.25)));
        const [dw, dh] = l.size ?? [400, 100];
        const lw = dw * s, lh = dh * s, lx = l.align === 'center' ? x - lw / 2 : x, ly = l.align === 'center' ? y - lh / 2 : y;
        let covered = 0;
        for (const r of rects) {
          if (r.depth > depth - 0.4) continue;
          const ox = Math.min(lx + lw, r.x1) - Math.max(lx, r.x0), oy = Math.min(ly + lh, r.y1) - Math.max(ly, r.y0);
          if (ox > 0 && oy > 0) covered = Math.max(covered, (ox * oy) / (lw * lh));
        }
        const hidden = Math.min(1, Math.max(0, (covered - 0.04) / 0.3));
        const o = (l.opacity ?? 1) * fog * readable * (1 - hidden) * Math.min(1, Math.max(0, (depth - 1.6) / 2.4));
        if (o < 0.01) return null;
        return (
          <div key={l.key} style={{position: 'absolute', left: 0, top: 0, transformOrigin: '0 0', opacity: o,
            transform: `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) scale(${s.toFixed(4)})${l.align === 'center' ? ' translate(-50%, -50%)' : ''}`}}>
            {l.children}
          </div>
        );
      })}
    </AbsoluteFill>
  );
};
