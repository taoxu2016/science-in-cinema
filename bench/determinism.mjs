// Renders the same frames twice in separate browser processes and compares pixels.
import {execFileSync} from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {renderStill, selectComposition} from '@remotion/renderer';
import {getBundle, ROOT} from './lib.mjs';
const props = {post: 'full', hud: true, heroClip: true, audio: false, stress: 0, dofScale: 0.5};
const {serveUrl} = await getBundle();
const chrome = process.env.SIC_CHROME ?? (fs.existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined);
const opts = {...(chrome ? {browserExecutable: chrome, chromeMode: 'chrome-for-testing'} : {}), chromiumOptions: {gl: process.env.SIC_GL ?? 'swangle'}};
const composition = await selectComposition({serveUrl, id: 'Episode', inputProps: props, ...opts});
for (const frame of [60, 205, 262]) {
  const hashes = [];
  for (const pass of ['a', 'b']) {
    const out = path.join(ROOT, 'out', `det_${frame}_${pass}.png`);
    await renderStill({serveUrl, composition, inputProps: props, frame, output: out, imageFormat: 'png', ...opts});
    hashes.push(crypto.createHash('sha1').update(fs.readFileSync(out)).digest('hex').slice(0, 12));
  }
  let psnr = '';
  if (hashes[0] !== hashes[1]) {
    try { execFileSync('ffmpeg', ['-v', 'error', '-i', `out/det_${frame}_a.png`, '-i', `out/det_${frame}_b.png`, '-lavfi', 'psnr=stats_file=out/psnr.log', '-f', 'null', '-'], {cwd: ROOT}); psnr = fs.readFileSync(path.join(ROOT, 'out/psnr.log'), 'utf8').trim(); } catch (e) { psnr = String(e); }
  }
  console.log(`frame ${frame}: ${hashes[0] === hashes[1] ? 'IDENTICAL' : 'DIFFERENT'} ${hashes.join(' ')} ${psnr}`);
}
