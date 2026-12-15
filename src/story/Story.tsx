import {Bloom, EffectComposer, Vignette} from '@react-three/postprocessing';
import {useThree} from '@react-three/fiber';
import {ThreeCanvas} from '@remotion/three';
import React, {useLayoutEffect, useMemo} from 'react';
import {AbsoluteFill, useCurrentFrame, useVideoConfig} from 'remotion';
import * as THREE from 'three';
import type {CamPose, Word} from './kit';
import type {TextView} from './model';
import {ModelScene} from './ModelScene';
import {storyAt, storyTimes} from './story';

const Cam: React.FC<{pose: CamPose}> = ({pose}) => {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  useLayoutEffect(() => {
    camera.position.set(...pose.position); camera.fov = pose.fov; camera.lookAt(...pose.lookAt);
    camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  }, [camera, pose]);
  return null;
};

const SANS = '"DM Sans", sans-serif', SERIF = '"Crimson Text", serif', TYPED = '"Courier 10 Pitch", "Courier New", Courier, monospace';
const TAG: React.CSSProperties = {font: `500 26px ${SANS}`, letterSpacing: 6, textTransform: 'uppercase', color: '#ffe9cc'};
function dress(x: TextView): React.ReactNode {
  switch (x.style) {
    case 'tag': return <div style={TAG}>{x.text}</div>;
    case 'title': return <div style={{...TAG, fontSize: 24, color: '#d6f3ff'}}>{x.text}</div>;
    case 'serif': return <div style={{font: `italic 60px ${SERIF}`, color: '#fff4e2'}}>{x.text}</div>;
    case 'quote': return <div style={{font: `italic 104px ${SERIF}`, color: '#f2fbff'}}>{x.text}</div>;
    case 'name': return <div style={{textAlign: 'center'}}><div style={{font: `46px ${SERIF}`, color: '#fff4e2'}}>{x.text}</div><div style={{...TAG, fontSize: 21, color: x.tint, marginTop: 8}}>{x.sub}</div></div>;
    case 'cell': return <div style={{font: `700 100px ${SANS}`, color: '#08161d', fontVariantNumeric: 'tabular-nums', letterSpacing: 2, textShadow: 'none'}}>{x.text}</div>;
    case 'query': return (
      <div style={{font: `38px ${TYPED}`, color: '#eaf9ff', padding: '18px 34px', border: '1px solid rgba(127,227,255,0.55)', borderRadius: 6, background: 'rgba(6,14,20,0.78)'}}>
        {x.text}<span style={{display: 'inline-block', width: 20, height: 36, marginLeft: 5, verticalAlign: -6, background: x.cursor ? '#9fe9ff' : 'transparent'}} />
      </div>
    );
  }
}

// Every word on screen is real text drawn by the browser at final size, pinned to a point of the model.
const Texts: React.FC<{pose: CamPose; items: TextView[]}> = ({pose, items}) => {
  const {width, height} = useVideoConfig();
  const cam = useMemo(() => new THREE.PerspectiveCamera(24, width / height, 0.5, 200), [width, height]);
  cam.position.set(...pose.position); cam.fov = pose.fov; cam.lookAt(...pose.lookAt); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  const k = height / 1080, v = new THREE.Vector3(), perUnit = height / 2 / Math.tan(THREE.MathUtils.degToRad(pose.fov) / 2);
  return (
    <AbsoluteFill style={{pointerEvents: 'none'}}>
      {items.filter((c) => c.opacity > 0.01).map((c) => {
        v.set(...c.at).applyMatrix4(cam.matrixWorldInverse);
        const depth = -v.z;
        v.applyMatrix4(cam.projectionMatrix);
        const x = ((v.x + 1) / 2) * width, y = ((1 - v.y) / 2) * height, dx = (c.dx ?? 0) * k, dy = (c.dy ?? 0) * k;
        // text with a world size is set at 100 px and scaled to its size on the model
        const scale = c.world ? (c.world * perUnit) / depth / 100 : k;
        return (
          <React.Fragment key={c.key}>
            {c.leader ? <div style={{position: 'absolute', left: x, top: y, width: Math.max(0, Math.hypot(dx, dy) - (c.style === 'quote' ? 250 : 10) * k), height: 1, background: 'rgba(255,236,208,0.55)', transformOrigin: '0 0', transform: `rotate(${Math.atan2(dy, dx)}rad)`, opacity: c.opacity}} /> : null}
            <div style={{position: 'absolute', left: x + dx, top: y + dy, transform: `translate(${c.align === 'left' ? '0' : '-50%'}, -50%) scale(${scale})`, transformOrigin: c.align === 'left' ? '0 50%' : '50% 50%', opacity: c.opacity, whiteSpace: 'nowrap', textShadow: '0 0 14px #04060a, 0 0 4px #04060a'}}>
              {dress(c)}
            </div>
          </React.Fragment>
        );
      })}
    </AbsoluteFill>
  );
};

export type StoryProps = {words: Word[]; from: number; to: number};

/** The story film between `from` and `to` seconds of the narration. */
export const Story: React.FC<StoryProps> = ({words, from}) => {
  const frame = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  const T = useMemo(() => (words.length ? storyTimes(words) : null), [words]);
  if (!T) return <AbsoluteFill style={{backgroundColor: '#04060a'}} />;
  const {state, pose} = storyAt(from + frame / fps, T);
  return (
    <AbsoluteFill style={{backgroundColor: '#04060a'}}>
      <ThreeCanvas width={width} height={height} dpr={[0.25, 4]} flat gl={{antialias: false, powerPreference: 'high-performance'}} camera={{fov: 24, near: 0.5, far: 200, position: [0, 10, 20]}}>
        <Cam pose={pose} />
        <ModelScene state={state} az={pose.az} />
        <EffectComposer multisampling={4} enableNormalPass={false}>
          <Bloom mipmapBlur luminanceThreshold={0.9} luminanceSmoothing={0.2} intensity={0.55} radius={0.6} />
          <Vignette offset={0.25} darkness={0.7} />
        </EffectComposer>
      </ThreeCanvas>
      <Texts pose={pose} items={state.texts} />
    </AbsoluteFill>
  );
};
