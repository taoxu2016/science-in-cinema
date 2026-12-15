import React, {useLayoutEffect, useRef} from 'react';
import * as THREE from 'three';

/** Fades everything inside it by `show` (0..1) without the children having to know.
 *  It remembers each material's own opacity, so a child that animates its opacity still works. */
export const Fade: React.FC<{show: number; children: React.ReactNode}> = ({show, children}) => {
  const ref = useRef<THREE.Group>(null);
  useLayoutEffect(() => {
    ref.current?.traverse((o) => {
      const mat = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
      for (const m of mat ? (Array.isArray(mat) ? mat : [mat]) : []) {
        const u = m.userData as {base?: number; faded?: number; wasTransparent?: boolean};
        const base = u.faded !== undefined && m.opacity === u.faded ? u.base! : m.opacity;
        if (u.wasTransparent === undefined) u.wasTransparent = m.transparent;
        m.transparent = u.wasTransparent || show < 1;
        m.opacity = base * show;
        u.base = base;
        u.faded = m.opacity;
      }
    });
  });
  return <group ref={ref} visible={show > 0.004}>{children}</group>;
};
