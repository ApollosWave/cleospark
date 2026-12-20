import { safeColor } from './escape.js';
import { fmtCoord } from './num.js';
import { SERIES_COLORS } from './palette.js';
import type { SankeyData, SankeyLinkInput, SankeyNodeInput } from './types.js';

export class SankeyCycleError extends Error {
  constructor(message = 'Cycle detected in Sankey graph') {
    super(message);
    this.name = 'SankeyCycleError';
  }
}

export interface SankeyLayoutOptions {
  nodeWidth?: number;
  nodePadding?: number;
  iterations?: number;
}

export interface SankeyNode {
  id: string;
  label: string;
  color: string;
  column: number;
  value: number;
  sumIn: number;
  sumOut: number;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  height: number;
  sourceLinks: SankeyLink[];
  targetLinks: SankeyLink[];
}

export interface SankeyLink {
  index: number;
  source: string;
  target: string;
  sourceNode: SankeyNode;
  targetNode: SankeyNode;
  value: number;
  color: string;
  width: number;
  y0: number;
  y1: number;
  path: string;
  pctOfSource: number;
  pctOfTotal: number;
}

export interface SankeyLayout {
  nodes: SankeyNode[];
  links: SankeyLink[];
  width: number;
  height: number;
  columns: number;
  totalValue: number;
  scale: number;
}

const pos = (v: number | undefined, fallback: number): number =>
  v !== undefined && Number.isFinite(v) && v > 0 ? v : fallback;

function buildGraph(
  nodeInputs: ReadonlyArray<SankeyNodeInput>,
  linkInputs: ReadonlyArray<SankeyLinkInput>
): { nodes: SankeyNode[]; links: SankeyLink[]; cols: SankeyNode[][] } {
  const nodes: SankeyNode[] = [];
  const byId = new Map<string, number>();
  const adj: number[][] = [];
  const inDeg: number[] = [];
  const pinned: boolean[] = [];

  for (const n of nodeInputs) {
    if (byId.has(n.id)) throw new RangeError(`Duplicate Sankey node id: ${n.id}`);
    const idx = nodes.length;
    const isPinned = n.column !== undefined && Number.isFinite(n.column);
    nodes.push({
      id: n.id,
      label: n.label ?? n.id,
      color: safeColor(n.color, SERIES_COLORS[idx % SERIES_COLORS.length]),
      column: isPinned ? Math.max(0, Math.floor(n.column!)) : 0,
      value: 0,
      sumIn: 0,
      sumOut: 0,
      x0: 0,
      x1: 0,
      y0: 0,
      y1: 0,
      height: 0,
      sourceLinks: [],
      targetLinks: []
    });
    byId.set(n.id, idx);
    adj.push([]);
    inDeg.push(0);
    pinned.push(isPinned);
  }

  const links: SankeyLink[] = [];
  for (const l of linkInputs) {
    if (!Number.isFinite(l.value) || l.value < 0) {
      throw new RangeError(`Invalid Sankey link value: ${l.value}`);
    }
    const si = byId.get(l.source);
    const ti = byId.get(l.target);
    if (si === undefined || ti === undefined) {
      throw new RangeError(`Unknown Sankey node: ${l.source} -> ${l.target}`);
    }
    if (si === ti) throw new SankeyCycleError(`Self-loop on "${l.source}"`);
    adj[si].push(ti);
    inDeg[ti]++;
    if (l.value === 0) continue;

    const src = nodes[si];
    const dst = nodes[ti];
    const link: SankeyLink = {
      index: links.length,
      source: l.source,
      target: l.target,
      sourceNode: src,
      targetNode: dst,
      value: l.value,
      color: safeColor(l.color, src.color),
      width: 0,
      y0: 0,
      y1: 0,
      path: '',
      pctOfSource: 0,
      pctOfTotal: 0
    };
    src.sourceLinks.push(link);
    dst.targetLinks.push(link);
    src.sumOut += l.value;
    dst.sumIn += l.value;
    links.push(link);
  }

  const topo: number[] = [];
  for (let i = 0; i < nodes.length; i++) if (inDeg[i] === 0) topo.push(i);
  for (let i = 0; i < topo.length; i++) {
    const u = topo[i];
    const nextCol = nodes[u].column + 1;
    for (const v of adj[u]) {
      if (!pinned[v] && nextCol > nodes[v].column) nodes[v].column = nextCol;
      if (--inDeg[v] === 0) topo.push(v);
    }
  }
  if (topo.length !== nodes.length) throw new SankeyCycleError();

  const buckets = new Map<number, SankeyNode[]>();
  for (const n of nodes) {
    const list = buckets.get(n.column);
    if (list) list.push(n);
    else buckets.set(n.column, [n]);
  }
  const cols = [...buckets.entries()].sort((a, b) => a[0] - b[0]).map(([, list]) => list);
  return { nodes, links, cols };
}

function packColumn(col: SankeyNode[], canvasHeight: number, padding: number): void {
  let totalH = Math.max(0, col.length - 1) * padding;
  for (const n of col) totalH += n.height;
  let y = Math.max(0, (canvasHeight - totalH) / 2);
  for (const n of col) {
    n.y0 = y;
    n.y1 = y + n.height;
    y = n.y1 + padding;
  }
}

