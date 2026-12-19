"""Tutorial Episode 5 ("Why is joining a small table to a huge table still slow?"): what the demo really does.
python3 -I demos/spark/ep05_checks.py          (about 8 minutes; writes public/spark05/ui.json for the film)
Needs pyspark and pyarrow: `pip install --break-system-packages pyspark pyarrow`.

Episode 4 ended on a second table, Episode 0's directory of 2,000 stores and five regions, sent whole to each executor, and on
a question: why is joining a small table to a huge table still slow? This demo joins 2025's receipts (400,000) to that
directory on the cluster Episodes 2 to 4 drew (Spark's standalone manager on one machine, two executors of two cores each,
adaptive query execution on, spark.shuffle.readHostLocalDisk off as in Episode 4), and looks at what each plan does before
deciding anything. The notebook's cells are kept as text and run with exec(), so the code on screen is the code that ran; only
the names in quotes are swapped for the real folders and the real database.

The directory exists twice, with the same 2,000 rows (invented: stores S-0 to S-1999, regions North, South, East, West and
Central, as Episode 0 named them; store i is in region i mod 5):
- as one Parquet file (out/demo-data/ep05_stores), a table read from its files;
- in a database: Apache Derby, the Java database that ships inside Spark's own jars, read over JDBC. Its files are packed
  into a jar (out/demo-data/ep05_stores_db/stores.jar), which Derby opens read-only. An embedded Derby database can be open in
  one process at a time, and here the driver and both executors open it; a database in a jar can be open in all three.
  On screen the URL is "jdbc:derby:stores".

Sections:
 0. The directory, twice; what Spark estimates for each table before it runs (its explain("cost")), and its broadcast limit.
 1. The drawn run (the notebook), each part after warm-ups:
    a. the directory from its file: the regions' totals joined and collected;
    b. the same directory from the database: the same two cells again;
    c. the database's directory with a hint, broadcast(stores);
    d. every store's total, keeping every store: a left outer join from the directory's file.
    For each: the plan before it ran and after it ran, its jobs, stages and tasks with their times, the SQL entry with each
    step's metrics, and what each executor received for the broadcast (from the executors' own logs).
 2. Trials: a to d, and Episode 4's totals by store (no join), five times each; for b, when AQE switched against when the
    receipts' map tasks ended.
 3. With AQE off: the database's join as it was planned, a sort-merge join to the end (twice).
 4. A small table Spark builds from the huge one: Episode 4's totals joined back to the receipts.
 5. Small on disk, large in memory: a wide table of 300,000 rows (invented), broadcast by the size of its file.
 6. The live UI's own pages (the SQL tab's pages for a to d, and the Jobs tab), saved in out/ep05-ui, not in git.
It prints what it finds. The script's checks come once the script exists, as for Episodes 3 and 4."""
import collections, contextlib, glob, html, io, json, os, re, shutil, statistics, subprocess, sys, time, urllib.request, zipfile
from datetime import datetime
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))   # works under python3 -I too
import pyspark
from pyspark.sql import SparkSession, functions as F
from pyspark.sql.functions import col, broadcast
from common import receipts, _get, DATA, ROOT

SHUFFLE_PARTITIONS = '200'                          # Spark's default, set explicitly as in Episodes 2 to 4
DISK = os.path.join(ROOT, 'out', 'ep05-disk')       # each worker's local folder and work folder
REGIONS = ['North', 'South', 'East', 'West', 'Central']
STORES_PQ = os.path.join(DATA, 'ep05_stores')
STORES_DB = os.path.join(DATA, 'ep05_stores_db')
JAR = os.path.join(STORES_DB, 'stores.jar')
JURL = f'jdbc:derby:jar:({JAR})stores'

# The notebook. No line longer than 44 characters.
READ = ['receipts = spark.read.parquet("receipts")',
        'y2025 = receipts.filter(col("year") == 2025)']
FROM_FILE = 'stores = spark.read.parquet("stores")'
FROM_DB = 'stores = spark.read.jdbc(\n    "jdbc:derby:stores", "stores")'
EXPLAIN = 'stores.explain("cost")'
JOIN = 'regions = (y2025.join(stores, "store")\n           .groupBy("region").sum("amount"))'
HINT = 'regions = (y2025\n    .join(broadcast(stores), "store")\n    .groupBy("region").sum("amount"))'
ROWS = 'rows = regions.collect()'
EVERY = 'every = (stores\n    .join(y2025, "store", "left")\n    .groupBy("store", "region")\n    .sum("amount"))'
EVERY_ROWS = 'rows = every.collect()'
TOTALS = 'totals = (y2025.groupBy("store")\n          .sum("amount"))'
TOTALS_ROWS = 'rows = totals.collect()'
BACK = 'shares = (y2025.join(totals, "store")\n    .select(col("amount")\n            / col("sum(amount)")))'
BACK_ROWS = 'rows = shares.collect()'
for c in READ + [FROM_FILE, FROM_DB, EXPLAIN, JOIN, HINT, ROWS, EVERY, EVERY_ROWS, TOTALS, TOTALS_ROWS, BACK, BACK_ROWS]:
    assert max(len(l) for l in c.split('\n')) <= 44, c


