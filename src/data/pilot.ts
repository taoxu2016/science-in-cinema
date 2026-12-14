import type {BeatSpec} from '../timeline/beats';

// "The Invisible Architects" - the 60-second overture. Beats are keyed to phrases of
// episodes/pilot/script.txt; no frame numbers are typed here.
export const PILOT_START_YEAR = 1962.6;

export const PILOT_BEATS: BeatSpec[] = [
  {id: 'world', gear: 'glide', cue: 'Every payment', year: 1964.6, markerStyle: 'chips',
    markers: [{cue: 'payment', label: 'a payment'}, {cue: 'search', label: 'a search'}, {cue: 'page', label: 'a page'}]},
  {id: 'map', gear: 'glide', cue: 'Since 1966', year: 1965.9},
  {id: 'perlis', gear: 'glide', cue: 'Alan Perlis', year: 1966.9, spotlight: 'Alan J. Perlis', caption: 'From instructions to programs'},
  {id: 'dijkstra', gear: 'glide', cue: 'Edsger Dijkstra', year: 1972.6, spotlight: 'Edsger W. Dijkstra', caption: 'Finding the shortest path'},
  {id: 'codd-arrive', gear: 'glide', cue: 'Before 1970', year: 1980.5, hero: 'codd', phase: 'problem', heroT: [0, 0.6], caption: 'Data lived in rigid physical mazes'},
  {id: 'codd-problem', gear: 'lock', cue: 'Move one file', year: 1980.7, hero: 'codd', phase: 'problem', heroT: [0.6, 1], caption: 'Move one file, and programs broke'},
  {id: 'codd-question', gear: 'lock', cue: 'Then Edgar Codd', year: 1980.8, hero: 'codd', phase: 'idea', heroT: [1, 1.05], caption: 'What if software ignored where data lived?'},
  {id: 'codd-tables', gear: 'lock', cue: 'Separate facts', year: 1980.86, hero: 'codd', phase: 'idea', heroT: [1.05, 1.9], caption: 'Separate facts into independent tables'},
  {id: 'codd-link', gear: 'lock', cue: 'Link them', year: 1980.92, hero: 'codd', phase: 'idea', heroT: [1.9, 2.05], caption: 'Link them by shared values'},
  {id: 'codd-query', gear: 'lock', cue: 'Ask what you want', year: 1981, hero: 'codd', phase: 'idea', heroT: [2.05, 3], caption: 'Ask what you want, not where it sits'},
  {id: 'ripple', gear: 'lock', cue: 'That 1970 paper', year: 1981.25, hero: 'codd', phase: 'consequence', heroT: [3, 3], markerStyle: 'chips',
    markers: [
      {cue: '1970 paper', label: '1970 · the paper'},
      {cue: 'System R', label: 'System R · IBM Research'},
      {cue: 'SQL', label: 'SQL · Chamberlin & Boyce'},
      {cue: '1981 Turing', label: '1981 · Turing Award'},
      {cue: 'DB2', label: 'DB2 · IBM'},
    ]},
  {id: 'thesis', gear: 'reset', cue: 'One award', year: 1983.4, markerStyle: 'title',
    markers: [{cue: 'One award', label: 'One award recognizes an achievement.'}, {cue: 'One idea', label: 'One idea can change the world for generations.'}]},
];
