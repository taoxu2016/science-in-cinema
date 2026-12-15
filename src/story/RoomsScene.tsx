import React, {useMemo} from 'react';
import {staticFile} from 'remotion';
import * as THREE from 'three';
import {useTex} from '../components/useTex';
import {BOX, DOOR, FLOOR_T, PORTRAIT_AT, WALL_H, WALL_T, type Kind, type RoomsState} from './rooms';

// Draws what rooms.ts decides. Amber is the colour of Bachman's world: walls you have to walk through.
const AMBER = '#ffb45e', RED = '#ff4b3a';
const ROUTE_TINT = ['#ffd9a0', '#ff9a4a', '#ffc46a', '#ff8f5c', '#ffb07a'];
const KIND_TINT: Record<Kind, string> = {customer: '#ffb45e', order: '#8fd6c8', part: '#b9a6ff'};
const hot = (hex: string, k: number) => new THREE.Color(hex).multiplyScalar(k);
const mix = (a: string, b: string, t: number, k: number) => new THREE.Color(a).lerp(new THREE.Color(b), t).multiplyScalar(k);

const ANGLE = [0, -Math.PI / 2, Math.PI, Math.PI / 2];   // turns a wall built on the east side to the east, south, west, north
const SIDE = (BOX - DOOR) / 2;

type RoomProps = RoomsState['rooms'][number];
const Room: React.FC<{room: RoomProps; rim: number}> = ({room, rim}) => {
  const rise = Math.max(room.rise, 0.001), top = WALL_H * room.rise;
  return (
    <group position={[room.x, room.y, room.z]}>
      {/* the record this room holds */}
      <group position={[0, FLOOR_T * room.rise + 0.012, 0]} rotation={[0, room.yaw, 0]}>
        <mesh><boxGeometry args={[0.6, 0.02, 0.8]} /><meshLambertMaterial color="#a9b6bd" emissive="#fff1dc" emissiveIntensity={0.05 + room.lit * 0.5} /></mesh>
        <mesh position={[0, 0.012, -0.31]}><boxGeometry args={[0.6, 0.006, 0.16]} /><meshBasicMaterial color={hot(KIND_TINT[room.kind], 0.5 + room.lit * 1.3)} toneMapped={false} /></mesh>
        {[-0.08, 0.08, 0.24].map((z) => (
          <mesh key={z} position={[-0.06, 0.012, z]}><boxGeometry args={[0.38, 0.004, 0.045]} /><meshBasicMaterial color="#39444b" /></mesh>
        ))}
      </group>
      {/* floor and walls */}
      <group scale={[1, rise, 1]} visible={room.rise > 0.002}>
        <mesh position={[0, FLOOR_T / 2, 0]}><boxGeometry args={[BOX, FLOOR_T, BOX]} /><meshLambertMaterial color="#1b2c37" /></mesh>
        {room.doors.map((door, d) => (
          <group key={d} rotation={[0, ANGLE[d], 0]}>
            {door ? (
              <>
                {[-1, 1].map((s) => (
                  <mesh key={s} position={[BOX / 2 - WALL_T / 2, WALL_H / 2, s * (DOOR / 2 + SIDE / 2)]}><boxGeometry args={[WALL_T, WALL_H, SIDE]} /><meshLambertMaterial color="#2b414f" /></mesh>
                ))}
                <mesh position={[BOX / 2 - WALL_T / 2, (WALL_H * (1 - room.open)) / 2, 0]} scale={[1, Math.max(1 - room.open, 0.001), 1]}><boxGeometry args={[WALL_T, WALL_H, DOOR]} /><meshLambertMaterial color="#2b414f" /></mesh>
              </>
            ) : (
              <mesh position={[BOX / 2 - WALL_T / 2, WALL_H / 2, 0]}><boxGeometry args={[WALL_T, WALL_H, BOX]} /><meshLambertMaterial color="#2b414f" /></mesh>
            )}
          </group>
        ))}
      </group>
      {/* the lit top edge of every wall, and a lit step outside every door */}
      {room.rise > 0.002 ? room.doors.map((door, d) => (
        <group key={d} rotation={[0, ANGLE[d], 0]}>
          {door ? (
            <>
              {[-1, 1].map((s) => (
                <mesh key={s} position={[BOX / 2 - WALL_T / 2, top + 0.006, s * (DOOR / 2 + SIDE / 2)]}><boxGeometry args={[WALL_T + 0.004, 0.012, SIDE]} /><meshBasicMaterial color={hot(AMBER, 1.5 * rim)} toneMapped={false} transparent opacity={room.rise} /></mesh>
              ))}
              {room.open < 0.98 ? <mesh position={[BOX / 2 - WALL_T / 2, top * (1 - room.open) + 0.006, 0]}><boxGeometry args={[WALL_T + 0.004, 0.012, DOOR]} /><meshBasicMaterial color={hot(AMBER, 1.5 * rim)} toneMapped={false} transparent opacity={room.rise * (1 - room.open)} /></mesh> : null}
              {room.open > 0.01 ? <mesh position={[BOX / 2 + 0.07, 0.016, 0]}><boxGeometry args={[0.14, 0.03, DOOR]} /><meshBasicMaterial color={hot(AMBER, (0.2 + room.open * 0.6) * rim)} toneMapped={false} transparent opacity={room.open} /></mesh> : null}
            </>
          ) : (
            <mesh position={[BOX / 2 - WALL_T / 2, top + 0.006, 0]}><boxGeometry args={[WALL_T + 0.004, 0.012, BOX]} /><meshBasicMaterial color={hot(AMBER, 1.5 * rim)} toneMapped={false} transparent opacity={room.rise} /></mesh>
          )}
        </group>
      )) : null}
    </group>
  );
};