function barycenter(links: SankeyLink[], side: 'sourceNode' | 'targetNode', fallback: number): number {
  let wSum = 0;
  let posSum = 0;
  for (const l of links) {
    const peer = l[side];
    wSum += l.value;
    posSum += (peer.y0 + peer.height / 2) * l.value;
  }
  return wSum > 0 ? posSum / wSum : fallback;
}

function reorderColumn(
  col: SankeyNode[],
  linksKey: 'sourceLinks' | 'targetLinks',
  side: 'sourceNode' | 'targetNode',
  canvasHeight: number,
  padding: number
): void {
  const scored = col.map((n, i) => ({
    n,
    i,
    score: barycenter(n[linksKey], side, n.y0 + n.height / 2)
  }));
  scored.sort((a, b) => a.score - b.score || a.i - b.i);
  for (let i = 0; i < scored.length; i++) col[i] = scored[i].n;
  packColumn(col, canvasHeight, padding);
}

export function layoutSankey(
  input: SankeyData,
  width: number,
  height: number,
  opts: SankeyLayoutOptions = {}
): SankeyLayout {
  const w = pos(width, 0);
  const h = pos(height, 0);
  const nodeWidth = Math.min(w, pos(opts.nodeWidth ?? 16, 0));
  const nodePadding = pos(opts.nodePadding ?? 12, 0);
  const iterations = Math.max(0, Math.floor(opts.iterations ?? 6));

  const { nodes, links, cols } = buildGraph(input.nodes, input.links);
  if (nodes.length === 0) {
    return { nodes, links: [], width: w, height: h, columns: 0, totalValue: 0, scale: 0 };
  }

  let totalValue = 0;
  for (const n of nodes) {
    n.value = Math.max(n.sumIn, n.sumOut);
    if (n.sumOut > n.sumIn) totalValue += n.sumOut - n.sumIn;
  }

  const minCol = cols[0][0].column;
  const colSpan = cols[cols.length - 1][0].column - minCol;
  const xStep = colSpan > 0 ? (w - nodeWidth) / colSpan : 0;

  let maxNodesInCol = 0;
  for (const col of cols) {
    if (col.length > maxNodesInCol) maxNodesInCol = col.length;
  }
  const pad = maxNodesInCol > 1 ? Math.min(nodePadding, h / (maxNodesInCol * 2)) : 0;

  let scale = Infinity;
  for (const col of cols) {
    let flowSum = 0;
    let zeroCount = 0;
    for (const n of col) {
      if (n.value > 0) flowSum += n.value;
      else zeroCount++;
    }
    if (flowSum > 0) {
      const zeroReserve = zeroCount * Math.min(4, h / col.length);
      const avail = Math.max(0, h - (col.length - 1) * pad - zeroReserve);
      const colScale = avail / flowSum;
      if (colScale < scale) scale = colScale;
    }
  }
  if (!Number.isFinite(scale)) scale = 0;

  for (const col of cols) {
    const zeroH = Math.min(4, h / col.length);
    for (const n of col) {
      n.x0 = (n.column - minCol) * xStep;
      n.x1 = n.x0 + nodeWidth;
      n.height = n.value > 0 ? n.value * scale : zeroH;
    }
    packColumn(col, h, pad);
  }

  for (let i = 0; i < iterations; i++) {
    for (let c = cols.length - 2; c >= 0; c--) {
      reorderColumn(cols[c], 'sourceLinks', 'targetNode', h, pad);
    }
    for (let c = 1; c < cols.length; c++) {
      reorderColumn(cols[c], 'targetLinks', 'sourceNode', h, pad);
    }
  }

  for (const n of nodes) {
    n.sourceLinks.sort((a, b) => a.targetNode.y0 - b.targetNode.y0 || a.index - b.index);
    n.targetLinks.sort((a, b) => a.sourceNode.y0 - b.sourceNode.y0 || a.index - b.index);

    let sy = n.y0;
    for (const l of n.sourceLinks) {
      l.width = l.value * scale;
      l.y0 = sy + l.width / 2;
      sy += l.width;
    }

    let ty = n.y0;
    for (const l of n.targetLinks) {
      const lw = l.value * scale;
      l.y1 = ty + lw / 2;
      ty += lw;
    }
  }

  for (const l of links) {
    const x0 = fmtCoord(l.sourceNode.x1);
    const x1 = fmtCoord(l.targetNode.x0);
    const xm = fmtCoord((l.sourceNode.x1 + l.targetNode.x0) / 2);
    const y0 = fmtCoord(l.y0);
    const y1 = fmtCoord(l.y1);
    l.path = `M ${x0} ${y0} C ${xm} ${y0} ${xm} ${y1} ${x1} ${y1}`;
    l.pctOfSource = l.sourceNode.sumOut > 0 ? (l.value / l.sourceNode.sumOut) * 100 : 0;
    l.pctOfTotal = totalValue > 0 ? (l.value / totalValue) * 100 : 0;
  }

  return { nodes, links, width: w, height: h, columns: colSpan + 1, totalValue, scale };
}
