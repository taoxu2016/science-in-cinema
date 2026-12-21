"""Tutorial Episode 6 ("Why is one Spark task taking forever?"): what the demo really does.
python3 -I -u demos/spark/ep06_checks.py          (about 30 minutes; writes public/spark06/ui.json for the film)
Needs pyspark, pyarrow and pandas: `pip install --break-system-packages pyspark pyarrow pandas`.

Episode 5 ended on 2025's receipts as 2,000 equal bars (every store has exactly 200 receipts) and a question: what if one
store had far more than all the rest? Why is one Spark task taking forever? This demo gives one store far more: S-1270, the
store under Episode 5's tall bar, has 4,000,200 receipts in 2025 against 200 for each of the other 1,999 (common.py,
receipts_skewed; invented data). It runs on the cluster Episodes 2 to 5 drew (Spark's standalone manager on one machine, two
executors of two cores each, adaptive query execution on, spark.shuffle.readHostLocalDisk off as in Episode 4), at Spark's
defaults unless a section says otherwise. The notebook's cells are kept as text and run with exec(), so the code on screen is
the code that ran; only the names in quotes are swapped for the real folders. A cell that writes to a folder writes into an
empty one: the folder is deleted before the cell runs, so the code needs no mode("overwrite").

The directory is Episode 5's (2,000 stores, five invented regions, store i in region i mod 5), as one Parquet file.

Sections:
 0. Spark's settings for skew (read from the session, never from memory); the archive (S-1270's receipts and the others'),
    its files, and how 2025 is read in pieces (and S-1270's receipts in each piece); which of the 200 shuffle partitions a
    store's rows go to (pmod(hash(store), 200)).
 1. The drawn run (the notebook), each part after warm-ups:
    a. Episode 4's totals by store (groupBy and sum): no task gets S-1270's receipts; each task adds up its own first;
    b. Episode 5's join from the directory's file (a broadcast join): each task reads its piece;
    c. Episode 5's join back of the totals to the receipts (planned sort-merge, switched by adaptive query execution);
    d. Episode 5's left join that keeps every store: a sort-merge join that adaptive query execution may not split;
    e. Episode 5's fix: add up first, then the left join;
    f. every receipt with its region, the directory joined with a sort-merge hint, written: the join adaptive query
       execution splits, at its defaults;
    g. the same with skew handling off (spark.sql.adaptive.skewJoin.enabled false);
    h. a running total for each store (a window), written;
    i. each store's biggest receipt, by a Python function given each store's receipts (applyInPandas);
    j. d salted: the receipts given a salt from their id, the directory copied once for each salt.
    For each: the plan before and after it ran, its jobs, stages and tasks with their times and records, every task's
    shuffle reads and spills, the stage's summary (as the stage page shows it), and the SQL entry with each step's metrics.
 2. Trials: a to j three times each; records and the busiest task against the median.
 3. Where skew handling applies, and where it doesn't: the 256 MB threshold (raised above the partition); which side of each
    join type can be split and a join whose input is an aggregate (small queries, with the threshold and the advisory size
    lowered to 1 MB, recorded with each probe and never drawn); rebalance against repartition; collect_list and row_number.
 4. The live UI's own pages (the SQL pages and the stage pages of the drawn run, and the Jobs tab), saved in out/ep06-ui,
    not in git, with the stage page's labels read from Spark's own stagepage.js.
 5. Last: the directory on the left of a sort-merge join that carries every column. A sort-merge join holds the right
    side's rows for each key while it joins them, here S-1270's four million receipts with their notes, and in the first run
    the executors ran out of memory (exit code 52) until the job was aborted. Recorded for Episode 9, not drawn here.
It prints what it finds, then checks each figure and claim the script states (episodes/spark06/script.txt) against the run."""
import collections, contextlib, glob, html, io, json, os, re, shutil, statistics, subprocess, sys, time, urllib.request, zipfile
from datetime import datetime
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))   # works under python3 -I too
import pyspark
from pyspark.sql import SparkSession, Window, functions as F
from pyspark.sql.functions import col, broadcast
from common import receipts, receipts_skewed, HOT_STORE, HOT_EXTRA, _get, DATA, ROOT

SHUFFLE_PARTITIONS = '200'                          # Spark's default, set explicitly as in Episodes 2 to 5
DISK = os.path.join(ROOT, 'out', 'ep06-disk')       # each worker's local folder and work folder
REGIONS = ['North', 'South', 'East', 'West', 'Central']
STORES_PQ = os.path.join(DATA, 'ep05_stores')       # Episode 5's directory file (made here if missing, the same way)
WRITES = os.path.join(DATA, 'ep06_out')             # where the cells' writes go (emptied before each)

# The notebook. No line longer than 44 characters.
READ = ['receipts = spark.read.parquet("receipts")',
        'y2025 = receipts.filter(col("year") == 2025)']
STORES = 'stores = spark.read.parquet("stores")'
TOTALS = 'totals = (y2025.groupBy("store")\n          .sum("amount"))'
TOTALS_ROWS = 'rows = totals.collect()'
JOIN = 'regions = (y2025.join(stores, "store")\n           .groupBy("region").sum("amount"))'
ROWS = 'rows = regions.collect()'
BACK = 'shares = (y2025.join(totals, "store")\n    .select(col("amount")\n            / col("sum(amount)")))'
BACK_ROWS = 'shares.write.parquet("shares")'
EVERY = 'every = (stores\n    .join(y2025, "store", "left")\n    .groupBy("store", "region")\n    .sum("amount"))'
EVERY_ROWS = 'rows = every.collect()'
FIRST = 'every = stores.join(totals, "store", "left")'
NAMED = 'named = y2025.join(\n    stores.hint("merge"), "store")'
NAMED_WRITE = 'named.write.parquet("named")'
RUNNING = ('w = (Window.partitionBy("store")\n     .orderBy("id"))\n'
           'running = y2025.withColumn(\n    "so_far", F.sum("amount").over(w))')
RUNNING_WRITE = 'running.write.parquet("running")'
BIGGEST = 'def biggest(p):\n    return p.sort_values("amount").tail(1)'
PAIRS = 'pairs = y2025.select("store", "amount")'
TOP = 'top = (pairs.groupBy("store")\n    .applyInPandas(biggest, pairs.schema))'
TOP_ROWS = 'rows = top.collect()'
SALTED = ('salted = y2025.withColumn(\n    "salt", col("id") % 8)\n'
          'keys = stores.crossJoin(\n    spark.range(8).withColumnRenamed(\n        "id", "salt"))\n'
          'every = (keys\n    .join(salted, ["store", "salt"], "left")\n    .groupBy("store", "region")\n    .sum("amount"))')
CELLS = READ + [STORES, TOTALS, TOTALS_ROWS, JOIN, ROWS, BACK, BACK_ROWS, EVERY, EVERY_ROWS, FIRST, NAMED, NAMED_WRITE,
                RUNNING, RUNNING_WRITE, BIGGEST, PAIRS, TOP, TOP_ROWS, SALTED]
