"""Tutorial Episode 4 ("Why does Spark shuffle data, and why is it so expensive?"): what the demo really does.
python3 -I demos/spark/ep04_checks.py          (about 6 to 10 minutes; writes public/spark04/ui.json for the film)
Needs pyspark and lz4: `pip install --break-system-packages pyspark pyarrow lz4`.

Episode 3 ended with each executor's disk tray pulled out, holding the files the totals' first stage wrote, and three
questions: What is in those files? Why is moving them so expensive? And what happens when a machine that holds them dies?
This demo answers them by running them, on the cluster Episodes 2 and 3 drew (Spark's standalone manager on one machine,
two executors of two cores each), and by opening the files themselves. The notebook's cells are kept as text and run with
exec(), so the code on screen is the code that ran; only the folder names in quotes are swapped for real folders.

Two settings differ from Episode 3's run, both so that one machine behaves as two would:
- each worker gets its own local folder (SPARK_LOCAL_DIRS = out/ep04-disk/w1 and w2), so each executor's disk is a folder
  of its own that this script can open;
- spark.shuffle.readHostLocalDisk is false. By default (true), an executor that needs shuffle files written by another
  executor on the same host reads them straight from that executor's disk, so on one machine no shuffle byte ever uses
  the network (measured 18 December 2026: remote bytes read 0, every block "local"). On two real machines the bytes must
  cross the network; with the setting off, they are fetched from the other executor over the network (here loopback).

Sections:
 1. The drawn run: the notebook as Episode 3 left it, then the totals written (Episode 3's last cell). The files on each
    executor's disk are listed, the index files read, and every data file decoded (decode_* below): which rows each of
    its segments holds. Checked against Spark: the decoded partial sums add up to Spark's totals, and a store's segment is
    the shuffle partition Spark's hash gives it, pmod(hash(store), 200).
 2. What crosses: the same year repartitioned by store and written, so every receipt crosses (the same 200 partitions,
    by the same hash), against the totals, where four tasks' partial sums cross. Bytes written, bytes and blocks fetched
    from the other executor and read locally, fetch wait, records; and the files decoded again.
 3. A second action: totals.collect() twice (the second finds the files and skips the first stage), and the actions that
    plan again and shuffle again (count, show, write).
 4. A machine dies, between actions: after two collects, the executor holding two of the four map outputs is killed
    (SIGKILL, as a crash), the worker starts a new one, and the next collect runs. Repeated.
 5. A machine dies, during the second stage: with AQE off (as in Episode 3's Merge), so the second stage is 200 tasks long
    enough to be caught, an executor is killed while it runs. Repeated.

Rerun after any change here, and take every number in the script from what it prints. The kills are real: they use
os.kill on the executor's own Java process, found by its command line (--executor-id)."""
import collections, glob, json, os, re, shutil, signal, statistics, struct, subprocess, sys, threading, time
from datetime import datetime
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))   # works under python3 -I too
import lz4.block
import pyspark
from pyspark.sql import SparkSession
from pyspark.sql.functions import col, regexp_extract, hash as spark_hash, pmod, lit
from common import receipts, snapshot, _get, DATA, ROOT

MB = 1024 * 1024
SHUFFLE_PARTITIONS = '200'                         # Spark's default, set explicitly as in Episodes 2 and 3
DISK = os.path.join(ROOT, 'out', 'ep04-disk')      # each worker's local folder: w1, w2

# The notebook as Episode 3 left it, and the new cells. No line longer than 44 characters.
CELLS = [
    'receipts = spark.read.parquet("receipts")',
    'y2025 = receipts.filter(col("year") == 2025)',
    'clean = y2025.withColumn(\n    "ref", regexp_extract(\n        "note", r"ref:(\\w{12})", 1))',
    'clean.count()',
]
TOTALS = 'totals = (y2025.groupBy("store")\n          .sum("amount"))'
TOTALS_WRITE = 'totals.write.parquet("totals")'
WHOLE = '(y2025.repartition("store")\n    .write.parquet("receipts_by_store"))'
ROWS = 'rows = totals.collect()'
for c in CELLS + [TOTALS, TOTALS_WRITE, WHOLE, ROWS]:
    assert max(len(l) for l in c.split('\n')) <= 44, c

FOLDERS = {'"totals"': 'ep04_totals', '"receipts_by_store"': 'ep04_receipts_by_store'}


def real_code(code, pq):
    real = code.replace('"receipts"', repr(pq))
    for k, v in FOLDERS.items(): real = real.replace(k, repr(os.path.join(DATA, v)))
    return real


def written_to(code):
    for k, v in FOLDERS.items():
        if k in code and 'write' in code: return os.path.join(DATA, v)
    return None


