"""Tutorial Episode 4 ("Why does Spark shuffle data, and why is it so expensive?"): what the demo really does.
python3 -I demos/spark/ep04_checks.py          (about 15 minutes; writes public/spark04/ui.json for the film)
Needs pyspark with Spark Connect's client, pyarrow and lz4: `pip install --break-system-packages "pyspark[connect]" pyarrow lz4`.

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
 0. First, a short application with Spark's defaults: the totals written, to see where the second stage reads the first
    stage's files from when both executors share a machine (from the disk: nothing crosses the network).
 1. The drawn run: the notebook as Episode 3 left it, then the totals written (Episode 3's last cell). The files on each
    executor's disk are listed, the index files read, and every data file decoded (decode_* below): which rows each of
    its segments holds. Checked against Spark: the decoded partial sums add up to Spark's totals, and a store's segment is
    the shuffle partition Spark's hash gives it, pmod(hash(store), 200).
 2. What crosses: the same year repartitioned by store and written, so every receipt crosses (the same 200 partitions,
    by the same hash), against the totals, where four tasks' partial sums cross. Bytes written, bytes and blocks fetched
    from the other executor and read locally, fetch wait, records; and the files decoded again. Then the plans (nothing runs)
    of four questions, to see what Spark leaves out before an exchange on its own: a filter after repartition, a Python UDF
    filter after it, two columns selected after it, and a filter on the totals.
 3. A second action: totals.collect() twice (the second finds the files and skips the first stage), and the actions that
    plan again and shuffle again (count, show, write).
 4. A machine dies, between actions: after two collects, the executor holding two of the four map outputs is killed
    (SIGKILL, as a crash), the worker starts a new one, and the next collect runs. Repeated.
 5. A machine dies, during the second stage: with AQE off (as in Episode 3's Merge), so the second stage is 200 tasks long
    enough to be caught, an executor is killed while it runs. Repeated. Then the same write, AQE off, with nothing killed.
 6. The live UI's own pages (the Stages tab and two stage pages, saved in out/ep04-ui, not in git): the retries as the
    Stages tab marks them, and each stage page's shuffle line.
 7. A whole machine goes silent: a worker and its executor frozen with SIGSTOP, so that nothing exits and no connection
    closes, as when a machine dies. Timed until the driver removes the executor, then the next collect. Repeated, with a
    new worker started between the trials; the frozen processes are then killed. This runs as a second application, on
    workers with host addresses of their own (127.0.0.2, 127.0.0.3, 127.0.0.4: this machine's loopback). Spark tells
    machines apart by host name, and when a worker is reported lost it drops the outputs of every executor on that host,
    so with both workers on one host name the loss of one would have dropped them all.
 8. Spark Connect: in a process of its own, the same totals collected three times through a Spark Connect server
    (`SparkSession.builder.remote('local[4]')`), to see whether a second collect finds the shuffle's files.
At the end, one check for each figure and claim the script states (script draft 2, 18 December 2026).

Rerun after any change here, and take every number in the script from what it prints. The kills are real: they use
os.kill on the executor's own Java process, found by its command line (--executor-id)."""
import collections, glob, json, os, re, shutil, signal, statistics, struct, subprocess, sys, threading, time, urllib.request
from datetime import datetime
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))   # works under python3 -I too
import lz4.block
import pyspark
from pyspark.sql import SparkSession
from pyspark.sql.functions import col, regexp_extract, hash as spark_hash, pmod, lit, udf
from pyspark.sql.types import BooleanType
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
UI_PAGES = os.path.join(ROOT, 'out', 'ep04-ui'); shutil.rmtree(UI_PAGES, ignore_errors=True); os.makedirs(UI_PAGES)


def ui_html(path, name):
    """A page of the live Spark UI as its server renders it, saved to out/ep04-ui/<name>.html, and its text without tags."""
    html = urllib.request.urlopen('http://localhost:4040/' + path).read().decode()
    open(os.path.join(UI_PAGES, name + '.html'), 'w').write(html)
    return ' '.join(re.sub(r'<[^>]+>', ' ', html).replace('&nbsp;', ' ').split())


def epoch(ui_time):
    """The UI's time stamp (2026-12-18T17:43:37.123GMT) in seconds since 1970."""
    return datetime.strptime(ui_time.replace('GMT', '+0000'), '%Y-%m-%dT%H:%M:%S.%f%z').timestamp()
def session(host_local_default):
    b = (SparkSession.builder.master('spark://127.0.0.1:7077').appName('spark-series-demo')
         .config('spark.sql.shuffle.partitions', SHUFFLE_PARTITIONS)
         .config('spark.scheduler.minRegisteredResourcesRatio', '1.0')
         .config('spark.scheduler.maxRegisteredResourcesWaitingTime', '60s'))
    if not host_local_default:
        b = (b.config('spark.shuffle.readHostLocalDisk', 'false')            # one machine behaves as two (see the top)
             .config('spark.eventLog.enabled', 'true').config('spark.eventLog.dir', 'file://' + events))
    s = b.getOrCreate(); s.sparkContext.setLogLevel('ERROR'); wait_executors(); return s