for c in CELLS:
    assert max(len(l) for l in c.split('\n')) <= 44, c


def real_code(code, pq):
    code = code.replace('"receipts"', repr(pq)).replace('parquet("stores")', f'parquet({STORES_PQ!r})')
    for name in ('shares', 'named', 'running'):
        code = code.replace(f'.parquet("{name}")', f'.parquet({os.path.join(WRITES, name)!r})')
    return code


def namespace(spark):
    return {'spark': spark, 'col': col, 'broadcast': broadcast, 'Window': Window, 'F': F}


# ---- The Spark UI's figures (as in ep05_checks.py) ----
def ui_duration(ms):
    if ms is None: return None
    if ms < 100: return f'{int(ms)} ms'
    s = ms / 1000
    if s < 1: return f'{s:.1f} s'
    if s < 60: return f'{s:.0f} s'
    m = s / 60
    return f'{m:.1f} min' if m < 10 else f'{m:.0f} min' if m < 60 else f'{m / 60:.1f} h'


def epoch(ui_time):
    return datetime.strptime(ui_time.replace('GMT', '+0000'), '%Y-%m-%dT%H:%M:%S.%f%z').timestamp() if ui_time else None


def ms_between(a, b):
    return round((epoch(b) - epoch(a)) * 1000) if a and b else None


def _m(t, *path):
    v = t.get('taskMetrics', {})
    for p in path: v = v.get(p, {}) if isinstance(v, dict) else {}
    return v if isinstance(v, (int, float)) else None


def snapshot():
    return ({j['jobId'] for j in _get('jobs')}, {q['id'] for q in _get('sql?length=10000')})


def run_cell(code, ns, pq):
    real = real_code(code, pq)
    for name in ('shares', 'named', 'running'):
        if f'.parquet("{name}")' in code: shutil.rmtree(os.path.join(WRITES, name), ignore_errors=True)
    j0, q0 = snapshot(); buf = io.StringIO(); t = time.time()
    with contextlib.redirect_stdout(buf):
        try: value = eval(real, ns)
        except SyntaxError: exec(real, ns); value = None
    seconds = round(time.time() - t, 3)
    time.sleep(1.5)
    jobs = sorted([j for j in _get('jobs') if j['jobId'] not in j0], key=lambda j: j['jobId'])
    sql = [q for q in _get('sql?length=10000') if q['id'] not in q0]
    return {'code': code, 'seconds': seconds, 'printed': buf.getvalue() or None, 'jobIds': [j['jobId'] for j in jobs],
            'sqlIds': [q['id'] for q in sql]}


def run(pq, cells, ns):
    return [run_cell(code, ns, pq) for code in cells]


def plan_before(df):
    return df._jdf.queryExecution().executedPlan().toString()


JOIN_NAME = re.compile(r'(BroadcastHashJoin|SortMergeJoin|ShuffledHashJoin|BroadcastNestedLoopJoin)')
QUANTILES = '0.0,0.25,0.5,0.75,1.0'


def ui_page(cells):
    """Everything the UI shows for these cells: jobs and stages with their times, every task with its executor, records,
    shuffle reads and spills, each stage's summary (the stage page's Summary Metrics), and the SQL entries."""
    job_ids = {i for c in cells for i in c['jobIds']}
    sql_ids = {i for c in cells for i in c['sqlIds']}
    jobs = sorted([j for j in _get('jobs') if j['jobId'] in job_ids], key=lambda j: j['jobId'])
    stage_ids = {i for j in jobs for i in j['stageIds']}
    stages = sorted([x for x in _get('stages') if x['stageId'] in stage_ids], key=lambda x: (x['stageId'], x['attemptId']))
    tasks, summaries = {}, {}
    for x in stages:
        if x['status'] == 'SKIPPED': continue
        key = f'{x["stageId"]}.{x["attemptId"]}'
        tl = _get(f'stages/{x["stageId"]}/{x["attemptId"]}/taskList?length=100000')
        tasks[key] = [{
            'task': t['taskId'], 'index': t['index'], 'partition': t.get('partitionId', t['index']), 'attempt': t['attempt'],
            'executor': t['executorId'], 'status': t['status'], 'launch': t['launchTime'], 'ms': t.get('duration'),
            'start': epoch(t['launchTime']), 'end': epoch(t['launchTime']) + (t.get('duration') or 0) / 1000,
            'runMs': _m(t, 'executorRunTime'), 'gcMs': _m(t, 'jvmGcTime'),
            'records': _m(t, 'inputMetrics', 'recordsRead'), 'inputBytes': _m(t, 'inputMetrics', 'bytesRead'),
            'shuffleWriteBytes': _m(t, 'shuffleWriteMetrics', 'bytesWritten'), 'shuffleWrite': _m(t, 'shuffleWriteMetrics', 'recordsWritten'),
            'shuffleRead': _m(t, 'shuffleReadMetrics', 'recordsRead'),
            'remoteBytes': _m(t, 'shuffleReadMetrics', 'remoteBytesRead'), 'localBytes': _m(t, 'shuffleReadMetrics', 'localBytesRead'),
            'outRecords': _m(t, 'outputMetrics', 'recordsWritten'), 'outBytes': _m(t, 'outputMetrics', 'bytesWritten'),
            'spillMemory': _m(t, 'memoryBytesSpilled'), 'spillDisk': _m(t, 'diskBytesSpilled'),
            'peakMemory': _m(t, 'peakExecutionMemory')} for t in sorted(tl, key=lambda t: (t['index'], t['attempt']))]
        try: summaries[key] = _get(f'stages/{x["stageId"]}/{x["attemptId"]}/taskSummary?quantiles={QUANTILES}')
        except Exception as e: summaries[key] = {'error': str(e)}
    sql = sorted([q for q in _get('sql?length=10000&details=true&planDescription=true') if q['id'] in sql_ids], key=lambda q: q['id'])
    return {
        'cells': [{k: c[k] for k in ('code', 'seconds', 'printed', 'jobIds', 'sqlIds')} for c in cells],
        'jobs': [{'id': j['jobId'], 'description': j['name'], 'uiDescription': j.get('description'), 'status': j['status'],
                  'stageIds': sorted(j['stageIds']), 'submitted': epoch(j.get('submissionTime')), 'completed': epoch(j.get('completionTime')),
                  'durationMs': ms_between(j.get('submissionTime'), j.get('completionTime')),
                  'duration': ui_duration(ms_between(j.get('submissionTime'), j.get('completionTime'))),
                  'stages': j['numCompletedStages'], 'stagesSkipped': j['numSkippedStages'],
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
                    'spillMemory': x.get('memoryBytesSpilled', 0), 'spillDisk': x.get('diskBytesSpilled', 0)}
                   for x in stages],
        'tasks': tasks, 'summaries': summaries,
        'sql': [{'id': q['id'], 'description': q['description'], 'submitted': epoch(q.get('submissionTime')), 'durationMs': q['duration'],
                 'duration': ui_duration(q['duration']), 'jobs': q.get('successJobIds', []),
                 'nodes': [{'id': n['nodeId'], 'name': n['nodeName'], 'metrics': {m['name']: m['value'] for m in n['metrics']},
                            'desc': n.get('desc', '')} for n in q['nodes']],
                 'edges': [[e['fromId'], e['toId']] for e in q.get('edges', [])], 'plan': q.get('planDescription', '')}
                for q in sql]}


