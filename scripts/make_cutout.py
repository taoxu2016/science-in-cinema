"""Portrait photo -> the three diorama layers.
python3 scripts/make_cutout.py <photo> <public/real> <slug> "<Dataset Name>" ["source and licence note"]
Writes <slug>_cutout.png (subject, alpha), <slug>_rim.png (halo for the rim light),
<slug>_plate.jpg (the photo's own background with the subject painted out).
Model note: u2net_human_seg kept the patterned shirt and the pencil on the first test photo;
the general models (u2net, isnet) dropped half the shirt, and birefnet-portrait ran out of memory on 8 GB."""
import sys
import cv2
import numpy as np
from PIL import Image
from rembg import new_session, remove

import json, os
src, out, slug, person = sys.argv[1:5]
note = sys.argv[5] if len(sys.argv) > 5 else 'origin and rights not recorded'
UP = 4
im = Image.open(src).convert('RGB')
big = im.resize((im.width * UP, im.height * UP), Image.LANCZOS)
mask = remove(big, session=new_session('u2net_human_seg'), only_mask=True, post_process_mask=True)
m = np.asarray(mask).astype(np.float32) / 255
h, w = m.shape
print('subject covers', round(float(m.mean()) * 100), '% of the frame;', 'touches bottom' if m[-2].mean() > .2 else '', 'left' if m[:, 1].mean() > .05 else '', 'right' if m[:, -2].mean() > .05 else '')

# cutout: fade where the photograph crops the subject, so no hard picture edge shows in 3D
yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
fade = np.clip((h - yy) / (h * 0.16), 0, 1) * np.clip(xx / (w * 0.07), 0, 1) * np.clip((w - xx) / (w * 0.07), 0, 1)
fade = fade * fade * (3 - 2 * fade)
g = np.asarray(big.convert('L')).astype(np.float32)
g = cv2.GaussianBlur(g, (0, 0), 0.8)
g = np.clip((g - 12) * 1.06, 0, 255)                       # gentle grade, keep it a photograph
g += np.random.default_rng(3).normal(0, 2.2, g.shape)      # fine grain hides the upscale
rgb = np.clip(g, 0, 255).astype(np.uint8)
alpha = (m * fade * 255).astype(np.uint8)
Image.fromarray(np.dstack([rgb, rgb, rgb, alpha]), 'RGBA').save(f'{out}/{slug}_cutout.png')

blur = cv2.GaussianBlur(m, (0, 0), 16)
ring = np.clip(blur * (1 - 0.85 * m), 0, 1) * fade
ring = (ring / max(ring.max(), 1e-6) * 255).astype(np.uint8)
rim = np.dstack([np.full_like(ring, 255)] * 3 + [ring])
Image.fromarray(rim, 'RGBA').resize((w // 2, h // 2), Image.BILINEAR).save(f'{out}/{slug}_rim.png')

# plate: paint the subject out of the original, then extend to 4:3 and push it back (dark, soft)
small = np.asarray(im.convert('L'))
ms = cv2.resize((m > 0.3).astype(np.uint8) * 255, (im.width, im.height), interpolation=cv2.INTER_AREA)
ms = cv2.dilate(ms, np.ones((9, 9), np.uint8))
bg = cv2.inpaint(small, ms, 7, cv2.INPAINT_TELEA)
bg = cv2.resize(bg, (im.width * UP, im.height * UP), interpolation=cv2.INTER_CUBIC)
PW, PH = 1280, 960
s = PH / bg.shape[0]
bg = cv2.resize(bg, (int(bg.shape[1] * s), PH))
padx = (PW - bg.shape[1]) // 2
plate = cv2.copyMakeBorder(bg, 0, 0, padx, PW - bg.shape[1] - padx, cv2.BORDER_REFLECT)
plate = cv2.GaussianBlur(plate, (0, 0), 7).astype(np.float32)
py, px = np.mgrid[0:PH, 0:PW].astype(np.float32)
vig = np.clip(1 - 0.8 * (((px - PW / 2) / (PW / 2)) ** 2 + ((py - PH / 2) / (PH / 2)) ** 2), 0.04, 1)
plate = np.clip(plate * 0.5 * vig, 0, 255).astype(np.uint8)
Image.fromarray(plate).convert('RGB').save(f'{out}/{slug}_plate.jpg', quality=90)
mf = f'{out}/manifest.json'
manifest = json.load(open(mf)) if os.path.exists(mf) else {}
manifest[person] = {'slug': slug, 'aspect': round(im.width / im.height, 4), 'cleared': False, 'source': f'{im.width}x{im.height} px; {note}'}
json.dump(manifest, open(mf, 'w'), indent=1)
print('wrote', slug, w, 'x', h, '-> manifest entry for', person)
