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
pq, csv = receipts(spark, first=True)   # the archive this episode drew (see common.py)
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


def notebook(cells, runs=6):
    """Run the cells top to bottom `runs` times, each time from fresh DataFrames; return the last run (warm). Six runs, because
    a slower machine (16 December 2026, after a restart) needed about five before its times settled."""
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
# Does the run the film draws say what the script says? Cells 1 to 3 "about a tenth of a second" together; the write "most
# of a second" (the cell prints two decimals, so under 0.995 s); the count "about a tenth of a second".
quick, write, count = sum(c['seconds'] for c in plain[:3]), plain[3]['seconds'], debug[3]['seconds']
for ok, what in ((0.05 <= quick <= 0.13, f'cells 1 to 3 together {quick:.2f} s'), (0.5 <= write < 0.995, f'write {write:.2f} s'), (count <= 0.15, f'count {count:.2f} s')):
    print(('  as the script says: ' if ok else '  WARNING, NOT AS THE SCRIPT SAYS: ') + what)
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

ROWS_ALL, ROWS_2025 = spark.read.parquet(pq).count(), clean.count()    # counted before the session below replaces this one
print('== 6. The notebook with its count, in a fresh session: what the Spark UI shows (scenes Proof and Next)')
# A fresh session in the same (warm) JVM, so its UI holds only this run: SQL / DataFrame lists exactly its two queries and
# Jobs exactly its four jobs. SQL query ids carry on across sessions in one JVM; job ids start again at 0.
# A fresh session's first run can come out slow; the first try whose figures are those of a warm run is kept, judged by what
# the UI prints (count under 150 ms: "0.1 s" or less; write under 950 ms: "0.9 s" or less, since 955 ms prints as "1.0 s"),
# as the script says "about a tenth of a second" and "most of a second". Every try is printed and saved.
def ui_duration(ms):
    """A duration as the Spark UI prints it (UIUtils.formatDuration): 18 ms, 0.1 s, 0.9 s, 3 s, 1.5 min."""
    if ms < 100: return f'{int(ms)} ms'
    s = ms / 1000
    if s < 1: return f'{s:.1f} s'
    if s < 60: return f'{s:.0f} s'
    m = s / 60
    return f'{m:.1f} min' if m < 10 else f'{m:.0f} min' if m < 60 else f'{m / 60:.1f} h'
assert [ui_duration(x) for x in (18, 66, 140, 940, 955, 2700)] == ['18 ms', '66 ms', '0.1 s', '0.9 s', '1.0 s', '3 s']   # as the UI printed them (955: rounded up)
tries, session = [], None
for attempt in range(1, 6):
    spark.stop(); time.sleep(2)
    spark = start(**{'spark.sql.shuffle.partitions': '200'})
    ns = {'spark': spark, 'col': col, 'regexp_extract': regexp_extract}
    cells = [run_cell(code, ns) for code in CELLS[:3] + [DEBUG] + CELLS[3:]]
    count_ms, write_ms = cells[3]['sql'][0]['durationMs'], cells[4]['sql'][0]['durationMs']
    tries.append({'count': count_ms, 'write': write_ms}); print(f'  try {attempt}: count {count_ms} ms, write {write_ms} ms')
    if count_ms < 150 and write_ms < 950: break
from common import _get
sql = [q for q in _get('sql?length=1000&details=true&planDescription=true') if q['status'] == 'COMPLETED']
jobs = sorted(_get('jobs'), key=lambda j: j['jobId'])
def node(n):
    return {'id': n['nodeId'], 'name': n['nodeName'], 'metrics': {m['name']: m['value'] for m in n['metrics']}, 'desc': n.get('desc', '')}
session = {'app': spark.sparkContext.appName, 'version': spark.version, 'tries': tries,
           'cells': [{'code': c['code'], 'seconds': c['seconds']} for c in cells],
           'sql': [{'id': q['id'], 'description': q['description'], 'durationMs': q['duration'], 'duration': ui_duration(q['duration']),
                    'jobs': q.get('successJobIds', []), 'nodes': [node(n) for n in q['nodes']],
                    'edges': [[e['fromId'], e['toId']] for e in q.get('edges', [])]} for q in sorted(sql, key=lambda q: q['id'])],
           'jobs': [{'id': j['jobId'], 'description': j['name'], 'durationMs': None, 'stages': j['numCompletedStages'], 'stagesSkipped': j['numSkippedStages'],
                     'tasks': j['numCompletedTasks'], 'tasksSkipped': j['numSkippedTasks']} for j in jobs]}
for j, raw in zip(session['jobs'], jobs):                    # a job's duration, from its submission and completion times
    if raw.get('submissionTime') and raw.get('completionTime'):
        from datetime import datetime
        f = lambda x: datetime.strptime(x.replace('GMT', '+0000'), '%Y-%m-%dT%H:%M:%S.%f%z')
        j['durationMs'] = round((f(raw['completionTime']) - f(raw['submissionTime'])).total_seconds() * 1000); j['duration'] = ui_duration(j['durationMs'])
for q in session['sql']: print(f"  SQL {q['id']}: {q['description']} | {q['duration']} | jobs {q['jobs']} | {len(q['nodes'])} nodes")
for j in session['jobs']: print(f"  job {j['id']}: {j['description'][:50]} | {j.get('duration')} | stages {j['stages']} (+{j['stagesSkipped']} skipped) | tasks {j['tasks']} (+{j['tasksSkipped']} skipped)")

# The figures the film draws: the last (warm) run of each notebook.
strip = lambda cs: [{k: v for k, v in c.items() if k != 'value'} | ({'value': c['value']} if isinstance(c['value'], int) else {}) for c in cs]
fig = {'made': time.strftime('%Y-%m-%d'), 'pyspark': pyspark.__version__, 'master': spark.sparkContext.master,
       'rows': ROWS_ALL, 'rows2025': ROWS_2025, 'notebook': strip(plain), 'debug': strip(debug),
       'reads': reads, 'csvInferSchema': strip([csv_fig])[0], 'persist': persist, 'aqeTasks': aqe, 'session': session}
path = os.path.join(ROOT, 'public', 'spark01', 'ui.json'); os.makedirs(os.path.dirname(path), exist_ok=True)
json.dump(fig, open(path, 'w'), indent=1)
print('wrote', os.path.relpath(path, ROOT))
