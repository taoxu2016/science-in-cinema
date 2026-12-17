import {boomCamera, cueTime, ease, type CamKey, type CamPose, type Word} from '../../story/kit';
import type {ModelState, NotebookCell, SparkUiLine, SparkUiQuery, SparkUiView, TextView} from '../../story/model';
import {AMBER, CYAN, MONEY, type View} from '../../story/spark/model';
import {COUNT_Q, UI_TABS, WRITE_Q, againEndCells, againEndSpark, notebookText, planChain, planLabels, scanCard, sparkModel, yearTexts} from './stage';
import {WIDE_VIEW} from './cells';
import type {Spark01Times} from './times';

// Scene 5, Proof: the Spark UI close up (the one view that leaves the table). It starts on the last picture of scene Again
// (stage.ts: againEndSpark) and ends with the write's query still open, for scene Fix.
//   "You can check all of this in the Spark UI."            the model dims; the UI opens on your side, beside the notebook
//   "Its SQL tab lists one entry for each action"           SQL / DataFrame: two rows, exactly as the run left them
//   "one for the count, one for the write"                  each row lights with its cell in the notebook
//   "The transformations have no entry at all."             the three cells light; no row lights with them
//   "Open each entry, and find the scan"                    the two rows open into their plans, side by side; the scans light
//   "where its plan reads the files"                        each scan's details open, as the UI shows a node's details
//   "Both read four hundred thousand rows"                  400,000 on the scans' edges and in their details
//   "from one folder of ten"                                PartitionFilters: (year = 2025)
//   "But the count's read schema is empty. No columns."     ReadSchema: struct<>
//   "The write's has four."                                 id, store, amount, note
//   "The count took about a tenth of a second ..."          the two durations, and the two cells' times
//   "Only the write reads the notes ... makes new files."   note:string; the write's last step, "number of written files: 4"
//   "One figure there can fool you. 'Size of files read'"   30.3 MiB in both, in amber
//   "It adds up the files Spark chose, not the bytes it read."   the partition filter (the files chosen, the same), then the read schemas (what is read, not the same)
//   "On Databricks, this tab is in the cluster's Spark UI." the word, under the notebook; the tab lights
//   "With Photon, the steps have other names,"              the word; the plans' steps light
//   "and a disk cache can make a second trip cheaper.       the words; the write's scan lights, the second trip to the files
//    It is still a second trip."
// Every word and figure in the UI is the run's own (public/spark01/ui.json, section 6 of the demo). Left out on purpose:
// the UI's other columns and metrics, and above all "number of partitions read" (it counts year folders).

export type ProofTimes = Record<'start' | 'ui' | 'tab' | 'count' | 'write' | 'transforms' | 'open' | 'scan' | 'reads' | 'both' | 'folder' | 'empty' | 'none'
  | 'four' | 'tenth' | 'most' | 'notes' | 'files' | 'fool' | 'size' | 'chose' | 'bytes' | 'dbx' | 'thisTab' | 'photon' | 'steps' | 'cache' | 'trip' | 'still' | 'end', number>;
export function proofTimes(words: Word[], start: number, end: number): ProofTimes {
  const c = (phrase: string, which = 0) => cueTime(words, phrase, start, which);
  return {
    start, ui: c('the Spark UI', 1), tab: c('Its SQL tab'), count: c('one for the count', 3), write: c('one for the write', 3), transforms: c('The transformations have'),
    open: c('Open each entry'), scan: c('find the scan', 2), reads: c('where its plan reads'), both: c('Both read'), folder: c('from one folder of ten'),
    empty: c("But the count's read schema"), none: c('No columns'), four: c("The write's has four"), tenth: c('The count took about'), most: c('The write took most'),
    notes: c('Only the write reads the notes', 5), files: c('only the write makes new files', 3), fool: c('One figure there'), size: c('Size of files read is'),
    chose: c('the files Spark chose'), bytes: c('not the bytes it read'), dbx: c('On Databricks', 1), thisTab: c('this tab is in'), photon: c('With Photon', 1),
    steps: c('the steps have other names'), cache: c('disk cache'), trip: c('a second trip cheaper', 1), still: c('It is still a second trip'), end,
  };
}