def join_node(page):
    q = page['sql'][-1]
    return next((n['name'] for n in q['nodes'] if 'Join' in n['name']), None)


def reads(page):
    """The stage that read the most shuffle records, with its tasks' records (largest first), its busiest task and the median."""
    run = [x for x in page['stages'] if x['status'] == 'COMPLETE' and x['shuffleReadRecords']]
    if not run: return None
    x = max(run, key=lambda x: x['shuffleReadRecords'])
    ts = page['tasks'][f'{x["id"]}.{x["attempt"]}']
    recs = sorted((t['shuffleRead'] or 0 for t in ts), reverse=True)
    runs = sorted(t['runMs'] or 0 for t in ts)
    return {'stage': x['id'], 'tasks': len(ts), 'records': recs, 'maxRecords': recs[0], 'medianRecords': statistics.median(recs),
            'maxRunMs': runs[-1], 'medianRunMs': statistics.median(runs),
            'bytes': sorted(((t['localBytes'] or 0) + (t['remoteBytes'] or 0) for t in ts), reverse=True),
            'spillDisk': sum(t['spillDisk'] or 0 for t in ts), 'spillMemory': sum(t['spillMemory'] or 0 for t in ts)}


def aqe_read(page):
    """Every AQEShuffleRead step of the query, with its description and metrics (skewed partitions and splits)."""
    q = page['sql'][-1]
    out = []
    for n in q['nodes']:
        if n['name'].startswith('AQEShuffleRead'):
            out.append({'name': n['name'], 'desc': n['desc'][:200],
                        **{k: v for k, v in n['metrics'].items() if k in ('number of partitions', 'number of skewed partitions',
                           'number of skewed partition splits', 'number of coalesced partitions', 'partition data size')}})
    return out


def final_join(page):
    plan = page['sql'][-1]['plan'] or ''
    lines = [l.strip() for l in plan.splitlines() if JOIN_NAME.search(l) or 'AQEShuffleRead' in l]
    return lines[:12]


def print_page(label, p):
    print(f'-- {label}')
    for c in p['cells']:
        print(f'   cell {c["code"].splitlines()[0][:46]:<46} {c["seconds"]:.2f} s jobs {c["jobIds"]}')
    t0 = min([j['submitted'] for j in p['jobs']] or [0])
    for j in p['jobs']:
        print(f'   job {j["id"]} {j["status"]}: {j["duration"]} at {j["submitted"] - t0:.3f} s | stages {j["stageIds"]} ({j["stages"]} run, {j["stagesSkipped"]} skipped)'
              f' | tasks {j["tasks"]} (+{j["tasksSkipped"]} skipped)')
    for x in p['stages']:
        ts = p['tasks'].get(f'{x["id"]}.{x["attempt"]}', [])
        by = collections.Counter(t['executor'] for t in ts)
        rr = sorted((t['shuffleRead'] or 0 for t in ts), reverse=True)
        rm = sorted((t['runMs'] or 0 for t in ts), reverse=True)
        print(f'   stage {x["id"]}.{x["attempt"]} {x["status"]}: {x["tasks"]} tasks | {x["duration"]}'
              + (f' {x["submitted"] - t0:.3f} -> {x["completed"] - t0:.3f} s' if x['submitted'] and x['completed'] else '')
              + f' | in {x["inputRecords"]:,} | shuffle write {x["shuffleWriteBytes"]:,} B / {x["shuffleWriteRecords"]:,}'
              f' | read {x["shuffleReadBytes"]:,} B / {x["shuffleReadRecords"]:,} | out {x["outputRecords"]:,}'
              f' | spill disk {x["spillDisk"]:,} | by executor {dict(by)}')
        if len(ts) > 1:
            print(f'       tasks\' shuffle reads {rr[:8]}{" ..." if len(rr) > 8 else ""} | run ms {rm[:8]} (median {statistics.median(rm):.0f})')
    for q in p['sql']:
        print(f'   SQL {q["id"]}: {q["duration"]}, jobs {q["jobs"]}')
    for a in aqe_read(p): print(f'     {a}')
    for l in final_join(p): print(f'     | {l[:150]}')


fig = {'made': time.strftime('%Y-%m-%d'), 'pyspark': pyspark.__version__, 'pysparkHome': os.path.dirname(pyspark.__file__),
       'shufflePartitions': int(SHUFFLE_PARTITIONS), 'hotStore': HOT_STORE}

print('== A cluster on one machine: Spark\'s standalone cluster manager, one master and two workers of two cores')
HOME = os.path.dirname(pyspark.__file__)
env = {**os.environ, 'SPARK_HOME': HOME}
logs = os.path.join(ROOT, 'out'); os.makedirs(logs, exist_ok=True)
shutil.rmtree(DISK, ignore_errors=True)
cls = os.path.join(HOME, 'bin', 'spark-class')
procs = [subprocess.Popen([cls, 'org.apache.spark.deploy.master.Master', '--host', '127.0.0.1', '--port', '7077', '--webui-port', '8080'],
                          env=env, stdout=open(os.path.join(logs, 'ep06-master.log'), 'w'), stderr=subprocess.STDOUT)]
time.sleep(8)
for i in (1, 2):
    os.makedirs(os.path.join(DISK, f'w{i}'), exist_ok=True)
    procs.append(subprocess.Popen([cls, 'org.apache.spark.deploy.worker.Worker', '--cores', '2', '--memory', '1g',
                                   '--webui-port', str(8080 + i), '--work-dir', os.path.join(DISK, f'work{i}'), 'spark://127.0.0.1:7077'],
                                  env={**env, 'SPARK_LOCAL_DIRS': os.path.join(DISK, f'w{i}')},
                                  stdout=open(os.path.join(logs, f'ep06-worker{i}.log'), 'w'), stderr=subprocess.STDOUT))
time.sleep(10)
events = os.path.join(ROOT, 'out', 'spark-events-ep06'); shutil.rmtree(events, ignore_errors=True); os.makedirs(events)
UI_PAGES = os.path.join(ROOT, 'out', 'ep06-ui'); shutil.rmtree(UI_PAGES, ignore_errors=True); os.makedirs(UI_PAGES)
os.makedirs(WRITES, exist_ok=True)


def ui_html(path, name):
    html_ = urllib.request.urlopen('http://localhost:4040/' + path).read().decode()
    open(os.path.join(UI_PAGES, name + '.html'), 'w').write(html_)
    return ' '.join(re.sub(r'<[^>]+>', ' ', html_).replace('&nbsp;', ' ').split())


def wait_executors(n=2):
    while len([e for e in _get('allexecutors') if e['isActive'] and e['id'] != 'driver']) < n: time.sleep(0.5)


