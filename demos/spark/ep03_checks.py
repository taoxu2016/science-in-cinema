"""Tutorial Episode 3 ("Why do partitions make or break Spark performance?"): what the demo really does.
python3 -I demos/spark/ep03_checks.py          (about 15 to 20 minutes; writes public/spark03/ui.json for the film)
Needs pyspark (and pyarrow, as for Episode 2): `pip install --break-system-packages pyspark pyarrow`.

Episode 2 ended on "The count's first stage ran four tasks, because the year was read in four pieces. Who chose four?"
This demo checks, by running them, the claims Episode 3 may make about how Spark cuts files into pieces (partitions),
what happens with too few pieces or far too many, AQE's merging of small shuffle partitions, and coalesce() against
repartition(). The notebook's cells are kept as text and run with exec(), so the code on screen is the code that ran;
only the folder names in quotes are swapped for real folders under out/demo-data/ (see FOLDERS).

Sections:
 1. Who chose four (local mode, one session per core count): the 2025 folder's files and sizes, Spark's settings, the
    rule's own numbers, and which files each piece read. The rule (FilePartition.maxSplitBytes and getFilePartitions in
    Spark 4.3, read from its classes with javap on 17 December 2026) is modelled in rule() and compared with what Spark
    actually does for 1, 2, 4, 8 and 16 cores, for several spark.sql.files.maxPartitionBytes, and for all ten years.
 2. A cluster on one machine, as in Episode 2 (Spark's standalone manager, two executors of two cores each, so the run
    continues Episode 2's picture). One application: warm-up runs, then the runs the film draws, each saved with its
    jobs, stages, every task (executor, time, records) and SQL entries:
      a. the notebook's count (Episode 2's run again): which files each of the four pieces read, and on which executor;
      b. all ten years counted: more data than four pieces of 128 MB, so the limit decides;
      c. too few: the write after coalesce(1) and after repartition(1), against the plain write;
      d. far too many files: the year written by store (one folder for each of 2,000 stores), then counted;
      e. far too many shuffle partitions: totals by store written with AQE off (200 tasks, 200 files), then on (merged).
    Then each comparison is run again several times, alternated, for medians. Section 1 also times the write against
    coalesce(1) in local[2], on this machine's two real cores, because the cluster's four cores share them.
At the end it prints what the run found. When the script exists, one check for each figure it states goes here, as in
ep02_checks.py, and the demo is run again.

A caution for every timing here: this workspace has two physical cores, and the two executors' four cores share them.
Four tasks running side by side here are at best about twice as fast as one, not four times. Counts of pieces, tasks,
files and records are exact; a ratio of times that depends on cores running side by side understates a real cluster.

Results on 17 December 2026 (PySpark 4.3.0, Java 21; six runs, identical counts; the last saved in public/spark03/ui.json,
which the film draws; it passed 29 of 29 checks against script draft 2):
- 2025 is 8 files, 30.5 MiB. (30.5 MiB + 8 x 4 MiB) / 4 cores = 15.6 MiB a piece: two files a piece, 4 pieces. Spark's
  loop (FilePartition.getFilePartitions) lets a file in if its own bytes still fit, and adds its 4 MiB opening cost after;
  read with the cost counted first, the rule would give 6 pieces for 2025 and 259 for the by-store copy (an outside review
  of draft 1 found the 259). The rule matched Spark in 22 of 22 comparisons: 1, 2, 4, 8, 16 cores give 1, 2, 4, 8, 8
  pieces; all ten years (305 MiB, 80 files, the smallest 3.787 MiB) give 5 pieces of 16 on 4 cores (the 128 MiB ceiling
  decides), the fifth task starting when a core frees.
- coalesce(1): no shuffle, one task for the whole stage, 1 file; repartition(1): 4 tasks, an exchange of all 400,000 rows
  ("SinglePartition"), 1 task. Their times (1.12x to 1.31x and 1.25x to 1.42x the plain write) are distorted by the shared cores (one task
  was faster than each of four); on local[2], two real cores, one piece against two was 1.03x to 1.18x. The script states
  no time for them.
- partitionBy("store"): 2,000 folders of 4 files, 8,000 files of about 5.4 KB, written in 64 to 76 s (plain: about 1 s).
  Read back: a listing job of 2,000 tasks ("Listing leaf files and directories for 2000 paths"), then 250 pieces of 32
  files; the scan's "number of partitions read" is 2,000, the folders. Read and count, against the 2025 cells' read,
  filter, withColumn and count: 60x to 67x in the drawn runs, 59x to 81x in medians, 54x to 89x round by round ("more than
  fifty times"). The first two runs compared the by-store cell with the count cell alone (115x to 136x): unfair, because
  only one side included its read.
- Totals by store: AQE off, 200 shuffle tasks and 200 files; AQE on, AQEShuffleRead merges the 200 into 1, 1 task, 1 file;
  11.4x to 18x faster drawn, 11.8x to 15x in medians, across six runs. AQE aims at the bytes divided by the cores, never
  below 1 MiB (CoalesceShufflePartitions, ShufflePartitionsUtil in Spark 4.3). It reads the map tasks' reported sizes, each
  rounded up to a power of 1.1 (MapStatus): 173.3 KiB, where 169,668 bytes were written.
- The scan's "number of partitions read" counts folders (1 for 2025, 2,000 for the by-store copy), not pieces.
Rerun after any change here, and take every number in the script from what it prints."""
import glob, json, os, re, shutil, statistics, subprocess, sys, time
from datetime import datetime
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))   # works under python3 -I too
import pyspark
from pyspark.sql import SparkSession
from pyspark.sql.functions import col, regexp_extract, spark_partition_id, input_file_name
from common import receipts, snapshot, _get, DATA, ROOT

MB = 1024 * 1024
SHUFFLE_PARTITIONS = '200'                         # Spark's default, set explicitly as in Episode 2

