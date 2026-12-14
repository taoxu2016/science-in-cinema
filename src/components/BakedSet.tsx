import {useThree} from '@react-three/fiber';
import React, {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {staticFile, useDelayRender} from 'remotion';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';

// A Blender set whose light was baked into one texture (bake/bake.py from the
// "Programmer's Workspace" film). At render time it is a single unlit textured mesh,
// so it costs about the same as any other flat-shaded geometry in the world.
export const BakedSet: React.FC<{name: string; position: [number, number, number]; scale: number; rotationY?: number}> = ({name, position, scale, rotationY = 0}) => {
  const {delayRender, continueRender, cancelRender} = useDelayRender();
  const invalidate = useThree((s) => s.invalidate);
  const [set, setSet] = useState<THREE.Group | null>(null);
  const handle = useRef<number | null>(null);

  useEffect(() => {
    const h = delayRender(`baked set ${name}`);
    handle.current = h;
    const tex = async (u: string) => {
      const t = await new THREE.TextureLoader().loadAsync(u);
      t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 8;
      return t;
    };
    const d = staticFile(`bake/${name}`);
    Promise.all([new GLTFLoader().loadAsync(`${d}/room.glb`), tex(`${d}/room.png`)])
      .then(([gltf, roomT]) => {
        let big: THREE.Mesh | null = null;
        gltf.scene.traverse((o) => {
          const m = o as THREE.Mesh;
          if (m.isMesh && (!big || m.geometry.attributes.position.count > big.geometry.attributes.position.count)) big = m;
        });
        gltf.scene.traverse((o) => {
          const m = o as THREE.Mesh;
          if (!m.isMesh) return;
          if (m === big) m.material = new THREE.MeshBasicMaterial({map: roomT, fog: false});
          else if (m.name.startsWith('ground')) m.visible = false;              // the dark field is the ground here
          else if (m.name.startsWith('pic_')) m.material = new THREE.MeshBasicMaterial({color: '#20384a', fog: false});
          else { m.material = new THREE.MeshBasicMaterial({color: 0xcfe2ff, transparent: true, opacity: 0.075, depthWrite: false}); m.renderOrder = 2; }
        });
        setSet(gltf.scene);
      })
      .catch((e) => cancelRender(e));
    return () => { if (handle.current !== null) { continueRender(handle.current); handle.current = null; } };
  }, [name, delayRender, continueRender, cancelRender]);

  useLayoutEffect(() => {
    if (set && handle.current !== null) { invalidate(); continueRender(handle.current); handle.current = null; }
  }, [set, invalidate, continueRender]);

  return set ? <primitive object={set} position={position} scale={scale} rotation={[0, rotationY, 0]} /> : null;
};