// ---- the UI, on your side of the screen
export const PANEL: [number, number] = [818, 62], PANEL_W = 1078, PANEL_H = 958;     // (Next opens the UI here too)
const WIDTHS = [450, 568];                         // the count's query, then the write's (the write's last step has a long name)
const MAX = [28, 37];                              // characters of DM Mono 24 px that fit a column's details
const ASIDE: [number, number] = [92, 960];          // the three words under the notebook

// ---- the camera holds on the whole model (it is behind the UI)
const view = (T: ProofTimes, t: number, v: View): CamKey => ({t, ...v, az: v.az - 0.22 * (t - T.start)});
export const proofCamera = (t: number, S: Spark01Times): CamPose => boomCamera([{t: S.proof.start, ...WIDE_VIEW}, view(S.proof, S.proof.end, WIDE_VIEW)], t);

/** A light that comes up at a and goes at b (each over `len` seconds). */
const span = (t: number, a: number, b: number, len = 0.4) => ease(a, a + len, t) * (1 - ease(b, b + len, t));

function query(t: number, T: ProofTimes, q: typeof COUNT_Q, k: 0 | 1): SparkUiQuery {
  const chain = planChain(q), count = k === 0, last = chain.nodes.length - 1;
  const show = ease(T.open + 0.3 + 0.15 * k, T.open + 1.05 + 0.15 * k, t);
  const rows = span(t, T.both - 0.1, T.folder + 1.3);
  const folder = Math.max(span(t, T.folder - 0.1, T.empty - 0.3), span(t, T.chose - 0.1, T.bytes - 0.25, 0.3));         // and "the files Spark chose"
  const read = span(t, T.bytes - 0.1, T.dbx - 0.3, 0.3);                                                                   // "not the bytes it read"
  const schema = Math.max(read, count ? span(t, T.empty - 0.1, T.four - 0.4) + 0.6 * span(t, T.none - 0.1, T.none + 0.6) : span(t, T.four - 0.1, T.tenth - 0.3));
  const notes = count ? 0 : span(t, T.notes - 0.2, T.fool - 0.2), size = span(t, T.size - 0.1, T.dbx - 0.2, 0.5);
  const card = scanCard(q, MAX[k]).map((l): SparkUiLine => {
    if (l.tag === 'rows') return {...l, lit: rows, tint: CYAN};
    if (l.tag === 'size') return {...l, lit: size, tint: AMBER};
    if (l.tag === 'filters') return {...l, lit: folder * 0.8, tint: CYAN, marks: [{text: '= 2025', tint: CYAN, on: folder}]};
    if (l.tag === 'schema') return {...l, lit: Math.min(1, schema) * 0.8, tint: CYAN, marks: count ? [{text: 'struct<>', tint: CYAN, on: Math.min(1, schema)}]
      : [...['id:bigint', 'store:string', 'amount:decimal(8,2)'].map((text) => ({text, tint: CYAN, on: schema})), {text: 'note:string', tint: CYAN, on: Math.max(schema, notes)}]};
    if (l.tag === 'schemaHead') return {...l, lit: schema * 0.8, tint: CYAN};
    return {...l, lit: 0.6 * folder, tint: CYAN};
  });
  const written = count ? 0 : ease(T.files - 0.05, T.files + 0.4, t), wroteLit = count ? 0 : span(t, T.files - 0.05, T.fool - 0.2);
  const exec = chain.nodes[last], cardShow = ease(T.reads + 0.1, T.reads + 0.75, t);     // the scan's details stay open, and the scan stays chosen
  const steps = 0.6 * span(t, T.steps - 0.1, T.steps + 1.3);                                // "the steps have other names"
  const trip = count ? 0 : 0.9 * Math.max(span(t, T.trip - 0.1, T.trip + 0.9), span(t, T.still + 0.3, T.end - 0.6));   // the write's scan: the second trip
  return {
    title: `Details for Query ${q.id}`, show,
    head: [
      {label: 'Duration', value: q.duration, lit: span(t, (count ? T.tenth : T.most) - 0.1, (count ? T.most : T.notes) - 0.3), tint: CYAN},
      {label: 'Succeeded Jobs', value: q.jobs.join(', ')},
    ],
    nodes: chain.nodes.map((n, i) => ({
      name: n.name,
      lit: Math.max(steps, i === 0 ? Math.max(span(t, T.scan - 0.1, T.both + 0.2) * 0.9, 0.35 * cardShow, trip) : i === last && !count ? wroteLit : 0),
      tint: i === last && !count && wroteLit > steps ? MONEY : CYAN,
      ...(i === last && !count ? {lines: [
        {text: `number of written files: ${exec.metrics['number of written files']}`, show: written, lit: wroteLit, tint: MONEY},
        {text: `number of output rows: ${exec.metrics['number of output rows']}`, show: 0},     // shown in scene Fix
      ]} : {}),
    })),
    edges: chain.edges, edgeLit: chain.edges.map((_, i) => (i < 2 ? rows : 0)),
    card: {show: cardShow, under: 0, lines: card},
  };
}