SKEW_KEYS = ('spark.sql.adaptive.enabled', 'spark.sql.adaptive.skewJoin.enabled', 'spark.sql.adaptive.skewJoin.skewedPartitionFactor',
             'spark.sql.adaptive.skewJoin.skewedPartitionThresholdInBytes', 'spark.sql.adaptive.advisoryPartitionSizeInBytes',
             'spark.sql.adaptive.forceOptimizeSkewedJoin', 'spark.sql.adaptive.optimizeSkewsInRebalancePartitions.enabled',
             'spark.sql.adaptive.rebalancePartitionsSmallPartitionFactor', 'spark.sql.adaptive.coalescePartitions.enabled',
             'spark.sql.adaptive.coalescePartitions.parallelismFirst', 'spark.sql.adaptive.coalescePartitions.minPartitionSize',
             'spark.sql.adaptive.localShuffleReader.enabled', 'spark.sql.autoBroadcastJoinThreshold', 'spark.sql.shuffle.partitions',
             'spark.shuffle.readHostLocalDisk', 'spark.sql.execution.arrow.pyspark.enabled', 'spark.executor.memory', 'spark.memory.fraction')

try:
    spark = (SparkSession.builder.master('spark://127.0.0.1:7077').appName('spark-series-demo')
             .config('spark.sql.shuffle.partitions', SHUFFLE_PARTITIONS)
             .config('spark.scheduler.minRegisteredResourcesRatio', '1.0')
             .config('spark.scheduler.maxRegisteredResourcesWaitingTime', '60s')
             .config('spark.shuffle.readHostLocalDisk', 'false')            # one machine behaves as two (Episode 4)
             .config('spark.eventLog.enabled', 'true').config('spark.eventLog.dir', 'file://' + events)
             .getOrCreate())
    spark.sparkContext.setLogLevel('ERROR'); wait_executors()

    def setting(k):
        try: return spark.conf.get(k)
        except Exception:
            try: return spark.sparkContext.getConf().get(k)
            except Exception: return None
    fig['settings'] = {k: setting(k) for k in SKEW_KEYS}
    for k, v in fig['settings'].items(): print(f'   {k} = {v}')
    fig['executorsAtStart'] = [{'id': e['id'], 'cores': e['totalCores'], 'hostPort': e['hostPort'], 'maxMemory': e.get('maxMemory')}
                               for e in _get('allexecutors')]

    print('== 0. The archive with one store given far more, and the directory')
    pq_v2, _ = receipts(spark)
    pq = receipts_skewed(spark, pq_v2)
    if not os.path.exists(STORES_PQ):
        (spark.range(2000).select(F.concat(F.lit('S-'), col('id').cast('string')).alias('store'),
                                  F.element_at(F.array(*[F.lit(r) for r in REGIONS]), (col('id') % 5 + 1).cast('int')).alias('region'))
         .coalesce(1).write.parquet(STORES_PQ))
    stores = spark.read.parquet(STORES_PQ)
    y2025 = spark.read.parquet(pq).filter(col('year') == 2025)
    per = y2025.groupBy('store').count()
    hot = per.filter(col('store') == HOT_STORE).collect()[0]['count']
    rest = per.filter(col('store') != HOT_STORE).agg(F.min('count').alias('min'), F.max('count').alias('max'),
                                                    F.sum('count').alias('sum'), F.count(F.lit(1)).alias('stores')).collect()[0]
    files = sorted(glob.glob(f'{pq}/year=2025/*.parquet'))
    fig['archive'] = {'folder': os.path.basename(pq), 'y2025Rows': y2025.count(), 'stores': per.count(), 'hotReceipts': hot,
                      'others': {'min': rest['min'], 'max': rest['max'], 'sum': rest['sum'], 'stores': rest['stores']},
                      'y2025Files': len(files), 'y2025FileBytes': [os.path.getsize(f) for f in files],
                      'otherYearsSameFiles': all(os.path.samefile(f, f.replace(pq, pq_v2)) for f in glob.glob(f'{pq}/year=2016/*.parquet')),
                      'directoryRows': stores.count()}
    pieces = (y2025.groupBy(F.spark_partition_id().alias('piece'))
              .agg(F.count(F.lit(1)).alias('rows'), F.sum((col('store') == HOT_STORE).cast('int')).alias('hot'))
              .orderBy('piece').collect())
    fig['archive']['pieces'] = [{'piece': r['piece'], 'rows': r['rows'], 'hot': r['hot']} for r in pieces]
    slot = spark.range(1).select(F.expr(f"pmod(hash('{HOT_STORE}'), {SHUFFLE_PARTITIONS})").alias('p'),
                                 F.expr(f"pmod(hash('S-1042'), {SHUFFLE_PARTITIONS})").alias('q')).collect()[0]
    shares = (spark.read.parquet(pq_v2).filter(col('year') == 2025).select('store').distinct()
              .select(F.expr(f'pmod(hash(store), {SHUFFLE_PARTITIONS})').alias('p')).groupBy('p').count())
    fig['archive']['hotPartition'] = slot['p']; fig['archive']['S-1042Partition'] = slot['q']
    fig['archive']['storesInHotPartition'] = shares.filter(col('p') == slot['p']).collect()[0]['count']
    fig['archive']['storesPerPartition'] = {'min': shares.agg(F.min('count')).collect()[0][0], 'max': shares.agg(F.max('count')).collect()[0][0],
                                            'partitionsWithStores': shares.count()}
    print(f'   {json.dumps(fig["archive"])}')
    salts = spark.range(8).select(F.expr(f"pmod(hash('{HOT_STORE}', id), {SHUFFLE_PARTITIONS})").alias('p')).collect()
    fig['archive']['saltedPartitions'] = sorted(r['p'] for r in salts)
    top = y2025.filter(col('store') == HOT_STORE).agg(F.max('amount').alias('m')).collect()[0]['m']
    fig['archive']['hotTop'] = {'amount': str(top), 'receipts': y2025.filter((col('store') == HOT_STORE) & (col('amount') == top)).count()}
    mb = 1024 * 1024; sizes = fig['archive']['y2025FileBytes']                       # Episode 3's rule, as its demo checked it
    cap = min(128 * mb, max(4 * mb, (sum(sizes) + 4 * mb * len(sizes)) / 4))
    packed, cur = [], None
    for z in sorted(sizes, reverse=True):
        if cur is None or cur + z > cap: packed.append(0); cur = 0
        packed[-1] += 1; cur += z + 4 * mb
    fig['archive']['piecesByRule'] = {'maxSplitBytes': cap, 'filesPerPiece': packed}
    print(f'   salted partitions {fig["archive"]["saltedPartitions"]}; top amount {fig["archive"]["hotTop"]}; pieces by rule {packed}')

    print('== Warm-up')
    ns = namespace(spark)
    run(pq, READ + [STORES], ns)
    for r in range(2):
        w = [run(pq, [TOTALS, TOTALS_ROWS], ns), run(pq, [JOIN, ROWS], ns), run(pq, [EVERY, EVERY_ROWS], ns), run(pq, [NAMED, NAMED_WRITE], ns)]
        print(f'   warm-up {r + 1}: ' + ', '.join(f'{c[-1]["seconds"]:.2f} s' for c in w))

    print('== 1. The drawn run')
    fig['drawn'] = {}
    def drawn(key, cells, df_name, conf=None):
        for k, v in (conf or {}).items(): spark.conf.set(k, v)
        try:
            pre = run(pq, cells[:-1], ns)
            before = plan_before(ns[df_name])
            last = run(pq, cells[-1:], ns)
            page = ui_page(pre + last)
            page['planBefore'] = before
            page['conf'] = conf or {}
            if 'rows' in ns and cells[-1].startswith('rows'): page['rowCount'] = len(ns['rows'])
            page['reads'] = reads(page); page['aqeRead'] = aqe_read(page); page['finalJoin'] = final_join(page)
            fig['drawn'][key] = page; print_page(key, page)
            print(f'     planned {(JOIN_NAME.search(before) or [None, "no join"])[1]} | ran {join_node(page)} | busiest read {page["reads"]["maxRecords"] if page["reads"] else None:,}'
                  if page['reads'] else f'     planned {(JOIN_NAME.search(before) or [None, "no join"])[1]} | ran {join_node(page)}')
        except Exception as e:
            fig['drawn'][key] = {'error': str(e)[:2000]}; print(f'-- {key}: FAILED {str(e)[:600]}')
        finally:
            for k in (conf or {}): spark.conf.unset(k)
    drawn('a. totals by store', READ + [STORES, TOTALS, TOTALS_ROWS], 'totals')
    drawn('b. the join from the file', [JOIN, ROWS], 'regions')
    drawn('c. the totals joined back', [TOTALS, BACK, BACK_ROWS], 'shares')
    drawn('d. every store, kept', [EVERY, EVERY_ROWS], 'every')
    drawn('e. every store, added up first', [TOTALS, FIRST, EVERY_ROWS], 'every')
    drawn('f. every receipt named, sort-merge', [NAMED, NAMED_WRITE], 'named')
    drawn('g. the same, skew handling off', [NAMED, NAMED_WRITE], 'named', {'spark.sql.adaptive.skewJoin.enabled': 'false'})
    drawn('h. a running total for each store', [RUNNING, RUNNING_WRITE], 'running')
    drawn('i. each store\'s biggest receipt, in Python', [BIGGEST, PAIRS, TOP, TOP_ROWS], 'top')
    drawn('j. every store, kept, salted', [SALTED, EVERY_ROWS], 'every')
    D = fig['drawn']
    print('   checks of the answers:')
    fig['answers'] = {}
    ref_every = sorted((r['store'], r['region'], str(r['sum(amount)'])) for r in
                       stores.join(y2025, 'store', 'left').groupBy('store', 'region').sum('amount').collect())
    fig['answers']['saltedSameAsKept'] = sorted((r['store'], r['region'], str(r['sum(amount)'])) for r in ns['rows']) == ref_every
    fig['answers']['hotTotal'] = next(x[2] for x in ref_every if x[0] == HOT_STORE)
    named = spark.read.parquet(os.path.join(WRITES, 'named'))
    fig['answers']['namedRows'] = named.count()
    running = spark.read.parquet(os.path.join(WRITES, 'running'))
    fig['answers']['runningRows'] = running.count()
    fig['answers']['runningHotLast'] = str(running.filter(col('store') == HOT_STORE).agg(F.max('so_far')).collect()[0][0])
    print(f'     {fig["answers"]}')

    print('== 2. Trials (three each)')
    fig['trials'] = collections.defaultdict(list)
    TRIALS = (('totals', [TOTALS, TOTALS_ROWS], None), ('file', [JOIN, ROWS], None), ('back', [TOTALS, BACK, BACK_ROWS], None),
              ('kept', [EVERY, EVERY_ROWS], None), ('first', [TOTALS, FIRST, EVERY_ROWS], None), ('named', [NAMED, NAMED_WRITE], None),
              ('namedOff', [NAMED, NAMED_WRITE], {'spark.sql.adaptive.skewJoin.enabled': 'false'}),
              ('running', [RUNNING, RUNNING_WRITE], None), ('python', [BIGGEST, PAIRS, TOP, TOP_ROWS], None),
              ('salted', [SALTED, EVERY_ROWS], None))
    for r in range(3):
        for key, cells, conf in TRIALS:
            for k, v in (conf or {}).items(): spark.conf.set(k, v)
            try:
                page = ui_page(run(pq, cells, ns))
                fig['trials'][key].append({'seconds': page['cells'][-1]['seconds'], 'jobs': len(page['jobs']), 'join': join_node(page),
                                           'reads': page_reads if (page_reads := reads(page)) else None, 'aqeRead': aqe_read(page)})
            except Exception as e:
                fig['trials'][key].append({'error': str(e)[:400]})
            finally:
                for k in (conf or {}): spark.conf.unset(k)
        print(f'   round {r + 1}: ' + ' | '.join(
            f'{k} {v[-1].get("seconds", 0):.2f} s busiest {v[-1]["reads"]["maxRecords"] if v[-1].get("reads") else "-"}'
            f' median {v[-1]["reads"]["medianRecords"] if v[-1].get("reads") else "-"}' for k, v in fig['trials'].items()))
    fig['medians'] = {k: statistics.median(x['seconds'] for x in v if 'seconds' in x) for k, v in fig['trials'].items()}
    print(f'   medians (s): {fig["medians"]}')

    print('== 3. Where skew handling applies, and where it doesn\'t')
    fig['where'] = {}
    def probe(label, df, write=None, conf=None):
        for k, v in (conf or {}).items(): spark.conf.set(k, v)
        try:
            cells = []
            j0, q0 = snapshot(); t = time.time()
            if write: shutil.rmtree(write, ignore_errors=True); df.write.parquet(write)
            else: df.collect()
            sec = time.time() - t; time.sleep(1.5)
            jobs = sorted([j['jobId'] for j in _get('jobs') if j['jobId'] not in j0])
            sql = [q['id'] for q in _get('sql?length=10000') if q['id'] not in q0]
            page = ui_page([{'code': label, 'seconds': sec, 'printed': None, 'jobIds': jobs, 'sqlIds': sql}])
            out = {'seconds': round(sec, 2), 'join': join_node(page), 'reads': reads(page), 'aqeRead': aqe_read(page),
                   'finalJoin': final_join(page), 'conf': conf or {}}
        except Exception as e:
            out = {'error': str(e)[:600]}
        finally:
            for k in (conf or {}): spark.conf.unset(k)
        fig['where'][label] = out
        r = out.get('reads') or {}
        print(f'   {label}: {out.get("join")} | busiest {r.get("maxRecords")} of {r.get("tasks")} tasks, records {r.get("records", [])[:6]} | '
              f'{[a["desc"][:40] + " " + str({k: v for k, v in a.items() if k.startswith("number")}) for a in out.get("aqeRead", [])]} {out.get("error", "")[:300]}')
    sub = os.path.join(WRITES, 'probe')
    m = stores.hint('merge')
    # (1) the drawn join's rule at Spark's defaults: every column carried, so S-1270's partition is over 256 MB
    probe('inner, receipts left, merge hint (f again)', y2025.join(m, 'store'), sub)
    probe('the same, threshold raised to 512 MB', y2025.join(m, 'store'), sub,
          {'spark.sql.adaptive.skewJoin.skewedPartitionThresholdInBytes': '512MB'})
    # (2) which side of each join type can be split: small queries (store and amount only, added up by region afterwards, so
    # nothing is held in memory), with the two sizes lowered to 1 MB so that S-1270's partition (about 21 MB) qualifies.
    # Settings changed here are recorded with each probe; none of these is drawn.
    small = {'spark.sql.adaptive.skewJoin.skewedPartitionThresholdInBytes': '1MB', 'spark.sql.adaptive.advisoryPartitionSizeInBytes': '1MB'}
    r2 = y2025.select('store', 'amount')
    def by_region(df): return df.groupBy('region').agg(F.count(F.lit(1)).alias('n'), F.sum('amount').alias('s'))
    probe('small: inner, receipts left', by_region(r2.join(m, 'store')), None, small)
    probe('small: inner, directory left', by_region(m.join(r2, 'store')), None, small)
    probe('small: left outer, receipts kept', by_region(r2.join(m, 'store', 'left')), None, small)
    probe('small: left outer, directory kept (d)', stores.join(r2, 'store', 'left').groupBy('store', 'region').sum('amount'), None, small)
    probe('small: right outer, directory kept', by_region(r2.join(m, 'store', 'right')), None, small)
    probe('small: full outer', by_region(r2.join(m, 'store', 'full')), None, small)
    probe('small: inner, receipts joined to the totals', r2.join(r2.groupBy('store').sum('amount').hint('merge'), 'store')
          .agg(F.count(F.lit(1))), None, small)
    # (3) beyond joins, at Spark's defaults
    probe('repartition by store, written', y2025.repartition('store'), sub)
    probe('rebalance by store, written', y2025.hint('rebalance', 'store'), sub)
    probe('groupBy store, collect_list', y2025.groupBy('store').agg(F.size(F.collect_list('amount')).alias('n')))
    probe('row_number per store, first only', y2025.withColumn('rk', F.row_number().over(Window.partitionBy('store').orderBy(col('amount').desc())))
          .filter(col('rk') == 1).select('store', 'amount'))

    print('== 4. The live UI, as its server renders it (saved in out/ep06-ui, not in git)')
    fig['uiText'] = {}
    for key, page in D.items():
        if 'sql' not in page: continue
        q = page['sql'][-1]['id']
        txt = ui_html(f'SQL/execution/?id={q}', 'sql-' + key[0])
        raw = open(os.path.join(UI_PAGES, 'sql-' + key[0] + '.html')).read()
        dot = re.search(r'<div class="dot-file">(.*?)</div>', raw, re.S)
        dot = html.unescape(dot.group(1)) if dot else ''
        details = txt[txt.find('== Physical Plan =='):]
        r = page['reads']
        if r: ui_html(f'stages/stage/?id={r["stage"]}&attempt=0', f'stage-{key[0]}')
        fig['uiText'][key] = {'query': q, 'title': (re.search(r'Details for Query \d+', txt) or [None])[0],
                              'graphLabels': [l.replace('\\n', '\n') for l in re.findall(r'label="([^"]*)"', dot)],
                              'details': details[:6000]}
    jobs_txt = ui_html('jobs/', 'jobs'); ui_html('SQL/', 'sql')
    fig['uiText']['jobsTab'] = {'completedJobsHeading': (re.search(r'Completed Jobs \(\d+\)', jobs_txt) or [None])[0]}
    jar = glob.glob(os.path.join(HOME, 'jars', 'spark-core_*.jar'))[0]
    js = zipfile.ZipFile(jar).read('org/apache/spark/ui/static/stagepage.js').decode()
    sw = js[js.find('function getColumnNameForTaskMetricSummary'):]
    sw = sw[:sw.find('\n}\n') + 2]
    fig['uiText']['stagePage'] = {'summaryTitle': 'Summary Metrics for' if 'Summary Metrics for ' in js else None,
                                  'summaryRows': dict(re.findall(r'case "(\w+)":\s*return "([^"]+)";', sw)),
                                  'quantileColumns': re.findall(r'<th>([^<]+)</th>', zipfile.ZipFile(jar).read(
                                      'org/apache/spark/ui/static/stagespage-template.html').decode())[:6]}
    for key, v in fig['uiText'].items(): print(f'   {key}: {json.dumps(v)[:300]}')

    print('== 5. Last, because it can take the executors down: the directory on the left, every column carried (Episode 9)')
    probe('inner, directory left, merge hint, every column', m.join(y2025, 'store'), sub)
    fig['memoryCase'] = fig['where'].pop('inner, directory left, merge hint, every column')
    fig['memoryCase']['executorsLost'] = [e['id'] for e in _get('allexecutors') if not e['isActive'] and e['id'] != 'driver']
    print(f'   {json.dumps(fig["memoryCase"])[:600]}')
    spark.stop()
