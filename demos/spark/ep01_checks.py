"""Tutorial Episode 1 ("Why is my Spark notebook fast until the last cell?"): what the demo really does.
python3 -I demos/spark/ep01_checks.py          (about 1 minute; writes public/spark01/ui.json for the film)

The notebook's cells are kept as text in CELLS and run with exec(), so the code the film shows is the code that ran.
Only the folder names in quotes are swapped for the real folders under out/demo-data/.

Results on 16 December 2026 (PySpark 4.3.0, local[4], 4,000,000 receipts split by year, 400,000 in 2025, 8 files):
- Cells 1 to 3 together: 0.09 to 0.14 s. The read runs one tiny job (1 task, no records); filter and withColumn run
  nothing and add no SQL entry. The write: 0.62 to 0.92 s once Spark is warm (1.21 and 2.95 s on two first, cold runs),
  1 job, 4 tasks, 400,000 records, 1 of 10 year folders. The film draws the last run: 0.07, 0.01, 0.01 and 0.84 s.
- Each action is exactly one entry in the SQL / DataFrame tab. In the Jobs tab, count() is 2 jobs (2 stages run,
  1 skipped, with AQE on); write() is 1.
- count() reads no column (ReadSchema struct<>) and never runs the regex: 0.10 to 0.23 s. write() reads id, store,
  amount and note (the note is 89% of 2025's bytes: 27.1 of 30.4 MiB) and runs the regex. Both go back to the files.
- The SQL tab's "size of files read" is 30.3 MiB for BOTH actions: it counts the files opened, not the bytes read.
  Show what each action reads with its ReadSchema, never with that figure.
- read.csv with inferSchema, before any action: 2 jobs, 300,005 records read, 1.42 s.
- Persist does not always pay: a store summary used by two actions was 1.8x to 1.9x as fast persisted with 4 shuffle
  partitions, and 2.6x to 3.1x as slow with the default 200 (three runs). Episode 08's subject.
- groupBy(store): AQE on, tasks [4, 1]; AQE off, tasks [4, 200] (for episode 02).
Timings vary by tenths from run to run; the film draws the last (warm) run saved in public/spark01/ui.json.
Rerun after any change here, and take every number in the script from what it prints."""
import json, os, shutil, statistics, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))   # works under python3 -I too
import pyspark
from pyspark.sql.functions import col, regexp_extract, desc, sum as sum_, countDistinct
from common import spark as start, receipts, snapshot, since, scan_columns, DATA, ROOT

spark = start(**{'spark.sql.shuffle.partitions': '200'})   # 200 is Spark's default; stated for the record
pq, csv = receipts(spark)
OUT = os.path.join(DATA, 'receipts_2025')

# The notebook as the film shows it (Episode 1, scenes Cells and Again).
CELLS = [                 # no line longer than 44 characters: the film's notebook is 780 px wide (16 December 2026)
    'receipts = spark.read.parquet("receipts")',
    'y2025 = receipts.filter(col("year") == 2025)',
    'clean = y2025.withColumn(\n    "ref", regexp_extract(\n        "note", r"ref:(\\w{12})", 1))',
    'clean.write.parquet("receipts_2025")',
]
DEBUG = 'clean.count()'   # the debugging cell added above the write in scene Again


def run_cell(code, ns):
    """Run one cell as a notebook would; return its time and what the Spark UI shows for it."""
    if 'write' in code: shutil.rmtree(OUT, ignore_errors=True)   # the cell writes a fresh folder every time
    real = code.replace('"receipts"', repr(pq)).replace('"receipts_2025"', repr(OUT))
    snap = snapshot(); t = time.time()
    try: value = eval(real, ns)
    except SyntaxError: exec(real, ns); value = None
    return {'code': code, 'seconds': round(time.time() - t, 3), 'value': value, **since(snap)}


def show(c):
    sql = '; '.join(f'SQL entry {q["description"].split(" at ")[0]!r}, {q["durationMs"]} ms, scan {q["scan"]}' for q in c['sql'])
    print(f'  {c["seconds"]:.2f} s | jobs {c["jobs"]} (stages run {c["stagesRun"]}, skipped {c["stagesSkipped"]}, '
          f'tasks {c["tasks"]}) | records read {c["recordsRead"]:,} | SQL entries {len(c["sql"])}'
          + (f' | value {c["value"]:,}' if isinstance(c["value"], int) else ''))
    if sql: print('   ', sql)


