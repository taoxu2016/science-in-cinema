"""Episode 2's scene Proof shows the count's second job as the Spark UI draws it (its page's DAG Visualization): one box a
stage, the clusters of operations in each, named as the UI names them, a dot for each RDD. The REST API that ep02_checks.py
reads does not give that picture, but the run's event log does (ep02_checks.py writes it to out/spark-events): each stage's
RDDs, with the operation (scope) that made each. This reads it and saves the job's stages, in order, into public/spark02/ui.json
(session.dag), changing nothing else in that file. Run it after ep02_checks.py, from the top of the repository:

    pip install --break-system-packages zstandard
    python3 demos/spark/ep02_dag.py
"""
import glob, json, pathlib
import zstandard

ROOT = pathlib.Path(__file__).resolve().parents[2]
UI = ROOT / 'public' / 'spark02' / 'ui.json'
ui = json.loads(UI.read_text())
s = ui['session']
count = next(q for q in s['sql'] if q['description'].startswith('count'))
job_id = max(count['jobs'])                                    # the count's second job (AQE: its first is the map stage alone)
status = {st['id']: st['status'] for st in s['stages']}

events = []
for f in sorted(glob.glob(str(ROOT / 'out' / 'spark-events' / '*' / 'events_*'))):
    raw = open(f, 'rb').read()
    text = zstandard.ZstdDecompressor().stream_reader(raw).read().decode() if f.endswith('.zstd') else raw.decode()
    events += [json.loads(line) for line in text.splitlines() if line.strip()]
start = next(e for e in events if e['Event'] == 'SparkListenerJobStart' and e['Job ID'] == job_id)
stages = []
for info in sorted(start['Stage Infos'], key=lambda x: x['Stage ID']):
    clusters = []                                              # the RDDs in order, grouped by the operation that made them
    for r in sorted(info['RDD Info'], key=lambda r: r['RDD ID']):
        name = json.loads(r['Scope'])['name'] if r.get('Scope') else r['Name']
        if clusters and clusters[-1]['name'] == name: clusters[-1]['rdds'] += 1
        else: clusters.append({'name': name, 'rdds': 1})
    stages.append({'id': info['Stage ID'], 'skipped': status.get(info['Stage ID']) == 'SKIPPED', 'clusters': clusters})
s['dag'] = {'job': job_id, 'stages': stages}
UI.write_text(json.dumps(ui, indent=1) + '\n')
for st in stages: print(f"stage {st['id']}{' (skipped)' if st['skipped'] else ''}: " + ', '.join(f"{c['name'].strip()} ({c['rdds']})" for c in st['clusters']))