finally:
    for p in procs: p.terminate()
    time.sleep(3)
    subprocess.run(['pkill', '-f', 'CoarseGrainedExecutorBackend'])

# ---- What the run found ----
print('== What the run found')
for k, p in fig['drawn'].items():
    if 'error' in p: print(f'   {k}: FAILED'); continue
    r = p['reads']
    print(f'   {k}: {p["cells"][-1]["seconds"]:.2f} s, {len(p["jobs"])} jobs, ran {join_node(p)}, '
          + (f'busiest task read {r["maxRecords"]:,} of {r["tasks"]} (median {r["medianRecords"]:,}), run {r["maxRunMs"]} ms (median {r["medianRunMs"]}), '
             f'spilled {r["spillDisk"]:,} B to disk' if r else 'no shuffle read')
          + f' | {[a["desc"][:30] for a in p["aqeRead"]]}')
print(f'   medians: {fig["medians"]}')

# ---- Checks: each figure or claim the script (episodes/spark06/script.txt) states, against this run ----
print('== Checks against the script')
checks = []
def check(said, ok, measured):
    checks.append({'said': said, 'ok': bool(ok), 'measured': measured})
    print(f'   [{"ok" if ok else "FAIL"}] {said}\n         {measured}')
D, W, AR = fig['drawn'], fig['where'], fig['archive']
TOT, FILE, KEPT, FIRSTP, NAMED_P, OFF, RUN_P, PY, SALT = (D[k] for k in (
    'a. totals by store', 'b. the join from the file', 'd. every store, kept', 'e. every store, added up first',
    'f. every receipt named, sort-merge', 'g. the same, skew handling off', 'h. a running total for each store',
    'i. each store\'s biggest receipt, in Python', 'j. every store, kept, salted'))