# The notebook as Episode 2 left it (read, filter, withColumn, count), and the new cells. No line longer than 44 characters.
CELLS = [
    'receipts = spark.read.parquet("receipts")',
    'y2025 = receipts.filter(col("year") == 2025)',
    'clean = y2025.withColumn(\n    "ref", regexp_extract(\n        "note", r"ref:(\\w{12})", 1))',
    'clean.count()',
]
WRITE = 'clean.write.parquet("receipts_2025")'
ALL_YEARS = 'receipts.count()'
ONE_COALESCE = 'clean.coalesce(1).write.parquet("one_file")'
ONE_REPARTITION = '(clean.repartition(1)\n    .write.parquet("one_file"))'
BY_STORE_WRITE = '(y2025.write.partitionBy("store")\n    .parquet("by_store"))'
BY_STORE_READ = 'by_store = spark.read.parquet("by_store")'
BY_STORE_COUNT = 'by_store.count()'
TOTALS = 'totals = (y2025.groupBy("store")\n          .sum("amount"))'
TOTALS_WRITE = 'totals.write.parquet("totals")'
for c in CELLS + [WRITE, ALL_YEARS, ONE_COALESCE, ONE_REPARTITION, BY_STORE_WRITE, BY_STORE_READ, BY_STORE_COUNT, TOTALS, TOTALS_WRITE]:
    assert max(len(l) for l in c.split('\n')) <= 44, c

FOLDERS = {'"receipts_2025"': 'ep03_receipts_2025', '"one_file"': 'ep03_one_file', '"by_store"': 'ep03_by_store',
           '"totals"': 'ep03_totals'}


def real_code(code, pq):
    real = code.replace('"receipts"', repr(pq))
    for k, v in FOLDERS.items(): real = real.replace(k, repr(os.path.join(DATA, v)))
    return real


def written_to(code):
    for k, v in FOLDERS.items():
        if k in code and 'write' in code: return os.path.join(DATA, v)
    return None


def files_in(folder):
    return sorted(glob.glob(os.path.join(folder, '**', '*.parquet'), recursive=True))


# ---- Spark's rule for cutting files into pieces (Spark 4.3: FilePartition.maxSplitBytes, then getFilePartitions) ----
def rule(sizes, cores, max_bytes=128 * MB, open_cost=4 * MB):
    """sizes: every file's length in bytes. Returns the piece size Spark aims for, and the pieces (lists of byte counts).
    maxSplitBytes = min(maxPartitionBytes, max(openCostInBytes, bytesPerCore)), where bytesPerCore is the total of
    (each file's length + openCostInBytes) divided by spark.sql.files.minPartitionNum, which by default is the default
    parallelism (the cores). Files longer than that are cut into splits of that size (Parquet can be cut). The splits,
    largest first, are packed in turn: a piece is closed when the next split would take its bytes over maxSplitBytes, and
    every split adds its length plus openCostInBytes to the piece's count. (spark.sql.files.maxPartitionNum is unset by
    default, so it changes nothing here.)"""
    total = sum(s + open_cost for s in sizes)
    per_core = total // cores
    split = min(max_bytes, max(open_cost, per_core))
    chunks = []
    for s in sizes:
        off = 0
        while off < s: chunks.append(min(split, s - off)); off += split
    chunks.sort(reverse=True)
    pieces, cur, now = [], [], 0
    for c in chunks:
        if cur and now + c > split: pieces.append(cur); cur, now = [], 0
        cur.append(c); now += c + open_cost
    if cur: pieces.append(cur)
    return {'totalWithOpenCost': total, 'perCore': per_core, 'split': split, 'pieces': len(pieces),
            'piecesFiles': [len(p) for p in pieces], 'piecesBytes': [sum(p) for p in pieces]}


def local(cores, **conf):
    b = SparkSession.builder.master(f'local[{cores}]').appName('spark-series-demo')
    for k, v in conf.items(): b = b.config(k, v)
    s = b.getOrCreate(); s.sparkContext.setLogLevel('ERROR'); return s


def year_files(pq, years):
    return sorted((os.path.getsize(f) for y in years for f in glob.glob(f'{pq}/year={y}/*.parquet')), reverse=True)


def pieces_and_files(df):
    """Which file each piece read, and how many rows it read from each."""
    rows = (df.select(spark_partition_id().alias('piece'), input_file_name().alias('file'))
            .groupBy('piece', 'file').count().orderBy('piece', 'file').collect())
    return [{'piece': r['piece'], 'file': os.path.basename(r['file']), 'bytes': os.path.getsize(r['file'].replace('file://', '')),
             'rows': r['count']} for r in rows]


# ---- The Spark UI's figures for what a cell ran (as in ep02_checks.py) ----
def ui_duration(ms):
    """A duration as the Spark UI prints it (UIUtils.formatDuration): 18 ms, 0.1 s, 0.9 s, 3 s, 1.5 min."""
    if ms is None: return None
    if ms < 100: return f'{int(ms)} ms'
    s = ms / 1000
    if s < 1: return f'{s:.1f} s'
    if s < 60: return f'{s:.0f} s'
    m = s / 60
    return f'{m:.1f} min' if m < 10 else f'{m:.0f} min' if m < 60 else f'{m / 60:.1f} h'


def ms_between(a, b):
    if not a or not b: return None
    f = lambda x: datetime.strptime(x.replace('GMT', '+0000'), '%Y-%m-%dT%H:%M:%S.%f%z')
    return round((f(b) - f(a)).total_seconds() * 1000)


def namespace(spark):
    return {'spark': spark, 'col': col, 'regexp_extract': regexp_extract}


def run_cell(code, ns, pq):
    """Run one cell as a notebook would: its time, and the ids of every job, stage and SQL entry it added."""
    out = written_to(code)
    if out: shutil.rmtree(out, ignore_errors=True)
    real = real_code(code, pq)
    j0, s0, q0 = snapshot(); t = time.time()
    try: value = eval(real, ns)
    except SyntaxError: exec(real, ns); value = None
    seconds = round(time.time() - t, 3)
    time.sleep(1.5)                                             # let the UI catch up
    jobs = sorted([j for j in _get('jobs') if j['jobId'] not in j0], key=lambda j: j['jobId'])
    sql = [q for q in _get('sql?length=10000') if q['id'] not in q0]
    return {'code': code, 'seconds': seconds, 'value': value if isinstance(value, int) else None,
            'jobIds': [j['jobId'] for j in jobs], 'sqlIds': [q['id'] for q in sql],
            'files': len(files_in(out)) if out else None}


