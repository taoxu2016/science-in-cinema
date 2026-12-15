"""Portrait photo -> the three diorama layers.
python3 scripts/make_cutout.py <photo> <out dir> <slug> "<Dataset Name>" ["source and licence note"] [--plain-plate] [--bust] [--cleared] [--model=<name>]

Writes <slug>_cutout.png (subject, alpha, greyscale), <slug>_rim.png (halo for the rim light),
<slug>_plate.jpg (the photo's own background with the subject painted out) and adds the person
to <out dir>/manifest.json. Out dir: public/portraits (cleared, in git) or public/real (not cleared, ignored).

The subject is found automatically, cropped to its own outline and faded where the photograph
cuts it off. If the picture shows more than one figure (a projection behind a speaker, say),
the one standing at the bottom of the frame is kept. --bust keeps head and chest only, for
full-figure photographs, so the face is as large on its card as everyone else's.
Model note: u2net_human_seg kept patterned clothing and small props; the general models
(u2net, isnet) dropped parts of them, and birefnet-portrait ran out of memory on 8 GB.
--model=<name> picks another one for a photograph the default gets wrong. Episode 3: pale hair
against a pale wall (Hoare) needed isnet-general-use, and a pale wall close round a head (Karp)
needed u2net; the default kept a band of wall in both. Look at the cutout on a dark ground."""
import json, os, sys
import cv2
import numpy as np
from PIL import Image
from rembg import new_session, remove

args = [a for a in sys.argv[1:] if not a.startswith('--')]
src, out, slug, person = args[:4]
note = args[4] if len(args) > 4 else 'origin and rights not recorded'
plain, cleared, bust = '--plain-plate' in sys.argv, '--cleared' in sys.argv, '--bust' in sys.argv
cut_sides = False
model = next((a.split('=', 1)[1] for a in sys.argv[1:] if a.startswith('--model=')), 'u2net_human_seg')

im = Image.open(src).convert('RGB')
k = min(4.0, 2000 / max(im.size))                       # work at about 2000 px on the long side
big = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
m = np.asarray(remove(big, session=new_session(model), only_mask=True, post_process_mask=True)).astype(np.float32) / 255
H, W = m.shape