try:
    print('== 0. Spark\'s defaults on one machine: where the second stage reads the first stage\'s files from')
    spark = session(host_local_default=True)
    pq, _ = receipts(spark)
    ns0 = namespace(spark)
    for r in range(3): page0 = ui_page(run(spark, pq, CELLS + [TOTALS, TOTALS_WRITE], ns0))
    red0 = [x for x in page0['stages'] if x['shuffleReadRecords'] > 0 and x['shuffleReadRecords'] == map_stage(page0)['shuffleWriteRecords']][-1]
    fig['hostLocalDefault'] = {'setting': spark.sparkContext.getConf().get('spark.shuffle.readHostLocalDisk', None),
                               'readBytes': red0['shuffleReadBytes'], 'remoteBytes': red0['shuffleRemoteBytesRead'],
                               'localBytes': red0['shuffleLocalBytesRead'], 'remoteBlocks': red0['shuffleRemoteBlocksFetched'],
                               'localBlocks': red0['shuffleLocalBlocksFetched'],
                               'executors': sorted({t['executor'] for k, v in page0['tasks'].items() for t in v})}
    print(f'   readHostLocalDisk left at its default; the totals\' second stage read {red0["shuffleReadBytes"]:,} B:'
          f' remote {red0["shuffleRemoteBytesRead"]:,} B in {red0["shuffleRemoteBlocksFetched"]} blocks,'
          f' local {red0["shuffleLocalBytesRead"]:,} B in {red0["shuffleLocalBlocksFetched"]} blocks; tasks ran on executors {fig["hostLocalDefault"]["executors"]}')
    spark.stop(); time.sleep(6)
    while executor_pids(): time.sleep(1)                         # the first application's executors are gone

    spark = session(host_local_default=False)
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
        'spark.shuffle.service.enabled', 'spark.shuffle.readHostLocalDisk', 'spark.shuffle.useOldFetchProtocol', 'spark.shuffle.manager')}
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
                        'sumsMatch': len(spark_totals) == len(sums) and all(spark_totals[k] * 100 == sums[k] for k in spark_totals),   # decimal: exact, in whole cents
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

    print('-- what Spark leaves out before an exchange on its own (the plans only; nothing runs)')
    def plan_text(df): return df._jdf.queryExecution().executedPlan().toString()
    def filter_below_exchange(txt):
        lines = [l for l in txt.split('\n') if l.strip()]
        ex = next((i for i, l in enumerate(lines) if 'Exchange' in l), None)
        hits = [i for i, l in enumerate(lines) if 'Filter ' in l]          # a Filter step (not the scan's DataFilters or PushedFilters)
        return ex is not None and bool(hits) and min(hits) > ex
    big = udf(lambda a: a is not None and a > 50, BooleanType())
    cases = {'filterAfterRepartition': ns['y2025'].repartition('store').filter(col('amount') > 50),
             'udfFilterAfterRepartition': ns['y2025'].repartition('store').filter(big(col('amount'))),
             'selectAfterRepartition': ns['y2025'].repartition('store').select('store', 'amount'),
             'filterOnTheTotal': ns['totals'].filter(col('sum(amount)') > 10000)}
    fig['leftOut'] = {}
    for k, df in cases.items():
        txt = plan_text(df)
        fig['leftOut'][k] = {'filterBelowExchange': filter_below_exchange(txt),
                             'readSchema': [l.split('ReadSchema: ')[1].strip() for l in txt.split('\n') if 'ReadSchema: ' in l],
                             'pushedFilters': [l.split('PushedFilters: ')[1].split(', ReadSchema')[0] for l in txt.split('\n') if 'PushedFilters: ' in l],
                             'plan': txt}
        print(f'   {k:<26} filter below the exchange: {fig["leftOut"][k]["filterBelowExchange"]} | read {fig["leftOut"][k]["readSchema"]}'
              f' | pushed to the scan {fig["leftOut"][k]["pushedFilters"]}')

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
    THREE = {'data', 'index', 'checksum.ADLER32'}
    def kinds_now(shuffle, label):
        """Which of its three files each map output of one shuffle has on the disks, as kept under out/ep04-kept/<label>."""
        out = collections.defaultdict(set)
        for f in glob.glob(os.path.join(KEPT, label, 'w*', '**', f'shuffle_{shuffle}_*_0.*'), recursive=True):
            name = os.path.basename(f); out[int(name.split('_')[2])].add(name.split('.', 1)[1])
        return dict(out)
    def outputs_now(shuffle, label):
        """The map outputs of one shuffle on the disks, as kept under out/ep04-kept/<label>: {map task id: (disk, data bytes, data file's bytes)}."""
        root = os.path.join(KEPT, label)
        return {m: (f['disk'], f['dataBytes'], open(f['data'], 'rb').read()) for m, f in shuffle_files(shuffle, root).items() if 'data' in f}
    for trial in range(4):
        cells = run(spark, pq, [TOTALS, ROWS], ns)                     # a fresh totals; collect it
        cells += run(spark, pq, [ROWS], ns, keep=f'again{trial}')      # collect again; keep the files as they are
        first = ui_page(cells[1:2]); again = ui_page(cells[2:3])
        ms4 = map_stage(first); mt = first['tasks'][f'{ms4["id"]}.0']
        held = collections.defaultdict(list)
        for t in mt: held[t['executor']].append({'task': t['task'], 'index': t['partition'], 'records': t['records']})
        sh4 = shuffle_of({t['task'] for t in mt}, os.path.join(KEPT, f'again{trial}'))
        before = outputs_now(sh4, f'again{trial}')
        victim = sorted(held)[0]
        pids = executor_pids(); killed_at = time.time(); os.kill(pids[victim], signal.SIGKILL)
        while next((e for e in _get('allexecutors') if e['id'] == victim), {}).get('isActive', True): time.sleep(0.02)
        dead = next(e for e in _get('allexecutors') if e['id'] == victim)
        noticed = round(epoch(dead['removeTime']) - killed_at, 3)        # the driver's own time of removing it
        wait_executors(); replaced = round(time.time() - killed_at, 2)
        new_ids = sorted({e['id'] for e in _get('allexecutors') if e['isActive'] and e['id'] != 'driver'} - set(held))
        acells = run(spark, pq, [ROWS], ns, keep=f'third{trial}')
        after = ui_page(acells)
        rows_ok = sorted((r['store'], r['sum(amount)']) for r in ns['rows']) == sorted(spark_totals.items())
        rm = next(x for x in after['stages'] if x['shuffleWriteRecords'] > 0) if any(x['shuffleWriteRecords'] > 0 for x in after['stages']) else None
        rt = after['tasks'][f'{rm["id"]}.{rm["attempt"]}'] if rm else []
        remade = sorted(t['partition'] for t in rt)
        lost = sorted(held[victim], key=lambda x: x['index'])
        now = outputs_now(sh4, f'third{trial}')
        survivors = [x['task'] for k, v in held.items() if k != victim for x in v]
        rred = [x for x in after['stages'] if x['shuffleReadRecords'] > 0]
        rec = {'trial': trial, 'cells': [c['code'] for c in cells] + [ROWS], 'first': first, 'again': again, 'after': after,
               'held': dict(held), 'killed': victim, 'killedAt': killed_at,
               'removeReason': dead.get('removeReason'), 'removeTime': dead.get('removeTime'), 'noticedSeconds': noticed,
               'replacedSeconds': replaced, 'newExecutors': new_ids,
               'executors': [{'id': e['id'], 'active': e['isActive'], 'removeReason': e.get('removeReason'), 'addTime': e.get('addTime'),
                              'removeTime': e.get('removeTime')} for e in _get('allexecutors')],
               'lostIndices': [x['index'] for x in lost], 'remadeIndices': remade, 'rowsCorrect': rows_ok,
               'lostRecords': sum(x['records'] for x in lost), 'remadeRecords': sum(t['records'] or 0 for t in rt),
               'remadeTasks': [{'task': t['task'], 'partition': t['partition'], 'executor': t['executor']} for t in rt],
               'filesBefore': {m: {'disk': d, 'bytes': b} for m, (d, b, _) in before.items()},
               'filesAfter': {m: {'disk': d, 'bytes': b} for m, (d, b, _) in now.items()},
               'survivorsUnchanged': all(m in now and now[m][2] == before[m][2] for m in survivors),
               'newFiles': sorted(set(now) - set(before)),
               'lostFilesStillOnDisk': all(x['task'] in now for x in lost),   # still there, but no process serves them
               'lostKindsStillOnDisk': all(kinds_now(sh4, f'third{trial}').get(x['task']) == THREE for x in lost),
               'newKinds': all(kinds_now(sh4, f'third{trial}').get(m) == THREE for m in sorted(set(now) - set(before))),
               'remadeIdentical': all(t['task'] in now and x['task'] in now and now[t['task']][2] == now[x['task']][2]
                                      for t in rt for x in lost if x['index'] == t['partition']),   # the same bytes as the lost file
               'readAfter': rred[-1]['shuffleReadRecords'] if rred else None}
        fig['deathBetween'].append(rec)
        print(f'   trial {trial}: map outputs by executor {dict((k, [x["index"] for x in v]) for k, v in held.items())}; killed executor {victim}'
              f' ({dead.get("removeReason")}); the driver removed it {noticed} s after the kill; two executors again in {replaced} s (new: {new_ids})')
        print(f'     first collect {stage_runs(first)} {cells[1]["seconds"]:.2f} s | again {stage_runs(again)} {cells[2]["seconds"]:.2f} s'
              f' | after the kill {stage_runs(after)} {after["cells"][0]["seconds"]:.2f} s; remade map indices {remade} (lost {rec["lostIndices"]});'
              f' records read again {rec["remadeRecords"]:,} (the lost tasks had read {rec["lostRecords"]:,}); new files {rec["newFiles"]};'
              f' the other two unchanged {rec["survivorsUnchanged"]}; rows correct {rows_ok}')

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
        c = run(spark, pq, [TOTALS, TOTALS_WRITE], ns)
        spark.conf.set('spark.sql.adaptive.enabled', 'true')
        if r == 0: fig['aqeOffPage'] = ui_page(c)
        fig['plainAqeOff'].append(c[1]['seconds'])
    off_red = [x for x in fig['aqeOffPage']['stages'] if x['shuffleReadRecords'] > 0][-1]
    print('   the same write with AQE off and nothing killed:', fig['plainAqeOff'], f'| its second stage: {off_red["tasks"]} tasks,'
          f' {off_red["shuffleRemoteBlocksFetched"]} blocks fetched from the other executor and {off_red["shuffleLocalBlocksFetched"]} read locally')
    fig['executorsAtEnd'] = [{'id': e['id'], 'active': e['isActive'], 'removeReason': e.get('removeReason'), 'addTime': e.get('addTime'),
                              'removeTime': e.get('removeTime')} for e in _get('allexecutors')]

    print('== 6. The live UI, as its server renders it (saved in out/ep04-ui, not in git)')
    stages_txt = ui_html('stages/?completedStage.pageSize=2000&failedStage.pageSize=2000&skippedStage.pageSize=2000', 'stages')
    fig['uiText'] = {'retries': {}, 'failedStagesHeading': bool(re.search(r'Failed Stages \(\d+\)', stages_txt))}
    for r in fig['deathDuring']:
        for x in r['page']['stages']:
            if x['attempt'] > 0:
                fig['uiText']['retries'][f'{x["id"]}.{x["attempt"]}'] = f'{x["id"]} (retry {x["attempt"]})' in stages_txt
    T1 = map_stage(fig['totals']); T2 = [x for x in fig['totals']['stages'] if x['shuffleReadRecords'] == T1['shuffleWriteRecords']][-1]
    p1 = ui_html(f'stages/stage/?id={T1["id"]}&attempt=0', 'stage-first'); p2 = ui_html(f'stages/stage/?id={T2["id"]}&attempt=0', 'stage-second')
    grab = lambda txt, label: (re.search(re.escape(label) + r':?\s*([^A-Z]*?[0-9.]+ [KMG]?i?B / [0-9,]+)', txt) or [None, None])[1]
    fig['uiText']['firstStageShuffleWrite'] = grab(p1, 'Shuffle Write Size / Records')
    fig['uiText']['secondStageShuffleRead'] = grab(p2, 'Shuffle Read Size / Records')
    print(f'   Stages tab: "Failed Stages (n)" {fig["uiText"]["failedStagesHeading"]}; "(retry n)" shown for {fig["uiText"]["retries"]}')
    print(f'   the totals\' first stage page: Shuffle Write Size / Records: {fig["uiText"]["firstStageShuffleWrite"]};'
          f' second: Shuffle Read Size / Records: {fig["uiText"]["secondStageShuffleRead"]}')

    spark.stop(); time.sleep(4)

    print('== 7. A whole machine goes silent: its worker and executor frozen with SIGSTOP (no exit, no closed connections; repeated),'
          ' in a second application, on two workers with host addresses of their own')
    # Spark tells machines apart by their host names. Both workers above share this machine's name, so when a worker is reported
    # lost, Spark drops the outputs of every executor on that host, here all of them (found by the run of 18 December 2026, 14:30).
    # So for this section the two workers get host addresses of their own (127.0.0.2 and 127.0.0.3, both this machine's loopback),
    # and Spark sees two machines, as on a real cluster: the second stage fetches from the other one over the network by itself.
    for pp in procs[1:]: pp.terminate()
    time.sleep(5); subprocess.run(['pkill', '-f', 'CoarseGrainedExecutorBackend']); time.sleep(2)
    def start_worker(n):
        os.makedirs(os.path.join(DISK, f'h{n}'), exist_ok=True)
        procs.append(subprocess.Popen([cls, 'org.apache.spark.deploy.worker.Worker', '--host', f'127.0.0.{n}', '--cores', '2', '--memory', '1g',
                                       '--webui-port', str(8090 + n), '--work-dir', os.path.join(DISK, f'hwork{n}'), 'spark://127.0.0.1:7077'],
                                      env={**env, 'SPARK_LOCAL_DIRS': os.path.join(DISK, f'h{n}')}, start_new_session=True,
                                      stdout=open(os.path.join(logs, f'ep04-worker-h{n}.log'), 'w'), stderr=subprocess.STDOUT))
    # Each worker (and the executors it starts) runs in a session of its own. A process stopped with SIGSTOP is sent SIGCONT by
    # the kernel when its process group becomes orphaned, as happens to the demo's own group when the shell that started it exits:
    # the frozen machine would come back (it did once, 18 December 2026, 14:39). A group in its own session cannot become so.
    start_worker(2); start_worker(3); time.sleep(10)
    spark = session(host_local_default=False)
    ns7 = namespace(spark)
    for r in range(3): run(spark, pq, CELLS + [TOTALS, ROWS], ns7)    # warm-up
    fig['silentExecutors'] = [{'id': e['id'], 'hostPort': e['hostPort']} for e in _get('allexecutors')]
    print('   executors:', [(e['id'], e['hostPort']) for e in fig['silentExecutors']])
    def master_workers():
        return [{'id': w['id'], 'host': w.get('host'), 'state': w['state'], 'lastHeartbeat': w.get('lastheartbeat')}
                for w in json.load(urllib.request.urlopen('http://127.0.0.1:8080/json/'))['workers']]
    def proc_state(pid):
        try: return open(f'/proc/{pid}/stat').read().rsplit(')', 1)[1].split()[0]
        except FileNotFoundError: return 'gone'
    def parent_pid(pid): return int(open(f'/proc/{pid}/stat').read().rsplit(')', 1)[1].split()[1])
    def worker_pids_by_host():
        out = {}
        for line in subprocess.run(['pgrep', '-fa', 'deploy.worker.Worker'], capture_output=True, text=True).stdout.splitlines():
            a = line.split()
            if '--host' in a: out[a[a.index('--host') + 1]] = int(a[0])
        return out
    fig['deathSilent'] = []
    for trial in range(2):
        cells = run(spark, pq, [TOTALS, ROWS, ROWS], ns7)              # the files on both machines; the second collect skips
        first = ui_page(cells[1:2]); ms7 = map_stage(first); mt7 = first['tasks'][f'{ms7["id"]}.0']
        held = collections.defaultdict(list)
        for t in mt7: held[t['executor']].append({'task': t['task'], 'index': t['partition'], 'records': t['records']})
        red7 = [x for x in first['stages'] if x['shuffleReadRecords'] == ms7['shuffleWriteRecords']][-1]
        victim = sorted(held)[0]
        host = next(e['hostPort'] for e in _get('allexecutors') if e['id'] == victim).rsplit(':', 1)[0]
        app = spark.sparkContext.applicationId
        epid = next(int(l.split()[0]) for l in subprocess.run(['pgrep', '-fa', 'CoarseGrainedExecutorBackend'], capture_output=True, text=True).stdout.splitlines()
                    if f'--executor-id {victim} ' in l + ' ' and f'--app-id {app}' in l)
        wpid = parent_pid(epid)                                         # the worker that started it
        assert f'--host\x00{host}\x00' in open(f'/proc/{wpid}/cmdline').read(), (wpid, host)
        wid = next(w['id'] for w in master_workers() if w['host'] == host and w['state'] == 'ALIVE')   # the master's name for it
        frozen_at = time.time(); os.kill(wpid, signal.SIGSTOP); os.kill(epid, signal.SIGSTOP); time.sleep(0.2)
        states_frozen = (proc_state(wpid), proc_state(epid))           # 'T': stopped
        refrozen = 0
        while next((e for e in _get('allexecutors') if e['id'] == victim), {}).get('isActive', True) and time.time() - frozen_at < 400:
            if (proc_state(wpid), proc_state(epid)) != ('T', 'T'):     # something woke the machine: it is silent again only from now
                print(f'   trial {trial}: the frozen processes were running again ({proc_state(wpid)}, {proc_state(epid)})'
                      f' {time.time() - frozen_at:.1f} s after the freeze; frozen again, and timed from now')
                os.kill(wpid, signal.SIGSTOP); os.kill(epid, signal.SIGSTOP); frozen_at = time.time(); refrozen += 1
            time.sleep(0.5)
        dead = next(e for e in _get('allexecutors') if e['id'] == victim)
        noticed = round(epoch(dead['removeTime']) - frozen_at, 1) if dead.get('removeTime') else None
        states_noticed = (proc_state(wpid), proc_state(epid))          # still stopped when it was noticed
        states = master_workers()
        last_beat = next(w['lastHeartbeat'] for w in states if w['id'] == wid) / 1000     # the last heartbeat the master had from it
        silence = round(epoch(dead['removeTime']) - last_beat, 1) if dead.get('removeTime') else None
        after = ui_page(run(spark, pq, [ROWS], ns7))
        rows_ok = sorted((r['store'], r['sum(amount)']) for r in ns7['rows']) == sorted(spark_totals.items())
        rm = next((x for x in after['stages'] if x['shuffleWriteRecords'] > 0), None)
        rt = after['tasks'][f'{rm["id"]}.{rm["attempt"]}'] if rm else []
        lost = sorted(held[victim], key=lambda x: x['index'])
        os.kill(epid, signal.SIGKILL); os.kill(wpid, signal.SIGKILL)   # the machine stays dead: end its frozen processes
        rec = {'trial': trial, 'first': first, 'after': after, 'held': dict(held), 'frozen': victim, 'host': host, 'frozenAt': frozen_at,
               'pids': {'worker': wpid, 'executor': epid}, 'statesFrozen': states_frozen, 'statesNoticed': states_noticed, 'refrozen': refrozen,
               'workerId': wid, 'lastHeartbeat': last_beat, 'lastHeartbeatBeforeFreeze': round(frozen_at - last_beat, 1), 'silenceSeconds': silence,
               'removeReason': dead.get('removeReason'), 'removeTime': dead.get('removeTime'), 'noticedSeconds': noticed, 'workers': states,
               'remoteBytesBefore': red7['shuffleRemoteBytesRead'], 'localBytesBefore': red7['shuffleLocalBytesRead'],
               'lostIndices': [x['index'] for x in lost], 'remadeIndices': sorted(t['partition'] for t in rt),
               'lostRecords': sum(x['records'] for x in lost), 'remadeRecords': sum(t['records'] or 0 for t in rt), 'rowsCorrect': rows_ok}
        fig['deathSilent'].append(rec)
        print(f'   trial {trial}: froze executor {victim} ({host}) and its worker (states {states_frozen}, at removal {states_noticed});'
              f' the driver removed it {noticed} s later ({dead.get("removeReason")}), {silence} s after the last heartbeat the master had'
              f' ({rec["lastHeartbeatBeforeFreeze"]} s before the freeze);'
              f' the master: {[w["state"] for w in states]} | the next collect {stage_runs(after)}: remade {rec["remadeIndices"]}'
              f' (lost {rec["lostIndices"]}), rows correct {rows_ok}')
        if trial == 0:                                                 # a new machine, so two executors again
            start_worker(4); wait_executors()
    spark.stop()
