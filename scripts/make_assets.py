"""Generates everything that is NOT kept in git: placeholder portraits (one unique file per card),
the glow sprite, stand-in benchmark timings, and the two stand-in media files the benchmark
uses (ambient bed, test clip). Safe to re-run. Needs pillow, numpy and, for the media, ffmpeg."""
import json, math, os, random, shutil, subprocess, sys
from PIL import Image, ImageDraw, ImageFilter
import numpy as np

out = sys.argv[1]
N = int(sys.argv[2])
for d in ('plates', 'cutouts', 'rims', 'vo', 'audio', 'hero'):      # git does not store empty folders
    os.makedirs(f'{out}/{d}', exist_ok=True)
rng = random.Random(7)

def plate(i):
    r = random.Random(100 + i)
    w, h = 640, 480
    base = np.random.default_rng(i).normal(34, 9, (h // 4, w // 4)).clip(0, 255).astype(np.uint8)
    img = Image.fromarray(base).resize((w, h), Image.BICUBIC).convert("L")
    d = ImageDraw.Draw(img)
    # suggestion of documents / chalkboard / machine panels
    for _ in range(r.randint(4, 8)):
        x, y = r.randint(20, w - 200), r.randint(20, h - 140)
        ww, hh = r.randint(90, 240), r.randint(60, 170)
        d.rectangle([x, y, x + ww, y + hh], outline=r.randint(70, 120), fill=r.randint(38, 62))
        for k in range(r.randint(3, 9)):
            yy = y + 10 + k * 14
            if yy < y + hh - 8:
                d.line([x + 10, yy, x + ww - r.randint(10, 60), yy], fill=r.randint(80, 140), width=1)
    img = img.filter(ImageFilter.GaussianBlur(1.2))
    # vignette
    yy, xx = np.mgrid[0:h, 0:w]
    v = 1 - 0.75 * (((xx - w / 2) / (w / 2)) ** 2 + ((yy - h / 2) / (h / 2)) ** 2)
    arr = (np.asarray(img).astype(np.float32) * v.clip(0.05, 1)).clip(0, 255).astype(np.uint8)
    Image.fromarray(arr).convert("RGB").save(f"{out}/plates/p{i:02d}.jpg", quality=88)

def cutout(i):
    r = random.Random(500 + i)
    w, h = 512, 640
    S = 2
    m = Image.new("L", (w * S, h * S), 0)
    d = ImageDraw.Draw(m)
    cx = w * S / 2 + r.randint(-20, 20)
    hw, hh = r.randint(150, 175), r.randint(190, 215)
    top = 150 + r.randint(-20, 20)
    d.ellipse([cx - hw, top, cx + hw, top + 2 * hh], fill=255)            # head
    d.rectangle([cx - 70, top + 2 * hh - 40, cx + 70, top + 2 * hh + 120], fill=255)  # neck
    sw = r.randint(400, 470)
    d.rounded_rectangle([cx - sw, top + 2 * hh + 70, cx + sw, h * S + 200], radius=190, fill=255)  # shoulders
    m = m.resize((w, h), Image.LANCZOS)
    mask = np.asarray(m).astype(np.float32) / 255
    # soft side-lit shading so the silhouette is not a flat blob
    yy, xx = np.mgrid[0:h, 0:w]
    shade = 0.30 + 0.45 * (xx / w) + 0.10 * (1 - yy / h)
    shade += np.random.default_rng(900 + i).normal(0, 0.02, (h, w))
    g = (shade.clip(0, 1) * 150).astype(np.uint8)
    rgba = np.dstack([g, g, g, (mask * 255).astype(np.uint8)])
    Image.fromarray(rgba, "RGBA").save(f"{out}/cutouts/c{i:02d}.png")
    # rim: blurred mask minus interior -> halo ring, stored small
    blur = np.asarray(m.filter(ImageFilter.GaussianBlur(14))).astype(np.float32) / 255
    ring = (blur * (1 - 0.82 * mask)).clip(0, 1)
    ring = (ring / max(ring.max(), 1e-6) * 255).astype(np.uint8)
    rim = np.dstack([np.full_like(ring, 255)] * 3 + [ring])
    Image.fromarray(rim, "RGBA").resize((256, 320), Image.BILINEAR).save(f"{out}/rims/r{i:02d}.png")

for i in range(N):
    plate(i); cutout(i)

# radial glow sprite for the "cheap" (no post-processing) tier
s = 256
yy, xx = np.mgrid[0:s, 0:s]
rr = np.sqrt((xx - s / 2) ** 2 + (yy - s / 2) ** 2) / (s / 2)
a = (np.clip(1 - rr, 0, 1) ** 2.2 * 255).astype(np.uint8)
Image.fromarray(np.dstack([np.full_like(a, 255)] * 3 + [a]), "RGBA").save(f"{out}/glow.png")

# Stand-in for Whisper word-level output (same shape as whisper.cpp / WhisperX "words")
script = [
    (0.25, "For sixty years one award has traced the people who built computing"),
    (3.05, "Before nineteen seventy data lived inside a maze of pointers"),
    (5.05, "Edgar Codd asked what if we stopped caring where the data was stored"),
    (7.55, "Tables linked by shared values one query any answer"),
    (9.35, "and everything changed"),
]
ends = [2.85, 4.85, 7.35, 9.15, 9.9]
words = []
for (t0, text), t1 in zip(script, ends):
    ws = text.split()
    dur = (t1 - t0) / len(ws)
    for k, wd in enumerate(ws):
        words.append({"word": wd, "start": round(t0 + k * dur, 3), "end": round(t0 + (k + 0.86) * dur, 3)})
json.dump({"language": "en", "duration": 10.0, "words": words}, open(f"{out}/vo/words.json", "w"), indent=1)
# Stand-in media (ignored by git as audio/video). Skipped quietly if ffmpeg is not installed.
made = []
if shutil.which('ffmpeg'):
    jobs = {
        f'{out}/audio/ambient.wav': ['-f', 'lavfi', '-i', 'anoisesrc=d=10:c=brown:r=48000:a=0.25,lowpass=f=180,afade=t=in:d=1,afade=t=out:st=9:d=1', '-ac', '2'],
        f'{out}/hero/clip.mp4': ['-f', 'lavfi', '-i', 'mandelbrot=s=1920x1080:rate=30:maxiter=90:start_scale=2.2:end_scale=0.4,format=gray,eq=brightness=-0.36:contrast=1.7,gblur=sigma=3,format=gbrp,colorchannelmixer=rr=0.25:gg=0.75:bb=1.0',
                                 '-t', '10', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-g', '30'],
    }
    for path, args in jobs.items():
        if not os.path.exists(path):
            subprocess.run(['ffmpeg', '-v', 'error', '-y', *args, path], check=True); made.append(os.path.basename(path))
print("assets ok", N, "portraits;", "media made:", ", ".join(made) or "none (already present or no ffmpeg)")
