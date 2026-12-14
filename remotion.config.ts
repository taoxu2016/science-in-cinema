import {Config} from '@remotion/cli/config';
// CPU-only machines (Codespaces, CI, this benchmark): swangle. On a machine with a GPU use
// 'angle' (desktop) or 'angle-egl' (Linux cloud GPU).
Config.setChromiumOpenGlRenderer(process.env.SIC_GL === undefined ? 'swangle' : (process.env.SIC_GL as 'angle'));
Config.setVideoImageFormat('jpeg');