# ---- The shuffle files, opened (Spark 4.3's sort-based shuffle, as found on disk on 18 December 2026) ----
# Each map task writes, in its executor's block manager folder (blockmgr-*/NN/, NN a hash of the name):
#   shuffle_<shuffle>_<map>_0.data             its output, one segment for each shuffle partition, in partition order;
#   shuffle_<shuffle>_<map>_0.index            the segments' offsets: partitions + 1 big-endian longs (201 x 8 = 1,608 bytes);
#   shuffle_<shuffle>_<map>_0.checksum.ADLER32 one checksum for each segment (200 x 8 = 1,600 bytes),
#                                              spark.shuffle.checksum.enabled (default true), used to diagnose corruption.
# <map> is the map task's id (the task attempt id, as the UI lists it). Each segment is its own compressed stream
# (spark.io.compression.codec lz4: lz4-java's LZ4Block format), holding rows as [4-byte big-endian length][UnsafeRow].

def unlz4(s):
    """Decompress one segment: a run of LZ4Block blocks (magic, token, compressed length, length, checksum, bytes)."""
    out, p = b'', 0
    while p < len(s):
        assert s[p:p + 8] == b'LZ4Block', s[p:p + 8]
        token = s[p + 8]; clen, dlen, _ = struct.unpack('<iii', s[p + 9:p + 21]); p += 21
        if dlen == 0: break                                     # the end block
        chunk = s[p:p + clen]; p += clen
        out += chunk if token & 0xF0 == 0x10 else lz4.block.decompress(chunk, uncompressed_size=dlen)
    return out


def unsafe_rows(raw):
    """Rows of a decompressed segment: each [length][UnsafeRow bytes]."""
    p, out = 0, []
    while p < len(raw):
        n = struct.unpack('>i', raw[p:p + 4])[0]; p += 4
        if n < 0: break
        out.append(raw[p:p + n]); p += n
    return out