/** A flat strip on the floor from a to b, drawn as far as f. */
const Strip: React.FC<{a: [number, number]; b: [number, number]; f: number; y: number; w: number; color: THREE.Color; opacity?: number}> = ({a, b, f, y, w, color, opacity = 1}) => {
  const x = a[0] + (b[0] - a[0]) * f, z = a[1] + (b[1] - a[1]) * f;
  const sx = Math.abs(x - a[0]) + w, sz = Math.abs(z - a[1]) + w;
  return (
    <mesh position={[(a[0] + x) / 2, y, (a[1] + z) / 2]} rotation={[-Math.PI / 2, 0, 0]} scale={[sx, sz, 1]}>
      <planeGeometry args={[1, 1]} /><meshBasicMaterial color={color} toneMapped={false} transparent opacity={opacity} depthWrite={false} />
    </mesh>
  );
};

function poolTexture() {
  const n = 256, data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const r = Math.hypot(x - n / 2 + 0.5, y - n / 2 + 0.5) / (n / 2), a = Math.max(0, 1 - r) ** 2.2;
    data.set([255, 255, 255, Math.round(a * 255)], (y * n + x) * 4);
  }
  const t = new THREE.DataTexture(data, n, n, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}

export const RoomsScene: React.FC<{state: RoomsState; az: number}> = ({state, az}) => {
  const pool = useMemo(poolTexture, []);
  const cut = useTex(staticFile('portraits/bachman_cutout.png')), rim = useTex(staticFile('portraits/bachman_rim.png'));
  const H = 5.4, W = H * (918 / 1400), p = state.portrait;
  return (
    <>
      <ambientLight intensity={1.5} color="#cfe0ff" />
      <directionalLight position={[-7, 12, 6]} intensity={3.1} color="#fff0dc" />
      {/* the table, and the light that falls on it */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]}><planeGeometry args={[200, 200]} /><meshBasicMaterial color="#05070b" /></mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.005, 0]} scale={[30, 24, 1]}><planeGeometry args={[1, 1]} /><meshBasicMaterial map={pool} color="#1c3140" transparent depthWrite={false} /></mesh>

      {state.links.map((l, i) => (l.grow * l.fade > 0.01 ? <Strip key={i} a={l.a} b={l.b} f={l.grow} y={0.006} w={0.035} color={hot(AMBER, 1.1)} opacity={l.fade} /> : null))}
      {state.rooms.map((room) => <Room key={room.id} room={room} rim={state.rim} />)}
      {state.pieces.map((s) => (
        <Strip key={s.key} a={s.a} b={s.b} f={s.f} y={0.105 + s.route * 0.002} w={s.route === 0 ? 0.08 : 0.065}
          color={mix(ROUTE_TINT[s.route], RED, s.dead, s.route === 0 ? 2.2 : 1.9)} opacity={1 - s.dead * 0.45} />
      ))}
      {state.dead.map((d, i) => (d && d.show > 0.01 ? (
        <mesh key={i} position={[d.wall[0], WALL_H + 0.016, d.wall[1]]} rotation={[0, d.alongX ? 0 : Math.PI / 2, 0]}>
          <boxGeometry args={[DOOR, 0.02, WALL_T + 0.02]} /><meshBasicMaterial color={hot(RED, 2.6)} toneMapped={false} transparent opacity={d.show} />
        </mesh>
      ) : null))}

      {state.walkers.map((w) => (w.show > 0.01 ? (
        <group key={w.key} position={[w.x, 0, w.z]}>
          <mesh position={[0, w.y, 0]} scale={w.show}><sphereGeometry args={[0.085, 24, 16]} /><meshBasicMaterial color={mix('#fff3e0', RED, w.red, 3)} toneMapped={false} /></mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.11, 0]} scale={1.5}><planeGeometry args={[1, 1]} /><meshBasicMaterial map={pool} color={mix(AMBER, RED, w.red, 1.2)} transparent opacity={w.show * 0.9} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} /></mesh>
        </group>
      ) : null))}

      {/* the man himself, as a photograph standing beside the model */}
      {p > 0.01 && cut ? (
        <group position={PORTRAIT_AT} rotation={[0, az, 0]}>
          <mesh position={[0, H / 2 + 0.12, -0.03]}><planeGeometry args={[W + 0.16, H + 0.16]} /><meshBasicMaterial color="#0b1118" transparent opacity={p} /></mesh>
          {rim ? <mesh position={[0, H / 2 + 0.12, -0.01]}><planeGeometry args={[W, H]} /><meshBasicMaterial map={rim} color={hot(AMBER, 1.2)} transparent opacity={p * 0.8} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} /></mesh> : null}
          <mesh position={[0, H / 2 + 0.12, 0]}><planeGeometry args={[W, H]} /><meshBasicMaterial map={cut} color={hot('#ffffff', 0.92)} transparent opacity={p} depthWrite={false} /></mesh>
          <mesh position={[0, 0.05, 0]}><boxGeometry args={[W + 0.16, 0.02, 0.05]} /><meshBasicMaterial color={hot(AMBER, 1.6)} toneMapped={false} transparent opacity={p} /></mesh>
        </group>
      ) : null}
    </>
  );
};
