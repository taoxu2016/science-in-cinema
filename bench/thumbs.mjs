// node bench/thumbs.mjs [picks=tap,rooms] [scale=1] [type=1]   ->  out/thumb_<pick>.jpg (or _plain.jpg without the headline)
import path from 'node:path';
import {getBundle, ROOT, still} from './lib.mjs';
const picks = (process.argv[2] ?? 'tap,rooms').split(','), scale = Number(process.argv[3] ?? 1), type = (process.argv[4] ?? '1') !== '0';
const {serveUrl} = await getBundle();
for (const pick of picks) {
  const out = path.join(ROOT, 'out', `thumb_${pick}${type ? '' : '_plain'}.jpg`);
  await still({serveUrl, id: 'Thumb', frame: 0, scale, props: {pick, type}, out});
  console.log(out);
}
