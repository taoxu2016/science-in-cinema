import {Bloom, EffectComposer, Vignette} from '@react-three/postprocessing';
import {useThree} from '@react-three/fiber';
import {ThreeCanvas} from '@remotion/three';
import React, {useLayoutEffect, useMemo} from 'react';
import {AbsoluteFill, useCurrentFrame, useVideoConfig} from 'remotion';
import * as THREE from 'three';
import type {CamPose, Word} from './kit';
import type {ModelState, TextView} from './model';
import {ModelScene} from './ModelScene';
import {filmAt, type Film} from './film';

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
    case 'tag': return <div style={{...TAG, ...(x.tint ? {color: x.tint} : {})}}>{x.text}</div>;
    case 'title': return <div style={{...TAG, fontSize: 24, color: '#d6f3ff'}}>{x.text}</div>;
    case 'serif': return <div style={{font: `italic 60px ${SERIF}`, color: '#fff4e2'}}>{x.text}</div>;
    case 'quote': return <div style={{font: `italic 104px ${SERIF}`, color: '#f2fbff'}}>{x.text}</div>;
    case 'name': return <div style={{textAlign: 'center'}}><div style={{font: `46px ${SERIF}`, color: '#fff4e2'}}>{x.text}</div><div style={{...TAG, fontSize: 21, color: x.tint, marginTop: 8}}>{x.sub}</div></div>;
    case 'credit': return <div style={{...TAG, fontSize: 21, letterSpacing: 5, color: '#cfeaf5'}}>{x.text}</div>;
    case 'cast': return <div style={{textAlign: 'center'}}><div style={{font: `36px ${SERIF}`, color: '#fff4e2'}}>{x.text}</div>{x.sub ? <div style={{...TAG, fontSize: 16, letterSpacing: 4, color: x.tint, marginTop: 6}}>{x.sub}</div> : null}</div>;
    case 'side': return <div><div style={{font: `44px ${SERIF}`, color: '#fff4e2'}}>{x.text}</div>{x.sub ? <div style={{...TAG, fontSize: 20, color: x.tint, marginTop: 6}}>{x.sub}</div> : null}</div>;
    case 'tally': return <div style={{textAlign: 'center'}}><div style={{font: `500 66px/1 ${SANS}`, letterSpacing: 1, color: x.tint, fontVariantNumeric: 'tabular-nums'}}>{x.text}</div>{x.sub ? <div style={{...TAG, fontSize: 20, letterSpacing: 6, color: x.tint, marginTop: 8}}>{x.sub}</div> : null}</div>;
    case 'count': return <div style={{font: `500 34px ${SANS}`, letterSpacing: 2, color: x.tint, fontVariantNumeric: 'tabular-nums'}}>{x.text}</div>;
    case 'cost': return <div style={{font: `600 40px ${SANS}`, color: x.tint, fontVariantNumeric: 'tabular-nums'}}><span style={{...TAG, fontSize: 17, letterSpacing: 4, marginRight: 12, color: '#9fc3d2'}}>cost</span>{x.text}</div>;
    case 'badge': return <div style={{font: `700 28px ${SANS}`, letterSpacing: 6, color: '#06141b', background: '#9fe9ff', padding: '4px 14px 4px 20px', borderRadius: 4, textShadow: 'none'}}>{x.text}</div>;
    case 'code': {
      const box: React.CSSProperties = {font: `30px/1.45 ${TYPED}`, whiteSpace: 'pre', padding: '18px 34px'};
      const lines = (text: string) => text.split('\n').map((line, i) => {
        const word = /^[A-Z]+/.exec(line)?.[0] ?? '';
        return <div key={i}><span style={{color: '#8fe3ff'}}>{word}</span>{line.slice(word.length)}{i === text.split('\n').length - 1 ? <span style={{display: 'inline-block', width: 17, height: 30, marginLeft: 4, verticalAlign: -6, background: x.cursor ? '#9fe9ff' : 'transparent'}} /> : null}</div>;
      });
      return (
        <div style={{position: 'relative', color: '#eaf9ff', border: '1px solid rgba(127,227,255,0.55)', borderRadius: 6, background: 'rgba(6,14,20,0.82)'}}>
          {x.sub ? <div style={{...TAG, fontSize: 17, letterSpacing: 5, color: '#9fc3d2', position: 'absolute', left: 4, top: -32}}>{x.sub}</div> : null}
          <div style={{...box, visibility: 'hidden'}}>{lines(x.full ?? x.text)}</div>
          <div style={{...box, position: 'absolute', left: 0, top: 0}}>{lines(x.text)}</div>
        </div>
      );
    }
    case 'cell': return <div style={{font: `700 100px ${SANS}`, color: x.tint ?? '#08161d', fontVariantNumeric: 'tabular-nums', letterSpacing: 2, textShadow: 'none'}}>{x.text}</div>;
    case 'query': {
      const box: React.CSSProperties = {font: `38px ${TYPED}`, padding: '18px 34px', whiteSpace: 'pre'};
      const cursor = <span style={{display: 'inline-block', width: 20, height: 36, marginLeft: 5, verticalAlign: -6, background: x.cursor ? '#9fe9ff' : 'transparent'}} />;
      return (
        <div style={{position: 'relative', color: '#eaf9ff', border: '1px solid rgba(127,227,255,0.55)', borderRadius: 6, background: 'rgba(6,14,20,0.78)'}}>
          <div style={{...box, visibility: 'hidden'}}>{x.full ?? x.text}{cursor}</div>
          <div style={{...box, position: 'absolute', left: 0, top: 0}}>{x.text}{cursor}</div>
        </div>
      );
    }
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

/** One picture of the model: the 3D scene, the words pinned to it, and the dark of a power cut. */
export const Picture: React.FC<{state: ModelState; pose: CamPose}> = ({state, pose}) => {
  const {width, height} = useVideoConfig();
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
      {state.dark ? <AbsoluteFill style={{backgroundColor: '#010203', opacity: state.dark}} /> : null}
    </AbsoluteFill>
  );
};

export type StoryProps = {scene: string; media: string; words: Word[]; duration: number; from: number; to: number};

/** One scene of a film, between `from` and `to` seconds of its narration. */
export const Story: React.FC<StoryProps & {film: Film}> = ({film, scene, words, duration, from}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const T = useMemo(() => (words.length ? film.times(words, duration) : null), [film, words, duration]);
  if (!T) return <AbsoluteFill style={{backgroundColor: '#04060a'}} />;
  const {state, pose} = filmAt(film, scene, from + frame / fps, T);
  return <Picture state={state} pose={pose} />;
};