def stage_where(p, **want): return [x for x in p['stages'] if x['status'] == 'COMPLETE' and all(x[k] == v for k, v in want.items())]
def tasks_of(p, x): return p['tasks'][f'{x["id"]}.{x["attempt"]}']
def mib(text, which):
    """A size from the UI's "partition data size" line, total (min, med, max): which = 0 total, 1 min, 2 med, 3 max, in MiB."""
    v = re.findall(r'([\d.]+) (B|KiB|MiB|GiB)', text)
    v = v[min(which, len(v) - 1)]
    return float(v[0]) * {'B': 1 / 1024 ** 2, 'KiB': 1 / 1024, 'MiB': 1, 'GiB': 1024}[v[1]]
def skewed(p): return [a for a in p['aqeRead'] if 'skewed' in a['desc']]
def recs(p): return p['reads']['records']
hot, others = AR['hotReceipts'], AR['others']
check('[Real] every store had two hundred receipts in 2025 (Episode 5\'s archive); one store now has four million and two hundred: ten times as many as all the other stores together',
      hot == 4_000_200 and others['min'] == others['max'] == 200 and others['stores'] == 1999 and 9.5 <= hot / others['sum'] < 10.5,
      f'S-1270 {hot:,}; the other {others["stores"]:,} stores {others["min"]} to {others["max"]} each, {others["sum"]:,} together; ratio {hot / others["sum"]:.3f}')