finally:
    for p in procs: p.terminate()
    time.sleep(3)
    subprocess.run(['pkill', '-f', 'CoarseGrainedExecutorBackend'])

print('== 8. Spark Connect: the same totals collected three times through a Spark Connect server (local[4], a process of its own)')
CONNECT = r'''
import json, sys, time, urllib.request
from pyspark.sql import SparkSession
from pyspark.sql.functions import col
s = SparkSession.builder.remote('local[4]').config('spark.sql.shuffle.partitions', '200').getOrCreate()
UI = 'http://localhost:4040/api/v1/applications'
def get(p):
    app = json.load(urllib.request.urlopen(UI))[0]['id']; return json.load(urllib.request.urlopen(f'{UI}/{app}/{p}'))
totals = s.read.parquet(sys.argv[1]).filter(col('year') == 2025).groupBy('store').sum('amount')
for i in range(2): totals.collect()                                    # warm-up
out = {'client': type(s).__module__, 'collects': []}
for k in range(3):
    j0 = {j['jobId'] for j in get('jobs')}; t = time.time(); totals.collect(); dt = round(time.time() - t, 3); time.sleep(1.5)
    st = {x['stageId']: x for x in get('stages')}
    jobs = sorted([j for j in get('jobs') if j['jobId'] not in j0], key=lambda j: j['jobId'])
    out['collects'].append({'seconds': dt, 'jobs': [[j['jobId'], [[i, st[i]['status'], st[i]['numTasks']] for i in sorted(j['stageIds'])]] for j in jobs]})
s.stop()
print('CONNECT ' + json.dumps(out))
'''
res = subprocess.run([sys.executable, '-I', '-c', CONNECT, pq], capture_output=True, text=True, timeout=600)
line = next((l for l in res.stdout.splitlines() if l.startswith('CONNECT ')), None)
fig['connect'] = json.loads(line[8:]) if line else {'error': (res.stderr or '')[-1500:]}
for k, c in enumerate(fig['connect'].get('collects', [])):
    print(f'   collect {k + 1}: {c["seconds"]:.2f} s {c["jobs"]}')