def real_code(code, pq):
    return (code.replace('"receipts"', repr(pq)).replace('parquet("stores")', f'parquet({STORES_PQ!r})')
            .replace('"jdbc:derby:stores"', repr(JURL)))


def namespace(spark):
    return {'spark': spark, 'col': col, 'broadcast': broadcast}


# ---- The Spark UI's figures (as in ep04_checks.py, with the times of jobs and stages) ----
def ui_duration(ms):
    if ms is None: return None
    if ms < 100: return f'{int(ms)} ms'
    s = ms / 1000
    if s < 1: return f'{s:.1f} s'
    if s < 60: return f'{s:.0f} s'
    m = s / 60
    return f'{m:.1f} min' if m < 10 else f'{m:.0f} min' if m < 60 else f'{m / 60:.1f} h'


def epoch(ui_time):
    """The UI's time stamp (2026-12-19T17:43:37.123GMT) in seconds since 1970."""
    return datetime.strptime(ui_time.replace('GMT', '+0000'), '%Y-%m-%dT%H:%M:%S.%f%z').timestamp() if ui_time else None


def ms_between(a, b):
    return round((epoch(b) - epoch(a)) * 1000) if a and b else None


def _m(t, *path):
    v = t.get('taskMetrics', {})
    for p in path: v = v.get(p, {}) if isinstance(v, dict) else {}
    return v if isinstance(v, (int, float)) else None


def snapshot():
    return ({j['jobId'] for j in _get('jobs')}, {q['id'] for q in _get('sql?length=10000')})


# ---- What each executor received for a broadcast, from its own log (INFO, the executors' default) ----
def executor_logs():
    """{executor id: (stderr path, its size now)} for the running application's executors."""
    out = {}
    for f in glob.glob(os.path.join(DISK, 'work*', 'app-*', '*', 'stderr')):
        out[f'{os.path.basename(os.path.dirname(os.path.dirname(f)))}/{os.path.basename(os.path.dirname(f))}'] = (f, os.path.getsize(f))
    return out


SIZE = r'([\d.]+ (?:B|KiB|MiB|GiB))'


def broadcasts_since(before):
    """For every executor log that grew since `before`: each broadcast variable it read in that time, with its pieces, the
    pieces' compressed size as stored, how long the read took, and its size in memory once read."""
    out = {}
    for key, (f, size) in executor_logs().items():
        start = before.get(key, (f, 0))[1]
        with open(f, errors='replace') as h: h.seek(start); text = h.read()
        got = collections.defaultdict(dict)
        for m in re.finditer(r'Started reading broadcast variable (\d+) with (\d+) pieces', text): got[int(m[1])]['pieces'] = int(m[2])
        for m in re.finditer(r'Block broadcast_(\d+)_piece\d+ stored as bytes in memory \(estimated size ' + SIZE, text):
            got[int(m[1])].setdefault('pieceSizes', []).append(m[2])
        for m in re.finditer(r'Reading broadcast variable (\d+) took (\d+) ms', text): got[int(m[1])]['readMs'] = int(m[2])
        for m in re.finditer(r'Block broadcast_(\d+) stored as values in memory \(estimated size ' + SIZE, text): got[int(m[1])]['inMemory'] = m[2]
        if got: out[key] = {str(k): v for k, v in sorted(got.items())}
    return out


def to_bytes(s):
    n, u = s.split(); return float(n) * {'B': 1, 'KiB': 1024, 'MiB': 1024 ** 2, 'GiB': 1024 ** 3}[u]


def relation_copies(got):
    """The broadcast that carried the join's table: the one each executor holds in memory as a megabyte or more (the hashed
    table; the other broadcasts in a query are the tasks' code, a few kilobytes each)."""
    out = {}
    for key, bs in got.items():
        big = {k: v for k, v in bs.items() if 'inMemory' in v and to_bytes(v['inMemory']) >= 1024 ** 2}
        if big: out[key.split('/')[1]] = big
    return out


def run_cell(code, ns, pq):
    real = real_code(code, pq)
    j0, q0 = snapshot(); logs0 = executor_logs(); buf = io.StringIO(); t = time.time()
    with contextlib.redirect_stdout(buf):
        try: value = eval(real, ns)
        except SyntaxError: exec(real, ns); value = None
    seconds = round(time.time() - t, 3)
    time.sleep(1.5)
    jobs = sorted([j for j in _get('jobs') if j['jobId'] not in j0], key=lambda j: j['jobId'])
    sql = [q for q in _get('sql?length=10000') if q['id'] not in q0]
    return {'code': code, 'seconds': seconds, 'printed': buf.getvalue() or None, 'jobIds': [j['jobId'] for j in jobs],
            'sqlIds': [q['id'] for q in sql], 'broadcasts': broadcasts_since(logs0)}


