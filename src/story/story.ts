import type {CamPose, Word} from './kit';
import type {ModelState} from './model';
import {roomsCamera, roomsState, roomsTimes, type Times as RoomTimes} from './rooms';
import {tablesCamera, tablesState, tablesTimes, type TableTimes} from './tables';

// The film is one model seen through a chain of scenes. Each scene owns a stretch of the narration
// and starts exactly where the one before it stops. Add a scene: a file like tables.ts, then one
// line in SCENES.
export type StoryTimes = {rooms: RoomTimes; tables: TableTimes};
export const storyTimes = (words: Word[]): StoryTimes => ({rooms: roomsTimes(words), tables: tablesTimes(words)});

type Scene = {id: string; from: (T: StoryTimes) => number; to: (T: StoryTimes) => number; at: (t: number, T: StoryTimes) => {state: ModelState; pose: CamPose}};
export const SCENES: Scene[] = [
  {id: 'Rooms', from: (T) => T.rooms.start, to: (T) => T.tables.start, at: (t, T) => ({state: roomsState(t, T.rooms), pose: roomsCamera(t, T.rooms)})},
  {id: 'Tables', from: (T) => T.tables.start, to: (T) => T.tables.end, at: (t, T) => ({state: tablesState(t, T.rooms, T.tables), pose: tablesCamera(t, T.rooms, T.tables)})},
];
/** Whatever is on screen at narration time t. */
export function storyAt(t: number, T: StoryTimes) {
  const scene = SCENES.find((s) => t < s.to(T)) ?? SCENES[SCENES.length - 1];
  return scene.at(t, T);
}
