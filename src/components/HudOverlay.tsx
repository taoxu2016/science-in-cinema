import React from 'react';
import {AbsoluteFill, interpolate, useCurrentFrame} from 'remotion';
import type {Pose} from '../timeline/cameraTrack';

const PHASES = ['problem', 'idea', 'consequence'] as const;

// 2D precision layer: real DOM typography and SVG over the canvas. Cinema mode shows only this;
// review chrome (scrubbers, frame counters) belongs to Studio, never to the composition.
export const HudOverlay: React.FC<{pose: Pose; accent: string; eraLabel: string; vignette?: boolean; title?: string}> = ({pose, accent, eraLabel, vignette, title = 'THE INVISIBLE ARCHITECTS'}) => {
  const frame = useCurrentFrame();
  const b = pose.beat;
  const inT = interpolate(frame, [b.startFrame, b.startFrame + 12], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const outT = interpolate(frame, [b.endFrame - 8, b.endFrame], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const show = b.caption ? Math.min(inT, outT) : 0;
  const year = Math.max(1966, Math.round(pose.year));
  const onRail = pose.year >= 1965.6;
  const appear = (f: number) => interpolate(frame, [f, f + 9], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}) * outT;
  return (
    <AbsoluteFill style={{fontFamily: '"DM Sans", sans-serif', color: '#e9edf5', pointerEvents: 'none'}}>
      {vignette ? <AbsoluteFill style={{background: 'radial-gradient(ellipse at center, rgba(0,0,0,0) 52%, rgba(0,0,0,0.62) 100%)'}} /> : null}
      <div style={{position: 'absolute', left: 84, top: 64, letterSpacing: 6, fontSize: 20, opacity: 0.72}}>
        SCIENCE IN CINEMA <span style={{color: accent, margin: '0 14px'}}>/</span> {title}
      </div>
      <div style={{position: 'absolute', right: 84, top: 50, textAlign: 'right', opacity: onRail ? 1 : 0}}>
        <div style={{fontSize: 64, fontWeight: 300, fontVariantNumeric: 'tabular-nums', lineHeight: 1}}>{year}</div>
        <div style={{fontSize: 18, letterSpacing: 5, color: accent, marginTop: 8}}>{eraLabel.toUpperCase()}</div>
      </div>
      <svg width="1920" height="1080" style={{position: 'absolute', inset: 0}}>
        <line x1="84" y1="1010" x2="1836" y2="1010" stroke="#ffffff" strokeOpacity="0.16" />
        {Array.from({length: 61}, (_, i) => (
          <line key={i} x1={84 + i * 29.2} y1={i % 10 === 4 ? 1000 : 1005} x2={84 + i * 29.2} y2="1010" stroke="#fff" strokeOpacity="0.3" />
        ))}
        <circle cx={84 + (pose.year - 1966) * 29.2} cy="1010" r="6" fill={accent} />
      </svg>
      {b.caption ? (
        <div style={{position: 'absolute', left: 84, bottom: 120, opacity: show, transform: `translateY(${(1 - show) * 14}px)`}}>
          <div style={{display: b.phase ? 'flex' : 'none', gap: 10, marginBottom: 16}}>
            {PHASES.map((p) => (
              <div key={p} style={{fontSize: 16, letterSpacing: 4, padding: '6px 14px', border: `1px solid ${p === b.phase ? accent : 'rgba(255,255,255,0.22)'}`, color: p === b.phase ? '#05070c' : 'rgba(255,255,255,0.5)', background: p === b.phase ? accent : 'transparent'}}>
                {p.toUpperCase()}
              </div>
            ))}
          </div>
          <div style={{fontFamily: '"Crimson Text", serif', fontSize: 46, maxWidth: 900, lineHeight: 1.15}}>{b.caption}</div>
        </div>
      ) : null}
      {b.markerFrames && b.markerStyle !== 'title' ? (
        <div style={{position: 'absolute', left: 84, right: 84, bottom: b.caption ? 250 : 120, display: 'flex', gap: 14, flexWrap: 'wrap'}}>
          {b.markerFrames.map((m) => (
            <div key={m.label} style={{opacity: appear(m.frame), transform: `translateY(${(1 - appear(m.frame)) * 10}px)`, fontSize: 24, letterSpacing: 1, padding: '10px 18px', border: `1px solid ${accent}`, background: 'rgba(3,4,8,0.55)'}}>
              {m.label}
            </div>
          ))}
        </div>
      ) : null}
      {b.markerFrames && b.markerStyle === 'title' ? (
        <AbsoluteFill style={{justifyContent: 'center', alignItems: 'center', textAlign: 'center'}}>
          {b.markerFrames.map((m) => (
            <div key={m.label} style={{opacity: interpolate(frame, [m.frame, m.frame + 18], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}), fontFamily: '"Crimson Text", serif', fontSize: 62, lineHeight: 1.3, textShadow: '0 2px 24px #000, 0 0 6px #000'}}>
              {m.label}
            </div>
          ))}
        </AbsoluteFill>
      ) : null}
    </AbsoluteFill>
  );
};