def notebook(cells, runs=3):
    """Run the cells top to bottom `runs` times, each time from fresh DataFrames; return the last run (warm)."""
    for r in range(1, runs + 1):
        ns = {'spark': spark, 'col': col, 'regexp_extract': regexp_extract}
        print(f'run {r}:')
        out = []
        for code in cells:
            c = run_cell(code, ns); out.append(c)
            print('  ' + code.split('\n')[0][:60]); show(c)
    return out, ns


print('== 1. The notebook, four cells')
plain, ns = notebook(CELLS)
print('== 2. The same notebook with a debugging count() above the write')
debug, ns = notebook(CELLS[:3] + [DEBUG] + CELLS[3:])
clean = ns['clean']
reads = {'count': scan_columns(clean.groupBy().count()), 'write': scan_columns(clean)}
print('count() reads', reads['count'], '| write() reads', reads['write'])

print('== 3. read.csv with inferSchema, before any action')
snap = snapshot(); t = time.time(); spark.read.option('header', True).option('inferSchema', True).csv(csv)
c = {'seconds': round(time.time() - t, 3), 'value': None, **since(snap)}; show(c); csv_fig = c

print('== 4. Persist (for the hand-off to episode 08): a store summary used by two actions, a top 10 and a write')
def summary(df):
    return df.groupBy('store').agg(sum_('amount').alias('total'), countDistinct('ref').alias('orders'))
def two_actions(df):
    t = time.time(); df.orderBy(desc('total')).limit(10).collect()
    shutil.rmtree(OUT, ignore_errors=True); df.write.parquet(OUT); return time.time() - t
persist = {}
for parts in ('200', '4'):
    spark.conf.set('spark.sql.shuffle.partitions', parts)
    for how in ('plain', 'persisted'):
        times = []
        for _ in range(3):
            df = summary(clean)
            if how == 'persisted': df = df.persist()
            times.append(two_actions(df))
            if how == 'persisted': df.unpersist(blocking=True)
        persist[f'{parts} shuffle partitions, {how}'] = round(statistics.median(times), 2)
        print(f'  {parts} shuffle partitions, {how}: median {statistics.median(times):.2f} s of {[round(x, 2) for x in times]}')
for parts in ('200', '4'):
    a, b = persist[f'{parts} shuffle partitions, plain'], persist[f'{parts} shuffle partitions, persisted']
    print(f'  with {parts}: persisted is {a / b:.1f}x as fast' if b < a else f'  with {parts}: persisted is {b / a:.1f}x as slow')
spark.conf.set('spark.sql.shuffle.partitions', '200')

print('== 5. groupBy over 200 shuffle partitions, AQE on (the default) and off (for episode 02)')
aqe = {}
for on in ('true', 'false'):
    spark.conf.set('spark.sql.adaptive.enabled', on)
    snap = snapshot(); clean.groupBy('store').agg(sum_('amount')).collect(); c = since(snap)
    aqe[on] = c['tasks']; print(f'  AQE {on}: jobs {c["jobs"]}, tasks {c["tasks"]}')
spark.conf.set('spark.sql.adaptive.enabled', 'true')

# The figures the film draws: the last (warm) run of each notebook.
strip = lambda cs: [{k: v for k, v in c.items() if k != 'value'} | ({'value': c['value']} if isinstance(c['value'], int) else {}) for c in cs]
fig = {'made': time.strftime('%Y-%m-%d'), 'pyspark': pyspark.__version__, 'master': spark.sparkContext.master,
       'rows': spark.read.parquet(pq).count(), 'rows2025': clean.count(), 'notebook': strip(plain), 'debug': strip(debug),
       'reads': reads, 'csvInferSchema': strip([csv_fig])[0], 'persist': persist, 'aqeTasks': aqe}
path = os.path.join(ROOT, 'public', 'spark01', 'ui.json'); os.makedirs(os.path.dirname(path), exist_ok=True)
json.dump(fig, open(path, 'w'), indent=1)
print('wrote', os.path.relpath(path, ROOT))
