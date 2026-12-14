// Per-beat production render. Each beat becomes its own muted video file; finished beats are
// kept, so changing one hero stop re-renders only that beat. Then: concat without re-encoding,
// add the sound once.
//   node bench/render_beats.mjs <comp> <scale> <first> <last>     render beats first..last (0-based)
//   node bench/render_beats.mjs <comp> <scale> join <out.mp4>     concat + mix narration and ambient
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {renderMedia, selectComposition} from '@remotion/renderer';
import {getBundle, ROOT} from './lib.mjs';

const [id, scaleArg, a, b] = process.argv.slice(2);
const scale = Number(scaleArg);
const dir = path.join(ROOT, 'out', `${id}_${scale}`);
fs.mkdirSync(dir, {recursive: true});
const chrome = process.env.SIC_CHROME ?? (fs.existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined);
const opts = {...(chrome ? {browserExecutable: chrome, chromeMode: 'chrome-for-testing'} : {}), chromiumOptions: {gl: process.env.SIC_GL ?? 'swangle'}};
const inputProps = {audio: false};   // beats are rendered silent; sound is added once at the join
const {serveUrl} = await getBundle();
const composition = await selectComposition({serveUrl, id, inputProps, ...opts});
const beats = composition.props.beats;
const file = (i) => path.join(dir, `${String(i).padStart(2, '0')}_${beats[i].id}.mp4`);

if (a === 'join') {
  const missing = beats.map((_, i) => i).filter((i) => !fs.existsSync(file(i)));
  if (missing.length) throw new Error(`beats not rendered yet: ${missing.join(', ')}`);
  const list = path.join(dir, 'list.txt');
  fs.writeFileSync(list, beats.map((_, i) => `file '${file(i)}'`).join('\n'));
  const silent = path.join(dir, 'picture.mp4');
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', silent]);
  // Sound is whatever media is present locally: narration and ambient bed are not in git.
  const pub = path.join(ROOT, 'public');
  const narration = composition.props.narration && path.join(pub, composition.props.narration);
  const ambient = composition.props.ambient && path.join(pub, composition.props.ambient);
  const dur = String(composition.durationInFrames / composition.fps);
  const tail = ['-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-t', dur, b];
  if (narration && ambient) {
    execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', silent, '-i', narration, '-stream_loop', '-1', '-i', ambient,
      '-filter_complex', '[2:a]volume=0.35[bed];[1:a][bed]amix=inputs=2:duration=first:normalize=0,apad[a]', ...tail]);
  } else if (narration || ambient) {
    execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', silent, ...(ambient ? ['-stream_loop', '-1'] : []), '-i', narration || ambient, '-filter_complex', '[1:a]apad[a]', ...tail]);
  } else {
    fs.copyFileSync(silent, b);
  }
  console.log('sound:', [narration && 'narration', ambient && 'ambient'].filter(Boolean).join(' + ') || 'none found (silent picture)');
  console.log('joined', beats.length, 'beats ->', b);
} else {
  for (let i = Number(a); i <= Number(b); i++) {
    const bt = beats[i], out = file(i), tmp = out.replace('.mp4', '.tmp.mp4'), t0 = Date.now();
    await renderMedia({serveUrl, composition, inputProps, codec: 'h264', crf: 16, jpegQuality: 95, muted: true, scale, concurrency: 1, logLevel: 'error',
      frameRange: [bt.startFrame, bt.endFrame - 1], outputLocation: tmp, ...opts});
    fs.renameSync(tmp, out);
    const n = bt.endFrame - bt.startFrame;
    console.log(`${String(i).padStart(2)} ${bt.id.padEnd(14)} frames ${bt.startFrame}-${bt.endFrame - 1} (${n})  ${((Date.now() - t0) / 1000).toFixed(0)} s  ${Math.round((Date.now() - t0) / n)} ms/frame`);
  }
}