def run(spark, pq, cells, ns=None):
    ns = ns if ns is not None else namespace(spark)
    return [run_cell(code, ns, pq) for code in cells], ns


def ui_page(cells):
    """Everything the Spark UI shows for these cells' jobs, stages and SQL entries, and nothing else: the Jobs tab's rows,
    the Stages tab's rows (run and skipped), every task with the executor that ran it, its time and its records, the
    stage page's table by executor, and the SQL entries with their plans and every step's metrics."""
    job_ids = {i for c in cells for i in c['jobIds']}
    sql_ids = {i for c in cells for i in c['sqlIds']}
    jobs = sorted([j for j in _get('jobs') if j['jobId'] in job_ids], key=lambda j: j['jobId'])
    stage_ids = {i for j in jobs for i in j['stageIds']}
    stages = sorted([x for x in _get('stages') if x['stageId'] in stage_ids], key=lambda x: x['stageId'])
    tasks, by_executor = {}, {}
    for x in stages:
        if x['status'] != 'COMPLETE': continue
        tl = _get(f'stages/{x["stageId"]}/{x["attemptId"]}/taskList?length=100000')
        def m(t, *path):
            v = t.get('taskMetrics', {})
            for p in path: v = v.get(p, {}) if isinstance(v, dict) else {}
            return v if isinstance(v, (int, float)) else None
        tasks[str(x['stageId'])] = [{'task': t['taskId'], 'index': t['index'], 'executor': t['executorId'],
                                     'launch': t['launchTime'], 'ms': t.get('duration'),
                                     'runMs': m(t, 'executorRunTime'),
                                     'records': m(t, 'inputMetrics', 'recordsRead'),
                                     'shuffleRead': m(t, 'shuffleReadMetrics', 'recordsRead'),
                                     'shuffleWrite': m(t, 'shuffleWriteMetrics', 'recordsWritten'),
                                     'outRecords': m(t, 'outputMetrics', 'recordsWritten')}
                                    for t in sorted(tl, key=lambda t: t['index'])]
        det = _get(f'stages/{x["stageId"]}/{x["attemptId"]}')
        by_executor[str(x['stageId'])] = {
            k: {'taskTimeMs': v.get('taskTime'), 'succeeded': v.get('succeededTasks'),
                'outputRecords': v.get('outputRecords'), 'shuffleReadRecords': v.get('shuffleReadRecords'),
                'shuffleWriteRecords': v.get('shuffleWriteRecords')}
            for k, v in sorted(det.get('executorSummary', {}).items())}
    sql = sorted([q for q in _get('sql?length=10000&details=true&planDescription=true') if q['id'] in sql_ids], key=lambda q: q['id'])
    return {
        'cells': [{'code': c['code'], 'seconds': c['seconds'], **({'value': c['value']} if c['value'] is not None else {}),
                   **({'files': c['files']} if c['files'] is not None else {})} for c in cells],
        'jobs': [{'id': j['jobId'], 'description': j['name'], 'uiDescription': j.get('description'),   # e.g. the listing job's
                  'stageIds': sorted(j['stageIds']),
                  'durationMs': ms_between(j.get('submissionTime'), j.get('completionTime')),
                  'duration': ui_duration(ms_between(j.get('submissionTime'), j.get('completionTime'))),
                  'stages': j['numCompletedStages'], 'stagesSkipped': j['numSkippedStages'],
                  'tasks': j['numCompletedTasks'], 'tasksSkipped': j['numSkippedTasks']} for j in jobs],
        'stages': [{'id': x['stageId'], 'attempt': x['attemptId'], 'status': x['status'], 'description': x['name'],
                    'tasks': x['numTasks'], 'complete': x['numCompleteTasks'],
                    'durationMs': ms_between(x.get('submissionTime'), x.get('completionTime')),
                    'duration': ui_duration(ms_between(x.get('submissionTime'), x.get('completionTime'))),
                    'executorRunTimeMs': x.get('executorRunTime'),
                    'inputRecords': x.get('inputRecords', 0), 'outputRecords': x.get('outputRecords', 0),
                    'shuffleReadRecords': x.get('shuffleReadRecords', 0), 'shuffleWriteRecords': x.get('shuffleWriteRecords', 0),
                    'shuffleReadBytes': x.get('shuffleReadBytes', 0), 'shuffleWriteBytes': x.get('shuffleWriteBytes', 0)}
                   for x in stages],
        'tasks': tasks, 'byExecutor': by_executor,
        'sql': [{'id': q['id'], 'description': q['description'], 'durationMs': q['duration'], 'duration': ui_duration(q['duration']),
                 'jobs': q.get('successJobIds', []),
                 'nodes': [{'id': n['nodeId'], 'name': n['nodeName'], 'metrics': {m['name']: m['value'] for m in n['metrics']},
                            'desc': n.get('desc', '')} for n in q['nodes']],
                 'edges': [[e['fromId'], e['toId']] for e in q.get('edges', [])], 'plan': q.get('planDescription', '')}
                for q in sql]}