if 'error' in fig['connect']: print('   failed:', fig['connect']['error'][-300:])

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

# ---- Does the run say what the script says? One check for every figure and claim the narration states (script draft 2,
# 18 December 2026; the scene each belongs to is in brackets). Claims the run cannot show (the shuffle service, a join) are
# in the draft script doc's facts to check, not here.
TP, ST, X, W = fig['totals'], fig['settings'], fig['crossing'], fig['wholeFiles']
M1 = map_stage(TP); R1 = [x for x in TP['stages'] if x['shuffleReadRecords'] == M1['shuffleWriteRecords']][-1]
mt1, rt1 = TP['tasks'][f'{M1["id"]}.0'], TP['tasks'][f'{R1["id"]}.0']
on_reduce = rt1[0]['executor']
local_files = sum(o['dataBytes'] for o in F['outputs'] if o['executor'] == on_reduce)
other_files = sum(o['dataBytes'] for o in F['outputs'] if o['executor'] != on_reduce)
disk_of = {}
own_disks = all(disk_of.setdefault(o['executor'], o['disk']) == o['disk'] for o in F['outputs']) and len(set(disk_of.values())) == 2
OFFP = fig['aqeOffPage']; OFF2 = [x for x in OFFP['stages'] if x['shuffleReadRecords'] > 0][-1]
off_tasks = OFFP['tasks'][f'{OFF2["id"]}.0']
HL = fig['hostLocalDefault']; DB, DD, DS = fig['deathBetween'], fig['deathDuring'], fig.get('deathSilent', [])
LO, CN = fig['leftOut'], fig.get('connect', {})
second = {a['action']: a for a in fig['secondAction']}
shuffled_again = lambda a: any(st == 'COMPLETE' and n == 4 for _, ss in second[a]['jobs'] for _, st, n in ss)
first_skipped = lambda page: [x['status'] for x in page['stages']][:1] == ['SKIPPED']
def during_ok(r):
    s = sorted(r['page']['stages'], key=lambda x: (x['id'], x['attempt']))
    m0 = next(x for x in s if x['attempt'] == 0 and x['shuffleWriteRecords'] > 0)
    m1 = next((x for x in s if x['id'] == m0['id'] and x['attempt'] == 1), None)
    r0 = next(x for x in s if x['id'] != m0['id'] and x['attempt'] == 0)
    r1 = next((x for x in s if x['id'] == r0['id'] and x['attempt'] == 1), None)
    return (r0['status'] == 'FAILED' and 'FetchFailed' in (r0['failureReason'] or '') and m1 is not None and m1['tasks'] == 2
            and r1 is not None and r1['status'] == 'COMPLETE' and r1['tasks'] == r0['tasks'] - r0['complete'] and r['rowsCorrect'] and r0['tasks'] == 200
            and fig['uiText']['retries'].get(f'{m0["id"]}.1') and fig['uiText']['retries'].get(f'{r0["id"]}.1'))
