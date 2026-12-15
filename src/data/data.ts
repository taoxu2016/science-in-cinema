import type {BeatSpec} from '../timeline/beats';

// Episode 1: "Where does the data live?"  Beats are keyed to phrases of episodes/data/script.txt.
export const DATA_TITLE = 'WHERE DOES THE DATA LIVE?';
export const DATA_ACCENT = '#7fe3ff';
export const DATA_START_YEAR = 1963.2;
// the thread: four cards lit, 77 dimmed
export const DATA_THREAD = ['Charles W. Bachman', 'Edgar F. Codd', 'Jim Gray', 'Michael Stonebraker'];
// hero stop id -> whose card it stands beside
export const DATA_HEROES = {bachman: 'Charles W. Bachman', codd: 'Edgar F. Codd', gray: 'Jim Gray'};

const b = 'bachman', c = 'codd', g = 'gray';
export const DATA_BEATS: BeatSpec[] = [
  // opening
  {id: 'open', gear: 'glide', cue: 'You tap a card', year: 1966.4},
  {id: 'question', gear: 'glide', cue: 'Somewhere, a machine', year: 1969, caption: 'How did it know where to look?'},
  {id: 'thread', gear: 'glide', cue: 'Four winners', year: 1971.2, caption: 'Four Turing Awards. One question.'},

  // stop 1: the navigator
  {id: 'b-arrive', gear: 'glide', cue: 'Start in the early', year: 1972.6, hero: b, phase: 'problem', heroT: [0, 0.5], caption: 'Early 1960s · General Electric'},
  {id: 'b-build', gear: 'lock', cue: 'Charles Bachman builds', year: 1972.7, hero: b, phase: 'idea', heroT: [0.5, 1], caption: 'Records linked like rooms joined by doors'},
  {id: 'b-walk', gear: 'lock', cue: 'To answer a question', year: 1972.8, hero: b, phase: 'idea', heroT: [1, 2], caption: 'A programmer walks the route'},
  {id: 'b-name', gear: 'lock', cue: 'Bachman has a name', year: 1972.85, hero: b, phase: 'idea', heroT: [2, 2], caption: 'The programmer as navigator'},
  {id: 'b-award', gear: 'lock', cue: 'It works', year: 1972.9, hero: b, phase: 'idea', heroT: [2, 2], caption: '1973 · Turing Award'},
  {id: 'b-break', gear: 'lock', cue: 'But every question', year: 1973, hero: b, phase: 'consequence', heroT: [2, 3], caption: 'Rearrange the rooms, and the old routes lead nowhere'},

  // stop 2: the table
  {id: 'c-arrive', gear: 'glide', cue: 'Three years before', year: 1980.5, hero: c, phase: 'problem', heroT: [0, 0.9], caption: '1970 · IBM Research, San Jose'},
  {id: 'c-stop', gear: 'lock', cue: 'Stop navigating', year: 1980.6, hero: c, phase: 'idea', heroT: [0.9, 1.05], caption: 'Stop navigating.'},
  {id: 'c-tables', gear: 'lock', cue: 'Put the facts', year: 1980.65, hero: c, phase: 'idea', heroT: [1.05, 1.9], caption: 'Put the facts in plain tables'},
  {id: 'c-link', gear: 'lock', cue: 'Let a shared value', year: 1980.7, hero: c, phase: 'idea', heroT: [1.9, 2.05], caption: 'A shared value is the only link'},
  {id: 'c-ask', gear: 'lock', cue: 'Then say what you want', year: 1980.75, hero: c, phase: 'idea', heroT: [2.05, 3], caption: 'Say what you want. Leave the route to the machine.'},
  {id: 'debate', gear: 'lock', cue: 'In May of 1974', year: 1980.8, hero: c, heroT: [3, 3], caption: 'May 1974 · Ann Arbor, Michigan', markerStyle: 'chips',
    markers: [{cue: 'Codd and his colleague', label: 'Codd & Date · tables'}, {cue: 'Bachman leads', label: 'Bachman · the map'}]},
  {id: 'objection', gear: 'lock', cue: 'The case against Codd', year: 1980.85, hero: c, heroT: [3, 3], caption: 'Can a machine choose a route as well as an expert?'},
  {id: 'test', gear: 'lock', cue: 'So the claim is put', year: 1980.9, hero: c, phase: 'consequence', heroT: [2.05, 3], caption: 'The claim is put to the test', markerStyle: 'chips',
    markers: [{cue: 'System R', label: 'System R · IBM'}, {cue: 'SQL', label: 'SQL · Chamberlin & Boyce'}, {cue: 'Patricia Selinger', label: 'The optimizer · Selinger'}, {cue: 'Ingres', label: 'Ingres · Stonebraker & Wong, Berkeley'}]},
  {id: 'verdict', gear: 'lock', cue: 'Both work', year: 1980.95, hero: c, phase: 'consequence', heroT: [3, 3], caption: 'Both work.'},
  {id: 'c-award', gear: 'lock', cue: 'In 1981', year: 1981, hero: c, phase: 'consequence', heroT: [3, 3], caption: '1981 · Turing Award'},

  // stop 3: the promise
  {id: 'g-travel', gear: 'glide', cue: 'One problem is left', year: 1997.6, hero: g, phase: 'problem', heroT: [0, 0], caption: 'One problem is left'},
  {id: 'g-fail', gear: 'lock', cue: 'First, you send', year: 1997.7, hero: g, phase: 'problem', heroT: [0, 1], caption: 'The power cuts out halfway'},
  {id: 'g-double', gear: 'lock', cue: 'Second, two people', year: 1997.8, hero: g, phase: 'problem', heroT: [1, 2], caption: 'Two cards. The same five hundred dollars.'},
  {id: 'g-answer', gear: 'lock', cue: 'Jim Gray, working', year: 1997.9, hero: g, phase: 'idea', heroT: [2, 3], caption: 'The transaction: all of it, or none of it'},
  {id: 'g-promise', gear: 'lock', cue: 'That promise', year: 1998, hero: g, phase: 'consequence', heroT: [3, 3], caption: '1998 · Turing Award'},

  // coda and close
  {id: 'coda', gear: 'glide', cue: 'Back at Berkeley', year: 2013.95, spotlight: 'Michael Stonebraker', caption: 'Ingres, then Postgres: released as open software'},
  {id: 'close', gear: 'reset', cue: 'So, where does', year: 2015.3, markerStyle: 'title',
    markers: [{cue: 'So, where', label: 'Where does the data live?'}, {cue: 'You are not', label: 'You are not supposed to know.'}]},
];
