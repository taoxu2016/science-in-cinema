"""Tutorial Episode 2 ("What actually happens when Spark executes your code?"): what the demo really does.
python3 -I demos/spark/ep02_checks.py          (about 10 minutes; writes public/spark02/ui.json for the film)
Needs pyarrow as well as pyspark (`pip install --break-system-packages pyarrow`): without it a Python UDF silently
falls back to the older row-by-row path, which is not what Spark 4 runs where pyarrow is installed (Databricks has it).

Episode 1 ended on the Jobs tab: one count() shown as two jobs. This demo checks, by running them, the claims Episode 2
may make about the driver, executors, jobs, stages and tasks, and about a Python UDF. The notebook is Episode 1's (the
same cells, kept as text and run with exec(), so the code on screen is the code that ran); only the folder names in
quotes are swapped for the real folders under out/demo-data/.

Sections:
 1. Episode 1's set-up (local[4], one program that is both driver and executor): the notebook with its count, AQE on
    (Spark's default) and off. For each action: its jobs, and the stages of each job (run or skipped, with their tasks
    and shuffle records), and the SQL entry's plan.
 2. groupBy(store) over Spark's default 200 shuffle partitions, AQE on and off (the curriculum's corrected hook).
 3. The PySpark cameo on local[4]: cell 3 as a Python UDF instead of regexp_extract, Arrow on (Spark 4.3's default)
    and off. Same answer? Which plan step? How much slower is the write?
 4. A real cluster on one machine: Spark's own standalone cluster manager (a master and two workers, started here with
    bin/spark-class as Spark's standalone docs describe), so the driver and two executors of two cores each are separate
    programs. One application: warm-up runs, then the run the film draws (the notebook with its count, AQE on), then the
    count with AQE off, then the notebook with the UDF cell. Saved for each drawn run: its jobs, stages (run and skipped),
    every task with the executor that ran it, its SQL entries with their plans, and the Executors tab.
Rerun after any change here, and take every number in the script from what it prints."""
import json, os, re, shutil, statistics, subprocess, sys, time
from datetime import datetime
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))   # works under python3 -I too
import pyspark
from pyspark.sql import SparkSession
from pyspark.sql.functions import col, regexp_extract, udf, sum as sum_
from common import spark as start, receipts, snapshot, _get, DATA, ROOT

OUT = os.path.join(DATA, 'receipts_2025')

# Episode 1's notebook, exactly as its film shows it (scene Again on): read, filter, withColumn, count, write.
CELLS = [
    'receipts = spark.read.parquet("receipts")',
    'y2025 = receipts.filter(col("year") == 2025)',
    'clean = y2025.withColumn(\n    "ref", regexp_extract(\n        "note", r"ref:(\\w{12})", 1))',
    'clean.count()',
    'clean.write.parquet("receipts_2025")',
]
# Cell 3 as a Python UDF: the same reference, worked out in Python. No line longer than 44 characters (the notebook's width).
UDF_CELL = ('@udf("string")\n'
            'def ref(note):\n'
            '    m = re.search(r"ref:(\\w{12})", note)\n'
            '    return m.group(1) if m else ""\n'
            '\n'
            'clean = y2025.withColumn("ref", ref("note"))')
UDF_CELLS = CELLS[:2] + [UDF_CELL] + CELLS[4:]
NATIVE_CELLS = CELLS[:3] + CELLS[4:]
for c in CELLS + [UDF_CELL]:
    assert max(len(l) for l in c.split('\n')) <= 44, c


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
    return {'spark': spark, 'col': col, 'regexp_extract': regexp_extract, 'udf': udf, 're': re}


