"""A stand-in card for someone with no usable photograph: the title page of their key paper,
typeset here from its citation (title, author, affiliation, journal, date). Body text is drawn
as grey bars, not reproduced. Writes the same three layers as make_cutout.py.

python3 scripts/make_document_card.py public/portraits codd "Edgar F. Codd"
The slug picks the card from CARDS below; add an entry for a new one."""
import json, os, random, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

out, slug, person = sys.argv[1:4]
CARDS = {
    'codd': {
        'journal': 'COMMUNICATIONS OF THE ACM', 'date': 'JUNE 1970', 'page': '377', 'seed': 1970,
        'title': ['A Relational Model', 'of Data for Large', 'Shared Data Banks'],
        'author': 'E. F. CODD', 'affiliation': 'IBM Research Laboratory, San Jose, California',
        'source': 'the 1970 paper',
    },
    'cocke': {                                           # his Turing Award lecture: Communications of the ACM 31(3), March 1988, pp. 250-253
        'journal': 'COMMUNICATIONS OF THE ACM', 'date': 'MARCH 1988', 'page': '250', 'seed': 1988,
        'title': ['The Search for', 'Performance in', 'Scientific Processors'],
        'author': 'JOHN COCKE', 'affiliation': 'The Turing Award Lecture',
        'source': 'his 1988 Turing Award lecture',
    },
    'case1980': {                                        # Computer Architecture News 8(6), October 1980, pp. 25-33
        'journal': 'COMPUTER ARCHITECTURE NEWS', 'date': 'OCTOBER 1980', 'page': '25', 'seed': 1980,
        'title': ['The Case for the', 'Reduced Instruction', 'Set Computer'],
        'author': ['DAVID A. PATTERSON', 'DAVID R. DITZEL'], 'affiliation': ['University of California, Berkeley', 'Bell Laboratories'],
        'source': 'the 1980 paper',
    },
    'reply1980': {                                       # the reply printed straight after it: the same issue, pp. 34-38
        'journal': 'COMPUTER ARCHITECTURE NEWS', 'date': 'OCTOBER 1980', 'page': '34', 'seed': 1981,
        'title': ['Comments on', '\u201cThe Case for the', 'Reduced Instruction', 'Set Computer\u201d'],
        'author': ['DOUGLAS W. CLARK', 'WILLIAM D. STRECKER'], 'affiliation': ['Digital Equipment Corporation'],
        'source': 'the 1980 reply',
    },
    'test1991': {                                        # ASPLOS-IV, April 1991, pp. 310-319
        'journal': 'ASPLOS-IV', 'date': 'APRIL 1991', 'page': '310', 'seed': 1991,
        'title': ['Performance from', 'Architecture:', 'Comparing a RISC', 'and a CISC with', 'Similar Hardware', 'Organization'],
        'author': ['DILEEP BHANDARKAR', 'DOUGLAS W. CLARK'], 'affiliation': ['Digital Equipment Corporation'],
        'source': 'the 1991 paper',
    },
    # Spark series, Episode 0 (no photographs in that series: people are names in type, their work a drawn title page)
    'mr2008': {                                          # a post on the blog The Database Column, 17 January 2008 (no page number: it is not a journal)
        'journal': 'THE DATABASE COLUMN', 'date': 'JANUARY 2008', 'page': '', 'seed': 2008,
        'title': ['MapReduce:', 'A major step', 'backwards'],
        'author': ['DAVID J. DEWITT', 'MICHAEL STONEBRAKER'], 'affiliation': [],
        'source': 'the 2008 post',
    },
    'spark2010': {                                       # HotCloud '10 (USENIX), June 2010; also UC Berkeley tech report UCB/EECS-2010-53, May 2010
        'journal': 'HOTCLOUD 2010', 'date': 'JUNE 2010', 'page': '', 'seed': 2010,
        'title': ['Spark: Cluster', 'Computing with', 'Working Sets'],
        'author': ['M. ZAHARIA, M. CHOWDHURY,', 'M. J. FRANKLIN, S. SHENKER,', 'I. STOICA'], 'affiliation': ['University of California, Berkeley'],
        'source': 'the 2010 paper',
    },
}
CARD = CARDS[slug]

def font(pattern, size):
    try:
        return ImageFont.truetype(subprocess.run(['fc-match', '-f', '%{file}', pattern], capture_output=True, text=True).stdout, size)
    except Exception:
        return ImageFont.load_default(size)

W, H, M = 1100, 1500, 96
page = Image.new('L', (W, H), 224)
d = ImageDraw.Draw(page)
size = 112                                               # the title is set as large as its longest line allows
while max(font('Crimson Text:semibold', size).getlength(line) for line in CARD['title']) > W - 2 * M: size -= 4
sans, serif, serif_b, ital = font('DM Sans:medium', 30), font('Crimson Text', 40), font('Crimson Text:semibold', size), font('Crimson Text:italic', 40)
d.text((M, 84), CARD['journal'], font=sans, fill=70)
d.text((W - M, 84), CARD['date'], font=sans, fill=70, anchor='ra')
d.line([M, 136, W - M, 136], fill=90, width=3)
y = 196
for line in CARD['title']:
    d.text((M, y), line, font=serif_b, fill=20); y += round(size * 122 / 112)
y += 26
lines = lambda x: x if isinstance(x, list) else [x]
for line in lines(CARD['author']): d.text((M, y), line, font=font('DM Sans:medium', 44), fill=40); y += 56
y += 14
for line in lines(CARD['affiliation']): d.text((M, y), line, font=ital, fill=70); y += 50
y += 42
d.line([M, y, W - M, y], fill=150, width=2); y += 44
r = random.Random(CARD['seed'])                                  # two columns of "text": bars, not words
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
                    'kind': 'document', 'source': f"Drawn for the series: title page typeset from the citation of {CARD['source']}. Not a photograph."}
json.dump(manifest, open(mf, 'w'), indent=1)
print('wrote', slug, sheet.size, '-> manifest entry for', person)
