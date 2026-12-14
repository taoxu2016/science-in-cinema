import {Audio} from '@remotion/media';
import {ThreeCanvas} from '@remotion/three';
import React, {useMemo} from 'react';
import {AbsoluteFill, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {BakedSet} from './components/BakedSet';
import {CameraRig} from './components/CameraRig';
import {DARK, DarkFieldStage} from './components/DarkFieldStage';
import {cardLabel, cardOccluder, DioramaCard25D, layoutCards, type RealAsset} from './components/DioramaCard25D';
import {RelationalHero, relationalLabels} from './components/hero/RelationalHero';
import {HeroMediaLayer} from './components/HeroMediaLayer';
import {HudOverlay} from './components/HudOverlay';
import {PostFX, type PostMode} from './components/PostFX';
import {TimelineRail, yearLabels} from './components/TimelineRail';
import {WorldLabels} from './components/WorldLabels';
import {ERAS, LAUREATES} from './data/laureates';
import type {Beat} from './timeline/beats';
import {buildTrack, smooth, yearToZ} from './timeline/cameraTrack';

export type EpisodeProps = {
  beats: Beat[];
  post: PostMode | 'auto'; // none | cheap (baked glow + CSS vignette) | bloom | full (DOF + bloom) | auto (DOF only around lock beats)
  startYear?: number;
  narration?: string;      // public/ path of the narration track (kept outside git; optional)
  ambient?: string;        // public/ path of the ambient bed (generated; optional)
  hud: boolean;
  heroClip: boolean;
  audio: boolean;
  stress: number;          // extra line segments in the hero stop
  dofScale: number;        // depth-of-field buffer resolution
  bakedSet?: boolean;      // Blender-baked room behind the hero stop
  realAssets?: Record<string, RealAsset>;   // dataset name -> real photograph layers; absent = placeholder
  msaa?: number;           // multisample antialiasing for the 3D layer (0 or 4)
  bloom?: number;          // bloom intensity
};

const WINDOW_AHEAD = 44, WINDOW_BEHIND = 9;   // world units; beyond this the fog has eaten the card anyway

export const Episode: React.FC<EpisodeProps> = ({beats, post: postProp, hud, heroClip, audio, stress, dofScale, bakedSet, startYear, narration, ambient, msaa = 0, bloom = 0.9, realAssets}) => {
  const frame = useCurrentFrame();
  const {width, height} = useVideoConfig();
  const cards = useMemo(() => layoutCards(LAUREATES), []);
  // the hero visualisation opens on the side of the rail opposite the subject's portrait
  const heroCard = cards.find((c) => c.data.name === 'Edgar F. Codd')!;
  const heroX = -heroCard.side * 1.25;
  const track = useMemo(() => buildTrack(beats, heroX, startYear), [beats, heroX, startYear]);
  const pose = track(frame);
  const post: PostMode = postProp === 'auto' ? (pose.lock > 0.004 ? 'full' : 'bloom') : postProp;
  const b = pose.beat;
  const spot = b.spotlight ? Math.min(smooth(b.startFrame, b.startFrame + 14, frame), 1 - smooth(b.endFrame - 12, b.endFrame, frame)) : 0;
  const heroNear = Math.abs(pose.position[2] - (yearToZ(1981) - 1.2)) < 46;

  const current = [...LAUREATES].reverse().find((l) => l.year <= pose.year + 0.5) ?? LAUREATES[0];
  const era = ERAS[current.era];
  const camZ = pose.position[2];
  const visible = cards.filter((c) => c.z < camZ + WINDOW_BEHIND && c.z > camZ - WINDOW_AHEAD);
  const heroPos: [number, number, number] = [heroX, 1.75, yearToZ(1981) - 1.2];
  const glow = post === 'cheap' ? 'sprite' : 'none';
  const heroShown = heroNear && (pose.heroT > 0 || pose.lock > 0);
  const partOf = (c: (typeof cards)[number]) => (c !== heroCard && Math.abs(c.z - heroCard.z) < 9 ? pose.lock : 0);
  const emphasisOf = (c: (typeof cards)[number]) => (c === heroCard ? pose.lock : c.data.name === b.spotlight ? spot : 0);
  const labels = [
    ...yearLabels(pose.year, 2025, era.accent),
    ...visible.map((c) => cardLabel(c, partOf(c), emphasisOf(c))),
    ...(heroShown ? relationalLabels(pose.heroT, heroPos) : []),
  ];

  return (
    <AbsoluteFill style={{backgroundColor: DARK}}>
      {/* dpr range lets the WebGL buffer follow Remotion's --scale. With R3F's default [1, 2] a
          --scale=0.5 draft still renders the 3D layer at full 1080p and saves nothing. */}
      <ThreeCanvas width={width} height={height} dpr={[0.25, 4]} flat gl={{antialias: post === 'none' || post === 'cheap', powerPreference: 'high-performance'}} camera={{fov: 50, near: 0.1, far: 120, position: [0, 1.5, 6]}}>
        <CameraRig pose={pose} />
        <DarkFieldStage length={60}>
          <TimelineRail endYear={2025} accent={era.accent} glow={glow} />
          {visible.map((c) => (
            <DioramaCard25D key={c.index} card={c} glow={glow} emphasis={emphasisOf(c)} part={partOf(c)} real={realAssets?.[c.data.name]} />
          ))}
          {heroShown ? <RelationalHero t={pose.heroT} position={heroPos} stress={stress} /> : null}
          {bakedSet && pose.lock > 0.01 ? <BakedSet name="mainframe" position={[heroX * 1.6, 0, heroPos[2] - 5.5]} scale={0.55} rotationY={-Math.sign(heroX) * 0.5} /> : null}
          {heroClip && pose.lock > 0.01 ? (
            <HeroMediaLayer src={staticFile('hero/clip.mp4')} position={[heroPos[0] * 1.3, heroPos[1] + 0.3, heroPos[2] - 4.5]} height={5.2} opacity={0.55 * pose.lock * (1 - smooth(1.2, 2.2, pose.heroT) * 0.6)} />
          ) : null}
        </DarkFieldStage>
        <PostFX mode={post} pose={pose} resolutionScale={dofScale} fade={postProp === 'auto'} msaa={msaa} bloom={bloom} />
      </ThreeCanvas>
      <WorldLabels pose={pose} labels={labels} occluders={visible.map((c) => cardOccluder(c, partOf(c)))} />
      {hud ? <HudOverlay pose={pose} accent={era.accent} eraLabel={era.label} vignette={post === 'cheap'} /> : null}
      {audio && ambient ? <Audio src={staticFile(ambient)} volume={narration ? 0.35 : 1} loop /> : null}
      {audio && narration ? <Audio src={staticFile(narration)} /> : null}
    </AbsoluteFill>
  );
};