def print_page(label, p):
    print(f'-- {label}')
    for c in p['cells']:
        print(f'   cell {c["code"].splitlines()[0][:46]:<46} {c["seconds"]:.2f} s' + (f' | value {c["value"]:,}' if 'value' in c else '')
              + (f' | {c["files"]:,} files' if 'files' in c else ''))
    for j in p['jobs']:
        print(f'   job {j["id"]} ({(j["uiDescription"] or j["description"]).split(" at ")[0][:60]}): {j["duration"]} | stages {j["stageIds"]} ({j["stages"]} run, {j["stagesSkipped"]} skipped) | tasks {j["tasks"]} (+{j["tasksSkipped"]} skipped)')
    for x in p['stages']:
        ts = p['tasks'].get(str(x['id']), [])
        ms = [t['ms'] for t in ts if t['ms'] is not None]
        spread = f' | task ms min {min(ms)} median {statistics.median(ms):.0f} max {max(ms)} sum {sum(ms)}' if ms else ''
        print(f'   stage {x["id"]} {x["status"]}: {x["tasks"]} tasks | {x["duration"]} | in {x["inputRecords"]:,} | out {x["outputRecords"]:,}'
              f' | shuffle write {x["shuffleWriteRecords"]:,} read {x["shuffleReadRecords"]:,}{spread}')
        if 0 < len(ts) <= 8:
            print('     ' + ', '.join(f'#{t["index"]} ex {t["executor"]} {t["ms"]} ms {t["records"] or t["shuffleRead"] or 0:,} rec' for t in ts))
    for q in p['sql']:
        print(f'   SQL {q["id"]}: {q["description"][:40]} | {q["duration"]} | ' + ' > '.join(n['name'] for n in q['nodes']))
        for n in q['nodes']:
            if n['name'].startswith('Scan') or n['name'].startswith('AQEShuffleRead') or n['name'].startswith('Exchange') \
                    or n['name'].startswith('Execute InsertInto') or n['name'].startswith('Coalesce'):
                keep = {k: v for k, v in n['metrics'].items() if any(w in k for w in ('files', 'partitions', 'rows', 'number of', 'size'))}
                print(f'     {n["name"]}: {keep}')


fig = {'made': time.strftime('%Y-%m-%d'), 'pyspark': pyspark.__version__, 'shufflePartitions': int(SHUFFLE_PARTITIONS)}

print('== 1. Who chose four? Local mode, one session for each core count')
s = local(4); pq, _ = receipts(s)
def setting(s, k):
    try: return s.conf.get(k)                     # Spark's own default when the key is not set
    except Exception: return None                 # a key with no default (unset)
conf = {k: setting(s, k) for k in ('spark.sql.files.maxPartitionBytes', 'spark.sql.files.openCostInBytes',
                                         'spark.sql.files.minPartitionNum', 'spark.sql.files.maxPartitionNum',
                                         'spark.sql.adaptive.enabled', 'spark.sql.adaptive.coalescePartitions.enabled',
                                         'spark.sql.adaptive.coalescePartitions.parallelismFirst',
                                         'spark.sql.adaptive.coalescePartitions.minPartitionSize',
                                         'spark.sql.adaptive.advisoryPartitionSizeInBytes', 'spark.sql.shuffle.partitions')}
for k, v in conf.items(): print(f'   {k} = {v}')
fig['settings'] = conf
y25 = year_files(pq, [2025]); every = year_files(pq, range(2016, 2026))
fig['year2025'] = {'files': len(y25), 'bytes': y25, 'total': sum(y25)}
fig['allYears'] = {'files': len(every), 'total': sum(every)}
print(f'   2025: {len(y25)} files, {sum(y25):,} bytes ({sum(y25) / MB:.1f} MiB), each {min(y25) / MB:.2f} to {max(y25) / MB:.2f} MiB')
print(f'   all ten years: {len(every)} files, {sum(every):,} bytes ({sum(every) / MB:.1f} MiB)')
r4 = rule(y25, 4)
print(f'   the rule for 2025 on 4 cores: ({sum(y25):,} + {len(y25)} x 4 MiB) / 4 = {r4["perCore"]:,} bytes a core'
      f' ({r4["perCore"] / MB:.1f} MiB); min(128 MiB, max(4 MiB, that)) = {r4["split"] / MB:.1f} MiB; pieces {r4["piecesFiles"]} files')
fig['rule2025'] = r4
d = s.read.parquet(pq).filter(col('year') == 2025)
fig['localPieces'] = pieces_and_files(d)
for x in fig['localPieces']: print(f'   piece {x["piece"]}: {x["file"][:20]} {x["bytes"]:,} bytes, {x["rows"]:,} rows')
s.stop(); time.sleep(1)

fig['byCores'] = []
for n in (1, 2, 4, 8, 16):
    s = local(n)
    a, b = s.read.parquet(pq).filter(col('year') == 2025).rdd.getNumPartitions(), s.read.parquet(pq).rdd.getNumPartitions()
    ra, rb = rule(y25, n), rule(every, n)
    fig['byCores'].append({'cores': n, 'defaultParallelism': s.sparkContext.defaultParallelism, 'pieces2025': a, 'rule2025': ra['pieces'],
                           'split2025': ra['split'], 'piecesAll': b, 'ruleAll': rb['pieces'], 'splitAll': rb['split']})
    print(f'   {n:>2} cores: 2025 in {a} pieces (rule {ra["pieces"]}, {ra["split"] / MB:.1f} MiB), all years in {b} (rule {rb["pieces"]}, {rb["split"] / MB:.1f} MiB)')
    s.stop(); time.sleep(1)
fig['byMaxBytes'] = []
for mb in (1, 8, 64, 128, 256, 1024):
    s = local(4, **{'spark.sql.files.maxPartitionBytes': f'{mb}m'})
    a, b = s.read.parquet(pq).filter(col('year') == 2025).rdd.getNumPartitions(), s.read.parquet(pq).rdd.getNumPartitions()
    ra, rb = rule(y25, 4, mb * MB), rule(every, 4, mb * MB)
    fig['byMaxBytes'].append({'maxPartitionMiB': mb, 'pieces2025': a, 'rule2025': ra['pieces'], 'piecesAll': b, 'ruleAll': rb['pieces']})
    print(f'   maxPartitionBytes {mb:>4} MiB, 4 cores: 2025 in {a} pieces (rule {ra["pieces"]}), all years in {b} (rule {rb["pieces"]})')
    s.stop(); time.sleep(1)
print('   too few, on real cores: local[2] (this machine has two), 2025 read in 2 pieces; the write, then after coalesce(1)')
s = local(2); ns2 = namespace(s); fewer = {'plain': [], 'coalesce1': []}
for code in CELLS[:3]: exec(real_code(code, pq), ns2)
fig['localTwo'] = {'pieces': ns2['clean'].rdd.getNumPartitions(), 'coalescePieces': ns2['clean'].coalesce(1).rdd.getNumPartitions()}
for r in range(6):                                                # alternated; the first round is left out
    for how, code in (('plain', WRITE), ('coalesce1', ONE_COALESCE)):
        shutil.rmtree(written_to(code), ignore_errors=True); t = time.time(); exec(real_code(code, pq), ns2)
        fewer[how].append(round(time.time() - t, 3))