def run(pq, cells, ns):
    return [run_cell(code, ns, pq) for code in cells]


def plan_before(df):
    """The plan as Spark makes it before anything runs (what explain() prints then)."""
    return df._jdf.queryExecution().executedPlan().toString()


def estimate(df):
    """The size Spark estimates for a DataFrame before it runs, in bytes."""
    v = df._jdf.queryExecution().optimizedPlan().stats().sizeInBytes()    # a Scala BigInt; py4j may hand it over as an int
    return int(v if isinstance(v, int) else v.toString())


def ui_page(cells):
    """Everything the UI shows for these cells: jobs and stages with their times, every task with its executor and metrics,
    the SQL entries with their steps' metrics, edges and plans, and what the executors' logs say about broadcasts."""
    job_ids = {i for c in cells for i in c['jobIds']}
    sql_ids = {i for c in cells for i in c['sqlIds']}
    jobs = sorted([j for j in _get('jobs') if j['jobId'] in job_ids], key=lambda j: j['jobId'])
    stage_ids = {i for j in jobs for i in j['stageIds']}
    stages = sorted([x for x in _get('stages') if x['stageId'] in stage_ids], key=lambda x: (x['stageId'], x['attemptId']))
    tasks = {}
    for x in stages:
        if x['status'] == 'SKIPPED': continue
        tl = _get(f'stages/{x["stageId"]}/{x["attemptId"]}/taskList?length=100000')
        tasks[f'{x["stageId"]}.{x["attemptId"]}'] = [{
            'task': t['taskId'], 'index': t['index'], 'partition': t.get('partitionId', t['index']), 'attempt': t['attempt'],
            'executor': t['executorId'], 'status': t['status'], 'launch': t['launchTime'], 'ms': t.get('duration'),
            'end': epoch(t['launchTime']) + (t.get('duration') or 0) / 1000,
            'runMs': _m(t, 'executorRunTime'), 'records': _m(t, 'inputMetrics', 'recordsRead'), 'inputBytes': _m(t, 'inputMetrics', 'bytesRead'),
            'shuffleWriteBytes': _m(t, 'shuffleWriteMetrics', 'bytesWritten'), 'shuffleWrite': _m(t, 'shuffleWriteMetrics', 'recordsWritten'),
            'shuffleRead': _m(t, 'shuffleReadMetrics', 'recordsRead'),
            'remoteBytes': _m(t, 'shuffleReadMetrics', 'remoteBytesRead'), 'localBytes': _m(t, 'shuffleReadMetrics', 'localBytesRead'),
            'remoteBlocks': _m(t, 'shuffleReadMetrics', 'remoteBlocksFetched'), 'localBlocks': _m(t, 'shuffleReadMetrics', 'localBlocksFetched'),
            'outRecords': _m(t, 'outputMetrics', 'recordsWritten')} for t in sorted(tl, key=lambda t: (t['index'], t['attempt']))]
    sql = sorted([q for q in _get('sql?length=10000&details=true&planDescription=true') if q['id'] in sql_ids], key=lambda q: q['id'])
    return {
        'cells': [{k: c[k] for k in ('code', 'seconds', 'printed', 'jobIds', 'sqlIds')} for c in cells],
        'broadcasts': {k: v for c in cells for k, v in c['broadcasts'].items()},
        'jobs': [{'id': j['jobId'], 'description': j['name'], 'uiDescription': j.get('description'), 'status': j['status'],
                  'stageIds': sorted(j['stageIds']), 'submitted': epoch(j.get('submissionTime')), 'completed': epoch(j.get('completionTime')),
                  'durationMs': ms_between(j.get('submissionTime'), j.get('completionTime')),
                  'duration': ui_duration(ms_between(j.get('submissionTime'), j.get('completionTime'))),
                  'stages': j['numCompletedStages'], 'stagesSkipped': j['numSkippedStages'], 'stagesFailed': j['numFailedStages'],
                  'tasks': j['numCompletedTasks'], 'tasksSkipped': j['numSkippedTasks']} for j in jobs],
        'stages': [{'id': x['stageId'], 'attempt': x['attemptId'], 'status': x['status'], 'description': x['name'],
                    'tasks': x['numTasks'], 'complete': x['numCompleteTasks'],
                    'submitted': epoch(x.get('submissionTime')), 'completed': epoch(x.get('completionTime')),
                    'durationMs': ms_between(x.get('submissionTime'), x.get('completionTime')),
                    'duration': ui_duration(ms_between(x.get('submissionTime'), x.get('completionTime'))),
                    'executorRunTimeMs': x.get('executorRunTime'),
                    'inputRecords': x.get('inputRecords', 0), 'outputRecords': x.get('outputRecords', 0),
                    'shuffleReadRecords': x.get('shuffleReadRecords', 0), 'shuffleWriteRecords': x.get('shuffleWriteRecords', 0),
                    'shuffleReadBytes': x.get('shuffleReadBytes', 0), 'shuffleWriteBytes': x.get('shuffleWriteBytes', 0),
                    'shuffleRemoteBytesRead': x.get('shuffleRemoteBytesRead', 0), 'shuffleLocalBytesRead': x.get('shuffleLocalBytesRead', 0)}
                   for x in stages],
        'tasks': tasks,
        'sql': [{'id': q['id'], 'description': q['description'], 'submitted': epoch(q.get('submissionTime')), 'durationMs': q['duration'],
                 'duration': ui_duration(q['duration']), 'jobs': q.get('successJobIds', []),
                 'nodes': [{'id': n['nodeId'], 'name': n['nodeName'], 'metrics': {m['name']: m['value'] for m in n['metrics']},
                            'desc': n.get('desc', '')} for n in q['nodes']],
                 'edges': [[e['fromId'], e['toId']] for e in q.get('edges', [])], 'plan': q.get('planDescription', '')}
                for q in sql]}