# keep one figure: the largest one that reaches the bottom of the frame
n, lab, stats, _ = cv2.connectedComponentsWithStats((m > 0.5).astype(np.uint8))
comps = [(stats[i, cv2.CC_STAT_AREA], i) for i in range(1, n)]
floor = [(a, i) for a, i in comps if stats[i, cv2.CC_STAT_TOP] + stats[i, cv2.CC_STAT_HEIGHT] >= H * 0.97]
keep = max(floor or comps)[1]
m = m * cv2.dilate((lab == keep).astype(np.uint8), np.ones((9, 9), np.uint8))
x, y, w, h = [stats[keep, c] for c in (cv2.CC_STAT_LEFT, cv2.CC_STAT_TOP, cv2.CC_STAT_WIDTH, cv2.CC_STAT_HEIGHT)]
if bust:                                                 # head and chest: top half of the figure, re-centred on it
    h = int(h * 0.5)
    head = np.where((m[y:y + int(h * 0.45)] > 0.5).any(axis=0))[0]      # columns under the head
    cx, w = (head.min() + head.max()) // 2, int(h * 0.85)                 # portrait proportions, centred on it
    x = int(max(0, min(W - w, cx - w // 2)))
    cut_sides = True
pad = int(0.04 * max(w, h))
x0, y0, x1, y1 = max(0, x - (0 if bust else pad)), max(0, y - pad), min(W, x + w + (0 if bust else pad)), min(H, y + h + (0 if bust else pad))
touch = {'left': cut_sides or x <= 2, 'right': cut_sides or x + w >= W - 2, 'bottom': bust or y + h >= H - 2}
mc = m[y0:y1, x0:x1]
h, w = mc.shape
print(f'{slug}: {n - 1} figure(s) found, kept one covering {round(float(mc.mean()) * 100)}% of its crop; cut off by the photo at:', [s for s, t in touch.items() if t] or 'nowhere')

# fade only where the photograph itself crops the subject, so no hard picture edge shows in 3D
yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
fade = np.ones((h, w), np.float32)
if touch['bottom']: fade *= np.clip((h - yy) / (h * 0.16), 0, 1)
if touch['left']: fade *= np.clip(xx / (w * 0.07), 0, 1)
if touch['right']: fade *= np.clip((w - xx) / (w * 0.07), 0, 1)
fade = fade * fade * (3 - 2 * fade)
g = np.asarray(big.convert('L')).astype(np.float32)[y0:y1, x0:x1]     # every portrait is greyscale: one look across decades
g = np.clip((g - 12) * 1.06, 0, 255) + np.random.default_rng(3).normal(0, 2.2, g.shape)
rgb = np.clip(g, 0, 255).astype(np.uint8)
s = min(1.0, 1400 / h)                                   # cap the stored size
size = (round(w * s), round(h * s))
Image.fromarray(np.dstack([rgb, rgb, rgb, (mc * fade * 255).astype(np.uint8)]), 'RGBA').resize(size, Image.LANCZOS).save(f'{out}/{slug}_cutout.png')

blur = cv2.GaussianBlur(mc, (0, 0), max(6, h / 75))
ring = np.clip(blur * (1 - 0.85 * mc), 0, 1) * fade
ring = (ring / max(ring.max(), 1e-6) * 255).astype(np.uint8)
Image.fromarray(np.dstack([np.full_like(ring, 255)] * 3 + [ring]), 'RGBA').resize((size[0] // 2, size[1] // 2), Image.BILINEAR).save(f'{out}/{slug}_rim.png')

# plate: 4:3, dark and soft. Either the photo's own background with the subject painted out, or plain.
PW, PH = 1280, 960
py, px = np.mgrid[0:PH, 0:PW].astype(np.float32)
vig = np.clip(1 - 0.8 * (((px - PW / 2) / (PW / 2)) ** 2 + ((py - PH / 2) / (PH / 2)) ** 2), 0.04, 1)
if plain:
    plate = np.full((PH, PW), 90, np.float32) + np.random.default_rng(5).normal(0, 3, (PH, PW))
else:
    q = 480 / big.height
    small = np.asarray(big.convert('L').resize((round(big.width * q), 480), Image.BILINEAR))
    ms = cv2.resize((m > 0.3).astype(np.uint8) * 255, (small.shape[1], small.shape[0]), interpolation=cv2.INTER_AREA)
    bg = cv2.inpaint(small, cv2.dilate(ms, np.ones((9, 9), np.uint8)), 7, cv2.INPAINT_TELEA)
    bg = cv2.resize(bg, (round(bg.shape[1] * PH / bg.shape[0]), PH), interpolation=cv2.INTER_CUBIC)
    if bg.shape[1] >= PW:
        c = (bg.shape[1] - PW) // 2; plate = bg[:, c:c + PW]
    else:
        p = (PW - bg.shape[1]) // 2; plate = cv2.copyMakeBorder(bg, 0, 0, p, PW - bg.shape[1] - p, cv2.BORDER_REFLECT)
    plate = cv2.GaussianBlur(plate, (0, 0), 9).astype(np.float32)
Image.fromarray(np.clip(plate * 0.5 * vig, 0, 255).astype(np.uint8)).convert('RGB').save(f'{out}/{slug}_plate.jpg', quality=90)

mf = f'{out}/manifest.json'
manifest = json.load(open(mf)) if os.path.exists(mf) else {}
manifest[person] = {'slug': slug, 'dir': os.path.basename(os.path.normpath(out)), 'aspect': round(w / h, 4), 'cleared': cleared, 'source': f'{im.width}x{im.height} px; {note}'}
json.dump(manifest, open(mf, 'w'), indent=1)
print('wrote', slug, size, '-> manifest entry for', person)
