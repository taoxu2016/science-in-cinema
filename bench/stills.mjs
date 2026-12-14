// node bench/stills.mjs <frames> [comp=Pilot] [scale=1] [post=auto]
import path from 'node:path';
import {getBundle, ROOT, still} from './lib.mjs';
const frames = (process.argv[2] ?? '90,1170,1440').split(',').map(Number);
const id = process.argv[3] ?? 'Pilot', scale = Number(process.argv[4] ?? 1), post = process.argv[5] ?? 'bloom';
const {serveUrl} = await getBundle();
for (const f of frames) {
  const t = Date.now();
  await still({serveUrl, id, frame: f, scale, props: {post, hud: true, audio: false, msaa: Number(process.argv[6] ?? 4), bloom: Number(process.argv[7] ?? 0.5), ...(process.argv[8] ? {year: Number(process.argv[8])} : {})}, out: path.join(ROOT, 'out', `${id}_${process.argv[8] ?? ''}${String(f).padStart(4, '0')}.jpg`)});
  console.log('frame', f, Date.now() - t, 'ms');
}
