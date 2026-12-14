// Cost of antialiasing and of depth of field on the pilot, 1080p, 24-frame windows.
import {getBundle, timed} from './lib.mjs';
const {serveUrl} = await getBundle();
const P = (o) => ({hud: true, audio: false, bloom: 0.5, ...o});
for (const [name, props, range] of [
  ['glide, bloom, no AA', P({post: 'bloom', msaa: 0}), [700, 723]],
  ['glide, bloom, MSAA 4x', P({post: 'bloom', msaa: 4}), [700, 723]],
  ['hero, bloom, no AA', P({post: 'bloom', msaa: 0}), [1440, 1463]],
  ['hero, bloom, MSAA 4x', P({post: 'bloom', msaa: 4}), [1440, 1463]],
  ['hero, bloom + DOF, MSAA 4x', P({post: 'auto', msaa: 4}), [1440, 1463]],
]) {
  const r = await timed({serveUrl, id: 'Pilot', name: 'aa_' + name.replace(/[^a-z0-9]+/gi, '_'), props, frameRange: range});
  console.log(name.padEnd(30), String(r.msPerFrame).padStart(5), 'ms/frame');
}