def join_node(page):
    """The join step the query ran, from its SQL entry."""
    q = page['sql'][-1]
    return next((n['name'] for n in q['nodes'] if 'Join' in n['name']), None)


def stage_by(page, **want):
    return [x for x in page['stages'] if all(x[k] == v for k, v in want.items())]


def receipts_written(page):
    """Receipts the query wrote to shuffle files (the receipts' own map stage: 400,000 rows read, written as rows)."""
    return sum(x['shuffleWriteRecords'] for x in page['stages']
               if x['status'] == 'COMPLETE' and x['inputRecords'] == 400_000 and x['shuffleWriteRecords'] == 400_000)


def timeline(page):
    """For a join planned as sort-merge and switched by AQE: when the directory's map stage ended, when AQE started the
    broadcast (the job that collects the directory from its shuffle files), and when each of the receipts' map tasks ended,
    in seconds from the query's first job."""
    t0 = min(j['submitted'] for j in page['jobs'])
    dir_map = [x for x in page['stages'] if x['status'] == 'COMPLETE' and x['inputRecords'] == 2000 and x['shuffleWriteRecords'] == 2000]
    rec_map = [x for x in page['stages'] if x['status'] == 'COMPLETE' and x['inputRecords'] == 400_000 and x['shuffleWriteRecords'] == 400_000]
    dir_read = [x for x in page['stages'] if x['status'] == 'COMPLETE' and x['shuffleReadRecords'] == 2000 and x['tasks'] == 1]
    switch_job = next((j for j in page['jobs'] if dir_read and dir_read[0]['id'] in j['stageIds']), None)
    rec_tasks = page['tasks'].get(f'{rec_map[0]["id"]}.0', []) if rec_map else []
    return {'directoryMapEnd': round(dir_map[0]['completed'] - t0, 3) if dir_map else None,
            'broadcastJobSubmitted': round(switch_job['submitted'] - t0, 3) if switch_job else None,
            'receiptsTasksEnd': sorted(round(t['end'] - t0, 3) for t in rec_tasks),
            'receiptsTasksStatus': sorted({t['status'] for t in rec_tasks}),
            'receiptsRecordsWritten': sum(t['shuffleWrite'] or 0 for t in rec_tasks),
            'receiptsBytesWritten': sum(t['shuffleWriteBytes'] or 0 for t in rec_tasks)}


def print_page(label, p):
    print(f'-- {label}')
    for c in p['cells']:
        print(f'   cell {c["code"].splitlines()[0][:46]:<46} {c["seconds"]:.2f} s jobs {c["jobIds"]}')
        if c['printed']: print('     printed: ' + ' | '.join(l.strip() for l in c['printed'].splitlines() if 'Statistics' in l)[:200])
    t0 = min([j['submitted'] for j in p['jobs']] or [0])
    for j in p['jobs']:
        print(f'   job {j["id"]} {j["status"]}: {j["duration"]} at {j["submitted"] - t0:.3f} s | stages {j["stageIds"]} ({j["stages"]} run, {j["stagesSkipped"]} skipped)'
              f' | tasks {j["tasks"]} (+{j["tasksSkipped"]} skipped)')
    for x in p['stages']:
        ts = p['tasks'].get(f'{x["id"]}.{x["attempt"]}', [])
        by = collections.Counter(t['executor'] for t in ts)
        print(f'   stage {x["id"]}.{x["attempt"]} {x["status"]}: {x["tasks"]} tasks | {x["duration"]}'
              + (f' {x["submitted"] - t0:.3f} -> {x["completed"] - t0:.3f} s' if x['submitted'] and x['completed'] else '')
              + f' | in {x["inputRecords"]:,} | shuffle write {x["shuffleWriteBytes"]:,} B / {x["shuffleWriteRecords"]:,}'
              f' | read {x["shuffleReadBytes"]:,} B / {x["shuffleReadRecords"]:,} (remote {x["shuffleRemoteBytesRead"]:,}) | by executor {dict(by)}')
    for q in p['sql']:
        print(f'   SQL {q["id"]}: {q["duration"]}, jobs {q["jobs"]}')
        for n in q['nodes']:
            if n['name'] in ('BroadcastExchange', 'Exchange', 'AQEShuffleRead') or 'Join' in n['name'] or n['name'].startswith('Scan'):
                keep = {k: v.replace('\n', ' ')[:70] for k, v in n['metrics'].items() if not k.startswith(('local merged', 'remote merged', 'corrupt', 'merged'))}
                print(f'     {n["name"]}: {keep}')
    if p['broadcasts']: print(f'   the join\'s broadcast as each executor received it: {relation_copies(p["broadcasts"])}')