def run_cell(code, ns, pq):
    """Run one cell as a notebook would: its time, and the ids of every job, stage and SQL entry it added."""
    if 'write' in code: shutil.rmtree(OUT, ignore_errors=True)
    real = code.replace('"receipts"', repr(pq)).replace('"receipts_2025"', repr(OUT))
    j0, s0, q0 = snapshot(); t = time.time()
    try: value = eval(real, ns)
    except SyntaxError: exec(real, ns); value = None
    seconds = round(time.time() - t, 3)
    time.sleep(1.5)                                             # let the UI catch up
    jobs = sorted([j for j in _get('jobs') if j['jobId'] not in j0], key=lambda j: j['jobId'])
    stages = {x['stageId']: x for x in _get('stages')}
    out = []
    for j in jobs:
        out.append({'id': j['jobId'],
                    'stages': [{'id': sid, 'status': stages[sid]['status'], 'tasks': stages[sid]['numTasks'],
                                'shuffleWrite': stages[sid].get('shuffleWriteRecords', 0),
                                'shuffleRead': stages[sid].get('shuffleReadRecords', 0),
                                'input': stages[sid].get('inputRecords', 0)} for sid in sorted(j['stageIds'])]})
    sql = [q for q in _get('sql?length=10000') if q['id'] not in q0]
    return {'code': code, 'seconds': seconds, 'value': value if isinstance(value, int) else None, 'jobs': out,
            'sql': [{'id': q['id'], 'description': q['description'], 'durationMs': q['duration'],
                     'nodes': [n['nodeName'] for n in q['nodes']]} for q in sql]}


def show(c):
    head = c['code'].split('\n')[0][:48]
    print(f'  {head:<48} {c["seconds"]:.2f} s' + (f' | value {c["value"]:,}' if c['value'] is not None else ''))
    for j in c['jobs']:
        st = ', '.join(f'stage {s["id"]} {s["status"].lower()} {s["tasks"]} tasks'
                       + (f' (shuffle write {s["shuffleWrite"]:,})' if s['shuffleWrite'] else '')
                       + (f' (shuffle read {s["shuffleRead"]:,})' if s['shuffleRead'] else '')
                       + (f' (input {s["input"]:,})' if s['input'] else '') for s in j['stages'])
        print(f'    job {j["id"]}: {st}')
    for q in c['sql']:
        print(f'    SQL {q["id"]} {q["description"].split(" at ")[0]!r} {q["durationMs"]} ms: {" > ".join(q["nodes"])}')


def run(spark, pq, cells, quiet=False):
    """Run the cells top to bottom, from fresh DataFrames."""
    ns = namespace(spark)
    out = [run_cell(code, ns, pq) for code in cells]
    if not quiet: [show(c) for c in out]
    return out, ns


def physical(df):
    return df._jdf.queryExecution().executedPlan().toString()


def ui_page(cells):
    """Everything the Spark UI shows for these cells' jobs, stages and SQL entries, and nothing else: the Jobs tab's rows,
    the Stages tab's rows (run and skipped), every task with the executor that ran it, the SQL entries with their plans."""
    job_ids = {j['id'] for c in cells for j in c['jobs']}
    sql_ids = {q['id'] for c in cells for q in c['sql']}
    jobs = sorted([j for j in _get('jobs') if j['jobId'] in job_ids], key=lambda j: j['jobId'])
    stage_ids = {i for j in jobs for i in j['stageIds']}
    stages = sorted([x for x in _get('stages') if x['stageId'] in stage_ids], key=lambda x: x['stageId'])
    tasks = {}
    for x in stages:
        if x['status'] != 'COMPLETE': continue
        tl = _get(f'stages/{x["stageId"]}/{x["attemptId"]}/taskList?length=1000')
        tasks[str(x['stageId'])] = [{'task': t['taskId'], 'index': t['index'], 'executor': t['executorId'],
                                     'launch': t['launchTime'], 'ms': t.get('duration')} for t in sorted(tl, key=lambda t: t['index'])]
    sql = sorted([q for q in _get('sql?length=10000&details=true&planDescription=true') if q['id'] in sql_ids], key=lambda q: q['id'])
    return {
        'cells': [{'code': c['code'], 'seconds': c['seconds'], **({'value': c['value']} if c['value'] is not None else {})} for c in cells],
        'jobs': [{'id': j['jobId'], 'description': j['name'], 'stageIds': sorted(j['stageIds']),
                  'durationMs': ms_between(j.get('submissionTime'), j.get('completionTime')),
                  'duration': ui_duration(ms_between(j.get('submissionTime'), j.get('completionTime'))),
                  'stages': j['numCompletedStages'], 'stagesSkipped': j['numSkippedStages'],
                  'tasks': j['numCompletedTasks'], 'tasksSkipped': j['numSkippedTasks']} for j in jobs],
        'stages': [{'id': x['stageId'], 'attempt': x['attemptId'], 'status': x['status'], 'description': x['name'],
                    'tasks': x['numTasks'], 'complete': x['numCompleteTasks'],
                    'durationMs': ms_between(x.get('submissionTime'), x.get('completionTime')),
                    'duration': ui_duration(ms_between(x.get('submissionTime'), x.get('completionTime'))),
                    'inputBytes': x.get('inputBytes', 0), 'inputRecords': x.get('inputRecords', 0),
                    'outputBytes': x.get('outputBytes', 0), 'outputRecords': x.get('outputRecords', 0),
                    'shuffleReadBytes': x.get('shuffleReadBytes', 0), 'shuffleReadRecords': x.get('shuffleReadRecords', 0),
                    'shuffleWriteBytes': x.get('shuffleWriteBytes', 0), 'shuffleWriteRecords': x.get('shuffleWriteRecords', 0)}
                   for x in stages],
        'tasks': tasks,
        'sql': [{'id': q['id'], 'description': q['description'], 'durationMs': q['duration'], 'duration': ui_duration(q['duration']),
                 'jobs': q.get('successJobIds', []),
                 'nodes': [{'id': n['nodeId'], 'name': n['nodeName'], 'metrics': {m['name']: m['value'] for m in n['metrics']},
                            'desc': n.get('desc', '')} for n in q['nodes']],
                 'edges': [[e['fromId'], e['toId']] for e in q.get('edges', [])], 'plan': q.get('planDescription', '')}
                for q in sql]}


