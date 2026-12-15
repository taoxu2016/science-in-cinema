import React, {useMemo} from 'react';
import {AbsoluteFill, useVideoConfig} from 'remotion';
import type {Film} from './film';
import type {Word} from './kit';
import {Picture} from './Story';

export type ThumbProps = {pick: string; picks: string[]; words: Word[]; duration: number; type: boolean};

/** A thumbnail: one picture of a film's model, and (with `type`) a short headline in the film's sans. */
export const Thumb: React.FC<ThumbProps & {film: Film}> = ({film, pick, words, duration, type}) => {
  const {height} = useVideoConfig(), k = height / 1080;
  const T = useMemo(() => (words.length ? film.times(words, duration) : null), [film, words, duration]);
  if (!T || !film.thumbs) return <AbsoluteFill style={{backgroundColor: '#04060a'}} />;
  const {state, pose} = film.thumbs.at(pick, T), head = film.thumbs.heads[pick] ?? Object.values(film.thumbs.heads)[0];
  return (
    <AbsoluteFill>
      <Picture state={state} pose={pose} />
      {type ? (
        <AbsoluteFill style={{background: head.scrim}}>
          <div style={{position: 'absolute', left: head.left * k, top: head.top * k}}>
            {head.lines.map((l) => (
              <div key={l.text} style={{font: `900 ${l.size * k}px/0.98 "DM Sans", sans-serif`, letterSpacing: -2 * k, color: l.color ?? '#ffffff', marginTop: (l.gap ?? 0) * k, whiteSpace: 'nowrap', textShadow: `0 ${4 * k}px ${26 * k}px rgba(0,0,0,0.85), 0 0 ${3 * k}px rgba(0,0,0,0.9)`}}>{l.text}</div>
            ))}
          </div>
        </AbsoluteFill>
      ) : null}
    </AbsoluteFill>
  );
};