fig = {'made': time.strftime('%Y-%m-%d'), 'pyspark': pyspark.__version__, 'pysparkHome': os.path.dirname(pyspark.__file__),
       'shufflePartitions': int(SHUFFLE_PARTITIONS)}

print('== A cluster on one machine: Spark\'s standalone cluster manager, one master and two workers of two cores')
HOME = os.path.dirname(pyspark.__file__)
env = {**os.environ, 'SPARK_HOME': HOME}
logs = os.path.join(ROOT, 'out'); os.makedirs(logs, exist_ok=True)
shutil.rmtree(DISK, ignore_errors=True)
cls = os.path.join(HOME, 'bin', 'spark-class')
procs = [subprocess.Popen([cls, 'org.apache.spark.deploy.master.Master', '--host', '127.0.0.1', '--port', '7077', '--webui-port', '8080'],
                          env=env, stdout=open(os.path.join(logs, 'ep05-master.log'), 'w'), stderr=subprocess.STDOUT)]
time.sleep(8)
for i in (1, 2):
    os.makedirs(os.path.join(DISK, f'w{i}'), exist_ok=True)
    procs.append(subprocess.Popen([cls, 'org.apache.spark.deploy.worker.Worker', '--cores', '2', '--memory', '1g',
                                   '--webui-port', str(8080 + i), '--work-dir', os.path.join(DISK, f'work{i}'), 'spark://127.0.0.1:7077'],
                                  env={**env, 'SPARK_LOCAL_DIRS': os.path.join(DISK, f'w{i}')},
                                  stdout=open(os.path.join(logs, f'ep05-worker{i}.log'), 'w'), stderr=subprocess.STDOUT))
time.sleep(10)
events = os.path.join(ROOT, 'out', 'spark-events-ep05'); shutil.rmtree(events, ignore_errors=True); os.makedirs(events)
UI_PAGES = os.path.join(ROOT, 'out', 'ep05-ui'); shutil.rmtree(UI_PAGES, ignore_errors=True); os.makedirs(UI_PAGES)


def ui_html(path, name):
    """A page of the live Spark UI as its server renders it, saved to out/ep05-ui/<name>.html, and its text without tags."""
    html = urllib.request.urlopen('http://localhost:4040/' + path).read().decode()
    open(os.path.join(UI_PAGES, name + '.html'), 'w').write(html)
    return ' '.join(re.sub(r'<[^>]+>', ' ', html).replace('&nbsp;', ' ').split())


def wait_executors(n=2):
    while len([e for e in _get('allexecutors') if e['isActive'] and e['id'] != 'driver']) < n: time.sleep(0.5)