fig['localTwo']['times'] = fewer
fig['localTwo']['median'] = {k: statistics.median(v[1:]) for k, v in fewer.items()}
fig['localTwo']['ratio'] = round(fig['localTwo']['median']['coalesce1'] / fig['localTwo']['median']['plain'], 2)
print(f'   pieces {fig["localTwo"]["pieces"]}, after coalesce(1) {fig["localTwo"]["coalescePieces"]}; write {fewer["plain"]}, after coalesce(1) {fewer["coalesce1"]};'
      f' medians {fig["localTwo"]["median"]["plain"]:.2f} s and {fig["localTwo"]["median"]["coalesce1"]:.2f} s ({fig["localTwo"]["ratio"]}x)')
s.stop(); time.sleep(1)
fig['ruleMatches'] = all(x['pieces2025'] == x['rule2025'] and x['piecesAll'] == x['ruleAll'] for x in fig['byCores'] + fig['byMaxBytes'])
print('   the rule matches Spark in every case:', fig['ruleMatches'])

print('== 2. A cluster on one machine: Spark\'s standalone cluster manager, one master and two workers of two cores')
HOME = os.path.dirname(pyspark.__file__)
env = {**os.environ, 'SPARK_HOME': HOME}
logs = os.path.join(ROOT, 'out'); os.makedirs(logs, exist_ok=True)
cls = os.path.join(HOME, 'bin', 'spark-class')
procs = [subprocess.Popen([cls, 'org.apache.spark.deploy.master.Master', '--host', '127.0.0.1', '--port', '7077', '--webui-port', '8080'],
                          env=env, stdout=open(os.path.join(logs, 'ep03-master.log'), 'w'), stderr=subprocess.STDOUT)]
time.sleep(8)
for i in (1, 2):
    procs.append(subprocess.Popen([cls, 'org.apache.spark.deploy.worker.Worker', '--cores', '2', '--memory', '1g',
                                   '--webui-port', str(8080 + i), 'spark://127.0.0.1:7077'],
                                  env=env, stdout=open(os.path.join(logs, f'ep03-worker{i}.log'), 'w'), stderr=subprocess.STDOUT))
