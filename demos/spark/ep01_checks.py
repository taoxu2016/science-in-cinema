"""Tutorial Episode 1 ("Why is my Spark notebook fast until the last cell?"): what the demo really does.
python3 -I demos/spark/ep01_checks.py

Results on 16 December 2026 (PySpark 4.3.0, local[4], 4,000,000 receipts, 400,000 of them in 2025):
- read + filter + withColumn(regex): 0.20 s. The Parquet read itself ran one small job (1 task).
- count(): reads one column (year) and never runs the regex. write(): reads all five and runs it. Both read the
  source again. Warm timings: count() 0.27 s, write() 1.70 s; a count() whose filter uses the regex column 0.95 s.
  So "every action replays the whole pipeline" is wrong: every action replans, and replays what it needs, from the source.
- read.csv with inferSchema: a job of 2 stages that reads the whole file before any action.
- groupBy over 200 shuffle partitions: 1 task after the shuffle with AQE on (the default), 200 with it off."""
import shutil, time, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))   # works under python3 -I too
from pyspark.sql import functions as F
from common import spark, receipts, mark, report, scan_columns, DATA

s = spark(**{'spark.sql.shuffle.partitions': '200'})
pq, csv = receipts(s)

b = mark(); t = time.time()
df = s.read.parquet(pq).filter(F.col('year') == 2025).withColumn('ref', F.regexp_extract('note', r'ref:([0-9a-f]{12})', 1))
print(f'transformations: {time.time() - t:.2f} s'); report('read + filter + withColumn', b)

print('count() reads', scan_columns(df.groupBy().count()))
print('write() reads', scan_columns(df))
out = os.path.join(DATA, 'out')
for run in (1, 2):
    b = mark(); t = time.time(); n = df.count(); a = time.time() - t; report(f'run {run} count() = {n:,} in {a:.2f} s', b)
    b = mark(); t = time.time(); shutil.rmtree(out, ignore_errors=True); df.write.parquet(out); report(f'run {run} write() in {time.time() - t:.2f} s', b)
    t = time.time(); df.filter(F.col('ref') != '').count(); print(f'run {run} count() with a filter on ref: {time.time() - t:.2f} s')

b = mark(); s.read.option('header', True).option('inferSchema', True).csv(csv); report('read.csv(inferSchema), before any action', b)
for aqe in ('true', 'false'):
    s.conf.set('spark.sql.adaptive.enabled', aqe)
    b = mark(); df.groupBy('store').agg(F.sum('amount')).collect(); report(f'groupBy(store) with AQE {aqe}', b)
