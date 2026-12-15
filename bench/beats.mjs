// node bench/beats.mjs <Composition>   prints the resolved beat sheet (frames and times)
import {selectComposition} from '@remotion/renderer';
import fs from 'node:fs';
import {getBundle} from './lib.mjs';
const chrome = process.env.SIC_CHROME ?? (fs.existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined);
const {serveUrl} = await getBundle();
const c = await selectComposition({serveUrl, id: process.argv[2] ?? 'Data', inputProps: {}, ...(chrome ? {browserExecutable: chrome, chromeMode: 'chrome-for-testing'} : {}), chromiumOptions: {gl: 'swangle'}});
const t = (f) => `${Math.floor(f / c.fps / 60)}:${(f / c.fps % 60).toFixed(1).padStart(4, '0')}`;
console.log(`${c.id}: ${c.durationInFrames} frames, ${t(c.durationInFrames)}`);
c.props.beats.forEach((b, i) => console.log(String(i).padStart(2), b.id.padEnd(11), b.gear.padEnd(6), String(b.startFrame).padStart(5), t(b.startFrame), '->', b.year, b.hero ?? ''));