time.sleep(10)
events = os.path.join(ROOT, 'out', 'spark-events-ep03'); os.makedirs(events, exist_ok=True)
try:
    spark = (SparkSession.builder.master('spark://127.0.0.1:7077').appName('spark-series-demo')
             .config('spark.eventLog.enabled', 'true').config('spark.eventLog.dir', 'file://' + events)
             .config('spark.sql.shuffle.partitions', SHUFFLE_PARTITIONS)
             .config('spark.scheduler.minRegisteredResourcesRatio', '1.0')         # wait for both executors before planning
             .config('spark.scheduler.maxRegisteredResourcesWaitingTime', '60s')
             .getOrCreate())
    spark.sparkContext.setLogLevel('ERROR')
    while len([e for e in _get('allexecutors') if e['id'] != 'driver']) < 2: time.sleep(1)
    fig['defaultParallelism'] = spark.sparkContext.defaultParallelism
    fig['executors'] = [{'id': e['id'], 'cores': e['totalCores']} for e in _get('allexecutors')]
    print('   defaultParallelism', fig['defaultParallelism'], '| executors', [(e['id'], e['cores']) for e in fig['executors']])
    # Warm-up: new executors are several times slower on their first runs (Episode 2).
    for r in range(6):
        out, _ = run(spark, pq, CELLS + [WRITE])
        print(f'   warm-up {r + 1}: count {out[3]["seconds"]:.2f} s, write {out[4]["seconds"]:.2f} s')

    print('-- a. the notebook\'s count, as Episode 2 drew it')
    cells, ns = run(spark, pq, CELLS)
    fig['count'] = ui_page(cells); print_page('the count', fig['count'])
    fig['count']['pieces'] = pieces_and_files(ns['y2025'])
    fig['count']['numPartitions'] = ns['clean'].rdd.getNumPartitions()
    for x in fig['count']['pieces']: print(f'   piece {x["piece"]}: {x["file"][:20]} {x["bytes"]:,} bytes, {x["rows"]:,} rows')

    print('-- b. all ten years counted')
    fig['allYearsCount'] = ui_page(run(spark, pq, [ALL_YEARS], ns)[0]); print_page('receipts.count()', fig['allYearsCount'])
    fig['allYearsCount']['numPartitions'] = ns['receipts'].rdd.getNumPartitions()
    fig['allYearsCount']['filesPerPiece'] = [n for _, n in sorted(__import__('collections').Counter(
        x['piece'] for x in pieces_and_files(ns['receipts'])).items())]
    print('   files per piece, all ten years:', fig['allYearsCount']['filesPerPiece'])

    print('-- c. too few: the plain write, then coalesce(1), then repartition(1)')
    fig['writePlain'] = ui_page(run(spark, pq, [WRITE], ns)[0]); print_page('plain write', fig['writePlain'])
    fig['writeCoalesce1'] = ui_page(run(spark, pq, [ONE_COALESCE], ns)[0]); print_page('coalesce(1)', fig['writeCoalesce1'])
    fig['writeRepartition1'] = ui_page(run(spark, pq, [ONE_REPARTITION], ns)[0]); print_page('repartition(1)', fig['writeRepartition1'])

    print('-- d. far too many files: the year written by store, then counted')
    fig['byStoreWrite'] = ui_page(run(spark, pq, [BY_STORE_WRITE], ns)[0]); print_page('write by store', fig['byStoreWrite'])
    bs = os.path.join(DATA, FOLDERS['"by_store"']); bsf = files_in(bs)
    sizes = sorted((os.path.getsize(f) for f in bsf), reverse=True)
    fig['byStoreFiles'] = {'files': len(bsf), 'folders': len(glob.glob(os.path.join(bs, 'store=*'))), 'total': sum(sizes),
                           'mean': round(sum(sizes) / len(sizes)), 'min': min(sizes), 'max': max(sizes), 'rule': rule(sizes, 4)}
    print(f'   by store: {len(bsf):,} files in {fig["byStoreFiles"]["folders"]:,} folders, {sum(sizes):,} bytes, mean {sum(sizes) / len(sizes):,.0f} bytes;'
          f' the rule: {fig["byStoreFiles"]["rule"]["pieces"]} pieces of {fig["byStoreFiles"]["rule"]["split"] / MB:.0f} MiB')
    # Read back and counted as a notebook would: one cell reads (Spark lists the folders here), one counts. Compared with
    # the 2025 side's read, filter, withColumn and count cells, so both sides include their reads (a fair comparison).
    fig['byStoreCount'] = ui_page(run(spark, pq, [BY_STORE_READ, BY_STORE_COUNT], ns)[0]); print_page('read and count by store', fig['byStoreCount'])
    fig['byStoreCount']['numPartitions'] = ns['by_store'].rdd.getNumPartitions()
    fig['byStoreCount']['perFolder'] = sorted({len(glob.glob(os.path.join(d, '*.parquet'))) for d in glob.glob(os.path.join(bs, 'store=*'))})

    print('-- e. far too many shuffle partitions: totals by store, AQE off, then on')
    spark.conf.set('spark.sql.adaptive.enabled', 'false')
    fig['totalsAqeOff'] = ui_page(run(spark, pq, [TOTALS, TOTALS_WRITE], ns)[0]); print_page('totals, AQE off', fig['totalsAqeOff'])
    spark.conf.set('spark.sql.adaptive.enabled', 'true')
    fig['totalsAqeOn'] = ui_page(run(spark, pq, [TOTALS, TOTALS_WRITE], ns)[0]); print_page('totals, AQE on', fig['totalsAqeOn'])
    tot = os.path.join(DATA, FOLDERS['"totals"'])
    fig['totalsRows'] = spark.read.parquet(tot).count()
    print('   rows in the totals:', fig['totalsRows'])

    print('-- the comparisons again, alternated, for medians (the first round is left out)')
    # read2025 and readByStore: a fresh read (so Spark lists the folders again) and a count, as the drawn cells did.
    reps = {k: [] for k in ('count', 'read2025', 'readByStore', 'allYears', 'plain', 'coalesce1', 'repartition1', 'totalsOff', 'totalsOn')}
    for r in range(5):
        reps['count'].append(run(spark, pq, [CELLS[3]], ns)[0][0]['seconds'])
        reps['allYears'].append(run(spark, pq, [ALL_YEARS], ns)[0][0]['seconds'])
        reps['plain'].append(run(spark, pq, [WRITE], ns)[0][0]['seconds'])
        reps['coalesce1'].append(run(spark, pq, [ONE_COALESCE], ns)[0][0]['seconds'])
        reps['repartition1'].append(run(spark, pq, [ONE_REPARTITION], ns)[0][0]['seconds'])
        reps['read2025'].append(round(sum(c['seconds'] for c in run(spark, pq, CELLS)[0]), 3))
        reps['readByStore'].append(round(sum(c['seconds'] for c in run(spark, pq, [BY_STORE_READ, BY_STORE_COUNT])[0]), 3))
        spark.conf.set('spark.sql.adaptive.enabled', 'false')
        reps['totalsOff'].append(run(spark, pq, [TOTALS, TOTALS_WRITE], ns)[0][1]['seconds'])
        spark.conf.set('spark.sql.adaptive.enabled', 'true')
        reps['totalsOn'].append(run(spark, pq, [TOTALS, TOTALS_WRITE], ns)[0][1]['seconds'])
        print(f'   round {r + 1}: ' + ', '.join(f'{k} {v[-1]:.2f}' for k, v in reps.items()))
    fig['repeats'] = reps
    fig['medians'] = {k: statistics.median(v[1:]) for k, v in reps.items()}
    print('   medians: ' + ', '.join(f'{k} {v:.2f} s' for k, v in fig['medians'].items()))
    spark.stop()
finally:
    for p in procs: p.terminate()
    time.sleep(3)

# ---- What the run found (one line for each finding the treatment may use) ----
M = fig['medians']
def stage_tasks(page): return [x['tasks'] for x in page['stages'] if x['status'] == 'COMPLETE']
def task_ms(page, i=0):
    run_ = [x for x in page['stages'] if x['status'] == 'COMPLETE']
    return [t['ms'] for t in page['tasks'].get(str(run_[i]['id']), [])] if len(run_) > i else []
print('== What the run found')
print(f'   2025 on the cluster: {fig["count"]["numPartitions"]} pieces; the count\'s first stage {stage_tasks(fig["count"])} tasks;'
      f' files per piece {[sum(1 for x in fig["count"]["pieces"] if x["piece"] == p) for p in range(fig["count"]["numPartitions"])]}')
print(f'   all ten years: {fig["allYearsCount"]["numPartitions"]} pieces, stages {stage_tasks(fig["allYearsCount"])} tasks')
print(f'   write: plain {stage_tasks(fig["writePlain"])} tasks {task_ms(fig["writePlain"])} ms; coalesce(1) {stage_tasks(fig["writeCoalesce1"])}'
      f' {task_ms(fig["writeCoalesce1"])} ms; repartition(1) {stage_tasks(fig["writeRepartition1"])}')
print(f'   medians: plain {M["plain"]:.2f} s, coalesce(1) {M["coalesce1"]:.2f} s ({M["coalesce1"] / M["plain"]:.2f}x), repartition(1) {M["repartition1"]:.2f} s ({M["repartition1"] / M["plain"]:.2f}x)')
drawn2025 = sum(c['seconds'] for c in fig['count']['cells']); drawnStore = sum(c['seconds'] for c in fig['byStoreCount']['cells'])
fig['fair'] = {'drawn2025': round(drawn2025, 3), 'drawnByStore': round(drawnStore, 3), 'drawnRatio': round(drawnStore / drawn2025, 1),
               'medianRatio': round(M['readByStore'] / M['read2025'], 1),
               'roundRatios': [round(b / a, 1) for a, b in zip(reps['read2025'][1:], reps['readByStore'][1:])]}
