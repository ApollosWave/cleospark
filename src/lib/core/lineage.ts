import { safeColor } from './escape.js';
import { fmtCoord } from './num.js';
import { SERIES_COLORS, STATUS_COLORS } from './palette.js';

export type LineageStatus = 'winner' | 'active' | 'historical' | 'failed';

export interface LineageStageInput {
  id: string;
  label: string;
}

export interface LineageNodeInput {
  id: string;
  stage: string;
  title: string;
  subtitle?: string;
  badge?: string;
  status?: LineageStatus;
  color?: string;
}

export interface LineageEdgeInput {
  source: string;
  target: string;
  status?: LineageStatus;
  label?: string;
  color?: string;
}

export interface LineageData {
  stages: ReadonlyArray<LineageStageInput>;
  nodes: ReadonlyArray<LineageNodeInput>;
  edges: ReadonlyArray<LineageEdgeInput>;
}

export interface LineageLayoutOptions {
  colWidth?: number;
  colGap?: number;
  cardHeight?: number;
  rowGap?: number;
  headerHeight?: number;
  pad?: number;
}

export interface LineageLayoutStage extends LineageStageInput {
  index: number;
  x: number;
  y: number;
  width: number;
  height: number;
  count: number;
}

export interface LineageLayoutNode extends LineageNodeInput {
  stageLabel: string;
  stageIndex: number;
  rowIndex: number;
  status: LineageStatus;
  color: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface LineageLayoutEdge extends LineageEdgeInput {
  key: string;
  status: LineageStatus;
  color: string;
  dashed: boolean;
  sx: number;
  sy: number;
  tx: number;
  ty: number;
  path: string;
}

export interface LineageLayout {
  width: number;
  height: number;
  pad: number;
  lanePad: number;
  headerHeight: number;
  stages: LineageLayoutStage[];
  nodes: LineageLayoutNode[];
  edges: LineageLayoutEdge[];
}

export interface LineageAncestry {
  nodes: Set<string>;
  edges: Set<string>;
  upstream: number;
  downstream: number;
}

export const LINEAGE_STATUS_COLORS: Record<LineageStatus, string> = {
  winner: STATUS_COLORS.good,
  active: SERIES_COLORS[0],
  historical: STATUS_COLORS.unknown,
  failed: STATUS_COLORS.poor
};

function resolveStatus(value: string | undefined): LineageStatus {
  return value && Object.hasOwn(LINEAGE_STATUS_COLORS, value) ? (value as LineageStatus) : 'historical';
}

function numOpt(value: number | undefined, fallback: number, min: number): number {
  return value !== undefined && Number.isFinite(value) && value >= min ? value : fallback;
}

function pushMap<V>(map: Map<string, V[]>, key: string, value: V): void {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}

function fanAnchorY(node: LineageLayoutNode, index: number, total: number): number {
  const cy = node.y + node.height / 2;
  if (total <= 1) return Number(fmtCoord(cy));
  const step = Math.min(8, (node.height * 0.48) / (total - 1));
  return Number(fmtCoord(cy + (index - (total - 1) / 2) * step));
}

interface EdgeRef {
  edge: LineageEdgeInput;
  src: LineageLayoutNode;
  tgt: LineageLayoutNode;
}

function assignFannedY(groups: Map<string, number[]>, refs: EdgeRef[], side: 'src' | 'tgt'): Float64Array {
  const out = new Float64Array(refs.length);
  const peer = side === 'src' ? 'tgt' : 'src';
  for (const list of groups.values()) {
    list.sort((a, b) => refs[a][peer].y - refs[b][peer].y || refs[a][peer].x - refs[b][peer].x || a - b);
    list.forEach((pos, rank) => {
      out[pos] = fanAnchorY(refs[pos][side], rank, list.length);
    });
  }
  return out;
}

export function layoutLineage(data: LineageData, opts: LineageLayoutOptions = {}): LineageLayout {
  const colWidth = numOpt(opts.colWidth, 208, 1);
  const colGap = numOpt(opts.colGap, 52, 0);
  const cardHeight = numOpt(opts.cardHeight, 54, 1);
  const rowGap = numOpt(opts.rowGap, 10, 0);
  const headerHeight = numOpt(opts.headerHeight, 30, 0);
  const pad = numOpt(opts.pad, 14, 0);

  const buckets = new Map<string, { label: string; nodes: LineageNodeInput[] }>();
  for (const s of data.stages) {
    if (!buckets.has(s.id)) buckets.set(s.id, { label: s.label, nodes: [] });
  }

  const seenNodes = new Set<string>();
  for (const node of data.nodes) {
    const bucket = buckets.get(node.stage);
    if (!bucket || seenNodes.has(node.id)) continue;
    seenNodes.add(node.id);
    bucket.nodes.push(node);
  }

  let maxRows = 0;
  for (const b of buckets.values()) if (b.nodes.length > maxRows) maxRows = b.nodes.length;

  const stageHeight = headerHeight + (maxRows > 0 ? maxRows * cardHeight + (maxRows - 1) * rowGap : 0);
  const stages: LineageLayoutStage[] = [];
  const nodes: LineageLayoutNode[] = [];
  const nodeById = new Map<string, LineageLayoutNode>();

  let colIdx = 0;
  for (const [id, bucket] of buckets) {
    const x = pad + colIdx * (colWidth + colGap);
    stages.push({
      id,
      label: bucket.label,
      index: colIdx,
      x,
      y: pad,
      width: colWidth,
      height: stageHeight,
      count: bucket.nodes.length
    });
    bucket.nodes.forEach((n, rowIndex) => {
      const status = resolveStatus(n.status);
      const item: LineageLayoutNode = {
        ...n,
        stageLabel: bucket.label,
        stageIndex: colIdx,
        rowIndex,
        status,
        color: safeColor(n.color, LINEAGE_STATUS_COLORS[status]),
        x,
        y: pad + headerHeight + rowIndex * (cardHeight + rowGap),
        width: colWidth,
        height: cardHeight
      };
      nodes.push(item);
      nodeById.set(n.id, item);
    });
    colIdx++;
  }

  const refs: EdgeRef[] = [];
  const outGroups = new Map<string, number[]>();
  const inGroups = new Map<string, number[]>();
  for (const edge of data.edges) {
    const src = nodeById.get(edge.source);
    const tgt = nodeById.get(edge.target);
    if (!src || !tgt) continue;
    const pos = refs.length;
    refs.push({ edge, src, tgt });
    pushMap(outGroups, src.id, pos);
    pushMap(inGroups, tgt.id, pos);
  }

  const syByPos = assignFannedY(outGroups, refs, 'src');
  const tyByPos = assignFannedY(inGroups, refs, 'tgt');

  const edges: LineageLayoutEdge[] = refs.map(({ edge, src, tgt }, pos) => {
    const status = resolveStatus(edge.status ?? tgt.status);
    const sx = Number(fmtCoord(src.x + src.width));
    const sy = syByPos[pos];
    const tx = Number(fmtCoord(tgt.x));
    const ty = tyByPos[pos];
    const dx = Number(fmtCoord(Math.max(24, Math.abs(tx - sx) * 0.5)));
    return {
      ...edge,
      key: `${edge.source}->${edge.target}`,
      status,
      color: safeColor(edge.color, LINEAGE_STATUS_COLORS[status]),
      dashed: status === 'failed',
      sx,
      sy,
      tx,
      ty,
      path:
        `M ${fmtCoord(sx)} ${fmtCoord(sy)} C ${fmtCoord(sx + dx)} ${fmtCoord(sy)}, ` +
        `${fmtCoord(tx - dx)} ${fmtCoord(ty)}, ${fmtCoord(tx)} ${fmtCoord(ty)}`
    };
  });

  const width = stages.length > 0 ? pad * 2 + stages.length * colWidth + (stages.length - 1) * colGap : pad * 2;
  const lanePad = Math.min(6, pad, Math.floor(colGap / 4));
  return { width, height: pad * 2 + stageHeight, pad, lanePad, headerHeight, stages, nodes, edges };
}

function walkAncestry(
  start: string,
  adj: Map<string, Array<{ next: string; key: string }>>,
  edgeKeys: Set<string>
): Set<string> {
  const visited = new Set<string>([start]);
  const queue = [start];
  for (let i = 0; i < queue.length; i++) {
    for (const { next, key } of adj.get(queue[i]) ?? []) {
      edgeKeys.add(key);
      if (!visited.has(next)) {
        visited.add(next);
        queue.push(next);
      }
    }
  }
  return visited;
}

export function traceLineageAncestry(edges: ReadonlyArray<LineageEdgeInput>, nodeId: string): LineageAncestry {
  const forward = new Map<string, Array<{ next: string; key: string }>>();
  const reverse = new Map<string, Array<{ next: string; key: string }>>();
  for (const e of edges) {
    const key = `${e.source}->${e.target}`;
    pushMap(forward, e.source, { next: e.target, key });
    pushMap(reverse, e.target, { next: e.source, key });
  }
  const edgeKeys = new Set<string>();
  const up = walkAncestry(nodeId, reverse, edgeKeys);
  const down = walkAncestry(nodeId, forward, edgeKeys);
  const nodes = new Set<string>(up);
  for (const id of down) nodes.add(id);
  return { nodes, edges: edgeKeys, upstream: up.size - 1, downstream: down.size - 1 };
}
