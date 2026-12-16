"""Shared pieces for the Spark series' demos: one local Spark, Episode 0's receipts archive as synthetic data,
and the numbers the Spark UI shows, read from its REST API.

Run any demo from the top of the repository:   python3 -I demos/spark/ep01_checks.py
Needs: Java 17+ and `pip install pyspark` (checked 16 December 2026: PySpark 4.3.0 on OpenJDK 21).
The data is invented (it claims no fact) and goes to out/demo-data/ (not in git); it is made once and reused.

A warning learned on the first run: in local mode the Spark UI's input bytes for Parquet are wrong (it reported
636 KB for a 310 MB table). Use task counts, stage counts, records and plans from here; take byte figures shown in a
film from a run where they have been checked against the files' real sizes."""
import json, os, time, urllib.request
from pyspark.sql import SparkSession, functions as F

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DATA = os.path.join(ROOT, 'out', 'demo-data')
UI = 'http://localhost:4040/api/v1/applications'


def spark(cores=4, **conf):
    b = SparkSession.builder.master(f'local[{cores}]').appName('spark-series-demo')
    for k, v in conf.items(): b = b.config(k, v)
    s = b.getOrCreate(); s.sparkContext.setLogLevel('ERROR'); return s


def receipts(s, rows=4_000_000):
    """Episode 0's archive in small: receipts with a store number (2,000 stores), an amount, a long free-text note,
    and a year (2016 to 2025). Parquet split by year, one folder a year (Episode 0's "one drawer for each year"),
    from 8 files, plus a 300,000-row CSV copy.
    Changed 16 December 2026 (Episode 1's decision 1): it was one folder, so a filter on the year read all ten years.
    The folder has a new name, so an old unsplit copy is never reused by mistake."""
    pq, csv = os.path.join(DATA, 'receipts_by_year'), os.path.join(DATA, 'receipts_csv')
    if not os.path.exists(pq):
        df = (s.range(rows)
              .withColumn('store', F.concat(F.lit('S-'), (F.col('id') % 2000).cast('string')))
              .withColumn('amount', (F.rand(1) * 100).cast('decimal(8,2)'))
              .withColumn('note', F.concat(F.lit('order '), F.col('id').cast('string'), F.lit(' ref:'), F.sha2(F.col('id').cast('string'), 256)))
              .withColumn('year', (F.col('id') % 10 + 2016).cast('int')))
        df.repartition(8).write.partitionBy('year').parquet(pq)
    if not os.path.exists(csv):
        s.read.parquet(pq).limit(300_000).repartition(4).write.option('header', True).csv(csv)
    return pq, csv


def _get(path=''):
    app = json.load(urllib.request.urlopen(UI))[0]['id']
    return json.load(urllib.request.urlopen(f'{UI}/{app}/{path}'))


def mark():
    """The stages so far; pass it to report() after an action to see only what that action ran."""
    return {x['stageId'] for x in _get('stages')}


def report(label, before):
    time.sleep(1.5)   # let the UI catch up
    new = [x for x in _get('stages') if x['stageId'] not in before]
    print(f'{label}: {len(new)} stages, tasks {[x["numTasks"] for x in new]}, records read {sum(x["inputRecords"] for x in new):,}')


def snapshot():
    """Every job, stage and SQL query so far; pass it to since() after an action to see only what that action did."""
    return ({j['jobId'] for j in _get('jobs')}, {x['stageId'] for x in _get('stages')},
            {q['id'] for q in _get('sql?length=10000')})


def since(snap):
    """What the UI shows for everything after snap: the Jobs tab's new jobs, their stages (run and skipped), and the
    SQL / DataFrame tab's new entries, each with the figures of its file scan."""
    time.sleep(1.5)   # let the UI catch up
    j0, s0, q0 = snap
    jobs = [j for j in _get('jobs') if j['jobId'] not in j0]
    ids = {i for j in jobs for i in j['stageIds']}
    stages = [x for x in _get('stages') if x['stageId'] in ids]
    queries = []
    for q in _get('sql?length=10000'):
        if q['id'] in q0: continue
        scan = next((n for n in q.get('nodes', []) if n['nodeName'].startswith('Scan')), None)
        queries.append({'id': q['id'], 'description': q['description'], 'durationMs': q['duration'],
                        'jobs': len(q.get('successJobIds', []) + q.get('runningJobIds', []) + q.get('failedJobIds', [])),
                        'scan': {m['name']: m['value'] for m in scan['metrics']} if scan else None})
    run = [x for x in stages if x['status'] == 'COMPLETE']
    return {'jobs': len(jobs), 'stagesRun': len(run), 'stagesSkipped': sum(x['status'] == 'SKIPPED' for x in stages),
            'tasks': [x['numTasks'] for x in sorted(run, key=lambda x: x['stageId'])],
            'recordsRead': sum(x['inputRecords'] for x in run), 'sql': queries}


def scan_columns(df):
    """The columns the physical plan actually reads from the files (its ReadSchema)."""
    plan = df._jdf.queryExecution().executedPlan().toString()
    return [l.split('ReadSchema: ')[1].strip() for l in plan.split('\n') if 'ReadSchema: ' in l]
