import {Audio} from '@remotion/media';
import {ThreeCanvas} from '@remotion/three';
import React, {useMemo} from 'react';
import {AbsoluteFill, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {BakedSet} from './components/BakedSet';
import {CameraRig} from './components/CameraRig';
import {DARK, DarkFieldStage} from './components/DarkFieldStage';
import {cardLabel, cardOccluder, DioramaCard25D, layoutCards, type RealAsset} from './components/DioramaCard25D';
import {NavigatorHero, navigatorLabels} from './components/hero/NavigatorHero';
import {Fade} from './components/hero/Fade';
import {RelationalHero, relationalLabels} from './components/hero/RelationalHero';
import {TransactionHero, transactionLabels} from './components/hero/TransactionHero';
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
  heroes?: Record<string, string>;   // hero stop id -> dataset name of the person it belongs to
  thread?: string[];       // dataset names lit in this episode; everyone else stays on the rail, dimmed
  accent?: string;         // episode colour (otherwise the colour follows each laureate's era)
  title?: string;          // episode title in the top-left corner
};

const WINDOW_AHEAD = 44, WINDOW_BEHIND = 9;   // world units; beyond this the fog has eaten the card anyway

export const Episode: React.FC<EpisodeProps> = ({beats, post: postProp, hud, heroClip, audio, stress, dofScale, bakedSet, startYear, narration, ambient, msaa = 0, bloom = 0.9, realAssets, heroes = {codd: 'Edgar F. Codd'}, thread, accent, title}) => {
  const frame = useCurrentFrame();
  const {width, height} = useVideoConfig();
  const cards = useMemo(() => layoutCards(LAUREATES), []);
  type Card = (typeof cards)[number];
  // each hero's visualisation opens on the side of the rail opposite its subject's portrait
  const stops = useMemo(() => Object.fromEntries(Object.entries(heroes).map(([id, name]) => {
    const card = cards.find((c) => c.data.name === name)!;
    const x = -card.side * 1.25;
    return [id, {card, x, pos: [x, 1.75, card.z - 1.2] as [number, number, number]}];
  })), [heroes, cards]);
  const track = useMemo(() => buildTrack(beats, Object.fromEntries(Object.entries(stops).map(([id, s]) => [id, s.x])), startYear), [beats, stops, startYear]);
  const pose = track(frame);
  const post: PostMode = postProp === 'auto' ? (pose.lock > 0.004 ? 'full' : 'bloom') : postProp;
  const b = pose.beat;
  const spot = b.spotlight ? Math.min(smooth(b.startFrame, b.startFrame + 14, frame), 1 - smooth(b.endFrame - 12, b.endFrame, frame)) : 0;
  const stop = pose.hero ? stops[pose.hero] : undefined;          // the hero stop in play, if any
  const heroCard = stop?.card;
  const heroX = stop?.x ?? 1.25;
  const heroPos: [number, number, number] = stop?.pos ?? [heroX, 1.75, 0];

  const current = [...LAUREATES].reverse().find((l) => l.year <= pose.year + 0.5) ?? LAUREATES[0];
  const era = accent ? {accent, label: ERAS[current.era].label} : ERAS[current.era];
  const camZ = pose.position[2];
  const visible = cards.filter((c) => c.z < camZ + WINDOW_BEHIND && c.z > camZ - WINDOW_AHEAD);
  const glow = post === 'cheap' ? 'sprite' : 'none';
  // Hero visualisations are objects in the world, each with its own progress: one that has played
  // stays where it is and recedes into the fog as the camera leaves; the next appears on approach.
  const shown = Object.entries(stops)
    .map(([id, s]) => ({id, pos: s.pos, t: pose.heroTs[id] ?? 0}))
    .filter((h) => Math.abs(camZ - h.pos[2]) < 46 && (h.t > 0 || (pose.hero === h.id && pose.lock > 0)))
    // ...and fades before the camera reaches it, so the camera never flies through one on the way out
    .map((h) => {
      const inPlay = pose.hero === h.id ? pose.lock : 0;
      return {...h, show: h.t > 0 ? Math.max(inPlay, smooth(2.5, 7, camZ - h.pos[2])) : Math.min(1, inPlay * 1.6)};
    })
    .filter((h) => h.show > 0.004);
  const partOf = (c: Card) => (heroCard && c !== heroCard && Math.abs(c.z - heroCard.z) < 9 ? pose.lock : 0);
  const emphasisOf = (c: Card) => (c === heroCard ? pose.lock : c.data.name === b.spotlight ? spot : 0);
  const dimOf = (c: Card) => (thread && !thread.includes(c.data.name) ? 1 : 0);
  const heroLabels = shown.flatMap((h) => (h.id === 'gray' ? transactionLabels(h.t, h.pos, h.show)
    : (h.id === 'bachman' ? navigatorLabels(h.t, h.pos) : relationalLabels(h.t, h.pos)).map((l) => ({...l, opacity: (l.opacity ?? 1) * h.show}))));
  const labels = [
    ...yearLabels(pose.year, 2025, era.accent),
    ...visible.map((c) => cardLabel(c, partOf(c), emphasisOf(c), dimOf(c), thread ? accent : undefined)),
    ...heroLabels,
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
            <DioramaCard25D key={c.index} card={c} glow={glow} emphasis={emphasisOf(c)} part={partOf(c)} real={realAssets?.[c.data.name]} dim={dimOf(c)} tint={thread ? accent : undefined} />
          ))}
          {shown.map((h) => (h.id === 'gray' ? <TransactionHero key={h.id} t={h.t} position={h.pos} show={h.show} />
            : <Fade key={h.id} show={h.show}>{h.id === 'bachman' ? <NavigatorHero t={h.t} position={h.pos} /> : <RelationalHero t={h.t} position={h.pos} stress={stress} />}</Fade>))}
          {bakedSet && pose.lock > 0.01 ? <BakedSet name="mainframe" position={[heroX * 1.6, 0, heroPos[2] - 5.5]} scale={0.55} rotationY={-Math.sign(heroX) * 0.5} /> : null}
          {heroClip && pose.lock > 0.01 ? (
            <HeroMediaLayer src={staticFile('hero/clip.mp4')} position={[heroPos[0] * 1.3, heroPos[1] + 0.3, heroPos[2] - 4.5]} height={5.2} opacity={0.55 * pose.lock * (1 - smooth(1.2, 2.2, pose.heroT) * 0.6)} />
          ) : null}
        </DarkFieldStage>
        <PostFX mode={post} pose={pose} resolutionScale={dofScale} fade={postProp === 'auto'} msaa={msaa} bloom={bloom} />
      </ThreeCanvas>
      <WorldLabels pose={pose} labels={labels} occluders={visible.map((c) => cardOccluder(c, partOf(c)))} />
      {hud ? <HudOverlay pose={pose} accent={era.accent} eraLabel={thread ? '' : era.label} vignette={post === 'cheap'} title={title} /> : null}
      {audio && ambient ? <Audio src={staticFile(ambient)} volume={narration ? 0.35 : 1} loop /> : null}
      {audio && narration ? <Audio src={staticFile(narration)} /> : null}
    </AbsoluteFill>
  );
};
