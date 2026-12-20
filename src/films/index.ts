// Every film made with the story engine, in order. A new film is a folder here (its scenes, its cue
// times, its thumbnails) and one line below; src/Root.tsx and the scripts in bench/ pick it up by its id.
import type {Film} from '../story/film';
import {DATA} from './data/film';
import {FASTER} from './faster/film';
import {METHOD} from './method/film';
import {SPARK} from './spark/film';
import {SPARK01} from './spark01/film';
import {SPARK02} from './spark02/film';
import {SPARK03} from './spark03/film';
import {SPARK04} from './spark04/film';
import {SPARK05} from './spark05/film';

export const FILMS: Film[] = [
  DATA,      // episode 1: Where does the data live?
  FASTER,    // episode 2: How do you make a computer faster?
  METHOD,    // episode 3: The Better Method
  SPARK,     // Spark series, episode 0: Where does the time go?
  SPARK01,   // Spark series, episode 1: Why is my Spark notebook fast until the last cell?
  SPARK02,   // Spark series, episode 2: What actually happens when Spark executes your code?
  SPARK03,   // Spark series, episode 3: Why do partitions make or break Spark performance? (all nine scenes built)
  SPARK04,   // Spark series, episode 4: Why does Spark shuffle data, and why is it so expensive? (all nine scenes built)
  SPARK05,   // Spark series, episode 5: Why is joining a small table to a huge table still slow? (the style test, Late, built first)
];