KiB = 1024
def kib(v): return float(v.split()[0].replace(',', '')) * {'B': 1 / 1024, 'KiB': 1, 'MiB': 1024}[v.split()[1]]
EXQ = next(q for q in TP['sql'] if any(n['name'] == 'AQEShuffleRead' for n in q['nodes']))     # the totals' write
EXM = next(n for n in EXQ['nodes'] if n['name'] == 'Exchange')['metrics']
checks = [
    (ST.get('spark.shuffle.manager') == 'sort' and len(F['outputs']) == 4 and len(W['outputs']) == 4,
     'Spark\'s one shuffle (sort-based, its default) wrote map files for both shuffles here [Trays]'),
    (max(epoch(t['launch']) + t['ms'] / 1000 for t in mt1) <= min(epoch(t['launch']) for t in rt1) and all(t['status'] == 'SUCCESS' for t in mt1)
     and own_disks, 'each first-stage task wrote to its own executor\'s disk and finished; the second stage started only after all four [Stream]'),
    (len(mt1) == 4 and fig['shufflePartitions'] == 200, 'a file for each partition would be 4 x 200 = 800 files [Stream]'),
    (all(len(o['names']) == 3 and o['names'][0].endswith('.data') and o['names'][1].endswith('.index') and o['names'][2].endswith('.checksum.ADLER32')
         for o in F['outputs']) and len(fig['diskTree']) == 12, 'each task left three files, a data file, an index and a checksum: twelve in all [Stream]'),
    (all(len(o['segments']) == 200 for o in F['outputs']) and F['checks']['segmentIsHash'] and F['checks']['oneSegmentEachStore'],
     'the data file: 200 segments, one for each shuffle partition, in order; a hash of the store decides the segment, the same in every file [Inside]'),
    (8 <= F['storesPerSegment']['median'] <= 12, f'about ten stores a segment ({F["storesPerSegment"]}) [Inside]'),
    (ST.get('spark.shuffle.compress') == 'true' and sum(s['raw'] for o in F['outputs'] for s in o['segments']) > sum(o['dataBytes'] for o in F['outputs']),
     'turned into bytes and compressed (lz4: 288,000 bytes of rows in about 170 KB) [Inside]'),
    ([p for p, _ in F['storesEach'].get('S-1042', [])] == [49] * 4, 'this store (S-1042, on screen): segment forty-nine of all four files [Inside]'),
    (all(o['indexBytes'] == 201 * 8 and len(o['offsets']) == 201 and o['offsets'][0] == 0 and o['offsets'][-1] == o['dataBytes'] for o in F['outputs']),
     'the index: 201 numbers, where each segment starts and where the last ends [Inside]'),
    (all(o['checksums'] == 200 for o in F['outputs']) and ST.get('spark.shuffle.checksum.enabled') == 'true',
     'the checksum file: a checksum for each segment [Inside]'),
    (F['checks']['rowsMatch'] and F['checks']['sumsMatch'] and M1['shuffleWriteRecords'] == 8000,
     'opened ourselves: 8,000 partial totals, one for each store from each task; added up store by store, exactly Spark\'s totals [Inside]'),
    (OFF2['tasks'] == 200 and all((t['remoteBlocks'] or 0) + (t['localBlocks'] or 0) == 4 for t in off_tasks)
     and OFF2['shuffleRemoteBlocksFetched'] + OFF2['shuffleLocalBlocksFetched'] == 800,
     'each task of the second stage fetches its own segment from every file (AQE off: 200 tasks, four each) [Pull, Proof]'),
    (R1['tasks'] == 1 and R1['shuffleReadRecords'] == 8000 and R1['shuffleRemoteBlocksFetched'] + R1['shuffleLocalBlocksFetched'] == 4,
     'AQE on: the two hundred partitions made one; its one task fetched every segment of all four files [Pull]'),
    (R1['shuffleLocalBytesRead'] == local_files and R1['shuffleRemoteBytesRead'] == other_files and R1['shuffleRemoteBlocksFetched'] == 2,
     f'two files read on its own executor\'s disk ({local_files:,} B), two fetched from the other ({other_files:,} B) [Pull, Proof]'),
    (HL['remoteBytes'] == 0 and HL['localBytes'] == HL['readBytes'] > 0 and len(HL['executors']) == 2 and ST.get('spark.shuffle.readHostLocalDisk') == 'false',
     'here both executors share one machine: with Spark\'s default each read the other\'s files from the disk (0 bytes remote); turned off [Pull]'),
    (M1['inputRecords'] == 400_000 and M1['shuffleWriteRecords'] == 8000 and 160 * KiB <= M1['shuffleWriteBytes'] <= 180 * KiB,
     f'400,000 receipts become 8,000 partial totals: about 170 KB ({M1["shuffleWriteBytes"]:,} B) [Cost]'),
    (X['wholeRecords'] == 400_000 and 33.5 * MB <= X['wholeBytes'] <= 35.5 * MB and W['sameSegmentsAsTotals'],
     f'every receipt crosses: the same 200 segments, about 34 MB ({X["wholeBytes"] / MB:.1f} MiB) [Cost]'),
    (X['ratio'] > 200 and X['wholeBytes'] > X['year2025Bytes'] and 29.5 * MB <= X['year2025Bytes'] <= 31.5 * MB,
     f'more than two hundred times as much ({X["ratio"]}x), and more than the thirty megabytes the year takes ({X["year2025Bytes"] / MB:.1f} MiB) [Cost]'),
    (LO['filterAfterRepartition']['filterBelowExchange'] and 'amount' in str(LO['filterAfterRepartition']['pushedFilters'])
     and LO['udfFilterAfterRepartition']['filterBelowExchange']
     and LO['selectAfterRepartition']['readSchema'] == ['struct<store:string,amount:decimal(8,2)>']
     and not LO['filterOnTheTotal']['filterBelowExchange'],
     'Spark leaves out on its own the columns a query never uses and the rows its filters drop, before the exchange'
     ' (even after repartition, even a Python UDF filter); a filter on the totals stays after it, as it must [Cost]'),
    (all(first_skipped(r['again']) for r in DB) and [s for _, ss in second['totals.collect() again']['jobs'] for _, s, _ in ss][:1] == ['SKIPPED'],
     'collect again: the first stage skipped, its files already written (every trial) [Dies]'),
    (all(shuffled_again(a) for a in ('totals.count()', 'totals.show()', 'totals.write again')),
     'a count, a show or another write plans again and shuffles again [Dies]'),
    (CN.get('client') == 'pyspark.sql.connect.session' and len(CN.get('collects', [])) == 3
     and all(any(st == 'COMPLETE' and n == 4 for _, ss in c['jobs'] for _, st, n in ss) for c in CN['collects']),
     'so does every action through Spark Connect: the same totals collected three times, the first stage run every time [Dies]'),
    (all(0 < r['noticedSeconds'] < 0.25 and r['removeReason'].startswith('Command exited') and r['newExecutors'] for r in DB),
     f'its worker sees the process end, so the cluster manager tells the driver at once (removed {[r["noticedSeconds"] for r in DB]} s after the kill, with the worker\'s'
     f' "Command exited with code 137") and starts a new executor in its place (every trial) [Dies]'),
    (all(len(r['held'][r['killed']]) == 2 and r['lostFilesStillOnDisk'] and r['lostKindsStillOnDisk'] for r in DB),
     'the dead executor held two of the four outputs, and all their files are still on its disk, which no process serves now (every trial) [Dies]'),
    (all(len(r['remadeIndices']) == 2 and r['remadeIndices'] == r['lostIndices'] for r in DB),
     'the third collect ran only two of the first stage\'s four tasks, the two whose files were lost (every trial) [Dies, Proof]'),
    (all(r['remadeRecords'] == r['lostRecords'] and len(r['newFiles']) == 2 and r['newKinds'] for r in DB),
     'each read its piece of 2025 again and wrote its three files again (every trial) [Dies]'),
    (all(r['survivorsUnchanged'] and r['readAfter'] == 8000 for r in DB), 'the other two tasks\' files were read as they were (every trial) [Dies]'),
    (len(DS) == 2 and all(r['noticedSeconds'] is not None and r['removeReason'] == 'worker lost: Not receiving heartbeat for 60 seconds'
                          and r['silenceSeconds'] > 60 and r['statesFrozen'] == ('T', 'T') and r['statesNoticed'] == ('T', 'T')
                          and r['remadeIndices'] == r['lostIndices'] and len(r['lostIndices']) == 2 and r['remadeRecords'] == r['lostRecords']
                          and r['rowsCorrect'] for r in DS),
     f'a whole machine (its worker and executor frozen) is noticed later, by its missing heartbeats: here, after more than a minute without them'
     f' ("{DS[0]["removeReason"] if DS else None}"; {[r["silenceSeconds"] for r in DS]} s after the last heartbeat,'
     f' {[r["noticedSeconds"] for r in DS]} s after the freeze); then its files are remade the same way: only its tasks run again [Dies]'),
    (all(r['rowsCorrect'] for r in DB) and all(r['rowsCorrect'] for r in DD), 'the totals exactly the same (every trial) [Dies]'),
    (ST.get('spark.shuffle.service.enabled') == 'false', 'no shuffle service here [Dies]'),
    (EXM.get('shuffle records written') == '8,000' and (fig['uiText']['firstStageShuffleWrite'] or '').endswith('/ 8000'),
     f'the SQL tab, the totals\' exchange step: shuffle records written {EXM.get("shuffle records written")} (its stage page: {fig["uiText"]["firstStageShuffleWrite"]}) [Proof]'),
    (0.45 <= kib(EXM.get('remote bytes read')) / (kib(EXM.get('remote bytes read')) + kib(EXM.get('local bytes read'))) <= 0.55
     and 0.45 <= R1['shuffleRemoteBytesRead'] / R1['shuffleReadBytes'] <= 0.55,
     f'the same step: what the second stage read, half of it remote (remote bytes read {EXM.get("remote bytes read")},'
     f' local bytes read {EXM.get("local bytes read")}) [Proof]'),
    (all(r['removeReason'] == 'Command exited with code 137' for r in DB), 'Executors: the killed executor dead, its loss reason exit code 137 [Proof]'),
    (len(DD) >= 3 and all(during_ok(r) for r in DD) and fig['uiText']['failedStagesHeading'],
     'with AQE off, the second stage has 200 tasks; killed while it reads, it fails on a fetch; both stages run again as retry 1, the first with its two lost tasks,'
     ' the second with only its unfinished tasks; the totals right (every trial) [Proof]'),
]
fig['scriptChecks'] = [{'ok': bool(ok), 'claim': what} for ok, what in checks]
print('== Does the run say what the script says?')
for ok, what in checks: print(('  as the script says: ' if ok else '  WARNING, NOT AS THE SCRIPT SAYS: ') + what)
print(f'  {sum(bool(ok) for ok, _ in checks)} of {len(checks)} as the script says')
os.makedirs(os.path.join(ROOT, 'public', 'spark04'), exist_ok=True)
with open(os.path.join(ROOT, 'public', 'spark04', 'ui.json'), 'w') as f: json.dump(fig, f, indent=1)
print('saved public/spark04/ui.json')