check('[Real] on the same cluster, at Spark\'s own settings: two executors of two cores, skew settings at their defaults',
      len([e for e in fig['executorsAtStart'] if e['id'] != 'driver' and e['cores'] == 2]) == 2 and fig['settings']['spark.sql.adaptive.enabled'] == 'true'
      and fig['settings']['spark.sql.adaptive.skewJoin.enabled'] == 'true' and fig['settings']['spark.sql.adaptive.skewJoin.skewedPartitionFactor'] == '5.0'
      and fig['settings']['spark.sql.adaptive.skewJoin.skewedPartitionThresholdInBytes'] == '268435456b'
      and fig['settings']['spark.sql.adaptive.advisoryPartitionSizeInBytes'] == '67108864b',
      f'executors {[(e["id"], e["cores"]) for e in fig["executorsAtStart"]]}; settings {fig["settings"]}')
check('[Real] some shared the store\'s receipts among their tasks; others gave them all to one task',
      max(recs(TOT)) == 8000 and max(recs(FILE)) == 20 and max(recs(KEPT)) > hot,
      f'totals: busiest task read {max(recs(TOT)):,}; the broadcast join {max(recs(FILE)):,}; the left join {max(recs(KEPT)):,}')
mp = stage_where(TOT, inputRecords=4_400_000)[0]
check('[Pieces] twenty twenty-five is read in four pieces by their bytes, as Episode 3 showed; each piece holds about a million of the store\'s receipts',
      len(AR['pieces']) == 4 == mp['tasks'] == len(AR['piecesByRule']['filesPerPiece']) and all(990_000 <= x['hot'] <= 1_010_000 for x in AR['pieces']),
      f'pieces {[(x["rows"], x["hot"]) for x in AR["pieces"]]}; the totals\' map stage {mp["tasks"]} tasks; Episode 3\'s rule gives {AR["piecesByRule"]}')
check('[Pieces] each task adds up its own piece first; each sends on two thousand partial totals; one task adds the eight thousand together',
      sorted(t['shuffleWrite'] for t in tasks_of(TOT, mp)) == [2000] * 4 and TOT['reads']['tasks'] == 1 and recs(TOT) == [8000]
      and any('partial_sum' in l for l in TOT['planBefore'].splitlines()),
      f'map tasks wrote {[t["shuffleWrite"] for t in tasks_of(TOT, mp)]}; the next stage {TOT["reads"]["tasks"]} task reading {recs(TOT)}')
check('[Pieces] Episode 5\'s broadcast join: each task joins its own piece, and only twenty partial totals cross',
      join_node(FILE) == 'BroadcastHashJoin' and sum(x['shuffleWriteRecords'] for x in FILE['stages'] if x['status'] == 'COMPLETE') == 20
      and stage_where(FILE, inputRecords=4_400_000)[0]['tasks'] == 4,
      f'{join_node(FILE)}; shuffle records written {sum(x["shuffleWriteRecords"] for x in FILE["stages"] if x["status"] == "COMPLETE")}')
check('[Meet] Episode 5\'s left join is a sort-merge join; every receipt shuffled by store into two hundred partitions',
      join_node(KEPT) == 'SortMergeJoin' and re.search(r'hashpartitioning\(store#\d+, 200\)', KEPT['planBefore'])
      and stage_where(KEPT, inputRecords=4_400_000)[0]['shuffleWriteRecords'] == 4_400_000,
      f'{join_node(KEPT)}; receipts written {stage_where(KEPT, inputRecords=4_400_000)[0]["shuffleWriteRecords"]:,}')
check('[Meet] this store\'s receipts go to partition one hundred and forty-four, with ten other stores; in each map task\'s file that segment holds about a million receipts',
      AR['hotPartition'] == 144 and AR['storesInHotPartition'] == 11 and all(990_000 <= x['hot'] <= 1_010_000 for x in AR['pieces']),
      f'pmod(hash(store), 200) = {AR["hotPartition"]}; stores in it {AR["storesInHotPartition"]}; each map task\'s piece holds {[x["hot"] for x in AR["pieces"]]} of S-1270\'s')
ks = KEPT['reads']
check('[Meet] three tasks; the one with partition 144 read just over four million records; the other two under three hundred thousand each',
      ks['tasks'] == 3 and 4_000_000 < ks['records'][0] < 4_010_000 and all(r < 300_000 for r in ks['records'][1:]) and not skewed(KEPT),
      f'tasks {ks["tasks"]}, records {ks["records"]}; AQE reads {[a["desc"] for a in KEPT["aqeRead"]]}')
js = stage_where(KEPT, shuffleReadRecords=sum(ks['records']))[0]; jt = sorted(tasks_of(KEPT, js), key=lambda t: t['end'])
check('[Meet] they finished, and the third worked on alone; a stage waits for its slowest task',
      jt[-1]['shuffleRead'] == ks['records'][0] and max(t['start'] for t in jt) < jt[0]['end'] and js['completed'] >= jt[-1]['end'] - 0.001,
      f'tasks start {[round(t["start"] - js["submitted"], 2) for t in jt]} end {[round(t["end"] - js["submitted"], 2) for t in jt]} s from the stage\'s start; the stage ended {js["completed"] - js["submitted"]:.2f} s')
check('[Meet] in every trial the busiest task read the same, and ran several times as long as the median',
      all(t['reads']['records'] == ks['records'] and t['reads']['maxRunMs'] >= 3 * t['reads']['medianRunMs'] for t in fig['trials']['kept']),
      f'{[(t["reads"]["maxRunMs"], t["reads"]["medianRunMs"]) for t in fig["trials"]["kept"]]}')