def print_page(p):
    for j in p['jobs']: print(f'  job {j["id"]}: {j["description"][:52]} | {j["duration"]} | stages {j["stageIds"]} ({j["stages"]} run, {j["stagesSkipped"]} skipped) | tasks {j["tasks"]} (+{j["tasksSkipped"]} skipped)')
    for x in p['stages']: print(f'  stage {x["id"]} {x["status"]}: {x["complete"]}/{x["tasks"]} tasks | {x["duration"]} | in {x["inputRecords"]:,} | shuffle write {x["shuffleWriteRecords"]:,} ({x["shuffleWriteBytes"]} B) read {x["shuffleReadRecords"]:,}')
    for sid, ts in p['tasks'].items(): print(f'  stage {sid} tasks: ' + ', '.join(f'#{t["index"]} on executor {t["executor"]} ({t["ms"]} ms)' for t in ts))
    for q in p['sql']: print(f'  SQL {q["id"]}: {q["description"][:44]} | {q["duration"]} | jobs {q["jobs"]} | ' + ' > '.join(n['name'] for n in q['nodes']))


fig = {'made': time.strftime('%Y-%m-%d'), 'pyspark': pyspark.__version__}
spark = start(**{'spark.sql.shuffle.partitions': '200'})
pq, csv = receipts(spark)

print('== 1. Episode 1\'s notebook with its count, local[4]: AQE on (the default), then off')
print('   spark.sql.adaptive.enabled is', spark.conf.get('spark.sql.adaptive.enabled'))
fig['local'] = {}
for on in ('true', 'false'):
    spark.conf.set('spark.sql.adaptive.enabled', on)
    print(f'-- AQE {on}')
    for r in range(3): cells, ns = run(spark, pq, CELLS, quiet=r < 2)
    fig['local'][on] = cells
    if on == 'true':
        cnt = ns['clean'].groupBy().count(); cnt.collect()
        fig['countPlan'] = physical(cnt)
        print('   the count\'s physical plan, after it ran:\n   ' + fig['countPlan'].replace('\n', '\n   '))
spark.conf.set('spark.sql.adaptive.enabled', 'true')
print('   Executors tab in local mode:', [(e['id'], e['totalCores']) for e in _get('allexecutors')])

print('== 2. groupBy(store) over 200 shuffle partitions, AQE on and off')
clean = ns['clean']; fig['groupBy'] = {}
for on in ('true', 'false'):
    spark.conf.set('spark.sql.adaptive.enabled', on)
    c = run_cell('clean.groupBy("store").agg(sum_("amount")).collect()', {**namespace(spark), 'clean': clean, 'sum_': sum_}, pq)
    c['value'] = None; fig['groupBy'][on] = c; print(f'-- AQE {on}'); show(c)