print(f'   by store: {fig["byStoreFiles"]["files"]:,} files, {fig["byStoreCount"]["numPartitions"]} pieces; read and count {drawnStore:.2f} s against {drawn2025:.2f} s'
      f' in the drawn run ({fig["fair"]["drawnRatio"]}x); medians {M["readByStore"]:.2f} s against {M["read2025"]:.2f} s ({fig["fair"]["medianRatio"]}x); rounds {fig["fair"]["roundRatios"]}')
print(f'   totals: AQE off {stage_tasks(fig["totalsAqeOff"])} tasks, {fig["totalsAqeOff"]["cells"][-1].get("files")} files, {M["totalsOff"]:.2f} s;'
      f' AQE on {stage_tasks(fig["totalsAqeOn"])} tasks, {fig["totalsAqeOn"]["cells"][-1].get("files")} files, {M["totalsOn"]:.2f} s ({M["totalsOff"] / M["totalsOn"]:.1f}x)')

# ---- Does the run say what the script says? One check for every figure the narration states (script draft 2, 17 December
# 2026; the scene each claim belongs to is in brackets). The cores and ceiling claims come from section 1's local sessions.
from datetime import datetime as _dt
def _t(x): return _dt.strptime(x.replace('GMT', '+0000'), '%Y-%m-%dT%H:%M:%S.%f%z').timestamp()
def node(page, name, i=-1):
    q = page['sql'][i]
    return next((n for n in q['nodes'] if n['name'] == name or n['name'].startswith(name)), None)
