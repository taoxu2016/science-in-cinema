// Every film made with the story engine, in order. A new film is a folder here (its scenes, its cue
// times, its thumbnails) and one line below; src/Root.tsx and the scripts in bench/ pick it up by its id.
import type {Film} from '../story/film';
import {DATA} from './data/film';

export const FILMS: Film[] = [
  DATA,      // episode 1: Where does the data live?
];
