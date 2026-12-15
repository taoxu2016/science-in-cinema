import React from 'react';
import {Composition, staticFile} from 'remotion';
import {Baseline2D} from './Baseline2D';
import {BENCH_BEATS} from './data/episode';
import {DATA_ACCENT, DATA_BEATS, DATA_HEROES, DATA_START_YEAR, DATA_THREAD, DATA_TITLE} from './data/data';
import {PILOT_BEATS, PILOT_START_YEAR} from './data/pilot';
import {Episode, type EpisodeProps} from './Episode';
import {resolveBeats, type Word} from './timeline/beats';
import {FILMS} from './films';
import {Story, type StoryProps} from './story/Story';
import {Thumb, type ThumbProps} from './story/Thumb';

const FPS = 30;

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

// Portrait manifests: public/portraits (cleared, in git) and public/real (uncleared, ignored by
// git, so usually absent). Anyone not listed in either gets a placeholder silhouette.
const loadRealAssets = async () => {
  const merged = {};
  for (const dir of ['portraits', 'real']) {
    try {
      const r = await fetch(staticFile(`${dir}/manifest.json`));
      if (r.ok) Object.assign(merged, await r.json());
    } catch {
      // no manifest in this folder
    }
  }
  return merged;
};

// The story films (src/films). Each film gets its own components, made once, so the shared engine
// never has to know which films exist.
const STORY = new Map(FILMS.map((film) => [film.id, ((p) => <Story film={film} {...p} />) as React.FC<StoryProps>]));
const THUMB = new Map(FILMS.map((film) => [film.id, ((p) => <Thumb film={film} {...p} />) as React.FC<ThumbProps>]));
type Narration = {words: Word[]; duration: number};
const narrationOf = async (media: string) => (await (await fetch(staticFile(`${media}/words.json`))).json()) as Narration;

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
    {/* Episode 1: Where does the data live? */}
    <Composition
      id="Data"
      component={Episode}
      width={1920}
      height={1080}
      fps={FPS}
      durationInFrames={7500}
      defaultProps={{beats: [], post: 'bloom', msaa: 4, bloom: 0.5, hud: true, heroClip: false, audio: true, stress: 0, dofScale: 0.5, startYear: DATA_START_YEAR,
        narration: 'data/narration.mp3', ambient: 'audio/ambient.wav', heroes: DATA_HEROES, thread: DATA_THREAD, accent: DATA_ACCENT, title: DATA_TITLE} as EpisodeProps}
      calculateMetadata={async ({props}) => {
        const vo = (await (await fetch(staticFile('data/words.json'))).json()) as {duration: number; words: Word[]};
        const beats = resolveBeats(DATA_BEATS, vo.words, FPS, vo.duration);
        return {durationInFrames: Math.round(vo.duration * FPS), props: {...props, beats, realAssets: await loadRealAssets(), narration: await present(props.narration), ambient: await present(props.ambient)}};
      }}
    />
    {/* The story films: one composition per scene, named <film>-<Scene>, each rendered to its own
        file and joined. Scene edges sit on whole frames of the film, so the joins are seamless. */}
    {FILMS.flatMap((film) => film.scenes.map((scene) => (
      <Composition
        key={`${film.id}-${scene.id}`}
        id={`${film.id}-${scene.id}`}
        component={STORY.get(film.id)!}
        width={1920}
        height={1080}
        fps={FPS}
        durationInFrames={900}
        defaultProps={{scene: scene.id, media: film.media, words: [], duration: 0, from: 0, to: 30} as StoryProps}
        calculateMetadata={async ({props}) => {
          const vo = await narrationOf(film.media);
          const T = film.times(vo.words, vo.duration), a = Math.round(scene.from(T) * FPS), b = Math.round(scene.to(T) * FPS);
          return {durationInFrames: b - a, props: {...props, words: vo.words, duration: vo.duration, from: a / FPS, to: b / FPS}};
        }}
      />
    )))}
    {/* Thumbnails, drawn by each film's own model: node bench/thumbs.mjs <film> */}
    {FILMS.filter((film) => film.thumbs).map((film) => (
      <Composition
        key={`${film.id}-Thumb`}
        id={`${film.id}-Thumb`}
        component={THUMB.get(film.id)!}
        width={1920}
        height={1080}
        fps={FPS}
        durationInFrames={1}
        defaultProps={{pick: Object.keys(film.thumbs!.heads)[0], picks: Object.keys(film.thumbs!.heads), words: [], duration: 0, type: true} as ThumbProps}
        calculateMetadata={async ({props}) => {
          const vo = await narrationOf(film.media);
          return {props: {...props, words: vo.words, duration: vo.duration}};
        }}
      />
    ))}
    {/* Look at any card: node bench/stills.mjs 10 CardCheck 1 bloom 4 0.5 1998 */}
    <Composition
      id="CardCheck"
      component={Episode}
      width={1920}
      height={1080}
      fps={FPS}
      durationInFrames={30}
      defaultProps={{beats: [], post: 'bloom', msaa: 4, bloom: 0.5, hud: false, heroClip: false, audio: false, stress: 0, dofScale: 0.5, year: 1973} as EpisodeProps & {year: number}}
      calculateMetadata={async ({props}) => {
        const y = (props as EpisodeProps & {year: number}).year + 0.95;
        return {props: {...props, startYear: y - 0.01, realAssets: await loadRealAssets(), beats: [{id: 'check', gear: 'glide' as const, cue: '', year: y, startFrame: 0, endFrame: 30}]}};
      }}
    />
  </>
);
