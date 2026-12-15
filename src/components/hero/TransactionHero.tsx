import React from 'react';
import * as THREE from 'three';
import {smooth} from '../../timeline/cameraTrack';
import type {WorldLabel} from '../WorldLabels';

// Gray hero stop: the transaction.
// t 0..1  a transfer leaves one account; the power fails before it arrives; the money is gone
// t 1..2  two cards reach the same balance at once; both see enough; both say yes
// t 2..3  the answer: steps are written down and can be rewound; of two changes, one waits
type V = [number, number, number];
const AX = -1.25, BX = 1.25, W = 0.95, H = 1.25;
const TOP: V = [AX, 0.3, 0.2], LAND: V = [BX, 0.3, 0.2];
const arc = (s: number): V => [TOP[0] + (LAND[0] - TOP[0]) * s, TOP[1] + Math.sin(Math.PI * s) * 0.28, TOP[2] + Math.sin(Math.PI * s) * 0.3];
const mix = (a: V, b: V, k: number): V => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const CARD_L: V = [AX - 1.3, 1.75, 0.5], CARD_R: V = [AX + 1.05, 1.9, 0.6], SLOT_L: V = [AX - 0.3, 1.2, 0.15], SLOT_R: V = [AX + 0.3, 1.2, 0.15];

type Tag = {key: string; at: V; text: string; color: string};
type State = {a: number; b: number; red: boolean; power: number; money: V | null; cards: V[]; ticks: number; tags: Tag[]};

// Everything on screen is this one pure function of t.
export function txState(t: number): State {
  const st: State = {a: 1, b: 0, red: false, power: 1, money: null, cards: [], ticks: 0, tags: []};
  const OK = '#9af0ff', BAD = '#ff6a5a', DIM = '#aeb9cc';
  if (t < 1) {
    const u = t;
    st.a = 1 - smooth(0.22, 0.32, u);
    if (u >= 0.28 && u < 0.6) { st.money = arc(((u - 0.28) / 0.32) * 0.5); st.tags.push({key: 'amt', at: [st.money[0], st.money[1] + 0.2, st.money[2]], text: '$500', color: '#ffffff'}); }
    if (u >= 0.6) st.power = u < 0.72 ? (Math.sin(u * 420) > 0 ? 0.5 : 0.18) : 0.6;       // the lights go
    if (u > 0.66) st.tags.push({key: 'gone', at: arc(0.5), text: 'gone', color: BAD});
  } else if (t < 2) {
    const u = t - 1, k = smooth(0.08, 0.42, u), away = smooth(0.74, 0.95, u);
    st.cards = [mix(mix(CARD_L, SLOT_L, k), CARD_L, away), mix(mix(CARD_R, SLOT_R, k), CARD_R, away)];
    st.a = 1 - smooth(0.72, 0.8, u);
    st.red = u > 0.78;
    if (u > 0.45 && u < 0.74) st.tags.push({key: 'okL', at: [SLOT_L[0] - 0.4, 1.5, 0.2], text: 'enough ✓', color: OK}, {key: 'okR', at: [SLOT_R[0] + 0.45, 1.5, 0.2], text: 'enough ✓', color: OK});
    if (u > 0.8) st.tags.push({key: 'twice', at: [AX, 1.3, 0.2], text: 'spent twice', color: BAD});
  } else {
    const u = Math.min(1, t - 2);
    if (u < 0.5) {                                             // written down, so it can be rewound
      const v = u / 0.5, back = smooth(0.5, 0.85, v);
      st.a = 1 - smooth(0.1, 0.2, v) * (1 - back);
      const s = Math.min(0.5, Math.max(0, ((v - 0.15) / 0.25) * 0.5)) * (1 - back);
      if (v > 0.15 && back < 1) st.money = arc(s);
      st.ticks = Math.round(6 * smooth(0.1, 0.4, v) * (1 - back));
      if (v >= 0.4 && v < 0.5) st.power = Math.sin(v * 420) > 0 ? 0.5 : 0.2;
      if (v > 0.15 && v < 0.5) st.tags.push({key: 'log', at: [0, -0.28, 0.25], text: 'every step written down', color: DIM});
      if (v >= 0.5) st.tags.push({key: 'rw', at: [0, -0.28, 0.25], text: back < 1 ? 'rewinding' : 'as if it never began', color: OK});
    } else {                                                   // one of two waits its turn
      const w = (u - 0.5) / 0.5, k = smooth(0, 0.3, w);
      const hold = mix(CARD_R, SLOT_R, 0.55);
      st.cards = [mix(CARD_L, SLOT_L, k), mix(CARD_R, hold, k)];
      st.a = 1 - smooth(0.4, 0.5, w);
      if (w > 0.45) st.tags.push({key: 'first', at: [SLOT_L[0] - 0.4, 1.5, 0.2], text: 'yes ✓', color: OK});
      st.tags.push({key: 'second', at: [hold[0] + 0.45, hold[1] + 0.22, hold[2]], text: w < 0.62 ? 'waits' : 'not enough', color: w < 0.62 ? DIM : BAD});
    }
  }
  return st;
}