kd = [a for a in KEPT['aqeRead'] if 'partition data size' in a and mib(a['partition data size'], 3) > 10][0]
check('[Split] split only when it is big: over two hundred and fifty-six megabytes, and over five times the median; this one is twenty-one megabytes, because the join shuffles only the store and the amount',
      fig['settings']['spark.sql.adaptive.skewJoin.skewedPartitionThresholdInBytes'] == '268435456b' and fig['settings']['spark.sql.adaptive.skewJoin.skewedPartitionFactor'] == '5.0'
      and 20.5 <= mib(kd['partition data size'], 3) < 21.5 and re.search(r'ReadSchema: struct<store:string,amount:decimal\(8,2\)>', KEPT['planBefore']),
      f'its partition {mib(kd["partition data size"], 3):.1f} MiB (UI: {kd["partition data size"]!r}); receipts read {re.findall(r"ReadSchema: struct<[^>]*>", KEPT["planBefore"])}')
lk, lr = W['small: left outer, directory kept (d)'], W['small: left outer, receipts kept']
check('[Split] a left join can split only the side it keeps: here, the directory (sizes lowered to 1 MB, not drawn)',
      not any('skewed' in a['desc'] for a in lk['aqeRead']) and any('skewed' in a['desc'] for a in lr['aqeRead']) and lk['reads']['maxRecords'] > hot,
      f'directory kept: {[a["desc"] for a in lk["aqeRead"]]}, busiest {lk["reads"]["maxRecords"]:,}; receipts kept: {[a["desc"] for a in lr["aqeRead"]]}, busiest {lr["reads"]["maxRecords"]:,}')
od = [a for a in OFF['aqeRead'] if 'partition data size' in a and mib(a['partition data size'], 3) > 100][0]
sk = skewed(NAMED_P)[0]; nm = stage_where(NAMED_P, inputRecords=4_400_000)[0]
check('[Split] every receipt with its region and all its columns, a sort-merge join asked for with a hint: partition 144 is three hundred and thirty-eight megabytes',
      'SortMergeJoin' in (join_node(NAMED_P) or '') and 'hint' in NAMED and 337.5 <= mib(od['partition data size'], 3) < 338.5,
      f'{join_node(NAMED_P)}; the partition with skew handling off: {mib(od["partition data size"], 3):.1f} MiB ({od["partition data size"]!r})')
dirx = [n for n in NAMED_P['sql'][-1]['nodes'] if n['name'] == 'Exchange' and n['metrics'].get('shuffle records written') == '2,000']
check('[Split] split into four, one piece for each map task\'s segment, each read by its own task; the directory\'s rows for that partition copied to all four',
      sk.get('number of skewed partitions') == '1' and sk.get('number of skewed partition splits') == '4' == str(nm['tasks'])
      and recs(NAMED_P)[:4] == sorted(recs(NAMED_P)[:4], reverse=True) and all(1_000_000 < r < 1_001_000 for r in recs(NAMED_P)[:4])
      and dirx and dirx[0]['metrics'].get('records read') == f'{2000 + 3 * AR["storesInHotPartition"]:,}',
      f'{sk}; map tasks {nm["tasks"]}; pieces read {recs(NAMED_P)[:4]}; the directory\'s exchange read {dirx[0]["metrics"].get("records read") if dirx else None}')
check('[Split] turn the split off, and one task reads all four million receipts again',
      join_node(OFF) == 'SortMergeJoin' and recs(OFF)[0] == ks['records'][0] and not skewed(OFF) and OFF['conf'] == {'spark.sql.adaptive.skewJoin.enabled': 'false'},
      f'{join_node(OFF)}; records {recs(OFF)}; {OFF["conf"]}')
check('[Whole] a running total for each store, and a Python function given each store\'s receipts: one task gets all four million, and adaptive query execution leaves them whole',
      recs(RUN_P)[0] == recs(PY)[0] == hot + 2000 and not skewed(RUN_P) and not skewed(PY)
      and any('Window' in n['name'] for n in RUN_P['sql'][-1]['nodes']) and any('FlatMapGroupsInPandas' in n['name'] for n in PY['sql'][-1]['nodes']),
      f'running total {recs(RUN_P)}; Python {recs(PY)} (S-1270\'s {hot:,} and ten other stores\' 2,000)')
check('[Fix] add up the receipts by store, then join the directory to those two thousand totals: one task reads eight thousand partial totals',
      recs(FIRSTP) == [8000] and FIRSTP['rowCount'] == 2000, f'{recs(FIRSTP)}; rows {FIRSTP.get("rowCount")}')
check('[Fix] a salt from its id, zero to seven; each store\'s row copied once for each salt; the busy store\'s receipts go to eight partitions; the busiest task about a million; the same totals, row for row',
      len(set(AR['saltedPartitions'])) == 8 and 900_000 <= recs(SALT)[0] <= 1_200_000 and fig['answers']['saltedSameAsKept']
      and any(x['shuffleWriteRecords'] == 16_000 for x in SALT['stages'] if x['status'] == 'COMPLETE'),
      f'S-1270 with salts 0 to 7 goes to partitions {AR["saltedPartitions"]}; busiest {recs(SALT)[0]:,}; same as the left join: {fig["answers"]["saltedSameAsKept"]}')
summ = KEPT['summaries'][f'{js["id"]}.{js["attempt"]}']
check('[Proof] the left join\'s stage page: three tasks; the slowest read over four million records, and ran for most of the stage',
      js['tasks'] == 3 and summ['shuffleReadMetrics']['readRecords'][-1] > 4_000_000 and jt[-1]['ms'] >= 0.75 * js['durationMs'],
      f'tasks {js["tasks"]}; summary read records {summ["shuffleReadMetrics"]["readRecords"]}; durations {summ["duration"]}; the slowest {jt[-1]["ms"]} ms of a {js["durationMs"]} ms stage')
check('[Proof] in the SQL tab: the sort-merge join marked skew equals true; its shuffle read: one skewed partition, split into four',
      'SortMergeJoin(skew=true)' in fig['uiText']['f. every receipt named, sort-merge']['graphLabels']
      and sk.get('number of skewed partitions') == '1' and sk.get('number of skewed partition splits') == '4',
      f'graph labels {[l for l in fig["uiText"]["f. every receipt named, sort-merge"]["graphLabels"] if "Join" in l]}; {sk}')
check('[Next] for the busy store, two hundred and twenty-one receipts share the top amount',
      AR['hotTop']['receipts'] == 221, f'{AR["hotTop"]}')
fig['checks'] = checks
print(f'   {sum(c["ok"] for c in checks)} of {len(checks)} as the script says')

out = os.path.join(ROOT, 'public', 'spark06'); os.makedirs(out, exist_ok=True)
with open(os.path.join(out, 'ui.json'), 'w') as f: json.dump(fig, f, indent=1, default=str)
print(f'   wrote public/spark06/ui.json ({os.path.getsize(os.path.join(out, "ui.json")):,} bytes)')
