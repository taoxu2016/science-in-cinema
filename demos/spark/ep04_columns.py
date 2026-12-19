"""Tutorial Episode 4: 2025's own files, column by column. Writes public/spark04/columns.json.
python3 -I demos/spark/ep04_columns.py          (a second; no Spark; run it after ep04_checks.py, which uses this archive)

Scene Cost compares the shuffles with "the thirty megabytes the year takes in its own files", then says "Spark already
leaves out the columns and rows your query never uses". It draws 2025's files as a square of their bytes, cut into its
columns as Parquet stores them: each file holds every column for its rows, each column as a chunk of compressed bytes.
ui.json saved the files' total (crossing.year2025Bytes), not their columns; this reads the files' own footers (no Spark,
only pyarrow), as `parquet-tools` would. The totals' query reads two of the four columns, store and amount (ui.json
leftOut: the read schema of a query on the totals' columns is struct<store:string,amount:decimal(8,2)>).

Checks, against public/spark04/ui.json (the run the film draws): the archive is the one the run read (the folder of 2025
holds 8 files and exactly crossing.year2025Bytes bytes); the columns are the ones the run's files hold, in order
(wholeFiles.columns, the year being a folder, not a column); every file holds every column.
If a check fails, the archive has changed since ui.json was saved: run ep04_checks.py again, then this.

Result on 18 December 2026: 3 of 3 checks passed. 2025's 8 files hold 32,003,638 bytes: its columns' chunks are id
1,976,853, store 617,250, amount 1,020,005 and note 28,372,187 bytes (6.2%, 1.9%, 3.2% and 88.7% of 31,986,295); the
other 17,343 bytes are the files' footers. So the two columns the totals read are 5.1% of the year's bytes."""
import glob, json, os

import pyarrow.parquet as pq

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
YEAR = os.path.join(ROOT, 'out', 'demo-data', 'receipts_by_year_v2', 'year=2025')
UI = json.load(open(os.path.join(ROOT, 'public', 'spark04', 'ui.json')))
OUT = os.path.join(ROOT, 'public', 'spark04', 'columns.json')

files = sorted(glob.glob(os.path.join(YEAR, '*.parquet')))
on_disk = sum(os.path.getsize(f) for f in files)
names, per_file = None, []
for f in files:
    md = pq.ParquetFile(f).metadata
    cols = {}
    for g in range(md.num_row_groups):
        rg = md.row_group(g)
        for c in range(rg.num_columns):
            col = rg.column(c)
            cols[col.path_in_schema] = cols.get(col.path_in_schema, 0) + col.total_compressed_size
    names = names or list(cols)
    per_file.append(cols)
total = {n: sum(p.get(n, 0) for p in per_file) for n in names}

checks = [
    ('the folder of 2025 holds 8 files and the bytes the run counted', len(files) == 8 and on_disk == UI['crossing']['year2025Bytes']),
    ('the columns are the run\'s, in order (the year is a folder)', names == [c for c in UI['wholeFiles']['columns'] if c != 'year']),
    ('every file holds every column', all(list(p) == names and all(v > 0 for v in p.values()) for p in per_file)),
]
for name, ok in checks: print(('PASS ' if ok else 'FAIL ') + name)
print(f'{sum(ok for _, ok in checks)} of {len(checks)} checks passed')
if not all(ok for _, ok in checks): raise SystemExit(1)

chunks = sum(total.values())
for n in names: print(f'{n:8s} {total[n]:>11,} B  {100 * total[n] / chunks:5.1f}%')
print(f'footers  {on_disk - chunks:>11,} B; files {on_disk:,} B')
json.dump({'year': 2025, 'files': len(files), 'bytes': on_disk, 'columns': [{'name': n, 'bytes': total[n]} for n in names]},
          open(OUT, 'w'), indent=1)
print('wrote', os.path.relpath(OUT, ROOT))
