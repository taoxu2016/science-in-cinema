"""Tutorial Episode 3: which file went into which piece, for all ten years. Writes public/spark03/pieces.json.
python3 -I demos/spark/ep03_pieces.py          (about a minute; run it after ep03_checks.py)

Scene Pieces draws all ten years' eighty files packed into five pieces of sixteen, each file flying from its own drawer
to its own piece. ep03_checks.py saved how many files each piece read (filesPerPiece), not which; this asks Spark itself.
It reads the archive ep03_checks.py read, in local mode on 4 cores: the packing depends only on the files' sizes, the
settings and the default parallelism (4, as on the cluster of ui.json), so the pieces are the cluster's.

Checks, against public/spark03/ui.json (the run the film draws): the archive is the same (all ten years' total bytes and
2025's eight sizes), 4 cores give 5 pieces of 16 files as the cluster's count did, 2025 alone gives the pieces the
cluster's count read (ui.json count.pieces), and Spark's pieces are the ones ep03_checks.py's rule() packs, file by file.
If a check fails, the archive has changed since ui.json was saved: run ep03_checks.py again, then this.

Result on 17 December 2026 (PySpark 4.3.0, Java 21): 6 of 6 checks passed. Each of the five pieces holds files of eight to
ten years: Spark packs the files by size, largest first, whatever their folder."""
import glob, json, os, sys
from collections import defaultdict
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))   # works under python3 -I too
import pyspark
from pyspark.sql.functions import input_file_name, spark_partition_id
from common import receipts, spark, ROOT

MB = 1024 * 1024
UI = json.load(open(os.path.join(ROOT, 'public', 'spark03', 'ui.json')))
OUT = os.path.join(ROOT, 'public', 'spark03', 'pieces.json')


def rule(sizes, cores, max_bytes=128 * MB, open_cost=4 * MB):
    """ep03_checks.py's rule(), returning the pieces themselves (lists of byte counts, largest first): Spark 4.3's
    FilePartition.maxSplitBytes, then getFilePartitions (a file goes in if its own bytes fit; its opening cost counts after)."""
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


def read_pieces(s, path):
    """Which file each piece of a read of `path` read: [[{year, file, bytes}, ...], ...], each piece's files largest first."""
    rows = (s.read.parquet(path).select(spark_partition_id().alias('piece'), input_file_name().alias('file'))
            .groupBy('piece', 'file').count().collect())
    out = defaultdict(list)
    for r in rows:
        f = r['file'].replace('file://', '')
        year = int(f.split('year=')[1].split('/')[0]) if 'year=' in f else 2025
        out[r['piece']].append({'year': year, 'file': os.path.basename(f), 'bytes': os.path.getsize(f), 'rows': r['count']})
    return [sorted(out[k], key=lambda x: -x['bytes']) for k in sorted(out)]


s = spark(4)                                   # local[4]: the defaults of ep03_checks.py's sessions
pq, _ = receipts(s)
sizes = {y: sorted((os.path.getsize(f) for f in glob.glob(f'{pq}/year={y}/*.parquet')), reverse=True) for y in range(2016, 2026)}
every = sorted((b for y in sizes for b in sizes[y]), reverse=True)
checks = []
def check(name, ok, detail=''):
    checks.append({'check': name, 'ok': bool(ok), 'detail': detail}); print(('  ok  ' if ok else '  NO  ') + name, detail)

print(f'PySpark {pyspark.__version__}, default parallelism {s.sparkContext.defaultParallelism}')
check('the archive ui.json drew: all ten years', sum(every) == UI['allYears']['total'] and len(every) == UI['allYears']['files'],
      f'{len(every)} files, {sum(every):,} bytes')
check("the archive ui.json drew: 2025's eight sizes", sizes[2025] == UI['year2025']['bytes'])
check('4 cores, as on the cluster', s.sparkContext.defaultParallelism == 4)

every_pieces = read_pieces(s, pq)
counts = [len(p) for p in every_pieces]
check('all ten years: five pieces of sixteen, as the cluster read them', counts == UI['allYearsCount']['filesPerPiece'], str(counts))
split, model = rule(every, 4)
check("Spark's pieces are rule()'s, file by file", [[x['bytes'] for x in p] for p in every_pieces] == model,
      f'aim {split / MB:.1f} MiB a piece')
y25 = read_pieces(s, f'{pq}/year=2025')
drawn = defaultdict(set)
for x in UI['count']['pieces']: drawn[x['piece']].add(x['file'])
check("2025: the pieces the cluster's count read", [set(x['file'] for x in p) for p in y25] == [drawn[k] for k in sorted(drawn)])
for k, p in enumerate(every_pieces):
    years = sorted({x['year'] for x in p})
    print(f'   piece {k}: {len(p)} files, {sum(x["bytes"] for x in p) / MB:.2f} MiB of bytes, '
          f'{(sum(x["bytes"] for x in p) + len(p) * 4 * MB) / MB:.2f} MiB counted, years {years[0]} to {years[-1]} ({len(years)} of them)')

json.dump({'made': __import__('datetime').date.today().isoformat(), 'pyspark': pyspark.__version__, 'cores': 4,
           'split': split, 'openCost': 4 * MB, 'byYear': {str(y): sizes[y] for y in sizes},
           'pieces': [[{'year': x['year'], 'file': x['file'], 'bytes': x['bytes']} for x in p] for p in every_pieces],
           'checks': checks}, open(OUT, 'w'), indent=1)
print(f'{sum(c["ok"] for c in checks)} of {len(checks)} checks passed; wrote {os.path.relpath(OUT, ROOT)}')
s.stop()
sys.exit(0 if all(c['ok'] for c in checks) else 1)
