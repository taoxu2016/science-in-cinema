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
    and a year (2016 to 2025). Written as Parquet in 8 files, plus a 300,000-row CSV copy."""
    pq, csv = os.path.join(DATA, 'receipts'), os.path.join(DATA, 'receipts_csv')
    if not os.path.exists(pq):
        df = (s.range(rows)
              .withColumn('store', F.concat(F.lit('S-'), (F.col('id') % 2000).cast('string')))
              .withColumn('amount', (F.rand(1) * 100).cast('decimal(8,2)'))
              .withColumn('note', F.concat(F.lit('order '), F.col('id').cast('string'), F.lit(' ref:'), F.sha2(F.col('id').cast('string'), 256)))
              .withColumn('year', (F.col('id') % 10 + 2016).cast('int')))
        df.repartition(8).write.parquet(pq)
        df.limit(300_000).repartition(4).write.option('header', True).csv(csv)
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


def scan_columns(df):
    """The columns the physical plan actually reads from the files (its ReadSchema)."""
    plan = df._jdf.queryExecution().executedPlan().toString()
    return [l.split('ReadSchema: ')[1].strip() for l in plan.split('\n') if 'ReadSchema: ' in l]
