import type {CamPose, Word} from './kit';
import type {ModelState} from './model';
import {debateCamera, debateState, debateTimes} from './debate';
import {roomsCamera, roomsState, roomsTimes} from './rooms';
import {tablesCamera, tablesState, tablesTimes} from './tables';
import {testCamera, testState, testTimes} from './test';
import type {StoryTimes} from './times';

// The film is one model seen through a chain of scenes. Each scene owns a stretch of the narration
// and starts exactly where the one before it stops. Add a scene: a file like tables.ts, then one
// line in SCENES.
export type {StoryTimes};
export const storyTimes = (words: Word[]): StoryTimes => ({rooms: roomsTimes(words), tables: tablesTimes(words), debate: debateTimes(words), test: testTimes(words)});

type Scene = {id: string; from: (T: StoryTimes) => number; to: (T: StoryTimes) => number; at: (t: number, T: StoryTimes) => {state: ModelState; pose: CamPose}};
export const SCENES: Scene[] = [
  {id: 'Rooms', from: (T) => T.rooms.start, to: (T) => T.tables.start, at: (t, T) => ({state: roomsState(t, T.rooms), pose: roomsCamera(t, T.rooms)})},
  {id: 'Tables', from: (T) => T.tables.start, to: (T) => T.debate.start, at: (t, T) => ({state: tablesState(t, T.rooms, T.tables), pose: tablesCamera(t, T.rooms, T.tables)})},
  {id: 'Debate', from: (T) => T.debate.start, to: (T) => T.test.start, at: (t, T) => ({state: debateState(t, T), pose: debateCamera(t, T)})},
  {id: 'Test', from: (T) => T.test.start, to: (T) => T.test.end, at: (t, T) => ({state: testState(t, T), pose: testCamera(t, T)})},
];
/** Whatever is on screen at narration time t. */
export function storyAt(t: number, T: StoryTimes) {
  const scene = SCENES.find((s) => t < s.to(T)) ?? SCENES[SCENES.length - 1];
  return scene.at(t, T);
}
