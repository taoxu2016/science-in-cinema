"""Tutorial Episode 3: the by-store copy as the run wrote it, folder by folder. Writes public/spark03/folders.json.
python3 -I demos/spark/ep03_folders.py          (a second; run it after ep03_checks.py, which writes the copy)

Scene Files draws the copy ep03_checks.py wrote with partitionBy("store") as it lies on disk: 2,000 folders, each with
the four files the write's four tasks wrote into it, every file at its own size. It draws the write filling the folders
in the order its tasks wrote them, and the listing job visiting them in the order it listed them. ui.json saved the
copy's totals, not its folders; this reads the folders themselves (no Spark: only the files the run left).

The orders, and why they are the run's:
- The write: its plan sorted each task's rows by store before writing (ui.json byStoreWrite.sql: Sort [store ASC],
  local to each task), so every task wrote the folders in the order of their names, as strings (S-0, S-1, S-10, S-100,
  S-1000, ...). The film lays the folders out in that order, row after row.
- The listing: Spark lists the copy's top folder, then runs one task for each folder it found, in the order the file
  system returned them. That order is the directory's own (os.listdir reads it the same way Java's File.list does, and
  the folder is unchanged since the run). ui.json's job 42 names the first folder it listed; check 3 compares them.

Checks, against public/spark03/ui.json (the run the film draws): the copy is the one the run wrote (2,000 folders, 8,000
files, its total, smallest and largest file), every folder holds one file from each of the write's four tasks, the first
folder listed is the one the run's listing job names, the plan sorted by store, and Spark's rule packs the 8,000 files
into the 250 pieces of 32 the run read, each with less than a quarter of a megabyte of receipts.
If a check fails, the copy has changed since ui.json was saved: run ep03_checks.py again, then this.

Result on 17 December 2026: 6 of 6 checks passed. Each piece holds 132 to 221 KiB of files (32 files of 3.8 to 7.5 KiB)
and is counted as 128 MiB, nearly all of it opening cost."""
import json, os, re

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
COPY = os.path.join(ROOT, 'out', 'demo-data', 'ep03_by_store')
UI = json.load(open(os.path.join(ROOT, 'public', 'spark03', 'ui.json')))
OUT = os.path.join(ROOT, 'public', 'spark03', 'folders.json')
MB = 1024 * 1024


def rule(sizes, cores, max_bytes=128 * MB, open_cost=4 * MB):
    """ep03_pieces.py's rule() (ep03_checks.py's, returning the pieces): Spark 4.3's FilePartition.maxSplitBytes, then
    getFilePartitions (largest first; a file goes in if its own bytes fit, and only then does its opening cost count)."""
    total = sum(s + open_cost for s in sizes)
    split = min(max_bytes, max(open_cost, total // cores))
    chunks = []
    for s in sizes:
        off = 0
        while off < s: chunks.append(min(split, s - off)); off += split
    pieces, cur, now = [], [], 0
    for c in sorted(chunks, reverse=True):
        if cur and now + c > split: pieces.append(cur); cur, now = [], 0
        cur.append(c); now += c + open_cost
    if cur: pieces.append(cur)
    return split, pieces


checks = []
def check(name, ok, detail=''):
    checks.append({'check': name, 'ok': bool(ok), 'detail': detail}); print(('  ok  ' if ok else '  NO  ') + name, detail)

# the folders in the order the file system lists them (hidden files and _SUCCESS are not folders: Spark skips them too)
listed = [d for d in os.listdir(COPY) if d.startswith('store=') and os.path.isdir(os.path.join(COPY, d))]
grid = sorted(listed)                                   # by name, as strings: the order the write's tasks wrote them
sizes, parts_ok = [], True
for d in grid:
    files = sorted(f for f in os.listdir(os.path.join(COPY, d)) if f.endswith('.parquet'))
    tasks = [int(re.match(r'part-(\d{5})-', f).group(1)) for f in files]
    parts_ok &= tasks == [0, 1, 2, 3]
    sizes.append([os.path.getsize(os.path.join(COPY, d, f)) for f in files])
every = [b for s in sizes for b in s]
F = UI['byStoreFiles']
check('the copy the run wrote: its folders and files', len(grid) == F['folders'] and len(every) == F['files'], f'{len(grid):,} folders, {len(every):,} files')
check('the copy the run wrote: its bytes', sum(every) == F['total'] and min(every) == F['min'] and max(every) == F['max'],
      f'{sum(every):,} bytes, {min(every):,} to {max(every):,} a file')
first = re.search(r'/(store=[^,/]+),', UI['byStoreCount']['jobs'][0]['uiDescription']).group(1)
check("the listing's order: its first folder is the one the run's job 42 names", listed[0] == first, first)
check("every folder holds one file from each of the write's four tasks (part-00000 to part-00003)", parts_ok)
sort = [n['desc'] for q in UI['byStoreWrite']['sql'] for n in q['nodes'] if n['name'] == 'Sort']
check("the write's plan sorted each task's rows by store", len(sort) == 1 and sort[0].startswith('Sort [store') and 'ASC' in sort[0], sort[0] if sort else '')
split, pieces = rule(sorted(every, reverse=True), 4)
R = F['rule']
check("Spark's rule: 250 pieces of 32 files, as the run read them, each under a quarter of a megabyte",
      split == R['split'] and [len(p) for p in pieces] == R['piecesFiles'] and [sum(p) for p in pieces] == R['piecesBytes']
      and max(sum(p) for p in pieces) < MB / 4,
      f'aim {split / MB:.0f} MiB; {min(sum(p) for p in pieces) / 1024:.0f} to {max(sum(p) for p in pieces) / 1024:.0f} KiB of files a piece')

json.dump({
    'made': '17 December 2026, by demos/spark/ep03_folders.py, from the copy ep03_checks.py wrote (out/demo-data/ep03_by_store)',
    'grid': 'the folders sorted by name, as strings (S-0, S-1, S-10, S-100, ...): the order the write\'s tasks wrote them',
    'first': grid[0], 'last': grid[-1], 'firstListed': listed[0],
    'sizes': sizes,                                     # each folder's four files in bytes, by the task that wrote it (part-0000k)
    'listed': [grid.index(d) for d in listed],          # the listing job's tasks in order: the folder (its place in `grid`) each listed
    'checks': checks,
}, open(OUT, 'w'), separators=(',', ':'))
print(f'{sum(c["ok"] for c in checks)} of {len(checks)} checks passed; wrote {os.path.relpath(OUT, ROOT)} ({os.path.getsize(OUT):,} bytes)')
