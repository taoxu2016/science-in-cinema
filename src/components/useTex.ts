import {useThree} from '@react-three/fiber';
import {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {useDelayRender} from 'remotion';
import * as THREE from 'three';

const cache = new Map<string, THREE.Texture>();

// Frame-safe texture loading: the frame is held (delayRender) until the texture is decoded,
// committed to the material AND the canvas has been redrawn. Without the redraw, a card that
// streams in mid-render would be captured one frame late (pop-in that differs per worker tab).
export function useTex(url: string): THREE.Texture | null {
  const {delayRender, continueRender, cancelRender} = useDelayRender();
  const invalidate = useThree((s) => s.invalidate);
  const [tex, setTex] = useState<THREE.Texture | null>(() => cache.get(url) ?? null);
  const handle = useRef<number | null>(null);

  useEffect(() => {
    const hit = cache.get(url);
    if (hit) { setTex(hit); return; }
    const h = delayRender(`texture ${url}`);
    handle.current = h;
    new THREE.TextureLoader().load(
      url,
      (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; cache.set(url, t); setTex(t); },
      undefined,
      () => cancelRender(new Error(`Could not load ${url}`)),
    );
    return () => { if (handle.current !== null) { continueRender(handle.current); handle.current = null; } };
  }, [url, delayRender, continueRender, cancelRender]);

  useLayoutEffect(() => {
    if (tex && handle.current !== null) {
      invalidate();                    // ThreeCanvas takes its own hold and redraws
      continueRender(handle.current);
      handle.current = null;
    }
  }, [tex, invalidate, continueRender]);

  return tex;
}
