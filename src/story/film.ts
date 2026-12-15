// What a film is, to the shared engine. The engine (kit.ts, model.ts, ModelScene.tsx, Story.tsx, the
// scripts in bench/) knows nothing about any one film; each film lives in its own folder in src/films
// and is listed in src/films/index.ts.
import type {CamPose, Word} from './kit';
import type {ModelState} from './model';

/** One picture: the state of the model and where the camera is. */
export type Shot = {state: ModelState; pose: CamPose};

/** A scene owns a stretch of the narration and starts exactly where the one before it stops.
 *  T is the film's own table of cue times. */
export type Scene<T> = {id: string; from: (T: T) => number; to: (T: T) => number; at: (t: number, T: T) => Shot};

/** The headline set over a thumbnail. */
export type Headline = {lines: {text: string; size: number; color?: string; gap?: number}[]; left: number; top: number; scrim: string};

export type Film<T = any> = {
  id: string;                      // names its compositions (<id>-<Scene>, <id>-Thumb) and its folder in src/films
  title: string;
  media: string;                   // its folder in public/: words.json (in git) and narration.mp3 (not in git)
  script: string;                  // the locked narration, for scripts/time_recording.py
  times: (words: Word[], duration: number) => T;   // when things are said, looked up from the narration by phrase
  scenes: Scene<T>[];              // in order
  thumbs?: {at: (pick: string, T: T) => Shot; heads: Record<string, Headline>};
};

/** Whatever is on screen at narration time t, in the named scene. A composition always draws its own scene,
 *  so a frame that sits a few milliseconds before a cue is never handed to the scene before. */
export function filmAt<T>(film: Film<T>, id: string, t: number, T: T): Shot {
  const scene = film.scenes.find((s) => s.id === id) ?? film.scenes.find((s) => t < s.to(T)) ?? film.scenes[film.scenes.length - 1];
  return scene.at(t, T);
}
