"""Tutorial Episode 1, scene Fix ("And one kind of cell works early"): the CSV cell the film shows, run from its text.
python3 -I demos/spark/ep01_csv.py          (about half a minute; writes public/spark01/csv.json for the film)

ep01_checks.py (section 3) checks the claim itself with spark.read.option(...).csv(path). This runs the same read as the
notebook cell the film shows, so the code on screen is the code that ran. Only the file name in quotes is swapped for the
CSV copy of the archive under out/demo-data/ (300,000 receipts in 4 files), as ep01_checks.py swaps "receipts". It writes
nothing but csv.json: ui.json, and every figure the other scenes draw, is untouched.

Result on 16 December 2026 (PySpark 4.3.0, local[4]): see csv.json; every run read the whole file (2 jobs, all records)
before any action, only to work out the columns' types."""
import json, os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))   # works under python3 -I too
from common import spark as start, receipts, snapshot, since, ROOT

CELL = 'raw = spark.read.csv(\n    "receipts.csv",\n    header=True, inferSchema=True)'   # no line longer than 44 characters

spark = start()
pq, csv = receipts(spark, first=True)   # the archive this episode drew (see common.py)
runs = []
for r in range(1, 5):                     # the first run is cold; the film draws the last
    ns = {'spark': spark}
    snap = snapshot(); t = time.time()
    exec(CELL.replace('"receipts.csv"', repr(csv)), ns)
    c = {'seconds': round(time.time() - t, 3), **since(snap)}
    runs.append(c)
    print(f'run {r}: {c["seconds"]:.2f} s | jobs {c["jobs"]} (stages run {c["stagesRun"]}) | tasks {c["tasks"]} | records read {c["recordsRead"]:,}')
last = runs[-1]
fig = {'made': time.strftime('%Y-%m-%d'), 'code': CELL, 'seconds': last['seconds'], 'jobs': last['jobs'], 'tasks': last['tasks'],
       'recordsRead': last['recordsRead'], 'runs': [x['seconds'] for x in runs]}
path = os.path.join(ROOT, 'public', 'spark01', 'csv.json')
json.dump(fig, open(path, 'w'), indent=1)
print('wrote', os.path.relpath(path, ROOT))
