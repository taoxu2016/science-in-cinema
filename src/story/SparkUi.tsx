import React from 'react';
import type {SparkUiJob, SparkUiLine, SparkUiQuery, SparkUiView} from './model';

// The Spark UI, close up (the Spark tutorials' "one view that leaves the table"). It is drawn in the channel's dark, not
// shot from a screen: every word and figure is the UI's own, copied from a saved run (public/<id>/ui.json); a close-up may
// leave columns and lines out, and never rewords one. The layout follows the UI's: the tab bar, a page title, a table; or,
// opened, a query's head and its plan as the UI draws it, the scan at the top and each edge labelled with its rows.
const SANS = '"DM Sans", sans-serif', MONO = '"DM Mono", "DejaVu Sans Mono", monospace';
const C = {panel: 'rgb(8,14,19)', rule: 'rgba(157,180,194,0.2)', edge: '#9db4c2', text: '#d6e6ee', head: '#eef8fc', dim: '#93a9b5', link: '#8fd8f5', node: '#7fe3ff'};
const NAV = 62, NODE = 52, EDGE = 52, LINE = 34;

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const cl = (x: number) => Math.max(0, Math.min(1, x));
const rgba = (hex: string, a: number) => `rgba(${rgb(hex).join(',')},${cl(a).toFixed(3)})`;
const mix = (a: string, b: string, t: number) => { const x = rgb(a), y = rgb(b); return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * cl(t))).join(',')})`; };
const mixA = (a: string, b: string, t: number, alpha: number) => { const x = rgb(a), y = rgb(b); return `rgba(${x.map((v, i) => Math.round(v + (y[i] - v) * cl(t))).join(',')},${cl(alpha).toFixed(3)})`; };

/** A line's words, with some parts lit (every place each mark's text occurs). */
function marked(text: string, marks: SparkUiLine['marks'], base: string): React.ReactNode[] {
  const lit = (marks ?? []).filter((m) => m.on > 0.004 && m.text);
  if (!lit.length) return [text];
  const out: React.ReactNode[] = [];
  let i = 0;
  while (i < text.length) {
    const hit = lit.map((m) => ({m, at: text.indexOf(m.text, i)})).filter((h) => h.at >= 0).sort((a, b) => a.at - b.at)[0];
    if (!hit) { out.push(text.slice(i)); break; }
    out.push(text.slice(i, hit.at), <span key={hit.at} style={{color: mix(base, hit.m.tint, hit.m.on), textShadow: `0 0 ${12 * hit.m.on}px ${rgba(hit.m.tint, 0.6 * hit.m.on)}`}}>{hit.m.text}</span>);
    i = hit.at + hit.m.text.length;
  }
  return out;
}

/** One line of text in the UI, lit in a colour when talked about: brighter, with a bar at its left edge. */
const Line: React.FC<{l: SparkUiLine; base?: string; size?: number}> = ({l, base = C.text, size = 26}) => {
  const lit = l.lit ?? 0, tint = l.tint ?? C.node;
  return (
    <div style={{height: LINE, display: 'flex', alignItems: 'center', opacity: l.show ?? 1, font: `${l.mono ? 400 : 500} ${l.mono ? size - 2 : size}px ${l.mono ? MONO : SANS}`, whiteSpace: 'pre',
      color: mix(base, '#f4fcff', lit * 0.7), background: lit > 0.004 ? rgba(tint, 0.13 * lit) : 'transparent', boxShadow: lit > 0.004 ? `inset 4px 0 0 ${rgba(tint, lit)}` : 'none',
      padding: '0 10px', margin: '0 -10px', borderRadius: 4, textShadow: lit > 0.004 ? `0 0 ${10 * lit}px ${rgba(tint, 0.5 * lit)}` : undefined}}>
      {marked(l.text, l.marks, mix(base, '#f4fcff', lit * 0.7))}
    </div>
  );
};

/** The height of a node box: its name, and the lines shown inside it (the box grows as they come). */
const shownLines = (n: SparkUiQuery['nodes'][number]) => (n.lines ?? []).reduce((a, l) => a + cl(l.show ?? 1), 0);
const nodeH = (n: SparkUiQuery['nodes'][number]) => NODE + shownLines(n) * LINE + Math.min(1, shownLines(n)) * 8;

const Query: React.FC<{q: SparkUiQuery; width: number}> = ({q, width}) => {
  const tops: number[] = [];
  let y = 0;
  q.nodes.forEach((n, i) => { tops.push(y); y += nodeH(n) + (i < q.nodes.length - 1 ? EDGE : 0); });
  const graphH = y, mid = width / 2;
  return (
    <div style={{width, opacity: q.show, transform: `translateY(${(1 - q.show) * 14}px)`}}>
      <div style={{font: `600 30px ${SANS}`, color: C.head, marginBottom: 10}}>{q.title}</div>
      {q.head.map((h, i) => (
        <Line key={i} l={{text: `${h.label}   ${h.value}`, lit: h.lit, tint: h.tint, marks: [{text: h.value, tint: h.tint ?? C.node, on: Math.max(0.35, h.lit ?? 0)}]}} base={C.dim} />
      ))}
      <div style={{position: 'relative', height: graphH, marginTop: 24}}>
        {q.nodes.map((n, i) => {
          const lit = n.lit ?? 0, tint = n.tint ?? C.node;
          return (
            <React.Fragment key={i}>
              {i < q.nodes.length - 1 ? (       // the edge below it, with its rows
                <>
                  <div style={{position: 'absolute', left: mid - 1, top: tops[i] + nodeH(n), width: 2, height: EDGE - 8, background: C.edge, opacity: 0.75}} />
                  <div style={{position: 'absolute', left: mid - 7, top: tops[i] + nodeH(n) + EDGE - 12, width: 0, height: 0, borderLeft: '7px solid transparent', borderRight: '7px solid transparent', borderTop: `10px solid ${C.edge}`, opacity: 0.75}} />
                  {q.edges[i] ? (
                    <div style={{position: 'absolute', left: mid + 14, top: tops[i] + nodeH(n) + EDGE / 2 - 17, font: `600 24px ${SANS}`, fontVariantNumeric: 'tabular-nums',
                      color: mix(C.dim, '#f4fcff', q.edgeLit?.[i] ?? 0), textShadow: (q.edgeLit?.[i] ?? 0) > 0.01 ? `0 0 ${12 * q.edgeLit![i]}px ${rgba(C.node, 0.6 * q.edgeLit![i])}` : undefined}}>{q.edges[i]}</div>
                  ) : null}
                </>
              ) : null}
              <div style={{position: 'absolute', top: tops[i], left: mid, transform: 'translateX(-50%)', minWidth: 120, padding: '0 16px', height: nodeH(n), boxSizing: 'border-box', borderRadius: 10,
                border: `2px solid ${mixA(C.node, tint, lit, 0.55 + 0.45 * lit)}`, background: rgba(tint, 0.08 + 0.14 * lit),
                boxShadow: lit > 0.01 ? `0 0 ${22 * lit}px ${rgba(tint, 0.45 * lit)}` : 'none', textAlign: 'center'}}>
                <div style={{height: NODE - 4, font: `600 ${q.compact ? 20 : 23}px/${NODE - 4}px ${SANS}`, letterSpacing: -0.1, color: mix('#e2f4fb', '#ffffff', lit), whiteSpace: 'nowrap'}}>{n.name}</div>
                {shownLines(n) > 0.01 ? <div style={{textAlign: 'left', paddingBottom: 6, overflow: 'hidden'}}>{n.lines!.filter((l) => (l.show ?? 1) > 0.01).map((l, k) => <Line key={k} l={l} />)}</div> : null}
              </div>
            </React.Fragment>
          );
        })}
        {q.card && q.card.show > 0.004 ? (        // one node's details, opened from it (a pointer up to the node) over the graph below
          <div style={{position: 'absolute', left: 0, right: 0, top: tops[q.card.under] + nodeH(q.nodes[q.card.under]) + 14, padding: '10px 16px', borderRadius: 8,
            background: 'rgb(12,21,28)', border: `2px solid ${rgba(C.node, 0.5)}`, boxShadow: '0 12px 32px rgba(0,0,0,0.55)', opacity: q.card.show,
            transform: `translateY(${(1 - q.card.show) * -10}px)`}}>
            <div style={{position: 'absolute', left: mid - 13, top: -13, width: 0, height: 0, borderLeft: '13px solid transparent', borderRight: '13px solid transparent', borderBottom: `13px solid ${rgba(C.node, 0.5)}`}} />
            <div style={{position: 'absolute', left: mid - 10, top: -9, width: 0, height: 0, borderLeft: '10px solid transparent', borderRight: '10px solid transparent', borderBottom: '10px solid rgb(12,21,28)'}} />
            {q.card.lines.map((l, k) => <Line key={k} l={l} />)}
          </div>
        ) : null}
      </div>
    </div>
  );
};

/** A column's width in the list, and how it is clipped while it comes or goes (nothing changes for a list without colShow). */
type List = NonNullable<SparkUiView['list']>;
const colW = (L: List, i: number) => (L.colShow ? L.widths[i] * cl(L.colShow[i]) : L.widths[i]);
// its words fade faster than its width changes, so a column half come (or half gone) is mostly empty, not a clipped word
const colClip = (L: List, i: number): React.CSSProperties => (L.colShow && L.colShow[i] < 0.999 ? {overflow: 'hidden', whiteSpace: 'nowrap', opacity: cl(L.colShow[i]) ** 2.5} : {});

/** A job's page: its summary, then its stages as the DAG visualization draws them (stage boxes side by side, clusters inside,
 *  a dot for each RDD, the edge between stages). Laid out here in fixed sizes, so the drawing claims no more than the UI's. */
const STAGE_W = 400, STAGE_GAP = 170, CLUSTER_GAP = 22, DOT = 30, CLUSTER_HEAD = 40;
const JobPage: React.FC<{j: SparkUiJob; width: number}> = ({j, width}) => {
  const grey = '#6f8794', left = (width - 2 * STAGE_W - STAGE_GAP) / 2;
  // where each stage's dots are: a column in the middle of its box, through its clusters from the top
  const dots: [number, number][][] = j.stages.map((st, i) => {
    const x = left + i * (STAGE_W + STAGE_GAP) + STAGE_W / 2, out: [number, number][] = [];
    let y = 58;
    st.clusters.forEach((c) => { for (let r = 0; r < c.rdds; r++) out.push([x, y + CLUSTER_HEAD + 8 + r * DOT + DOT / 2]); y += CLUSTER_HEAD + 16 + c.rdds * DOT + CLUSTER_GAP; });
    return out;
  });
  const heights = j.stages.map((st) => 58 + st.clusters.reduce((a, c) => a + CLUSTER_HEAD + 16 + c.rdds * DOT + CLUSTER_GAP, 0) - CLUSTER_GAP + 18);
  const graphH = Math.max(...heights), join = j.joinLit ?? 0, joinTint = j.joinTint ?? C.node;
  const a = dots[0][dots[0].length - 1], b = dots[1]?.[0];
  return (
    <div style={{position: 'absolute', left: 24, right: 24, top: NAV + 20, opacity: j.show, transform: `translateY(${(1 - j.show) * 14}px)`}}>
      <div style={{font: `600 34px ${SANS}`, color: C.head}}>{j.title}</div>
      <div style={{marginTop: 14}}>{j.lines.map((l, i) => <Line key={i} l={l} base={C.dim} />)}</div>
      <div style={{font: `600 27px ${SANS}`, color: C.head, margin: '22px 0 16px'}}>{j.label}</div>
      <div style={{position: 'relative', width, height: graphH}}>
        {j.stages.map((st, i) => {
          const lit = st.lit ?? 0, tint = st.tint ?? C.node, edge = st.skipped ? grey : C.edge;
          let y = 58;
          return (
            <div key={i} style={{position: 'absolute', left: left + i * (STAGE_W + STAGE_GAP), top: 0, width: STAGE_W, height: heights[i], boxSizing: 'border-box', borderRadius: 12,
              border: `2px ${st.skipped ? 'dashed' : 'solid'} ${lit > 0.01 ? mixA(edge, tint, lit, 0.6 + 0.4 * lit) : rgba(edge, 0.6)}`, background: lit > 0.01 ? rgba(tint, 0.09 * lit) : 'transparent',
              boxShadow: lit > 0.01 ? `0 0 ${24 * lit}px ${rgba(tint, 0.45 * lit)}` : 'none'}}>
              <div style={{position: 'absolute', left: 0, right: 0, top: 12, textAlign: 'center', font: `600 25px ${SANS}`, color: st.skipped ? mix(grey, '#ffffff', st.titleLit ?? 0) : C.head,
                textShadow: (st.titleLit ?? 0) > 0.01 ? `0 0 ${12 * st.titleLit!}px ${rgba(tint, 0.7 * st.titleLit!)}` : undefined}}>{st.title}</div>
              {st.clusters.map((c, k) => {
                const top = y, h = CLUSTER_HEAD + 16 + c.rdds * DOT, cl = c.lit ?? 0, ct = c.tint ?? C.node;
                y += h + CLUSTER_GAP;
                return (
                  <div key={k} style={{position: 'absolute', left: 30, right: 30, top: top - 2, height: h, boxSizing: 'border-box', borderRadius: 8,
                    border: `1.5px solid ${cl > 0.01 ? mixA(st.skipped ? grey : C.edge, ct, cl, 0.5 + 0.5 * cl) : rgba(st.skipped ? grey : C.edge, 0.38)}`,
                    background: cl > 0.01 ? rgba(ct, 0.12 * cl) : rgba(st.skipped ? grey : C.edge, 0.06), boxShadow: cl > 0.01 ? `0 0 ${18 * cl}px ${rgba(ct, 0.4 * cl)}` : 'none'}}>
                    <div style={{textAlign: 'center', font: `500 22px/${CLUSTER_HEAD}px ${SANS}`, color: st.skipped ? mix(grey, '#ffffff', cl * 0.6) : mix('#c7dbe4', '#ffffff', cl)}}>{c.name}</div>
                  </div>
                );
              })}
            </div>
          );
        })}
        <svg width={width} height={graphH} style={{position: 'absolute', left: 0, top: 0, overflow: 'visible'}}>
          <defs><marker id="dagArrow" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill={C.edge} /></marker></defs>
          {dots.map((ds, i) => ds.slice(1).map((d, r) => (
            <line key={`${i}-${r}`} x1={ds[r][0]} y1={ds[r][1] + 8} x2={d[0]} y2={d[1] - 8} stroke={j.stages[i].skipped ? grey : C.edge} strokeWidth={2} />
          )))}
          {a && b ? <line x1={a[0] + 10} y1={a[1]} x2={b[0] - 12} y2={b[1]} stroke={join > 0.01 ? mix(C.edge, joinTint, join) : C.edge} strokeWidth={2 + 2 * join} markerEnd="url(#dagArrow)"
            style={join > 0.01 ? {filter: `drop-shadow(0 0 ${6 * join}px ${rgba(joinTint, 0.8 * join)})`} : undefined} /> : null}
          {dots.map((ds, i) => ds.map((d, r) => (
            <circle key={`d${i}-${r}`} cx={d[0]} cy={d[1]} r={7} fill={j.stages[i].skipped ? grey : C.node} opacity={j.stages[i].skipped ? 0.8 : 0.95} />
          )))}
        </svg>
      </div>
    </div>
  );
};

export const SparkUi: React.FC<{ui: SparkUiView}> = ({ui}) => {
  const L = ui.list, Q = ui.queries;
  return (
    <div style={{position: 'relative', width: ui.width, height: ui.height, background: C.panel, border: `1px solid ${rgba(C.edge, 0.32)}`, borderRadius: 10, overflow: 'hidden', textShadow: 'none'}}>
      <div style={{height: NAV, display: 'flex', alignItems: 'stretch', padding: '0 14px', background: 'rgba(157,180,194,0.06)', borderBottom: `1px solid ${C.rule}`}}>
        {ui.tabs.map((t) => {
          const on = t === ui.tab ? ui.tabOn ?? 1 : 0, lit = t === ui.tab ? ui.tabLit ?? 0 : 0;
          return <div key={t} style={{display: 'flex', alignItems: 'center', padding: '0 16px', font: `500 24px ${SANS}`, color: mix(mix(C.dim, C.head, on), '#ffffff', lit),
            background: rgba(C.node, 0.09 * on + 0.13 * lit), textShadow: lit > 0.01 ? `0 0 ${12 * lit}px ${rgba(C.node, 0.6 * lit)}` : undefined,
            boxShadow: on > 0.01 ? `inset 0 ${-3 - 2 * lit}px 0 ${rgba(C.node, on)}` : 'none'}}>{t}</div>;
        })}
      </div>
      {L && L.show > 0.004 ? (
        <div style={{position: 'absolute', left: 24, right: 24, top: NAV + 20, opacity: L.show, transform: `translateY(${(1 - L.show) * 14}px)`}}>
          <div style={{font: `600 34px ${SANS}`, color: C.head}}>{L.title}</div>
          {L.lines ? <div style={{marginTop: 14}}>{L.lines.map((l, i) => <Line key={i} l={l} base={C.dim} />)}</div> : null}
          <div style={{font: `600 27px ${SANS}`, color: C.head, margin: '26px 0 14px'}}>{L.heading}</div>
          <div style={{display: 'flex', borderBottom: `2px solid ${C.rule}`, paddingBottom: 8}}>
            {L.cols.map((c, i) => {
              const lit = L.headLit?.[i] ?? 0;
              return <div key={i} style={{width: colW(L, i), paddingLeft: i === 0 ? 8 : 0, boxSizing: 'border-box', font: `600 24px ${SANS}`, color: lit > 0.004 ? mix('#b9cbd5', '#ffffff', lit) : '#b9cbd5',
                ...(lit > 0.004 ? {textShadow: `0 0 ${12 * lit}px ${rgba(C.node, 0.6 * lit)}`} : {}), ...colClip(L, i)}}>{c}</div>;
            })}
          </div>
          {L.rows.map((r, k) => {
            const lit = r.lit ?? 0, tint = r.tint ?? C.node;
            return (
              <div key={k} style={{display: 'flex', alignItems: 'center', ...(L.wrap ? {minHeight: 58, padding: '9px 0', boxSizing: 'border-box'} : {height: 58}), borderBottom: `1px solid ${C.rule}`,
                opacity: r.show ?? 1, background: rgba(tint, 0.12 * lit), boxShadow: lit > 0.01 ? `inset 4px 0 0 ${rgba(tint, lit)}` : 'none'}}>
                {r.cells.map((c, i) => {
                  const color = mix(r.link?.includes(i) ? C.link : C.text, '#f4fcff', lit * 0.7), marks = r.marks?.filter((m) => m.col === i);
                  return <div key={i} style={{width: colW(L, i), paddingLeft: i === 0 ? 8 : 0, paddingRight: L.wrap ? 16 : 0, boxSizing: 'border-box', font: `500 25px${L.wrap ? '/34px' : ''} ${SANS}`,
                    fontVariantNumeric: 'tabular-nums', whiteSpace: L.wrap ? 'normal' : 'nowrap', overflowWrap: L.wrap ? 'anywhere' : undefined,
                    color, ...colClip(L, i)}}>{marks?.length ? marked(c, marks, color) : c}</div>;
                })}
              </div>
            );
          })}
        </div>
      ) : null}
      {ui.job && ui.job.show > 0.004 ? <JobPage j={ui.job} width={ui.width - 48} /> : null}
      {Q && Q.show > 0.004 ? (
        <div style={{position: 'absolute', left: 20, right: 20, top: NAV + 26, display: 'flex', gap: 20, opacity: Q.show}}>
          {Q.items.map((q, i) => <Query key={i} q={q} width={Q.widths[i]} />)}
        </div>
      ) : null}
    </div>
  );
};
