import React from 'react';
import {Composition, staticFile} from 'remotion';
import {Baseline2D} from './Baseline2D';
import {BENCH_BEATS} from './data/episode';
import {PILOT_BEATS, PILOT_START_YEAR} from './data/pilot';
import {Episode, type EpisodeProps} from './Episode';
import {resolveBeats, type Word} from './timeline/beats';

const FPS = 30;

// Real photographs live outside git until they are cleared (public/real/ is ignored). If the
// manifest is missing, every card simply uses its placeholder.
// Audio and video are not in git (see .gitignore). A composition only references a media file
// that is actually present, so a fresh clone previews and renders silently instead of failing.
const present = async (path?: string) => {
  if (!path) return undefined;
  try {
    return (await fetch(staticFile(path), {method: 'HEAD'})).ok ? path : undefined;
  } catch {
    return undefined;
  }
};

const loadRealAssets = async () => {
  try {
    const r = await fetch(staticFile('real/manifest.json'));
    return r.ok ? await r.json() : {};
  } catch {
    return {};
  }
};

export const Root: React.FC = () => (
  <>
    <Composition id="Baseline2D" component={Baseline2D} width={1920} height={1080} fps={FPS} durationInFrames={300} />
    <Composition
      id="Episode"
      component={Episode}
      width={1920}
      height={1080}
      fps={FPS}
      durationInFrames={300}
      defaultProps={{beats: [], post: 'full', hud: true, heroClip: true, audio: true, stress: 0, dofScale: 0.5, ambient: 'audio/ambient.wav'} as EpisodeProps}
      // Audio-first: narration timestamps decide the episode length and every beat boundary.
      calculateMetadata={async ({props}) => {
        const vo = (await (await fetch(staticFile('vo/words.json'))).json()) as {duration: number; words: Word[]};
        const beats = resolveBeats(BENCH_BEATS, vo.words, FPS, vo.duration);
        const clip = await present('hero/clip.mp4');
        return {durationInFrames: Math.round(vo.duration * FPS), props: {...props, beats, realAssets: await loadRealAssets(), ambient: await present(props.ambient), heroClip: props.heroClip && Boolean(clip)}};
      }}
    />
    <Composition
      id="Pilot"
      component={Episode}
      width={1920}
      height={1080}
      fps={FPS}
      durationInFrames={1800}
      // Sharp by default: no depth of field, 4x antialiasing, restrained bloom. post: 'auto' brings DOF back on lock beats.
      defaultProps={{beats: [], post: 'bloom', msaa: 4, bloom: 0.5, hud: true, heroClip: false, audio: true, stress: 0, dofScale: 0.5, startYear: PILOT_START_YEAR, narration: 'pilot/narration.mp3', ambient: 'audio/ambient.wav'} as EpisodeProps}
      calculateMetadata={async ({props}) => {
        const vo = (await (await fetch(staticFile('pilot/words.json'))).json()) as {duration: number; words: Word[]};
        const beats = resolveBeats(PILOT_BEATS, vo.words, FPS, vo.duration);
        return {durationInFrames: Math.round(vo.duration * FPS), props: {...props, beats, realAssets: await loadRealAssets(), narration: await present(props.narration), ambient: await present(props.ambient)}};
      }}
    />
  </>
);