def kib(v): return float(v.split()[0].replace(',', '')) * {'B': 1 / 1024, 'KiB': 1, 'MiB': 1024}[v.split()[1]]
C, A, WP, W1, WR = fig['count'], fig['allYearsCount'], fig['writePlain'], fig['writeCoalesce1'], fig['writeRepartition1']
BW, BC, OFF, ON, R4, ST = fig['byStoreWrite'], fig['byStoreCount'], fig['totalsAqeOff'], fig['totalsAqeOn'], fig['rule2025'], fig['settings']
cores = {x['cores']: x for x in fig['byCores']}
ten = rule(every, 4); tiny = fig['byStoreFiles']['rule']
filesPerPiece = [sum(1 for x in C['pieces'] if x['piece'] == p) for p in range(C['numPartitions'])]
run4 = lambda page: [x for x in page['stages'] if x['status'] == 'COMPLETE']
at = sorted(A['tasks'][str(run4(A)[0]['id'])], key=lambda t: _t(t['launch']))
ends = [_t(t['launch']) + t['ms'] / 1000 for t in at]
listing = next((j for j in BC['jobs'] if (j['uiDescription'] or '').startswith('Listing leaf files and directories for 2000 paths')), None)
scan = node(BC, 'Scan parquet'); offx, onx, onr = node(OFF, 'Exchange'), node(ON, 'Exchange'), node(ON, 'AQEShuffleRead')
wfiles = lambda page: node(page, 'Execute InsertIntoHadoopFsRelationCommand')['metrics'].get('number of written files')
plan = lambda page: [n['name'] for n in page['sql'][-1]['nodes']]
fair = fig['fair']; speed = (OFF['cells'][-1]['seconds'] / ON['cells'][-1]['seconds'], M['totalsOff'] / M['totalsOn'])
FAIR_MIN = 50     # "more than fifty times as long" (the measurement run: drawn 67x, medians 65x, rounds 55x to 72x)
checks = [
    (C['numPartitions'] == 4 and stage_tasks(C)[:2] == [1, 4], 'the count reads 2025 in four pieces, and its first stage runs four tasks [Four]'),
    (not re.search(r'\b4\b|four', ' '.join(CELLS)), 'nothing in the notebook says four [Four]'),
    (FAIR_MIN is not None and min(fair['drawnRatio'], fair['medianRatio']) >= FAIR_MIN,
     f'reading and counting by store: more than fifty times as long: drawn {fair["drawnRatio"]}x, medians {fair["medianRatio"]}x [Four, Files]'),
    (len(y25) == 8 and all(3.5 * MB < b < 4.5 * MB for b in y25), '2025 is eight files of about four megabytes [Guesses]'),
    (28 * MB <= sum(y25) <= 33 * MB, f'the year is about thirty megabytes ({sum(y25) / MB:.1f} MiB), under the 128 MB default: one piece [Guesses]'),
    (all(7.5 * MB <= b + 4 * MB <= 8.5 * MB for b in y25) and 57 * MB <= R4['totalWithOpenCost'] <= 65 * MB,
     f'each file counts as about eight megabytes, the year as about sixty ({R4["totalWithOpenCost"] / MB:.1f} MiB) [Pieces]'),
    (15 * MB <= R4['split'] <= 17 * MB, f'four cores: about sixteen megabytes a piece ({R4["split"] / MB:.1f} MiB) [Pieces]'),
    (filesPerPiece == [2, 2, 2, 2], 'two files fill a piece: four pieces [Pieces]'),
    (fig['ruleMatches'], 'the packing as said (a file goes in if its own bytes still fit, and only then do its four megabytes count) '
                         'gives the pieces Spark made in all 22 comparisons [Pieces]'),
    (cores[8]['pieces2025'] == 8 and rule(y25, 8)['piecesFiles'] == [1] * 8, 'eight cores: eight pieces, one file each [Pieces]'),
    (cores[16]['pieces2025'] == 8 and cores[16]['split2025'] == 4 * MB and max(y25) < 4 * MB,
     'sixteen cores: still eight; Spark aims at four megabytes, no file is bigger, none is cut [Pieces]'),
    (R4['perCore'] < 128 * MB < ten['perCore'] and ten['split'] == 128 * MB, 'the 128 MB ceiling decides only when there is more than that for each core [Pieces]'),
    (len(every) == 80 and A['numPartitions'] == 5 and ten['piecesFiles'] == [16] * 5 and A.get('filesPerPiece') == [16] * 5,
     'all ten years, eighty files: five pieces of sixteen files each [Pieces]'),
    # The fifth starts only when a core frees: at least one executor run time after the first four started. (A task's UI
    # duration also holds the driver's bookkeeping after the core is free, so the fifth can start a few ms before the
    # first four's UI ends: in the drawn run 0.293 s against 0.302 s. This form had 38 to 56 ms to spare in every run.)
    (len(at) == 5 and _t(at[4]['launch']) - max(_t(t['launch']) for t in at[:4]) >= min(t['runMs'] for t in at[:4]) / 1000
     and ends[4] > max(ends[:4]),
     'four cores take a piece, then one takes a second turn while three wait [Pieces]'),
    (stage_tasks(WP) == [4] and wfiles(WP) == '4', 'the plain write: four tasks, four files [Few]'),
    (stage_tasks(W1) == [1] and run4(W1)[0]['inputRecords'] == 400_000 and run4(W1)[0]['outputRecords'] == 400_000
     and wfiles(W1) == '1' and 'Coalesce' in plan(W1) and 'Exchange' not in plan(W1),
     'coalesce(1): no shuffle, the whole stage one task, reading and writing all 400,000 receipts, one file [Few]'),
    (stage_tasks(WR) == [4, 1] and run4(WR)[0]['shuffleWriteRecords'] == 400_000 and run4(WR)[1]['outputRecords'] == 400_000
     and wfiles(WR) == '1' and 'Exchange' in plan(WR), 'repartition(1): four tasks read and clean, every row crosses an exchange, one task writes [Few]'),
    (fig['byStoreFiles']['folders'] == 2000 and fig['byStoreFiles']['files'] == 8000 and BC.get('perFolder') == [4]
     and 4.5 * 1024 <= fig['byStoreFiles']['mean'] <= 6 * 1024,
     f'by store: 2,000 folders, 8,000 files, four in each, about five kilobytes each ({fig["byStoreFiles"]["mean"]:,} B) [Files]'),
    (stage_tasks(BW) == [4] and 60 < BW['cells'][0]['seconds'] <= 120 and 0.5 <= M['plain'] <= 1.6 and 0.5 <= WP['cells'][0]['seconds'] <= 1.6,
     f'four tasks wrote it, in more than a minute ({BW["cells"][0]["seconds"]:.0f} s), instead of about a second ({WP["cells"][0]["seconds"]:.2f} s, median {M["plain"]:.2f} s) [Files]'),
    (listing is not None and listing['tasks'] == 2000 and listing['id'] in [j['id'] for j in BC['jobs']],
     'reading it back lists the folders first: a job of 2,000 tasks [Files, Proof]'),
    (tiny['piecesFiles'] == [32] * 250 and BC['numPartitions'] == 250 and 250 in stage_tasks(BC), 'thirty-two files a piece: 250 pieces, 250 tasks [Files, Proof]'),
    (max(tiny['piecesBytes']) < MB / 4, f'each piece holds less than a quarter of a megabyte of receipts (at most {max(tiny["piecesBytes"]):,} B) [Files]'),
    (scan is not None and scan['metrics'].get('number of files read') == '8,000', 'the count\'s scan: number of files read 8,000 [Proof]'),
    (scan is not None and scan['metrics'].get('number of partitions read') == '2,000' and fig['byStoreFiles']['folders'] == 2000,
     'the same step: number of partitions read 2,000, the store folders [Proof]'),
    (run4(OFF)[0]['shuffleWriteRecords'] == 8000 and run4(ON)[0]['shuffleWriteRecords'] == 8000,
     'each store\'s partial totals cross the exchange: 4 tasks x 2,000 stores = 8,000 records [Merge]'),
    (stage_tasks(OFF) == [4, 200] and wfiles(OFF) == '200' and run4(OFF)[1]['outputRecords'] == 2000 and offx['metrics'].get('number of partitions') == '200',
     'AQE off: 200 shuffle partitions, 200 tasks, 200 files, 2,000 rows (about ten each) [Merge, Proof]'),
    (stage_tasks(ON) == [4, 1] and wfiles(ON) == '1' and onx['metrics'].get('number of partitions') == '200' and onr is not None
     and onr['metrics'].get('number of partitions') == '1' and onr['metrics'].get('number of coalesced partitions') == '1'
     and 150 <= kib(onr['metrics'].get('partition data size', '0 B')) <= 200 and plan(ON).index('AQEShuffleRead') == plan(ON).index('Exchange') + 1,
     f'AQE on: the exchange\'s 200 partitions, about 170 KB ({onr["metrics"].get("partition data size") if onr else None}), become one: one task, one file [Merge, Proof]'),
    (ST['spark.sql.adaptive.coalescePartitions.parallelismFirst'] == 'true' and ST['spark.sql.adaptive.coalescePartitions.minPartitionSize'] == '1048576b'
     and ST['spark.sql.shuffle.partitions'] == '200' and ST['spark.sql.files.maxPartitionBytes'] == '134217728b' and ST['spark.sql.files.openCostInBytes'] == '4194304b',
     'the defaults said: 128 MB, 4 MB, 200 shuffle partitions, AQE aiming never below 1 MB [Pieces, Merge]'),
    (min(speed) > 10, f'the same totals written more than ten times faster: drawn {speed[0]:.1f}x, medians {speed[1]:.1f}x [Merge]'),
]
fig['scriptChecks'] = [{'ok': bool(ok), 'claim': what} for ok, what in checks]
print('== Does the run say what the script says?')
for ok, what in checks: print(('  as the script says: ' if ok else '  WARNING, NOT AS THE SCRIPT SAYS: ') + what)
print(f'  {sum(bool(ok) for ok, _ in checks)} of {len(checks)} as the script says')

path = os.path.join(ROOT, 'public', 'spark03', 'ui.json'); os.makedirs(os.path.dirname(path), exist_ok=True)
json.dump(fig, open(path, 'w'), indent=1, default=str)
print('wrote', os.path.relpath(path, ROOT))
