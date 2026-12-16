"""Stand-in portraits, so the older films can be drawn in a workspace that has no photographs.

    python3 scripts/standin_portraits.py make      # a plain grey stand-in for every portrait a film names but that is missing
    python3 scripts/standin_portraits.py remove    # delete exactly the files `make` wrote

Why: real photographs never enter git, and the Spark series uses none. But `bench/same.mjs` must still draw
episodes 1 to 3 before and after any change to the shared model, to prove them unchanged, and their scenes load
public/portraits/<name>_cutout.png and _rim.png. Draw BOTH sides of a comparison with the same stand-ins (make them
once, draw, change the code, draw again, compare, then remove). The stand-ins are identical on every run.
The files written are listed in public/portraits/STANDINS.txt; `remove` deletes those and nothing else."""
import pathlib, re, sys
from PIL import Image, ImageDraw

ROOT = pathlib.Path(__file__).resolve().parent.parent
DIR, LIST = ROOT / 'public' / 'portraits', ROOT / 'public' / 'portraits' / 'STANDINS.txt'

def names():
    found = set()
    for f in (ROOT / 'src' / 'films').rglob('*.ts'):
        t = f.read_text()
        found |= set(re.findall(r"portraits/([a-z0-9_]+)", t))
        found |= set(re.findall(r"image: '([a-z0-9_]+)'", t))
    return sorted(found)

def make():
    if LIST.exists(): sys.exit('Stand-ins are already in place (public/portraits/STANDINS.txt). Run `remove` first.')
    written = []
    for n in names():
        if (DIR / f'{n}_cutout.png').exists(): continue
        w, h = 600, 800
        cut = Image.new('RGBA', (w, h), (0, 0, 0, 0)); d = ImageDraw.Draw(cut)
        d.ellipse((190, 120, 410, 380), fill=(120, 120, 120, 255)); d.rectangle((110, 420, 490, 800), fill=(120, 120, 120, 255))
        rim = Image.new('RGBA', (w, h), (0, 0, 0, 0)); ImageDraw.Draw(rim).rectangle((100, 110, 500, 800), outline=(255, 255, 255, 160), width=6)
        plate = Image.new('RGB', (w, h), (40, 40, 40))
        for name, img in ((f'{n}_cutout.png', cut), (f'{n}_rim.png', rim), (f'{n}_plate.jpg', plate)):
            if (DIR / name).exists(): continue
            img.save(DIR / name, quality=90) if name.endswith('.jpg') else img.save(DIR / name)
            written.append(name)
    LIST.write_text(''.join(x + '\n' for x in written))
    print(f'{len(written)} stand-in files for: ' + ', '.join(sorted({x.rsplit("_", 1)[0] for x in written})))

def remove():
    if not LIST.exists(): sys.exit('No stand-ins listed (public/portraits/STANDINS.txt).')
    gone = [x for x in LIST.read_text().split() if (DIR / x).exists()]
    for x in gone: (DIR / x).unlink()
    LIST.unlink(); print(f'removed {len(gone)} stand-in files')

if __name__ == '__main__':
    {'make': make, 'remove': remove}.get(sys.argv[1] if len(sys.argv) > 1 else '', lambda: sys.exit(__doc__))()
