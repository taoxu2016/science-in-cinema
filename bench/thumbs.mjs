// node bench/thumbs.mjs <film> [picks=all] [scale=1] [type=1]   ->  out/<film>_thumb_<pick>.jpg (or _plain.jpg without the headline)
//   e.g. node bench/thumbs.mjs data tap,rooms 1 1
import {selectComposition} from '@remotion/renderer';
import path from 'node:path';
import {BROWSER, getBundle, ROOT, still} from './lib.mjs';
const film = process.argv[2], scale = Number(process.argv[4] ?? 1), type = (process.argv[5] ?? '1') !== '0';
if (!film) { console.error('usage: node bench/thumbs.mjs <film> [picks] [scale] [type]'); process.exit(2); }
const {serveUrl} = await getBundle();
const id = `${film}-Thumb`;
const picks = process.argv[3] && process.argv[3] !== 'all' ? process.argv[3].split(',') : (await selectComposition({serveUrl, id, inputProps: {}, ...BROWSER})).props.picks;
for (const pick of picks) {
  const out = path.join(ROOT, 'out', `${film}_thumb_${pick}${type ? '' : '_plain'}.jpg`);
  await still({serveUrl, id, frame: 0, scale, props: {pick, type}, out});
  console.log(out);
}