export function proofUi(t: number, S: Spark01Times): SparkUiView {
  const T = S.proof, open = ease(T.open - 0.05, T.open + 0.3, t);
  const lit = (a: number) => ease(a - 0.1, a + 0.35, t) * (1 - ease(T.transforms - 0.1, T.transforms + 0.4, t));
  return {
    tabs: UI_TABS, tab: 'SQL / DataFrame', tabOn: ease(T.tab + 0.05, T.tab + 0.5, t), tabLit: span(t, T.tab - 0.05, T.tab + 1.0) + span(t, T.thisTab - 0.1, T.thisTab + 1.4),
    width: PANEL_W, height: PANEL_H,
    list: {show: ease(T.tab + 0.2, T.tab + 0.95, t) * (1 - open), title: 'SQL / DataFrame', heading: 'SQL Executions',
      cols: ['ID', 'Description', 'Duration', 'Succeeded Jobs'], widths: [90, 610, 150, 180],
      rows: [WRITE_Q, COUNT_Q].map((q) => ({cells: [String(q.id), q.description, q.duration, q.jobs.join(', ')], link: [0, 1, 3], tint: CYAN,
        lit: lit(q === COUNT_Q ? T.count : T.write)}))},           // newest first, as the UI lists them
    queries: {show: ease(T.open + 0.3, T.open + 0.85, t), widths: WIDTHS, items: [query(t, T, COUNT_Q, 0), query(t, T, WRITE_Q, 1)]},
  };
}

/** The notebook through Proof: Again's five cells. Each action's cell lights with its row; the transformations' cells light with none. */
function proofCells(t: number, T: ProofTimes): NotebookCell[] {
  return againEndCells().map((c, k) => {
    const focus = k === 3 ? span(t, T.count - 0.1, T.transforms - 0.2) : k === 4 ? span(t, T.write - 0.1, T.transforms - 0.2) : span(t, T.transforms + 0.05, T.open - 0.2);
    const outLit = k === 3 ? span(t, T.tenth - 0.1, T.most - 0.3) : k === 4 ? span(t, T.most - 0.1, T.notes - 0.3) : 0;
    return {...c, focus, outLit, run: k < 3 ? 0.35 * span(t, T.transforms + 0.05, T.open - 0.2) : 0};
  });
}

export function proofSpark(t: number, S: Spark01Times) {
  const T = S.proof, base = againEndSpark();
  return {...base, dim: 0.86 * ease(T.start + 0.3, T.ui + 0.7, t)};
}
export function proofState(t: number, S: Spark01Times): ModelState {
  const T = S.proof, spark = proofSpark(t, S), away = 1 - 0.86 * ease(T.start + 0.3, T.ui + 0.7, t);
  const texts: TextView[] = [
    notebookText(proofCells(t, T), 1),
    ...yearTexts().map((x) => ({...x, opacity: x.opacity * away})),
    ...planLabels('count', away), ...planLabels('write', away),
    {key: 'sparkui', at: [0, 0, 0], screen: PANEL, style: 'sparkui', text: '', ui: proofUi(t, S), opacity: ease(T.ui - 0.25, T.ui + 0.55, t)},
    // "On Databricks ... With Photon ... a disk cache": three words under the notebook, on your side, in turn
    ...([['Databricks', T.dbx], ['Photon', T.photon], ['disk cache', T.cache]] as [string, number][]).map(([text, at], i): TextView => ({key: `aside${i}`, at: [0, 0, 0],
      screen: [ASIDE[0] + [0, 250, 440][i], ASIDE[1]], style: 'tag', align: 'left', text, tint: '#d7e3ea', opacity: ease(at - 0.1, at + 0.4, t)})),
  ];
  return sparkModel(spark, texts);
}