export function transactionLabels(t: number, position: V, show: number): WorldLabel[] {
  const st = txState(t);
  const at = (p: V): V => [position[0] + p[0], position[1] + p[1], position[2] + p[2]];
  const base = {unit: 0.3 / 100, minScale: 0.05, align: 'center' as const, opacity: show};
  const text = (size: number, color: string) => ({font: `500 ${size}px "DM Sans", sans-serif`, letterSpacing: 2, whiteSpace: 'nowrap' as const, color, textShadow: '0 0 12px #030408'});
  const money = (x: number) => (st.red && x === st.a ? '−$500' : x > 0.5 ? '$500' : '$0');
  return [
    {...base, key: 'tx-a', at: at([AX, H / 2 + 0.22, 0]), size: [420, 60], children: <div style={text(40, '#aeb9cc')}>YOUR ACCOUNT</div>},
    {...base, key: 'tx-b', at: at([BX, H / 2 + 0.22, 0]), size: [420, 60], children: <div style={text(40, '#aeb9cc')}>ACROSS TOWN</div>},
    {...base, key: 'tx-av', at: at([AX, -H / 2 - 0.2, 0.05]), size: [260, 80], children: <div style={text(58, st.red ? '#ff6a5a' : '#e9f8ff')}>{money(st.a)}</div>},
    {...base, key: 'tx-bv', at: at([BX, -H / 2 - 0.2, 0.05]), size: [260, 80], children: <div style={text(58, '#e9f8ff')}>{money(st.b)}</div>},
    ...st.tags.map((g) => ({...base, key: `tx-${g.key}`, at: at(g.at), size: [520, 60] as [number, number], children: <div style={text(44, g.color)}>{g.text}</div>})),
  ];
}

export const TransactionHero: React.FC<{t: number; position: V; show: number}> = ({t, position, show}) => {
  const st = txState(t), p = st.power * show;
  const c = (hex: string, k = 1) => new THREE.Color(hex).multiplyScalar(k * p);
  const bar = (x: number, level: number, red = false) => (
    <group position={[x, 0, 0]}>
      <mesh><planeGeometry args={[W, H]} /><meshBasicMaterial color={c('#0f2c38')} transparent opacity={0.9 * show} /></mesh>
      <mesh position={[0, -H / 2 + (H * Math.max(0.012, level)) / 2, 0.02]} scale={[1, Math.max(0.012, level), 1]}>
        <planeGeometry args={[W * 0.9, H]} /><meshBasicMaterial color={red ? c('#ff5040', 1.4) : c('#7fe3ff', 1.15)} toneMapped={false} />
      </mesh>
    </group>
  );
  return (
    <group position={position}>
      {bar(AX, st.red ? 0.06 : st.a, st.red)}
      {bar(BX, st.b)}
      {st.money ? <mesh position={st.money}><sphereGeometry args={[0.07, 18, 12]} /><meshBasicMaterial color={c('#ffffff', 3)} toneMapped={false} /></mesh> : null}
      {st.cards.map((pos, i) => (
        <mesh key={i} position={pos} rotation={[0, 0, i ? -0.25 : 0.25]}><boxGeometry args={[0.34, 0.21, 0.015]} /><meshBasicMaterial color={c(i ? '#c58bff' : '#ffb347', 1.3)} toneMapped={false} /></mesh>
      ))}
      {Array.from({length: st.ticks}, (_, i) => (
        <mesh key={i} position={[-0.42 + i * 0.17, -0.06, 0.25]}><boxGeometry args={[0.11, 0.035, 0.01]} /><meshBasicMaterial color={c('#aeb9cc', 1.2)} toneMapped={false} /></mesh>
      ))}
    </group>
  );
};
