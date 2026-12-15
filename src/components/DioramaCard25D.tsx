import React, {useMemo} from 'react';
import {staticFile} from 'remotion';
import * as THREE from 'three';
import {ERAS, type Laureate} from '../data/laureates';
import {yearToZ} from '../timeline/cameraTrack';
import {useTex} from './useTex';
import type {Occluder, WorldLabel} from './WorldLabels';

export type CardLayout = {index: number; side: -1 | 1; z: number; data: Laureate};
// One entry of a portrait manifest (written by scripts/make_cutout.py): public/portraits/ holds
// cleared photographs and is in git; public/real/ holds uncleared ones and is ignored.
export type RealAsset = {slug: string; dir?: string; aspect: number; cleared: boolean; source: string};

// Lay the whole dataset out on the rail automatically. Shared years fan out front/back.
export function layoutCards(data: Laureate[]): CardLayout[] {
  const perYear = new Map<number, number>();
  return data.map((d, index) => {
    const k = perYear.get(d.year) ?? 0;
    perYear.set(d.year, k + 1);
    const side = (index % 2 === 0 ? -1 : 1) as -1 | 1;
    return {index, side, z: yearToZ(d.year) - k * 0.55, data: d};
  });
}

const pad = (i: number) => String(i).padStart(2, '0');

const CARD_Y = 1.32, CARD_X = 2.45, CARD_YAW = 0.38, PART = 2.2;

export function cardOccluder(card: CardLayout, part = 0): Occluder {
  return {at: [card.side * (CARD_X + part * PART) + 0.05, CARD_Y, card.z], w: 1.45, h: 1.6};
}

// The nameplate: real typography in the 2D layer, anchored just below and in front of the portrait.
export function cardLabel(card: CardLayout, part = 0, emphasis = 0, dim = 0, tint?: string): WorldLabel {
  const {side, data} = card, accent = dim ? '#77808f' : tint ?? ERAS[data.era].accent;
  const yaw = -side * CARD_YAW, lx = -side * 0.1 - 0.86, lz = 0.36;
  const at: [number, number, number] = [
    side * (CARD_X + part * PART) + lx * Math.cos(yaw) + lz * Math.sin(yaw),
    CARD_Y - 0.78,
    card.z - lx * Math.sin(yaw) + lz * Math.cos(yaw),
  ];
  return {
    key: `card-${card.index}`, at, unit: 1.72 / 1024, minScale: 0.11, opacity: 1 - dim * 0.55, size: [Math.min(1024, 80 + data.name.length * 42), 175],
    children: (
      <div style={{width: 1024, textShadow: '0 0 14px rgba(3,4,8,0.95), 0 0 4px rgba(3,4,8,0.9)'}}>
        <div style={{width: 120, height: 5, background: accent, marginBottom: 16}} />
        <div style={{font: '500 40px "DM Sans", sans-serif', color: accent, letterSpacing: 1.5, whiteSpace: 'nowrap'}}>{data.year}  ·  {data.idea.toUpperCase()}</div>
        <div style={{font: '600 92px/1.12 "Crimson Text", "Cardo", serif', color: '#f4f1ea', whiteSpace: 'nowrap', opacity: 0.86 + emphasis * 0.14}}>{data.name}</div>
      </div>
    ),
  };
}

// Two Z-planes in 3D (archival plate -> rim-lit cutout) give the parallax; the third layer,
// the nameplate, is drawn by cardLabel() in the 2D layer so its type stays sharp.
export const DioramaCard25D: React.FC<{card: CardLayout; glow: 'none' | 'sprite'; emphasis?: number; part?: number; real?: RealAsset; dim?: number; tint?: string}> = ({card, glow, emphasis = 0, part = 0, real, dim = 0, tint}) => {
  const {data, side, index} = card;
  // dim: a card outside this episode's thread stays on the rail as a dark, colourless presence
  const accent = dim ? '#5c6577' : tint ?? ERAS[data.era].accent;
  const plate = useTex(staticFile(real ? `${real.dir ?? 'real'}/${real.slug}_plate.jpg` : `plates/p${pad(index)}.jpg`));
  const cut = useTex(staticFile(real ? `${real.dir ?? 'real'}/${real.slug}_cutout.png` : `cutouts/c${pad(index)}.png`));
  const rim = useTex(staticFile(real ? `${real.dir ?? 'real'}/${real.slug}_rim.png` : `rims/r${pad(index)}.png`));
  const cw = 1.5 * (real?.aspect ?? 0.8);          // cutout plane follows the photograph's proportions
  const glowTex = useTex(staticFile('glow.png'));
  const rimColor = useMemo(() => new THREE.Color(accent).multiplyScalar((1.6 + emphasis * 1.4) * (1 - dim * 0.72)), [accent, emphasis, dim]);
  return (
    <group position={[side * (CARD_X + part * PART), CARD_Y, card.z]} rotation={[0, -side * CARD_YAW, 0]}>
      {plate ? (
        <mesh position={[0, 0.05, -0.32]}>
          <planeGeometry args={[2.1, 1.575]} />
          <meshBasicMaterial map={plate} color={new THREE.Color(accent).lerp(new THREE.Color('#ffffff'), 0.55)} transparent opacity={0.9 - dim * 0.6} />
        </mesh>
      ) : null}
      {glow === 'sprite' && glowTex ? (
        <mesh position={[0.05, 0.05, -0.12]}>
          <planeGeometry args={[2.6, 2.6]} />
          <meshBasicMaterial map={glowTex} color={accent} transparent opacity={0.22} blending={THREE.AdditiveBlending} depthWrite={false} />
        </mesh>
      ) : null}
      {rim ? (
        <mesh position={[0.05, 0, -0.03]}>
          <planeGeometry args={[cw * 1.083, 1.625]} />
          <meshBasicMaterial map={rim} color={rimColor} transparent blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
        </mesh>
      ) : null}
      {cut ? (
        <mesh position={[0.05, 0, 0]}>
          <planeGeometry args={[cw, 1.5]} />
          {/* a real photograph is held under the bloom threshold so highlights do not glow */}
          <meshBasicMaterial map={cut} color={dim ? '#5a5a5a' : real ? '#cfcfcf' : '#ffffff'} transparent alphaTest={0.03} />
        </mesh>
      ) : null}
      <mesh position={[-side * 1.2, -1.0, 0.36]}>
        <boxGeometry args={[0.008, 0.62, 0.008]} />
        <meshBasicMaterial color={accent} transparent opacity={0.5} />
      </mesh>
    </group>
  );
};