try:
    spark = (SparkSession.builder.master('spark://127.0.0.1:7077').appName('spark-series-demo')
             .config('spark.sql.shuffle.partitions', SHUFFLE_PARTITIONS)
             .config('spark.scheduler.minRegisteredResourcesRatio', '1.0')
             .config('spark.scheduler.maxRegisteredResourcesWaitingTime', '60s')
             .config('spark.shuffle.readHostLocalDisk', 'false')            # one machine behaves as two (Episode 4)
             .config('spark.eventLog.enabled', 'true').config('spark.eventLog.dir', 'file://' + events)
             .getOrCreate())
    spark.sparkContext.setLogLevel('ERROR'); wait_executors()
    pq, _ = receipts(spark)

    def setting(k):
        try: return spark.conf.get(k)
        except Exception: return None
    fig['settings'] = {k: setting(k) for k in (
        'spark.sql.adaptive.enabled', 'spark.sql.autoBroadcastJoinThreshold', 'spark.sql.adaptive.autoBroadcastJoinThreshold',
        'spark.sql.adaptive.localShuffleReader.enabled', 'spark.sql.defaultSizeInBytes', 'spark.sql.cbo.enabled',
        'spark.sql.join.preferSortMergeJoin', 'spark.sql.broadcastTimeout', 'spark.sql.shuffle.partitions', 'spark.shuffle.readHostLocalDisk',
        'spark.sql.adaptive.maxShuffledHashJoinLocalMapThreshold', 'spark.sql.sources.fileCompressionFactor')}
    for k, v in fig['settings'].items(): print(f'   {k} = {v}')
    fig['executorsAtStart'] = [{'id': e['id'], 'cores': e['totalCores'], 'hostPort': e['hostPort']} for e in _get('allexecutors')]

    print('== 0. The directory, twice: as a Parquet file and in a Derby database read over JDBC')
    directory = spark.range(2000).select(F.concat(F.lit('S-'), col('id').cast('string')).alias('store'),
                                         F.element_at(F.array(*[F.lit(r) for r in REGIONS]), (col('id') % 5 + 1).cast('int')).alias('region'))
    directory.coalesce(1).write.mode('overwrite').parquet(STORES_PQ)
    shutil.rmtree(STORES_DB, ignore_errors=True); os.makedirs(STORES_DB)
    jvm = spark._jvm
    jvm.java.lang.Class.forName('org.apache.derby.iapi.jdbc.AutoloadedDriver')
    made = os.path.join(STORES_DB, 'made')
    con = jvm.java.sql.DriverManager.getConnection(f'jdbc:derby:{made}/stores;create=true')
    con.createStatement().executeUpdate('CREATE TABLE stores ("store" VARCHAR(8) NOT NULL PRIMARY KEY, "region" VARCHAR(8) NOT NULL)')
    ps = con.prepareStatement('INSERT INTO stores VALUES (?, ?)')
    for i in range(2000):
        ps.setString(1, f'S-{i}'); ps.setString(2, REGIONS[i % 5]); ps.addBatch()
    ps.executeBatch(); con.close()
    try: jvm.java.sql.DriverManager.getConnection(f'jdbc:derby:{made}/stores;shutdown=true')
    except Exception: pass                                              # Derby says it has shut down by raising an error
    with zipfile.ZipFile(JAR, 'w', zipfile.ZIP_DEFLATED) as z:
        for f in glob.glob(f'{made}/stores/**', recursive=True):
            if os.path.isfile(f) and not f.endswith('.lck'): z.write(f, os.path.relpath(f, made))
    shutil.rmtree(made)
    file_stores = spark.read.parquet(STORES_PQ); db_stores = spark.read.jdbc(JURL, 'stores')
    same = sorted(map(tuple, file_stores.collect())) == sorted(map(tuple, db_stores.collect()))
    stores_bytes = sum(os.path.getsize(f) for f in glob.glob(STORES_PQ + '/*.parquet'))
    y2025_files = sorted(glob.glob(f'{pq}/year=2025/*.parquet'))
    fig['directory'] = {'rows': file_stores.count(), 'regions': REGIONS, 'perRegion': {r: 400 for r in REGIONS},
                        'fileBytes': stores_bytes, 'files': len(glob.glob(STORES_PQ + '/*.parquet')), 'jarBytes': os.path.getsize(JAR),
                        'databaseSameRows': same, 'databaseColumns': db_stores.columns, 'fileColumns': file_stores.columns,
                        'year2025Files': len(y2025_files), 'year2025Bytes': sum(os.path.getsize(f) for f in y2025_files)}
    print(f'   {fig["directory"]}')
    y2025 = spark.read.parquet(pq).filter(col('year') == 2025)
    fig['estimates'] = {
        'directoryFile': estimate(file_stores), 'directoryDatabase': estimate(db_stores),
        'y2025StoreAmount': estimate(y2025.select('store', 'amount')),
        'totalsByStore': estimate(y2025.groupBy('store').sum('amount')),
        'directoryFiltered': estimate(file_stores.filter(col('region') == 'North'))}
    print(f'   what Spark estimates before it runs (bytes): {fig["estimates"]}')

    print('== Warm-up (new executors and the database are slow on their first runs)')
    ns = namespace(spark)
    for r in range(4):
        w = [run(pq, READ + [FROM_FILE, JOIN, ROWS], ns), run(pq, [FROM_DB, JOIN, ROWS], ns), run(pq, [HINT, ROWS], ns),
             run(pq, [FROM_FILE, EVERY, EVERY_ROWS], ns), run(pq, [TOTALS, TOTALS_ROWS], ns)]
        print(f'   warm-up {r + 1}: ' + ', '.join(f'{c[-1]["seconds"]:.2f} s' for c in w))

    print('== 1. The drawn run')
    fig['drawn'] = {}
    def drawn(key, cells, query_df_name):
        """Run the cells; the last one runs the query. The plan before it ran is taken from the DataFrame the cell before made."""
        pre = run(pq, cells[:-1], ns)
        before = plan_before(ns[query_df_name])
        last = run(pq, cells[-1:], ns)
        page = ui_page(pre + last)
        page['planBefore'] = before; page['planAfter'] = plan_before(ns[query_df_name])
        page['estimate'] = estimate(ns['stores']) if 'stores' in ns else None
        page['rows'] = sorted([list(map(str, r)) for r in ns['rows']])
        fig['drawn'][key] = page; print_page(key, page)
        print(f'     the join planned: {re.search(r"(BroadcastHashJoin|SortMergeJoin|ShuffledHashJoin)", before)[1]}'
              f' | ran: {join_node(page)} | receipts written to shuffle files: {receipts_written(page):,}')
        return page
    drawn('a. the directory from its file', READ + [FROM_FILE, EXPLAIN, JOIN, ROWS], 'regions')
    drawn('b. the directory from the database', [FROM_DB, EXPLAIN, JOIN, ROWS], 'regions')
    fig['drawn']['b. the directory from the database']['timeline'] = timeline(fig['drawn']['b. the directory from the database'])
    print(f'     timeline: {fig["drawn"]["b. the directory from the database"]["timeline"]}')
    drawn('c. the database with a hint', [HINT, ROWS], 'regions')
    drawn('d. every store, kept', [FROM_FILE, EVERY, EVERY_ROWS], 'every')
    fig['keptSide'] = {}                                             # plans only: can the side whose rows are all kept be the copy?
    for label, df in (('stores left join receipts', file_stores.join(y2025, 'store', 'left')),
                      ('broadcast(stores) left join receipts', broadcast(file_stores).join(y2025, 'store', 'left')),
                      ('receipts left join stores', y2025.join(file_stores, 'store', 'left'))):
        fig['keptSide'][label] = re.search(r'(BroadcastHashJoin|SortMergeJoin|ShuffledHashJoin|BroadcastNestedLoopJoin)', plan_before(df))[1]
    print(f'   can the side whose rows are all kept be the copy? (plans only) {fig["keptSide"]}')
    fig['sameAnswer'] = (fig['drawn']['a. the directory from its file']['rows'] == fig['drawn']['b. the directory from the database']['rows']
                         == fig['drawn']['c. the database with a hint']['rows'])
    print(f'   a, b and c give the same five totals: {fig["sameAnswer"]}')

    print('== 2. Trials (five each)')
    fig['trials'] = collections.defaultdict(list)
    for r in range(5):
        for key, cells in (('totals', [TOTALS, TOTALS_ROWS]), ('file', [FROM_FILE, JOIN, ROWS]), ('database', [FROM_DB, JOIN, ROWS]),
                           ('hint', [FROM_DB, HINT, ROWS]), ('every', [FROM_FILE, EVERY, EVERY_ROWS])):
            page = ui_page(run(pq, cells, ns))
            rec = {'seconds': page['cells'][-1]['seconds'], 'jobs': len(page['jobs']), 'join': join_node(page),
                   'receiptsWritten': receipts_written(page),
                   'shuffleWriteBytes': sum(x['shuffleWriteBytes'] for x in page['stages'] if x['status'] == 'COMPLETE'),
                   'broadcast': {k: v for k, v in relation_copies(page['broadcasts']).items()}}
            if key == 'database': rec['timeline'] = timeline(page)
            fig['trials'][key].append(rec)
        print(f'   round {r + 1}: ' + ', '.join(f'{k} {v[-1]["seconds"]:.2f} s ({v[-1]["jobs"]} jobs, {v[-1]["join"]}, {v[-1]["receiptsWritten"]:,} receipts written)'
                                           for k, v in fig['trials'].items()))
        print(f'     the database\'s timeline: {fig["trials"]["database"][-1]["timeline"]}')
    fig['medians'] = {k: statistics.median(x['seconds'] for x in v) for k, v in fig['trials'].items()}
    print(f'   medians (s): {fig["medians"]}')

    print('== 3. With AQE off: the database\'s join as planned (twice)')
    fig['aqeOff'] = []
    for r in range(2):
        spark.conf.set('spark.sql.adaptive.enabled', 'false')
        page = ui_page(run(pq, [FROM_DB, JOIN, ROWS], ns))
        spark.conf.set('spark.sql.adaptive.enabled', 'true')
        fig['aqeOff'].append(page); print_page(f'AQE off {r + 1}', page)

    print('== 4. A small table Spark builds from the huge one: Episode 4\'s totals joined back')
    fig['back'] = ui_page(run(pq, [TOTALS, BACK, BACK_ROWS], ns))
    fig['back']['estimate'] = estimate(ns['totals']); fig['back']['timeline'] = timeline(fig['back'])
    print_page('totals joined back', fig['back'])
    print(f'     estimate of the totals {fig["back"]["estimate"]:,} B; ran {join_node(fig["back"])}; receipts written {receipts_written(fig["back"]):,}')

    print('== 5. Small on disk, large in memory: a wide table broadcast by the size of its file')
    WIDE = os.path.join(DATA, 'ep05_wide')
    (spark.range(300_000).select(F.concat(F.lit('S-'), col('id').cast('string')).alias('store'),
                                 F.lit('x' * 180).alias('notes'),
                                 F.element_at(F.array(*[F.lit(r) for r in REGIONS]), (col('id') % 5 + 1).cast('int')).alias('region'))
         .coalesce(1).write.mode('overwrite').parquet(WIDE))
    ns['wide'] = spark.read.parquet(WIDE)
    wcells = run(pq, ['wq = (y2025.join(wide, "store")\n    .groupBy("region").agg(F.max(F.length("notes"))))', 'rows = wq.collect()'], {**ns, 'F': F})
    fig['wide'] = ui_page(wcells); fig['wide']['fileBytes'] = sum(os.path.getsize(f) for f in glob.glob(WIDE + '/*.parquet'))
    fig['wide']['estimate'] = estimate(ns['wide'])
    print_page('wide table', fig['wide'])

    print('== 6. The live UI, as its server renders it (saved in out/ep05-ui, not in git)')
    fig['uiText'] = {}
    for key, page in fig['drawn'].items():
        q = page['sql'][-1]['id']
        txt = ui_html(f'SQL/execution/?id={q}', 'sql-' + key[0])
        raw = open(os.path.join(UI_PAGES, 'sql-' + key[0] + '.html')).read()
        dot = re.search(r'<div class="dot-file">(.*?)</div>', raw, re.S)
        dot = html.unescape(dot.group(1)) if dot else ''
        details = txt[txt.find('== Physical Plan =='):]
        fig['uiText'][key] = {'query': q, 'title': (re.search(r'Details for Query \d+', txt) or [None])[0],
                              'initialPlan': '== Initial Plan ==' in txt, 'finalPlan': '== Final Plan ==' in txt,
                              'graphLabels': [l.replace('\\n', '\n') for l in re.findall(r'label="([^"]*)"', dot)],
                              'details': details[:details.find('(1) Scan')] if '(1) Scan' in details else details[:4000]}
    jobs_txt = ui_html('jobs/', 'jobs'); ui_html('SQL/', 'sql')
    fig['uiText']['jobsTab'] = {'completedJobsHeading': (re.search(r'Completed Jobs \(\d+\)', jobs_txt) or [None])[0]}
    for key, v in fig['uiText'].items(): print(f'   {key}: {json.dumps(v)[:400]}')
    spark.stop()
