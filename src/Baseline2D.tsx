import React from 'react';
import {AbsoluteFill, interpolate, useCurrentFrame} from 'remotion';
import {ERAS, LAUREATES} from './data/laureates';

// Control case: the same dataset as a flat DOM/SVG scroll. This is the "slideshow" cost floor.
export const Baseline2D: React.FC = () => {
  const frame = useCurrentFrame();
  const x = interpolate(frame, [0, 300], [200, -6000]);
  return (
    <AbsoluteFill style={{backgroundColor: '#030408', color: '#eee', fontFamily: '"DM Sans", sans-serif'}}>
      <div style={{position: 'absolute', top: 540, left: 0, width: 1920, height: 2, background: '#7fe3ff'}} />
      {LAUREATES.map((l, i) => (
        <div key={i} style={{position: 'absolute', left: x + i * 170, top: i % 2 ? 580 : 380, width: 160}}>
          <div style={{color: ERAS[l.era].accent, fontSize: 22}}>{l.year}</div>
          <div style={{fontFamily: '"Crimson Text", serif', fontSize: 28, lineHeight: 1.1}}>{l.name}</div>
          <div style={{fontSize: 14, opacity: 0.6}}>{l.idea}</div>
        </div>
      ))}
    </AbsoluteFill>
  );
};
