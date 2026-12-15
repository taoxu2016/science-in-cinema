import React, {useMemo} from 'react';
import {AbsoluteFill, useVideoConfig} from 'remotion';
import type {Word} from './kit';
import {storyTimes} from './story';
import {Picture} from './Story';
import {thumbAt} from './thumb';

export type ThumbProps = {pick: string; words: Word[]; duration: number; type: boolean};
type Line = {text: string; size: number; color?: string; gap?: number};
const HEAD: Record<string, {lines: Line[]; left: number; top: number; scrim: string}> = {
  tap: {left: 86, top: 96, scrim: 'linear-gradient(100deg, rgba(2,4,8,0.9) 0%, rgba(2,4,8,0.72) 34%, rgba(2,4,8,0) 62%)',
    lines: [{text: '4 TURING', size: 196}, {text: 'AWARDS', size: 196}, {text: 'FOR ONE TAP', size: 118, color: '#ffb45e', gap: 26}]},
  rooms: {left: 86, top: 96, scrim: 'linear-gradient(100deg, rgba(2,4,8,0.9) 0%, rgba(2,4,8,0.72) 34%, rgba(2,4,8,0) 62%)',
    lines: [{text: 'HOW DID IT', size: 150}, {text: 'KNOW WHERE', size: 150}, {text: 'TO LOOK?', size: 150, color: '#ffb45e'}]},
};

/** A thumbnail: one picture of the model, and (with `type`) a short headline in the film's sans. */
export const Thumb: React.FC<ThumbProps> = ({pick, words, duration, type}) => {
  const {height} = useVideoConfig(), k = height / 1080;
  const T = useMemo(() => (words.length ? storyTimes(words, duration) : null), [words, duration]);
  if (!T) return <AbsoluteFill style={{backgroundColor: '#04060a'}} />;
  const {state, pose} = thumbAt(pick, T), head = HEAD[pick] ?? HEAD.tap;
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