spark.conf.set('spark.sql.adaptive.enabled', 'true')

print('== 3. The PySpark cameo on local[4]: cell 3 as a Python UDF, Arrow on (the default) and off')
print('   spark.sql.execution.pythonUDF.arrow.enabled is', spark.conf.get('spark.sql.execution.pythonUDF.arrow.enabled'))
ns_n, ns_u = namespace(spark), namespace(spark)
for code in CELLS[:3]: run_cell(code, ns_n, pq)
for code in UDF_CELLS[:3]: run_cell(code, ns_u, pq)
a, b = ns_n['clean'].select('id', 'ref'), ns_u['clean'].select('id', 'ref')
same = a.exceptAll(b).count() == 0 and b.exceptAll(a).count() == 0
print('   the two cells give the same ref for every receipt:', same)
local_udf = {'same': same}
for arrow in ('true', 'false'):
    spark.conf.set('spark.sql.execution.pythonUDF.arrow.enabled', arrow)
    times = {'native': [], 'udf': []}
    for r in range(5):                                     # alternated, so both see the same machine; the first is cold
        for how, cells in (('native', NATIVE_CELLS), ('udf', UDF_CELLS)):
            out, ns = run(spark, pq, cells, quiet=True); times[how].append(out[-1]['seconds'])
    step = [l.strip() for l in physical(ns['clean']).split('\n') if 'EvalPython' in l][0].split(' ')[1]
    med = {k: statistics.median(v[1:]) for k, v in times.items()}
    print(f'   Arrow {arrow}: the plan step is {step}; write after regexp_extract {times["native"]}, after the UDF {times["udf"]}')
    print(f'     warm medians: native {med["native"]:.2f} s, UDF {med["udf"]:.2f} s: the UDF is {med["udf"] / med["native"]:.1f}x as slow')
    local_udf[arrow] = {'step': step, 'times': times, 'median': med, 'ratio': round(med['udf'] / med['native'], 2)}
spark.conf.set('spark.sql.execution.pythonUDF.arrow.enabled', 'true')
fig['localUdf'] = local_udf
spark.stop(); time.sleep(2)

print('== 4. A cluster on one machine: Spark\'s standalone cluster manager, one master and two workers of two cores')
HOME = os.path.dirname(pyspark.__file__)
env = {**os.environ, 'SPARK_HOME': HOME}
logs = os.path.join(ROOT, 'out'); os.makedirs(logs, exist_ok=True)
cls = os.path.join(HOME, 'bin', 'spark-class')
procs = [subprocess.Popen([cls, 'org.apache.spark.deploy.master.Master', '--host', '127.0.0.1', '--port', '7077', '--webui-port', '8080'],
                          env=env, stdout=open(os.path.join(logs, 'ep02-master.log'), 'w'), stderr=subprocess.STDOUT)]
time.sleep(8)
for i in (1, 2):
    procs.append(subprocess.Popen([cls, 'org.apache.spark.deploy.worker.Worker', '--cores', '2', '--memory', '1g',
                                   '--webui-port', str(8080 + i), 'spark://127.0.0.1:7077'],
                                  env=env, stdout=open(os.path.join(logs, f'ep02-worker{i}.log'), 'w'), stderr=subprocess.STDOUT))