finally:
    for p in procs: p.terminate()
    time.sleep(3)
    subprocess.run(['pkill', '-f', 'CoarseGrainedExecutorBackend'])
    if os.path.exists(os.path.join(ROOT, 'derby.log')):              # Derby's own log, written where the driver started
        shutil.move(os.path.join(ROOT, 'derby.log'), os.path.join(ROOT, 'out', 'ep05-derby.log'))

# ---- What the run found ----
print('== What the run found')
D = fig['drawn']
for k, p in D.items():
    print(f'   {k}: {p["cells"][-1]["seconds"]:.2f} s, {len(p["jobs"])} jobs, planned {re.search(r"(BroadcastHashJoin|SortMergeJoin)", p["planBefore"])[1]},'
          f' ran {join_node(p)}, receipts written to shuffle files {receipts_written(p):,}')
print(f'   estimates: {fig["estimates"]}')
print(f'   medians: {fig["medians"]}')
tl = [t['timeline'] for t in fig['trials']['database']] + [D['b. the directory from the database']['timeline']]
fig['switchBeforeAnyReceiptsTaskEnded'] = [t['broadcastJobSubmitted'] < min(t['receiptsTasksEnd']) for t in tl]
fig['everyReceiptWrittenEveryTime'] = all(t['receiptsRecordsWritten'] == 400_000 and t['receiptsTasksStatus'] == ['SUCCESS'] for t in tl)
print(f'   AQE started the broadcast before any receipts\' task ended, every time: '
      f'{all(t["broadcastJobSubmitted"] is not None and t["receiptsTasksEnd"] and t["broadcastJobSubmitted"] < min(t["receiptsTasksEnd"]) for t in tl)}'
      f'; all four still wrote every receipt: {all(t["receiptsRecordsWritten"] == 400_000 and t["receiptsTasksStatus"] == ["SUCCESS"] for t in tl)}')
os.makedirs(os.path.join(ROOT, 'public', 'spark05'), exist_ok=True)
with open(os.path.join(ROOT, 'public', 'spark05', 'ui.json'), 'w') as f: json.dump(fig, f, indent=1)
print('saved public/spark05/ui.json')
