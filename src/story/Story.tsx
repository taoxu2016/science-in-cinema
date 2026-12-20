import {Bloom, EffectComposer, Vignette} from '@react-three/postprocessing';
import {useThree} from '@react-three/fiber';
import {ThreeCanvas} from '@remotion/three';
import React, {useLayoutEffect, useMemo} from 'react';
import {AbsoluteFill, continueRender, delayRender, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import * as THREE from 'three';
import type {CamPose, Word} from './kit';
import type {ModelState, NotebookCell, TextView} from './model';

// DM Mono, for code in a notebook (the Spark tutorials). It ships in public/fonts (SIL Open Font License, see OFL.txt
// there), so a render never depends on what fonts a machine has. Every frame waits until it has loaded.
if (typeof document !== 'undefined' && typeof FontFace !== 'undefined') {
  const wait = delayRender('DM Mono');
  Promise.all([400, 500].map((w) => new FontFace('DM Mono', `url(${staticFile(`fonts/dm-mono-latin-${w}-normal.woff2`)}) format('woff2')`, {weight: String(w)}).load().then((f) => document.fonts.add(f))))
    .then(() => continueRender(wait), () => continueRender(wait));
}
import {ModelScene} from './ModelScene';
import {SparkUi} from './SparkUi';
import {filmAt, type Film} from './film';

const Cam: React.FC<{pose: CamPose}> = ({pose}) => {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  useLayoutEffect(() => {
    camera.position.set(...pose.position); camera.fov = pose.fov; camera.lookAt(...pose.lookAt);
    camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  }, [camera, pose]);
  return null;
};

const SANS = '"DM Sans", sans-serif', SERIF = '"Crimson Text", serif', TYPED = '"Courier 10 Pitch", "Courier New", Courier, monospace';
const MONO = '"DM Mono", "DejaVu Sans Mono", monospace';
const TAG: React.CSSProperties = {font: `500 26px ${SANS}`, letterSpacing: 6, textTransform: 'uppercase', color: '#ffe9cc'};

// ---- A notebook: cells of real code, stacked, each with the time it took. Pinned to the screen (your side of it).
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const rgba = (hex: string, a: number) => `rgba(${rgb(hex).join(',')},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
const mixRgb = (a: string, b: string, t: number) => { const x = rgb(a), y = rgb(b), u = Math.max(0, Math.min(1, t)); return x.map((v, i) => Math.round(v + (y[i] - v) * u)); };
const blend = (a: string, b: string, t: number) => `rgb(${mixRgb(a, b, t).join(',')})`;
const mixA = (a: string, b: string, t: number, alpha: number) => `rgba(${mixRgb(a, b, t).join(',')},${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
const NB = {w: 700, code: '#e2f1f8', out: '#9fc3d2', edge: '#9db4c2', plan: '#a78bff', work: '#7fe3ff'};
/** The code of a cell with some of its words lit: every place each mark's text occurs as a whole word. */
function marked(code: string, marks: NotebookCell['marks'], base = NB.code): React.ReactNode[] {
  const lit = (marks ?? []).filter((m) => m.on > 0.004);
  if (!lit.length) return [code];
  const re = new RegExp(`\\b(${lit.map((m) => m.text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})\\b`, 'g');
  const out: React.ReactNode[] = [];
  let last = 0, m: RegExpExecArray | null;
  while ((m = re.exec(code))) {
    const mark = lit.find((x) => x.text === m![0])!;
    out.push(code.slice(last, m.index), <span key={m.index} style={{color: blend(base, mark.tint, mark.on), textShadow: `0 0 ${14 * mark.on}px ${rgba(mark.tint, 0.55 * mark.on)}`}}>{m[0]}</span>);
    last = m.index + m[0].length;
  }
  out.push(code.slice(last));
  return out;
}
// What a cell printed: DM Mono at 19 px (0.6 em a character: 11.4 px), under its code, in the 650 px the code has, so a line
// longer than 57 characters wraps at a space, as a notebook wraps output (white-space: pre-wrap). PRINT.top is its space above.
const PRINT = {size: 19, line: 1.42, chars: 57, top: 9};
/** How many rows a printed line takes, wrapped at spaces as the browser wraps it. */
function wrappedRows(line: string): number {
  let rows = 1, at = 0;
  for (const word of line.split(' ')) {
    const need = (at ? at + 1 : 0) + word.length;
    if (at && need > PRINT.chars) { rows++; at = word.length; } else at = need;
  }
  return rows;
}
const NotebookBox: React.FC<{c: NotebookCell}> = ({c}) => {
  const show = Math.max(0, Math.min(1, c.show)), run = c.run ?? 0, done = c.done ?? 0, focus = c.focus ?? 0;
  const hue = c.kind === 'work' ? NB.work : NB.plan;
  const typed = c.code.slice(0, Math.round(c.code.length * Math.max(0, Math.min(1, c.type ?? 1))));
  const box: React.CSSProperties = {font: `400 24px/1.46 ${MONO}`, whiteSpace: 'pre', padding: '13px 22px 13px 28px'};
  const edge = run > 0.004 ? rgba(hue, 0.35 + 0.65 * run) : done > 0.004 ? rgba(hue, 0.18 + 0.32 * done) : rgba(NB.edge, 0.16);
  const printed = c.printed, printedH = printed ? printed.lines.reduce((n, l) => n + wrappedRows(l), 0) * PRINT.size * PRINT.line + PRINT.top : 0;
  const cell = (
    <div style={{opacity: show, transform: `translateY(${(1 - show) * 10}px)`, marginBottom: 6}}>
      <div style={{position: 'relative', color: NB.code, borderRadius: 8, background: 'rgba(7,13,18,0.9)',
        border: `1px solid ${mixA(NB.edge, '#d6f3ff', focus, 0.26 + 0.6 * focus)}`,
        boxShadow: focus > 0.004 ? `0 0 ${22 * focus}px ${rgba('#bfeaff', 0.16 * focus)}` : 'none'}}>
        <div style={{position: 'absolute', left: 0, top: 0, bottom: 0, width: 6, borderRadius: '8px 0 0 8px', background: edge,
          boxShadow: run > 0.004 ? `0 0 ${16 * run}px ${rgba(hue, 0.9 * run)}` : 'none'}} />
        <div style={{...box, visibility: 'hidden'}}>{c.code}</div>
        <div style={{...box, position: 'absolute', left: 0, top: 0}}>
          {marked(typed, c.marks)}
          {(c.cursor ?? 0) > 0.004 ? <span style={{display: 'inline-block', width: 13, height: 25, marginLeft: 2, verticalAlign: -5, background: rgba(NB.work, c.cursor ?? 0)}} /> : null}
        </div>
      </div>
      {printed ? (() => {
        // it opens as it prints, pushing the cells below down; once in, it is drawn unclipped
        const s = Math.max(0, Math.min(1, printed.show));
        const block = <div style={{font: `400 ${PRINT.size}px/${PRINT.line} ${MONO}`, color: NB.out, whiteSpace: 'pre-wrap', padding: `${PRINT.top}px 22px 0 28px`, opacity: s}}>
          {printed.lines.map((line, i) => <div key={i}>{marked(line, printed.marks, NB.out)}</div>)}
        </div>;
        return s >= 0.999 ? block : <div style={{height: s * printedH, overflow: 'hidden'}}>{block}</div>;
      })() : null}
      <div style={{position: 'relative'}}>
        <div style={{height: 36, padding: '6px 0 0 28px', font: `500 22px ${SANS}`, letterSpacing: 0.5, fontVariantNumeric: 'tabular-nums',
          color: blend(NB.out, '#f0fcff', c.outLit ?? 0), opacity: done, textShadow: (c.outLit ?? 0) > 0.01 ? `0 0 ${12 * (c.outLit ?? 0)}px ${rgba(NB.work, 0.5 * (c.outLit ?? 0))}` : undefined}}>{c.out ?? ''}</div>
        {c.note && c.note.on > 0.004 ? (
          <div style={{position: 'absolute', right: 4, top: 7, font: `500 22px ${SANS}`, letterSpacing: 4, textTransform: 'uppercase', color: c.note.tint, opacity: c.note.on}}>{c.note.text}</div>
        ) : null}
      </div>
    </div>
  );
  // a cell being inserted: its full height is its code's lines (24 px at 1.46), its padding and border (28), what it printed
  // (as far as it is in), its output row (36) and its margin (6); it opens to that height
  if (c.grow === undefined || c.grow >= 0.999) return cell;
  const printedNow = printed ? Math.max(0, Math.min(1, printed.show)) * printedH : 0;
  return <div style={{height: Math.max(0, c.grow) * (c.code.split('\n').length * 35.04 + 70 + printedNow), overflow: 'hidden'}}>{cell}</div>;
};
function dress(x: TextView): React.ReactNode {
  switch (x.style) {
    case 'tag': return <div style={{...TAG, ...(x.tint ? {color: x.tint} : {})}}>{x.text}</div>;
    case 'title': return <div style={{...TAG, fontSize: 24, color: '#d6f3ff'}}>{x.text}</div>;
    case 'serif': return <div style={{font: `italic 60px ${SERIF}`, color: '#fff4e2'}}>{x.text}</div>;
    case 'quote': return <div style={{font: `italic 104px ${SERIF}`, color: '#f2fbff'}}>{x.text}</div>;
    case 'name': return <div style={{textAlign: 'center'}}><div style={{font: `46px ${SERIF}`, color: '#fff4e2'}}>{x.text}</div><div style={{...TAG, fontSize: 21, color: x.tint, marginTop: 8}}>{x.sub}</div></div>;
    case 'credit': return <div style={{...TAG, fontSize: 21, letterSpacing: 5, color: '#cfeaf5'}}>{x.text}</div>;
    case 'cast': return <div style={{textAlign: 'center'}}><div style={{font: `36px ${SERIF}`, color: '#fff4e2'}}>{x.text}</div>{x.sub ? <div style={{...TAG, fontSize: 16, letterSpacing: 4, color: x.tint, marginTop: 6}}>{x.sub}</div> : null}</div>;
    case 'side': return <div><div style={{font: `44px ${SERIF}`, color: '#fff4e2'}}>{x.text}</div>{x.sub ? <div style={{...TAG, fontSize: 20, color: x.tint, marginTop: 6}}>{x.sub}</div> : null}</div>;
    case 'tally': return <div style={{textAlign: 'center'}}><div style={{font: `500 66px/1 ${SANS}`, letterSpacing: 1, color: x.tint, fontVariantNumeric: 'tabular-nums'}}>{x.text}</div>{x.sub ? <div style={{...TAG, fontSize: 20, letterSpacing: 6, color: x.tint, marginTop: 8}}>{x.sub}</div> : null}</div>;
    case 'count': return <div style={{font: `500 34px ${SANS}`, letterSpacing: 2, color: x.tint, fontVariantNumeric: 'tabular-nums'}}>{x.text}</div>;
    case 'line': return <div style={{font: `500 30px ${SANS}`, letterSpacing: 0.3, color: x.tint ?? '#d7e3ea'}}>{x.text}</div>;
    case 'cost': return <div style={{font: `600 40px ${SANS}`, color: x.tint, fontVariantNumeric: 'tabular-nums'}}><span style={{...TAG, fontSize: 17, letterSpacing: 4, marginRight: 12, color: '#9fc3d2'}}>cost</span>{x.text}</div>;
    case 'badge': return <div style={{font: `700 28px ${SANS}`, letterSpacing: 6, color: '#06141b', background: '#9fe9ff', padding: '4px 14px 4px 20px', borderRadius: 4, textShadow: 'none'}}>{x.text}</div>;
    case 'code': {
      const box: React.CSSProperties = {font: `30px/1.45 ${TYPED}`, whiteSpace: 'pre', padding: '18px 34px'};
      const lines = (text: string) => text.split('\n').map((line, i) => {
        const word = /^[A-Z]+/.exec(line)?.[0] ?? '';
        return <div key={i}><span style={{color: '#8fe3ff'}}>{word}</span>{line.slice(word.length)}{i === text.split('\n').length - 1 ? <span style={{display: 'inline-block', width: 17, height: 30, marginLeft: 4, verticalAlign: -6, background: x.cursor ? '#9fe9ff' : 'transparent'}} /> : null}</div>;
      });
      return (
        <div style={{position: 'relative', color: '#eaf9ff', border: '1px solid rgba(127,227,255,0.55)', borderRadius: 6, background: 'rgba(6,14,20,0.82)'}}>
          {x.sub ? <div style={{...TAG, fontSize: 17, letterSpacing: 5, color: '#9fc3d2', position: 'absolute', left: 4, top: -32}}>{x.sub}</div> : null}
          <div style={{...box, visibility: 'hidden'}}>{lines(x.full ?? x.text)}</div>
          <div style={{...box, position: 'absolute', left: 0, top: 0}}>{lines(x.text)}</div>
        </div>
      );
    }
    case 'notebook': return (
      <div style={{width: NB.w}}>
        {x.text ? <div style={{...TAG, fontSize: 21, letterSpacing: 6, color: x.tint ?? '#d7e3ea', margin: '0 0 16px 2px'}}>{x.text}</div> : null}
        {(x.cells ?? []).map((c, i) => <NotebookBox key={i} c={c} />)}
      </div>
    );
    case 'sparkui': return x.ui ? <SparkUi ui={x.ui} /> : null;
    // a setting, as Spark lists it: its name in the colour of what it governs, and its value (`text` the name, `sub` the value)
    case 'pill': return (
      <div style={{display: 'inline-flex', alignItems: 'center', gap: 18, font: `400 25px ${MONO}`, color: '#f4fcff', border: `2px solid ${x.tint ?? '#d7e3ea'}`,
        borderRadius: 999, padding: '6px 22px', background: 'rgba(8,14,19,0.86)', boxShadow: `0 0 18px ${x.tint ?? '#d7e3ea'}55`}}>
        <span style={{color: x.tint}}>{x.text}</span><span style={{fontWeight: 500}}>{x.sub}</span>
      </div>
    );
    case 'cell': return <div style={{font: `700 100px ${SANS}`, color: x.tint ?? '#08161d', fontVariantNumeric: 'tabular-nums', letterSpacing: 2, textShadow: 'none'}}>{x.text}</div>;
    case 'query': {
      const box: React.CSSProperties = {font: `38px ${TYPED}`, padding: '18px 34px', whiteSpace: 'pre'};
      const cursor = <span style={{display: 'inline-block', width: 20, height: 36, marginLeft: 5, verticalAlign: -6, background: x.cursor ? '#9fe9ff' : 'transparent'}} />;
      return (
        <div style={{position: 'relative', color: '#eaf9ff', border: '1px solid rgba(127,227,255,0.55)', borderRadius: 6, background: 'rgba(6,14,20,0.78)'}}>
          <div style={{...box, visibility: 'hidden'}}>{x.full ?? x.text}{cursor}</div>
          <div style={{...box, position: 'absolute', left: 0, top: 0}}>{x.text}{cursor}</div>
        </div>
      );
    }
  }
}

// Every word on screen is real text drawn by the browser at final size, pinned to a point of the model.
const Texts: React.FC<{pose: CamPose; items: TextView[]}> = ({pose, items}) => {
  const {width, height} = useVideoConfig();
  const cam = useMemo(() => new THREE.PerspectiveCamera(24, width / height, 0.5, 200), [width, height]);
  cam.position.set(...pose.position); cam.fov = pose.fov; cam.lookAt(...pose.lookAt); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  const k = height / 1080, v = new THREE.Vector3(), perUnit = height / 2 / Math.tan(THREE.MathUtils.degToRad(pose.fov) / 2);
  return (
    <AbsoluteFill style={{pointerEvents: 'none'}}>
      {items.filter((c) => c.opacity > 0.01).map((c) => {
        if (c.screen) {                 // pinned to the screen: a point of a 1920 x 1080 frame. A notebook hangs from its top left corner.
          const top = c.style === 'notebook' || c.style === 'sparkui';
          return (
            <div key={c.key} style={{position: 'absolute', left: c.screen[0] * k + (c.dx ?? 0) * k, top: c.screen[1] * k + (c.dy ?? 0) * k, transform: `translate(${c.align === 'left' || top ? '0' : c.align === 'right' ? '-100%' : '-50%'}, ${top ? '0' : '-50%'}) scale(${k})`, transformOrigin: top ? '0 0' : c.align === 'left' ? '0 50%' : c.align === 'right' ? '100% 50%' : '50% 50%', opacity: c.opacity, whiteSpace: 'nowrap', textShadow: '0 0 14px #04060a, 0 0 4px #04060a'}}>
              {dress(c)}
            </div>
          );
        }
        v.set(...c.at).applyMatrix4(cam.matrixWorldInverse);
        const depth = -v.z;
        v.applyMatrix4(cam.projectionMatrix);
        const x = ((v.x + 1) / 2) * width, y = ((1 - v.y) / 2) * height, dx = (c.dx ?? 0) * k, dy = (c.dy ?? 0) * k;
        // text with a world size is set at 100 px and scaled to its size on the model
        const scale = c.world ? (c.world * perUnit) / depth / 100 : k;
        return (
          <React.Fragment key={c.key}>
            {c.leader ? <div style={{position: 'absolute', left: x, top: y, width: Math.max(0, Math.hypot(dx, dy) - (c.style === 'quote' ? 250 : 10) * k), height: 1, background: 'rgba(255,236,208,0.55)', transformOrigin: '0 0', transform: `rotate(${Math.atan2(dy, dx)}rad)`, opacity: c.opacity}} /> : null}
            <div style={{position: 'absolute', left: x + dx, top: y + dy, transform: `translate(${c.align === 'left' ? '0' : c.align === 'right' ? '-100%' : '-50%'}, -50%) scale(${scale})`, transformOrigin: c.align === 'left' ? '0 50%' : c.align === 'right' ? '100% 50%' : '50% 50%', opacity: c.opacity, whiteSpace: 'nowrap', textShadow: '0 0 14px #04060a, 0 0 4px #04060a'}}>
              {dress(c)}
            </div>
          </React.Fragment>
        );
      })}
    </AbsoluteFill>
  );
};

/** One picture of the model: the 3D scene, the words pinned to it, and the dark of a power cut. */
export const Picture: React.FC<{state: ModelState; pose: CamPose}> = ({state, pose}) => {
  const {width, height} = useVideoConfig();
  return (
    <AbsoluteFill style={{backgroundColor: '#04060a'}}>
      <ThreeCanvas width={width} height={height} dpr={[0.25, 4]} flat gl={{antialias: false, powerPreference: 'high-performance'}} camera={{fov: 24, near: 0.5, far: 200, position: [0, 10, 20]}}>
        <Cam pose={pose} />
        <ModelScene state={state} az={pose.az} />
        <EffectComposer multisampling={4} enableNormalPass={false}>
          <Bloom mipmapBlur luminanceThreshold={0.9} luminanceSmoothing={0.2} intensity={0.55} radius={0.6} />
          <Vignette offset={0.25} darkness={0.7} />
        </EffectComposer>
      </ThreeCanvas>
      <Texts pose={pose} items={state.texts} />
      {state.dark ? <AbsoluteFill style={{backgroundColor: '#010203', opacity: state.dark}} /> : null}
    </AbsoluteFill>
  );
};

export type StoryProps = {scene: string; media: string; words: Word[]; duration: number; from: number; to: number};

/** One scene of a film, between `from` and `to` seconds of its narration. */
export const Story: React.FC<StoryProps & {film: Film}> = ({film, scene, words, duration, from}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const T = useMemo(() => (words.length ? film.times(words, duration) : null), [film, words, duration]);
  if (!T) return <AbsoluteFill style={{backgroundColor: '#04060a'}} />;
  const {state, pose} = filmAt(film, scene, from + frame / fps, T);
  return <Picture state={state} pose={pose} />;
};