time.sleep(10)
try:
    spark = (SparkSession.builder.master('spark://127.0.0.1:7077').appName('spark-series-demo')
             .config('spark.sql.shuffle.partitions', '200')
             .config('spark.scheduler.minRegisteredResourcesRatio', '1.0')         # wait for both executors before planning
             .config('spark.scheduler.maxRegisteredResourcesWaitingTime', '60s')
             .getOrCreate())
    spark.sparkContext.setLogLevel('ERROR')
    while len([e for e in _get('allexecutors') if e['id'] != 'driver']) < 2: time.sleep(1)
    print('   defaultParallelism', spark.sparkContext.defaultParallelism)
    # Warm-up: the executors are new programs, and their first runs are several times slower than later ones (measured
    # 17 December 2026: the write 3.5 s, then 1.4, 1.5, 1.3, 1.1, 1.0, 0.8 s). Keep the first run after warm-up whose count
    # the UI prints as 0.3 s or less and whose write it prints as 0.9 s or less, as Episode 1's figures were kept.
    for r in range(6):
        out, _ = run(spark, pq, CELLS, quiet=True)
        print(f'   warm-up {r + 1}: count {out[3]["seconds"]:.2f} s, write {out[4]["seconds"]:.2f} s')
    tries = []
    for attempt in range(1, 7):
        cells, _ = run(spark, pq, CELLS, quiet=True)
        cq, wq = cells[3]['sql'][0]['durationMs'], cells[4]['sql'][0]['durationMs']
        tries.append({'count': cq, 'write': wq}); print(f'   try {attempt}: count {cq} ms, write {wq} ms')
        if cq < 350 and wq < 950: break
    print('-- the run the film draws (AQE on):'); [show(c) for c in cells]
    page = ui_page(cells); page['tries'] = tries; print_page(page)
    page['executors'] = [{'id': e['id'], 'hostPort': e['hostPort'], 'cores': e['totalCores']} for e in _get('allexecutors')]
    for e in page['executors']: print(f'  executor {e["id"]}: {e["cores"]} cores')
    page['master'] = spark.sparkContext.master; page['defaultParallelism'] = spark.sparkContext.defaultParallelism
    fig['session'] = page

    print('-- the same count with AQE off, in the same application:')
    spark.conf.set('spark.sql.adaptive.enabled', 'false')
    off, _ = run(spark, pq, CELLS[:4]); fig['sessionAqeOff'] = ui_page(off); print_page(fig['sessionAqeOff'])
    spark.conf.set('spark.sql.adaptive.enabled', 'true')

    print('-- the notebook with the UDF cell (Arrow on, the default), after warm-up, beside the native write:')
    times = {'native': [], 'udf': []}
    for r in range(4):
        for how, cs in (('native', NATIVE_CELLS), ('udf', UDF_CELLS)):
            out, _ = run(spark, pq, cs, quiet=True); times[how].append(out[-1]['seconds'])
    print('   write after regexp_extract', times['native'], '| after the UDF', times['udf'])
    udf_cells, _ = run(spark, pq, UDF_CELLS); native_cells, _ = run(spark, pq, NATIVE_CELLS)
    fig['sessionUdf'] = ui_page(udf_cells); fig['sessionNative'] = ui_page(native_cells)
    fig['sessionUdf']['warmTimes'] = times
    print_page(fig['sessionUdf'])
    med = {k: statistics.median(v[1:] + [c[-1]['seconds']]) for k, v, c in (('native', times['native'], native_cells), ('udf', times['udf'], udf_cells))}
    fig['sessionUdf']['median'] = med; fig['sessionUdf']['ratio'] = round(med['udf'] / med['native'], 2)
    print(f'   warm medians: native {med["native"]:.2f} s, UDF {med["udf"]:.2f} s: the UDF is {med["udf"] / med["native"]:.1f}x as slow')
    spark.stop()
finally:
    for p in procs: p.terminate()
    time.sleep(3)

# Does the drawn run say what the script will say? The count's two jobs, its stages and tasks.
s = fig['session']; jobs = s['jobs']
checks = [(len([j for j in jobs if j['id'] in s['sql'][0]['jobs']]) == 2, 'the count is two jobs'),
          (len(jobs) == 4, 'the notebook with its count is four jobs: the read\'s tiny one, the count\'s two, the write\'s one'),
          ([x['tasks'] for x in s['stages'] if x['status'] == 'COMPLETE'] == [1, 4, 1, 4], 'stages run: 1, 4, 1 and 4 tasks'),
          (sum(x['status'] == 'SKIPPED' for x in s['stages']) == 1, 'one stage skipped'),
          (len({t['executor'] for ts in s['tasks'].values() for t in ts}) == 2, 'tasks ran on both executors')]
for ok, what in checks: print(('  as expected: ' if ok else '  WARNING, NOT AS EXPECTED: ') + what)

path = os.path.join(ROOT, 'public', 'spark02', 'ui.json'); os.makedirs(os.path.dirname(path), exist_ok=True)
json.dump(fig, open(path, 'w'), indent=1, default=str)
print('wrote', os.path.relpath(path, ROOT))
