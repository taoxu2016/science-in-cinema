import type {BeatSpec} from '../timeline/beats';

// The only hand-authored file per episode: beats keyed to narration phrases.
// Stand-in beats for the 10 s render benchmark (public/vo/words.json).
export const BENCH_BEATS: BeatSpec[] = [
  {id: 'map', gear: 'glide', cue: 'For sixty years', year: 1979.2},
  {id: 'codd-problem', gear: 'lock', cue: 'Before nineteen seventy', year: 1980.6, hero: 'codd', phase: 'problem', heroT: [0, 1], caption: 'Data trapped in a maze of physical pointers'},
  {id: 'codd-idea', gear: 'lock', cue: 'Edgar Codd asked', year: 1980.85, hero: 'codd', phase: 'idea', heroT: [1, 2], caption: 'Stop asking where the data lives'},
  {id: 'codd-consequence', gear: 'lock', cue: 'Tables linked by', year: 1981, hero: 'codd', phase: 'consequence', heroT: [2, 3], caption: 'One declarative query, any answer'},
  {id: 'reset', gear: 'reset', cue: 'and everything changed', year: 1982.2},
];
