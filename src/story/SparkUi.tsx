import React from 'react';
import type {SparkUiLine, SparkUiQuery, SparkUiView} from './model';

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
                <div style={{height: NODE - 4, font: `600 23px/${NODE - 4}px ${SANS}`, letterSpacing: -0.1, color: mix('#e2f4fb', '#ffffff', lit), whiteSpace: 'nowrap'}}>{n.name}</div>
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
              <div key={k} style={{display: 'flex', alignItems: 'center', height: 58, borderBottom: `1px solid ${C.rule}`, opacity: r.show ?? 1, background: rgba(tint, 0.12 * lit),
                boxShadow: lit > 0.01 ? `inset 4px 0 0 ${rgba(tint, lit)}` : 'none'}}>
                {r.cells.map((c, i) => {
                  const color = mix(r.link?.includes(i) ? C.link : C.text, '#f4fcff', lit * 0.7), marks = r.marks?.filter((m) => m.col === i);
                  return <div key={i} style={{width: colW(L, i), paddingLeft: i === 0 ? 8 : 0, boxSizing: 'border-box', font: `500 25px ${SANS}`, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap',
                    color, ...colClip(L, i)}}>{marks?.length ? marked(c, marks, color) : c}</div>;
                })}
              </div>
            );
          })}
        </div>
      ) : null}
      {Q && Q.show > 0.004 ? (
        <div style={{position: 'absolute', left: 20, right: 20, top: NAV + 26, display: 'flex', gap: 20, opacity: Q.show}}>
          {Q.items.map((q, i) => <Query key={i} q={q} width={Q.widths[i]} />)}
        </div>
      ) : null}
    </div>
  );
};
