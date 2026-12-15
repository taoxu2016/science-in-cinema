import type {Film, Scene} from '../../story/film';
import type {Word} from '../../story/kit';
import {bankCamera, bankState, bankTimes, dealCamera, dealState, dealTimes} from './bank';
import {debateCamera, debateState, debateTimes} from './debate';
import {closeCamera, closeState, closeTimes, codaCamera, codaState, codaTimes} from './ending';
import {openCamera, openState, openTimes} from './opening';
import {roomsCamera, roomsState, roomsTimes} from './rooms';
import {tablesCamera, tablesState, tablesTimes} from './tables';
import {testCamera, testState, testTimes} from './test';
import {HEADS, thumbAt} from './thumbs';
import type {StoryTimes} from './times';

// Episode 1, "Where does the data live?". The film is one model seen through a chain of scenes. Each
// scene owns a stretch of the narration and starts exactly where the one before it stops. Add a scene:
// a file like tables.ts, then one line in SCENES.
export type {StoryTimes};
export const storyTimes = (words: Word[], duration: number): StoryTimes => {
  const rooms = roomsTimes(words);
  return {open: openTimes(words, rooms), rooms, tables: tablesTimes(words), debate: debateTimes(words), test: testTimes(words), bank: bankTimes(words), deal: dealTimes(words),
    coda: codaTimes(words), close: closeTimes(words, duration)};
};

export const SCENES: Scene<StoryTimes>[] = [
  {id: 'Opening', from: () => 0, to: (T) => T.rooms.start, at: (t, T) => ({state: openState(t, T), pose: openCamera(t, T)})},
  {id: 'Rooms', from: (T) => T.rooms.start, to: (T) => T.tables.start, at: (t, T) => ({state: roomsState(t, T.rooms), pose: roomsCamera(t, T.rooms)})},
  {id: 'Tables', from: (T) => T.tables.start, to: (T) => T.debate.start, at: (t, T) => ({state: tablesState(t, T.rooms, T.tables), pose: tablesCamera(t, T.rooms, T.tables)})},
  {id: 'Debate', from: (T) => T.debate.start, to: (T) => T.test.start, at: (t, T) => ({state: debateState(t, T), pose: debateCamera(t, T)})},
  {id: 'Test', from: (T) => T.test.start, to: (T) => T.bank.start, at: (t, T) => ({state: testState(t, T), pose: testCamera(t, T)})},
  {id: 'Bank', from: (T) => T.bank.start, to: (T) => T.deal.start, at: (t, T) => ({state: bankState(t, T), pose: bankCamera(t, T)})},
  {id: 'Deal', from: (T) => T.deal.start, to: (T) => T.coda.start, at: (t, T) => ({state: dealState(t, T), pose: dealCamera(t, T)})},
  {id: 'Coda', from: (T) => T.coda.start, to: (T) => T.close.start, at: (t, T) => ({state: codaState(t, T), pose: codaCamera(t, T)})},
  {id: 'Close', from: (T) => T.close.start, to: (T) => T.close.end, at: (t, T) => ({state: closeState(t, T), pose: closeCamera(t, T)})},
];
export const DATA: Film<StoryTimes> = {
  id: 'data',
  title: 'Where does the data live?',
  media: 'story',                  // public/story (public/data belongs to the earlier timeline draft)
  script: 'episodes/data/script.txt',
  times: storyTimes,
  scenes: SCENES,
  thumbs: {at: thumbAt, heads: HEADS},
};
