import {bundle} from '@remotion/bundler';
import {ensureBrowser, renderMedia, renderStill, selectComposition} from '@remotion/renderer';
import fs from 'node:fs';
import path from 'node:path';

export const ROOT = path.resolve(import.meta.dirname, '..');
const CHROME = process.env.SIC_CHROME ?? (fs.existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined);
const browser = CHROME ? {browserExecutable: CHROME, chromeMode: 'chrome-for-testing'} : {};
/** How to reach the browser, for scripts that call the renderer themselves. */
export const BROWSER = {...browser, chromiumOptions: {gl: process.env.SIC_GL ?? 'swangle'}};

export async function getBundle() {
  if (!CHROME) await ensureBrowser();   // downloads Chrome Headless Shell on first run
  const t0 = Date.now();
  const serveUrl = await bundle({entryPoint: path.join(ROOT, 'src/index.ts'), publicDir: path.join(ROOT, 'public')});
  return {serveUrl, bundleMs: Date.now() - t0};
}

export async function still({serveUrl, id = 'Episode', props = {}, frame, out, gl = 'swangle', scale = 1}) {
  const composition = await selectComposition({serveUrl, id, inputProps: props, chromiumOptions: {gl}, ...browser});
  await renderStill({serveUrl, composition, inputProps: props, frame, output: out, imageFormat: 'jpeg', jpegQuality: 90, scale, chromiumOptions: {gl}, ...browser});
}

// Renders a frame range and separates one-off setup (browser, shader compile, asset decode)
// from steady-state cost per frame.
export async function timed({serveUrl, name, id = 'Episode', props = {}, frameRange, gl = 'swangle', concurrency = 1, scale = 1, out}) {
  const t0 = Date.now();
  const composition = await selectComposition({serveUrl, id, inputProps: props, chromiumOptions: {gl}, ...browser});
  let tFirst = null, tLastRendered = null, lastCount = 0;
  const n = frameRange ? frameRange[1] - frameRange[0] + 1 : composition.durationInFrames;
  await renderMedia({
    serveUrl, composition, inputProps: props, codec: 'h264', crf: 18, frameRange: frameRange ?? null, concurrency, scale,
    outputLocation: out ?? path.join(ROOT, 'out', `${name}.mp4`), chromiumOptions: {gl}, logLevel: 'error', ...browser,
    onProgress: ({renderedFrames}) => {
      if (renderedFrames > lastCount) { lastCount = renderedFrames; tLastRendered = Date.now(); if (tFirst === null) tFirst = tLastRendered; }
    },
  });
  const t1 = Date.now();
  const steady = n > 1 ? (tLastRendered - tFirst) / (n - 1) : NaN;
  return {name, frames: n, gl, concurrency, scale, setupS: +((tFirst - t0) / 1000).toFixed(1), msPerFrame: Math.round(steady), totalS: +((t1 - t0) / 1000).toFixed(1)};
}
