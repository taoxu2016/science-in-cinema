"""A stand-in card for someone with no usable photograph: the title page of their key paper,
typeset here from its citation (title, author, affiliation, journal, date). Body text is drawn
as grey bars, not reproduced. Writes the same three layers as make_cutout.py.

python3 scripts/make_document_card.py public/portraits codd "Edgar F. Codd"
Edit CARD below for a different person."""
import json, os, random, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

out, slug, person = sys.argv[1:4]
CARD = {
    'journal': 'COMMUNICATIONS OF THE ACM', 'date': 'JUNE 1970', 'page': '377',
    'title': ['A Relational Model', 'of Data for Large', 'Shared Data Banks'],
    'author': 'E. F. CODD', 'affiliation': 'IBM Research Laboratory, San Jose, California',
}

def font(pattern, size):
    try:
        return ImageFont.truetype(subprocess.run(['fc-match', '-f', '%{file}', pattern], capture_output=True, text=True).stdout, size)
    except Exception:
        return ImageFont.load_default(size)

W, H, M = 1100, 1500, 96
page = Image.new('L', (W, H), 224)
d = ImageDraw.Draw(page)
sans, serif, serif_b, ital = font('DM Sans:medium', 30), font('Crimson Text', 40), font('Crimson Text:semibold', 112), font('Crimson Text:italic', 40)
d.text((M, 84), CARD['journal'], font=sans, fill=70)
d.text((W - M, 84), CARD['date'], font=sans, fill=70, anchor='ra')
d.line([M, 136, W - M, 136], fill=90, width=3)
y = 196
for line in CARD['title']:
    d.text((M, y), line, font=serif_b, fill=20); y += 122
y += 26
d.text((M, y), CARD['author'], font=font('DM Sans:medium', 44), fill=40); y += 70
d.text((M, y), CARD['affiliation'], font=ital, fill=70); y += 92
d.line([M, y, W - M, y], fill=150, width=2); y += 44
r = random.Random(1970)                                  # two columns of "text": bars, not words
colw = (W - 2 * M - 48) // 2
for col in range(2):
    x, yy = M + col * (colw + 48), y
    while yy < H - 130:
        n = r.randint(4, 9)
        for k in range(n):
            if yy >= H - 130: break
            w = colw if k < n - 1 else int(colw * r.uniform(0.35, 0.85))
            d.rectangle([x + (26 if k == 0 else 0), yy, x + w, yy + 9], fill=168)
            yy += 23
        yy += 20
d.text((W // 2, H - 84), CARD['page'], font=sans, fill=90, anchor='ma')
g = np.asarray(page).astype(np.float32) + np.random.default_rng(7).normal(0, 2.5, (H, W))   # paper grain

# set the page on a transparent canvas, a few degrees off square, so it reads as an object
PAD = 110
sheet = Image.new('RGBA', (W + 2 * PAD, H + 2 * PAD), (0, 0, 0, 0))
px = np.clip(g, 0, 255).astype(np.uint8)
sheet.paste(Image.fromarray(np.dstack([px, px, px, np.full_like(px, 255)]), 'RGBA'), (PAD, PAD))
sheet = sheet.rotate(-3.5, resample=Image.BICUBIC, expand=False)
sheet.save(f'{out}/{slug}_cutout.png')

a = np.asarray(sheet.split()[3]).astype(np.float32) / 255
blur = np.asarray(Image.fromarray((a * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(22))).astype(np.float32) / 255
ring = np.clip(blur * (1 - 0.85 * a), 0, 1)
ring = (ring / ring.max() * 255).astype(np.uint8)
Image.fromarray(np.dstack([np.full_like(ring, 255)] * 3 + [ring]), 'RGBA').resize((sheet.width // 2, sheet.height // 2), Image.BILINEAR).save(f'{out}/{slug}_rim.png')

PW, PH = 1280, 960
yy, xx = np.mgrid[0:PH, 0:PW].astype(np.float32)
vig = np.clip(1 - 0.8 * (((xx - PW / 2) / (PW / 2)) ** 2 + ((yy - PH / 2) / (PH / 2)) ** 2), 0.04, 1)
plate = (np.full((PH, PW), 90, np.float32) + np.random.default_rng(5).normal(0, 3, (PH, PW))) * 0.5 * vig
Image.fromarray(np.clip(plate, 0, 255).astype(np.uint8)).convert('RGB').save(f'{out}/{slug}_plate.jpg', quality=90)

mf = f'{out}/manifest.json'
manifest = json.load(open(mf)) if os.path.exists(mf) else {}
manifest[person] = {'slug': slug, 'dir': os.path.basename(os.path.normpath(out)), 'aspect': round(sheet.width / sheet.height, 4), 'cleared': True,
                    'kind': 'document', 'source': 'Drawn for the series: title page typeset from the citation of the 1970 paper. Not a photograph.'}
json.dump(manifest, open(mf, 'w'), indent=1)
print('wrote', slug, sheet.size, '-> manifest entry for', person)