def field_long(row, i, fields):
    bits = ((fields + 63) // 64) * 8                           # the null bitset
    return struct.unpack('<q', row[bits + 8 * i:bits + 8 * i + 8])[0]


def field_string(row, i, fields):
    w = field_long(row, i, fields)
    off, size = w >> 32, w & 0xFFFFFFFF
    return row[off:off + size].decode()


def shuffle_files(shuffle, root):
    """Every map output of one shuffle on the two disks (as kept under root): {map: {'disk', 'data', 'index', 'checksum', sizes}}."""
    out = {}
    for w in ('w1', 'w2'):
        for f in glob.glob(os.path.join(root, w, '**', f'shuffle_{shuffle}_*_0.*'), recursive=True):
            name = os.path.basename(f); m = int(name.split('_')[2]); kind = name.split('.', 1)[1]
            d = out.setdefault(m, {'disk': w})
            d[{'data': 'data', 'index': 'index'}.get(kind, 'checksum')] = f
            d[{'data': 'dataBytes', 'index': 'indexBytes'}.get(kind, 'checksumBytes')] = os.path.getsize(f)
            if kind not in ('data', 'index'): d['checksumName'] = kind
    return out


def read_map_output(f, fields, string_at, long_at=None):
    """One map output: its index's offsets, each segment's compressed and raw bytes, and its rows (a string field and
    optionally a long field of each row)."""
    b = open(f['index'], 'rb').read(); offsets = list(struct.unpack(f'>{len(b) // 8}q', b))
    data = open(f['data'], 'rb').read()
    assert offsets[0] == 0 and offsets[-1] == len(data)
    segs = []
    for a, z in zip(offsets, offsets[1:]):
        rows = unsafe_rows(unlz4(data[a:z])) if z > a else []
        segs.append({'bytes': z - a, 'raw': sum(4 + len(r) for r in rows),
                     'rows': [(field_string(r, string_at, fields),) + ((field_long(r, long_at, fields),) if long_at is not None else ())
                              for r in rows]})
    ck = open(f['checksum'], 'rb').read() if 'checksum' in f else b''
    return offsets, segs, len(ck) // 8


def shuffle_of(map_task_ids, root):
    """The shuffle id whose files carry these map task ids."""
    for f in glob.glob(os.path.join(root, '**', 'shuffle_*_*_0.index'), recursive=True):
        _, s, m, _ = os.path.basename(f).split('_')
        if int(m) in map_task_ids: return int(s)
    return None


# ---- The executors' processes (for the kills) and their disks ----
def executor_pids():
    out = {}
    for line in subprocess.run(['pgrep', '-fa', 'CoarseGrainedExecutorBackend'], capture_output=True, text=True).stdout.splitlines():
        a = line.split()
        if '--executor-id' in a: out[a[a.index('--executor-id') + 1]] = int(a[0])
    return out


def wait_executors(n=2):
    while len([e for e in _get('allexecutors') if e['isActive'] and e['id'] != 'driver']) < n: time.sleep(0.5)


# ---- The Spark UI's figures for what a cell ran (as in ep03_checks.py, with every stage attempt and shuffle metrics) ----
def ui_duration(ms):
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


KEPT = os.path.join(ROOT, 'out', 'ep04-kept')


def keep_files(label):
    """Copy every shuffle file on the two disks, as they are now, to out/ep04-kept/<label>/ (same relative paths).
    Spark deletes a shuffle's files once the driver no longer holds the plan that made them (its ContextCleaner, after a
    garbage collection in the driver), which can happen seconds after an action; the copies are what this script opens."""
    dest = os.path.join(KEPT, label); shutil.rmtree(dest, ignore_errors=True)
    for f in glob.glob(os.path.join(DISK, 'w*', '**', 'shuffle_*'), recursive=True):
        to = os.path.join(dest, os.path.relpath(f, DISK)); os.makedirs(os.path.dirname(to), exist_ok=True)
        try: shutil.copy2(f, to)
        except FileNotFoundError: pass
    return dest


def run_cell(code, ns, pq, keep=None):
    out = written_to(code)
    if out: shutil.rmtree(out, ignore_errors=True)
    real = real_code(code, pq)
    j0, s0, q0 = snapshot(); t = time.time()
    try: value = eval(real, ns)
    except SyntaxError: exec(real, ns); value = None
    seconds = round(time.time() - t, 3)
    if keep: keep_files(keep)
    time.sleep(1.5)
    jobs = sorted([j for j in _get('jobs') if j['jobId'] not in j0], key=lambda j: j['jobId'])
    sql = [q for q in _get('sql?length=10000') if q['id'] not in q0]
    return {'code': code, 'seconds': seconds, 'value': value if isinstance(value, int) else None,
            'jobIds': [j['jobId'] for j in jobs], 'sqlIds': [q['id'] for q in sql],
            'files': len(glob.glob(os.path.join(out, '*.parquet'))) if out else None}


def run(spark, pq, cells, ns, keep=None):
    """keep: a label; the files on disk are copied right after the last cell."""
    return [run_cell(code, ns, pq, keep if i == len(cells) - 1 else None) for i, code in enumerate(cells)]


def _m(t, *path):
    v = t.get('taskMetrics', {})
    for p in path: v = v.get(p, {}) if isinstance(v, dict) else {}
    return v if isinstance(v, (int, float)) else None


def ui_page(cells):
    """Everything the UI shows for these cells: jobs, every stage attempt (run, skipped or failed), every task with its
    executor, time, records and shuffle metrics, and the SQL entries with plans and metrics."""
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
            'runMs': _m(t, 'executorRunTime'), 'records': _m(t, 'inputMetrics', 'recordsRead'),
            'error': (t.get('errorMessage') or '').split('\n')[0][:300] or None,
            'shuffleWriteBytes': _m(t, 'shuffleWriteMetrics', 'bytesWritten'), 'shuffleWrite': _m(t, 'shuffleWriteMetrics', 'recordsWritten'),
            'shuffleWriteTimeNs': _m(t, 'shuffleWriteMetrics', 'writeTime'),
            'shuffleRead': _m(t, 'shuffleReadMetrics', 'recordsRead'),
            'remoteBytes': _m(t, 'shuffleReadMetrics', 'remoteBytesRead'), 'remoteBlocks': _m(t, 'shuffleReadMetrics', 'remoteBlocksFetched'),
            'localBytes': _m(t, 'shuffleReadMetrics', 'localBytesRead'), 'localBlocks': _m(t, 'shuffleReadMetrics', 'localBlocksFetched'),
            'fetchWaitMs': _m(t, 'shuffleReadMetrics', 'fetchWaitTime'),
            'outRecords': _m(t, 'outputMetrics', 'recordsWritten')} for t in sorted(tl, key=lambda t: (t['index'], t['attempt']))]
    sql = sorted([q for q in _get('sql?length=10000&details=true&planDescription=true') if q['id'] in sql_ids], key=lambda q: q['id'])
    return {
        'cells': [{'code': c['code'], 'seconds': c['seconds'], **({'value': c['value']} if c['value'] is not None else {}),
                   **({'files': c['files']} if c['files'] is not None else {})} for c in cells],
        'jobs': [{'id': j['jobId'], 'description': j['name'], 'uiDescription': j.get('description'), 'status': j['status'],
                  'stageIds': sorted(j['stageIds']),
                  'durationMs': ms_between(j.get('submissionTime'), j.get('completionTime')),
                  'duration': ui_duration(ms_between(j.get('submissionTime'), j.get('completionTime'))),
                  'stages': j['numCompletedStages'], 'stagesSkipped': j['numSkippedStages'], 'stagesFailed': j['numFailedStages'],
                  'tasks': j['numCompletedTasks'], 'tasksSkipped': j['numSkippedTasks'], 'tasksFailed': j['numFailedTasks']} for j in jobs],
        'stages': [{'id': x['stageId'], 'attempt': x['attemptId'], 'status': x['status'], 'description': x['name'],
                    'tasks': x['numTasks'], 'complete': x['numCompleteTasks'], 'failed': x['numFailedTasks'],
                    'failureReason': (x.get('failureReason') or '').split('\n')[0][:300] or None,
                    'durationMs': ms_between(x.get('submissionTime'), x.get('completionTime')),
                    'duration': ui_duration(ms_between(x.get('submissionTime'), x.get('completionTime'))),
                    'executorRunTimeMs': x.get('executorRunTime'),
                    'inputRecords': x.get('inputRecords', 0), 'outputRecords': x.get('outputRecords', 0),
                    'shuffleReadRecords': x.get('shuffleReadRecords', 0), 'shuffleWriteRecords': x.get('shuffleWriteRecords', 0),
                    'shuffleReadBytes': x.get('shuffleReadBytes', 0), 'shuffleWriteBytes': x.get('shuffleWriteBytes', 0),
                    'shuffleRemoteBytesRead': x.get('shuffleRemoteBytesRead', 0), 'shuffleLocalBytesRead': x.get('shuffleLocalBytesRead', 0),
                    'shuffleRemoteBlocksFetched': x.get('shuffleRemoteBlocksFetched', 0), 'shuffleLocalBlocksFetched': x.get('shuffleLocalBlocksFetched', 0),
                    'shuffleFetchWaitTimeMs': x.get('shuffleFetchWaitTime', 0), 'shuffleWriteTimeNs': x.get('shuffleWriteTime', 0)}
                   for x in stages],
        'tasks': tasks,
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
        print(f'   job {j["id"]} {j["status"]}: {j["duration"]} | stages {j["stageIds"]} ({j["stages"]} run, {j["stagesSkipped"]} skipped,'
              f' {j["stagesFailed"]} failed) | tasks {j["tasks"]} (+{j["tasksSkipped"]} skipped, {j["tasksFailed"]} failed)')
    for x in p['stages']:
        ts = p['tasks'].get(f'{x["id"]}.{x["attempt"]}', [])
        by = collections.Counter(t['executor'] for t in ts)
        print(f'   stage {x["id"]}.{x["attempt"]} {x["status"]}: {x["tasks"]} tasks ({x["complete"]} done, {x["failed"]} failed) | {x["duration"]}'
              f' | in {x["inputRecords"]:,} | shuffle write {x["shuffleWriteBytes"]:,} B / {x["shuffleWriteRecords"]:,}'
              f' | read {x["shuffleReadBytes"]:,} B / {x["shuffleReadRecords"]:,} (remote {x["shuffleRemoteBytesRead"]:,} B in {x["shuffleRemoteBlocksFetched"]} blocks,'
              f' local {x["shuffleLocalBytesRead"]:,} B in {x["shuffleLocalBlocksFetched"]}, wait {x["shuffleFetchWaitTimeMs"]} ms) | by executor {dict(by)}'
              + (f'\n     failed: {x["failureReason"][:150]}' if x['failureReason'] else ''))
        if 0 < len(ts) <= 8:
            print('     ' + ', '.join(f'#{t["index"]} task {t["task"]} ex {t["executor"]} {t["status"]} {t["ms"]} ms' for t in ts))


def stage_runs(page):
    """[(stage, attempt, status, tasks)] in order."""
    return [(x['id'], x['attempt'], x['status'], x['tasks']) for x in page['stages']]


def map_stage(page):
    """The stage (attempt 0) that wrote the most shuffle records: the cell's own shuffle, not the count's four numbers."""
    return max((x for x in page['stages'] if x['attempt'] == 0), key=lambda x: x['shuffleWriteRecords'])


fig = {'made': time.strftime('%Y-%m-%d'), 'pyspark': pyspark.__version__, 'shufflePartitions': int(SHUFFLE_PARTITIONS)}

print('== A cluster on one machine: Spark\'s standalone cluster manager, one master and two workers of two cores,'
      ' each worker with its own local folder')
HOME = os.path.dirname(pyspark.__file__)
env = {**os.environ, 'SPARK_HOME': HOME}
logs = os.path.join(ROOT, 'out'); os.makedirs(logs, exist_ok=True)
shutil.rmtree(DISK, ignore_errors=True)
cls = os.path.join(HOME, 'bin', 'spark-class')
procs = [subprocess.Popen([cls, 'org.apache.spark.deploy.master.Master', '--host', '127.0.0.1', '--port', '7077', '--webui-port', '8080'],
                          env=env, stdout=open(os.path.join(logs, 'ep04-master.log'), 'w'), stderr=subprocess.STDOUT)]
time.sleep(8)
for i in (1, 2):
    os.makedirs(os.path.join(DISK, f'w{i}'), exist_ok=True)
    procs.append(subprocess.Popen([cls, 'org.apache.spark.deploy.worker.Worker', '--cores', '2', '--memory', '1g',
                                   '--webui-port', str(8080 + i), '--work-dir', os.path.join(DISK, f'work{i}'), 'spark://127.0.0.1:7077'],
                                  env={**env, 'SPARK_LOCAL_DIRS': os.path.join(DISK, f'w{i}')},
                                  stdout=open(os.path.join(logs, f'ep04-worker{i}.log'), 'w'), stderr=subprocess.STDOUT))
time.sleep(10)
events = os.path.join(ROOT, 'out', 'spark-events-ep04'); shutil.rmtree(events, ignore_errors=True); os.makedirs(events)
try:
    spark = (SparkSession.builder.master('spark://127.0.0.1:7077').appName('spark-series-demo')
             .config('spark.eventLog.enabled', 'true').config('spark.eventLog.dir', 'file://' + events)
             .config('spark.sql.shuffle.partitions', SHUFFLE_PARTITIONS)
             .config('spark.shuffle.readHostLocalDisk', 'false')              # one machine behaves as two (see the top)
             .config('spark.scheduler.minRegisteredResourcesRatio', '1.0')
             .config('spark.scheduler.maxRegisteredResourcesWaitingTime', '60s')
             .getOrCreate())
    spark.sparkContext.setLogLevel('ERROR')
    wait_executors()
    pq, _ = receipts(spark)
    def setting(k):
        """The value in force: set in this session, or else Spark's own default from its config registry."""
        v = spark.sparkContext.getConf().get(k, None)
        if v is not None: return v
        try: return spark.conf.get(k)
        except Exception: pass
        e = spark._jvm.org.apache.spark.internal.config.ConfigEntry.findEntry(k)
        return None if e is None else e.defaultValueString()
    fig['settings'] = {k: setting(k) for k in (
        'spark.sql.adaptive.enabled', 'spark.sql.shuffle.partitions', 'spark.shuffle.compress', 'spark.io.compression.codec',
        'spark.shuffle.checksum.enabled', 'spark.shuffle.checksum.algorithm', 'spark.shuffle.sort.bypassMergeThreshold',
        'spark.shuffle.service.enabled', 'spark.shuffle.readHostLocalDisk', 'spark.shuffle.useOldFetchProtocol')}
    for k, v in fig['settings'].items(): print(f'   {k} = {v}')
    fig['executorsAtStart'] = [{'id': e['id'], 'cores': e['totalCores']} for e in _get('allexecutors')]
    ns = namespace(spark)
    for r in range(5):                                           # warm-up: new executors are slow on their first runs
        out = run(spark, pq, CELLS + [TOTALS, TOTALS_WRITE], ns)
        print(f'   warm-up {r + 1}: count {out[3]["seconds"]:.2f} s, totals write {out[5]["seconds"]:.2f} s')

    print('== 1. The drawn run: the notebook, then the totals written (Episode 3\'s last cell, AQE on)')
    cells = run(spark, pq, CELLS + [TOTALS, TOTALS_WRITE], ns, keep='totals')
    fig['totals'] = ui_page(cells); print_page('the totals', fig['totals'])
    ms = map_stage(fig['totals']); mtasks = fig['totals']['tasks'][f'{ms["id"]}.0']
    root = os.path.join(KEPT, 'totals'); sh = shuffle_of({t['task'] for t in mtasks}, root)
    files = shuffle_files(sh, root)
    who = {t['task']: t for t in mtasks}
    spark_totals = {r['store']: r['sum(amount)'] for r in spark.read.parquet(os.path.join(DATA, FOLDERS['"totals"'])).collect()}
    hashed = {r['store']: r['p'] for r in spark.read.parquet(os.path.join(DATA, FOLDERS['"totals"']))
              .select('store', pmod(spark_hash('store'), lit(int(SHUFFLE_PARTITIONS))).alias('p')).collect()}
    seen, sums, outputs = collections.defaultdict(list), collections.Counter(), []
    for m in sorted(files):
        f = files[m]; offsets, segs, nck = read_map_output(f, fields=2, string_at=0, long_at=1)
        for p, s in enumerate(segs):
            for name, cents in s['rows']: seen[name].append((p, m)); sums[name] += cents
        outputs.append({'map': m, 'index': who[m]['index'], 'executor': who[m]['executor'], 'disk': f['disk'],
                        'names': [os.path.basename(f[k]) for k in ('data', 'index', 'checksum')],
                        'folders': [os.path.basename(os.path.dirname(f[k])) for k in ('data', 'index', 'checksum')],
                        'dataBytes': f['dataBytes'], 'indexBytes': f['indexBytes'], 'checksumBytes': f['checksumBytes'],
                        'checksums': nck, 'offsets': offsets,
                        'segments': [{'bytes': s['bytes'], 'raw': s['raw'], 'stores': [n for n, _ in s['rows']],
                                      'cents': [c for _, c in s['rows']]} for s in segs]})
        print(f'   map task {m} (index {who[m]["index"]}, executor {who[m]["executor"]}, disk {f["disk"]}): {os.path.basename(f["data"])} {f["dataBytes"]:,} B,'
              f' {os.path.basename(f["index"])} {f["indexBytes"]:,} B, {f["checksumName"]} {f["checksumBytes"]:,} B | {len(segs)} segments,'
              f' {sum(len(s["rows"]) for s in segs):,} rows, {sum(s["raw"] for s in segs):,} B before compression')
    per_part = collections.Counter(v[0][0] for v in seen.values())
    fig['files'] = {'shuffle': sh, 'outputs': outputs,
                    'storesEach': {k: sorted(v) for k, v in seen.items() if k in ('S-1042',)},
                    'storesPerSegment': {'min': min(per_part.values()), 'median': statistics.median(per_part.values()),
                                         'max': max(per_part.values()), 'empty': int(SHUFFLE_PARTITIONS) - len(per_part)},
                    'checks': {
                        'oneSegmentEachStore': all(len(v) == len(files) and len({p for p, _ in v}) == 1 for v in seen.values()),
                        'segmentIsHash': all(hashed[k] == seen[k][0][0] for k in hashed),
                        'sumsMatch': len(spark_totals) == len(sums) and all(abs(float(spark_totals[k]) * 100 - sums[k]) < 0.5 for k in spark_totals),
                        'bytesMatch': sum(o['dataBytes'] for o in outputs) == ms['shuffleWriteBytes'],
                        'rowsMatch': sum(len(s['stores']) for o in outputs for s in o['segments']) == ms['shuffleWriteRecords']}}
    print(f'   stores per segment: {fig["files"]["storesPerSegment"]}; S-1042: {fig["files"]["storesEach"].get("S-1042")}')
    print(f'   checks: {fig["files"]["checks"]}')
    fig['diskTree'] = sorted(os.path.relpath(f, root) for f in glob.glob(os.path.join(root, 'w*', '**', f'shuffle_{sh}_*'), recursive=True))

    print('== 2. What crosses: every receipt (repartition by store) against the partial totals')
    cells = run(spark, pq, [WHOLE], ns, keep='whole')
    fig['whole'] = ui_page(cells); print_page('repartition by store, written', fig['whole'])
    wm = map_stage(fig['whole']); wt = fig['whole']['tasks'][f'{wm["id"]}.0']
    wroot = os.path.join(KEPT, 'whole'); wsh = shuffle_of({t['task'] for t in wt}, wroot); wfiles = shuffle_files(wsh, wroot)
    wout, wstores = [], collections.defaultdict(set)
    schema_fields = len(ns['y2025'].columns); store_at = ns['y2025'].columns.index('store')
    for m in sorted(wfiles):
        f = wfiles[m]; offsets, segs, _ = read_map_output(f, fields=schema_fields, string_at=store_at)
        for p, s in enumerate(segs):
            for (name,) in s['rows']: wstores[p].add(name)
        wout.append({'map': m, 'executor': next(t['executor'] for t in wt if t['task'] == m), 'disk': f['disk'], 'dataBytes': f['dataBytes'],
                     'rows': sum(len(s['rows']) for s in segs), 'raw': sum(s['raw'] for s in segs),
                     'segmentBytes': [s['bytes'] for s in segs], 'segmentRows': [len(s['rows']) for s in segs]})
        print(f'   map task {m}: {f["dataBytes"]:,} B on disk {f["disk"]}, {wout[-1]["rows"]:,} rows, {wout[-1]["raw"]:,} B before compression')
    tstores = collections.defaultdict(set)
    for o in outputs:
        for p, s in enumerate(o['segments']): tstores[p].update(s['stores'])
    fig['wholeFiles'] = {'shuffle': wsh, 'outputs': wout, 'columns': ns['y2025'].columns,
                         'sameSegmentsAsTotals': all(wstores[p] == tstores[p] for p in range(int(SHUFFLE_PARTITIONS)))}
    year_bytes = sum(os.path.getsize(f) for f in glob.glob(f'{pq}/year=2025/*.parquet'))
    fig['year2025Bytes'] = year_bytes
    fig['crossing'] = {'totalsBytes': ms['shuffleWriteBytes'], 'totalsRecords': ms['shuffleWriteRecords'],
                       'wholeBytes': wm['shuffleWriteBytes'], 'wholeRecords': wm['shuffleWriteRecords'],
                       'ratio': round(wm['shuffleWriteBytes'] / ms['shuffleWriteBytes'], 1), 'year2025Bytes': year_bytes}
    print(f'   same stores in the same segments as the totals: {fig["wholeFiles"]["sameSegmentsAsTotals"]}')
    print(f'   crossing: totals {ms["shuffleWriteBytes"]:,} B / {ms["shuffleWriteRecords"]:,} rows; every receipt {wm["shuffleWriteBytes"]:,} B /'
          f' {wm["shuffleWriteRecords"]:,} rows ({fig["crossing"]["ratio"]}x); 2025 as Parquet {year_bytes:,} B')

    print('== 3. A second action: which ones find the files, which plan again')
    def actions(label, f):
        s0 = snapshot(); t = time.time(); f(); dt = round(time.time() - t, 3); time.sleep(1.5)
        jobs = sorted([j for j in _get('jobs') if j['jobId'] not in s0[0]], key=lambda j: j['jobId'])
        st = {(x['stageId'], x['attemptId']): x for x in _get('stages')}
        runs = [(j['jobId'], [(i, st[(i, 0)]['status'], st[(i, 0)]['numTasks']) for i in sorted(j['stageIds'])]) for j in jobs]
        print(f'   {label:<28} {dt:.2f} s {runs}')
        return {'action': label, 'seconds': dt, 'jobs': runs}
    fig['secondAction'] = [actions('totals.collect()', lambda: ns['totals'].collect()),
                           actions('totals.collect() again', lambda: ns['totals'].collect()),
                           actions('totals.count()', lambda: ns['totals'].count()),
                           actions('totals.show()', lambda: ns['totals'].show(2)),
                           actions('totals.write again', lambda: ns['totals'].write.mode('overwrite').parquet(os.path.join(DATA, 'ep04_totals_again'))),
                           actions('totals.collect() third', lambda: ns['totals'].collect())]

    print('== 4. A machine dies between two actions (kills, repeated)')
    fig['deathBetween'] = []
    for trial in range(4):
        cells = run(spark, pq, [TOTALS, ROWS, ROWS], ns)              # a fresh totals; collect twice
        first = ui_page(cells[1:2]); again = ui_page(cells[2:3])
        ms4 = map_stage(first); mt = first['tasks'][f'{ms4["id"]}.0']
        held = collections.defaultdict(list)
        for t in mt: held[t['executor']].append({'task': t['task'], 'index': t['partition']})
        victim = sorted(held)[0]
        pids = executor_pids(); os.kill(pids[victim], signal.SIGKILL); killed_at = time.time()
        while next((e for e in _get('allexecutors') if e['id'] == victim), {}).get('isActive', True): time.sleep(0.2)
        noticed = round(time.time() - killed_at, 2)
        wait_executors(); replaced = round(time.time() - killed_at, 2)
        dead = next(e for e in _get('allexecutors') if e['id'] == victim)
        after = ui_page(run(spark, pq, [ROWS], ns))
        rows_ok = sorted((r['store'], r['sum(amount)']) for r in ns['rows']) == sorted(spark_totals.items())
        rm = next(x for x in after['stages'] if x['shuffleWriteRecords'] > 0) if any(x['shuffleWriteRecords'] > 0 for x in after['stages']) else None
        remade = sorted(t['partition'] for t in after['tasks'][f'{rm["id"]}.{rm["attempt"]}']) if rm else []
        rec = {'trial': trial, 'first': first, 'again': again, 'after': after, 'held': dict(held), 'killed': victim,
               'removeReason': dead.get('removeReason'), 'noticedSeconds': noticed, 'replacedSeconds': replaced,
               'executors': [{'id': e['id'], 'active': e['isActive'], 'removeReason': e.get('removeReason')} for e in _get('allexecutors')],
               'lostIndices': sorted(x['index'] for x in held[victim]), 'remadeIndices': remade, 'rowsCorrect': rows_ok}
        fig['deathBetween'].append(rec)
        print(f'   trial {trial}: map outputs by executor {dict((k, [x["index"] for x in v]) for k, v in held.items())}; killed executor {victim}'
              f' ({dead.get("removeReason")}), noticed in {noticed} s, two executors again in {replaced} s')
        print(f'     first collect {stage_runs(first)} {cells[1]["seconds"]:.2f} s | again {stage_runs(again)} {cells[2]["seconds"]:.2f} s'
              f' | after the kill {stage_runs(after)} {after["cells"][0]["seconds"]:.2f} s; remade map indices {remade} (lost {rec["lostIndices"]}); rows correct {rows_ok}')

    print('== 5. A machine dies during the second stage (AQE off, so the second stage is 200 tasks; kills, repeated)')
    fig['deathDuring'] = []
    for trial in range(4):
        spark.conf.set('spark.sql.adaptive.enabled', 'false')
        res = {}
        def go():
            try: res['cells'] = run(spark, pq, [TOTALS, TOTALS_WRITE], ns)
            except Exception as e: res['error'] = str(e)[:300]
        th = threading.Thread(target=go); th.start(); killed = None
        while th.is_alive() and killed is None:
            for x in _get('stages?status=active'):
                if x['numTasks'] == int(SHUFFLE_PARTITIONS) and x['numCompleteTasks'] >= 60:
                    victim = sorted(executor_pids())[0]
                    os.kill(executor_pids()[victim], signal.SIGKILL); killed = {'executor': victim, 'stage': x['stageId'], 'done': x['numCompleteTasks']}
                    break
            time.sleep(0.05)
        th.join(); spark.conf.set('spark.sql.adaptive.enabled', 'true'); wait_executors()
        if 'cells' not in res: print('   trial', trial, 'failed:', res); continue
        page = ui_page(res['cells'])
        written = spark.read.parquet(os.path.join(DATA, FOLDERS['"totals"']))
        ok = sorted((r['store'], r['sum(amount)']) for r in written.collect()) == sorted(spark_totals.items())
        fig['deathDuring'].append({'trial': trial, 'killed': killed, 'page': page, 'rowsCorrect': ok,
                                   'executors': [{'id': e['id'], 'active': e['isActive'], 'removeReason': e.get('removeReason')} for e in _get('allexecutors')]})
        print(f'   trial {trial}: killed {killed}; {stage_runs(page)}; write {page["cells"][1]["seconds"]:.2f} s, {page["cells"][1].get("files")} files, rows correct {ok}')
        for x in page['stages']:
            if x['failureReason']: print(f'     stage {x["id"]}.{x["attempt"]} failed: {x["failureReason"][:120]}')
    fig['plainAqeOff'] = []
    for r in range(3):                                            # the same write, AQE off, nothing killed
        spark.conf.set('spark.sql.adaptive.enabled', 'false')
        fig['plainAqeOff'].append(run(spark, pq, [TOTALS, TOTALS_WRITE], ns)[1]['seconds'])
        spark.conf.set('spark.sql.adaptive.enabled', 'true')
    print('   the same write with AQE off and nothing killed:', fig['plainAqeOff'])
    fig['executorsAtEnd'] = [{'id': e['id'], 'active': e['isActive'], 'removeReason': e.get('removeReason')} for e in _get('allexecutors')]
    spark.stop()
finally:
    for p in procs: p.terminate()
    time.sleep(3)
    subprocess.run(['pkill', '-f', 'CoarseGrainedExecutorBackend'])

# ---- What the run found ----
print('== What the run found')
F = fig['files']
print(f'   each map task wrote 3 files: data, index ({F["outputs"][0]["indexBytes"]} B = {len(F["outputs"][0]["offsets"])} offsets),'
      f' checksum ({F["outputs"][0]["checksumBytes"]} B); data files {[o["dataBytes"] for o in F["outputs"]]} B on disks {[o["disk"] for o in F["outputs"]]}')
print(f'   every check on the files passed: {all(F["checks"].values())} {F["checks"]}')
print(f'   crossing: {fig["crossing"]}')
print(f'   between actions: remade = lost in every trial: {all(r["remadeIndices"] == r["lostIndices"] for r in fig["deathBetween"])};'
      f' rows correct: {all(r["rowsCorrect"] for r in fig["deathBetween"])}')
print(f'   during the second stage: shapes {[stage_runs(r["page"]) for r in fig["deathDuring"]]}')
os.makedirs(os.path.join(ROOT, 'public', 'spark04'), exist_ok=True)
with open(os.path.join(ROOT, 'public', 'spark04', 'ui.json'), 'w') as f: json.dump(fig, f, indent=1)
print('saved public/spark04/ui.json')
