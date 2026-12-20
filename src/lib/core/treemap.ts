import { safeColor } from './escape.js';
import { SERIES_COLORS } from './palette.js';

export const TREEMAP_PALETTE = [
  SERIES_COLORS[0],
  SERIES_COLORS[4],
  SERIES_COLORS[1],
  SERIES_COLORS[2],
  SERIES_COLORS[3],
  SERIES_COLORS[7]
] as const;

export interface TreemapNodeInput {
  id: string;
  label?: string;
  value?: number;
  color?: string;
  hatched?: boolean;
  children?: ReadonlyArray<TreemapNodeInput>;
}

export interface TreemapRect {
  id: string;
  label: string;
  value: number;
  depth: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  color: string;
  hatched: boolean;
  parentId: string | null;
  hasChildren: boolean;
  path: string[];
}

export interface TreemapLayout {
  width: number;
  height: number;
  total: number;
  nodes: TreemapRect[];
}

interface ResolvedNode {
  id: string;
  label: string;
  value: number;
  color?: string;
  hatched: boolean;
  children: ResolvedNode[];
}

interface AreaItem {
  node: ResolvedNode;
  area: number;
}

function resolveNode(input: TreemapNodeInput): ResolvedNode | null {
  const label = input.label ?? input.id;
  const rawChildren = input.children;

  if (rawChildren && rawChildren.length > 0) {
    const children: ResolvedNode[] = [];
    let sum = 0;
    for (const raw of rawChildren) {
      const child = resolveNode(raw);
      if (child !== null) {
        children.push(child);
        sum += child.value;
      }
    }
    if (children.length === 0 || !Number.isFinite(sum)) return null;
    children.sort((a, b) => b.value - a.value || a.id.localeCompare(b.id));
    return { id: input.id, label, value: sum, color: input.color, hatched: Boolean(input.hatched), children };
  }

  const val = input.value;
  if (typeof val !== 'number' || !Number.isFinite(val) || val <= 0) return null;
  return { id: input.id, label, value: val, color: input.color, hatched: Boolean(input.hatched), children: [] };
}

function worstAspectRatio(maxArea: number, minArea: number, rowArea: number, side: number): number {
  const s2 = rowArea * rowArea;
  const w2 = side * side;
  return Math.max((w2 * maxArea) / s2, s2 / (w2 * minArea));
}

function subdivide(
  parent: ResolvedNode,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  depth: number,
  parentPath: string[],
  out: TreemapRect[]
): void {
  const children = parent.children;

  const totalArea = (x1 - x0) * (y1 - y0);
  const scale = totalArea / parent.value;
  const items: AreaItem[] = children.map((node) => ({ node, area: node.value * scale }));

  let rx0 = x0;
  let ry0 = y0;
  const rx1 = x1;
  const ry1 = y1;
  let index = 0;

  while (index < items.length) {
    const rw = rx1 - rx0;
    const rh = ry1 - ry0;

    if (rw <= 0 || rh <= 0) {
      for (let j = index; j < items.length; j++) {
        emitSubtree(items[j].node, rx0, ry0, rx1, ry1, depth, parent.id, parentPath, out);
      }
      return;
    }

    const verticalStrip = rw >= rh;
    const side = verticalStrip ? rh : rw;

    let end = index + 1;
    let rowArea = items[index].area;
    const maxArea = items[index].area;
    let currentWorst = worstAspectRatio(maxArea, maxArea, rowArea, side);

    while (end < items.length) {
      const nextArea = items[end].area;
      const candidateArea = rowArea + nextArea;
      const candidateWorst = worstAspectRatio(maxArea, nextArea, candidateArea, side);
      if (candidateWorst > currentWorst) break;
      rowArea = candidateArea;
      currentWorst = candidateWorst;
      end++;
    }

    const isLastRow = end === items.length;
    if (verticalStrip) {
      const stripX1 = isLastRow ? rx1 : Math.min(rx1, rx0 + rowArea / rh);
      let cy = ry0;
      for (let j = index; j < end; j++) {
        const nextY = j === end - 1 ? ry1 : cy + (items[j].area / rowArea) * rh;
        emitSubtree(items[j].node, rx0, cy, stripX1, nextY, depth, parent.id, parentPath, out);
        cy = nextY;
      }
      rx0 = stripX1;
    } else {
      const stripY1 = isLastRow ? ry1 : Math.min(ry1, ry0 + rowArea / rw);
      let cx = rx0;
      for (let j = index; j < end; j++) {
        const nextX = j === end - 1 ? rx1 : cx + (items[j].area / rowArea) * rw;
        emitSubtree(items[j].node, cx, ry0, nextX, stripY1, depth, parent.id, parentPath, out);
        cx = nextX;
      }
      ry0 = stripY1;
    }

    index = end;
  }
}

function emitSubtree(
  node: ResolvedNode,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  depth: number,
  parentId: string | null,
  parentPath: string[],
  out: TreemapRect[]
): void {
  const path = [...parentPath, node.id];
  const rect: TreemapRect = {
    id: node.id,
    label: node.label,
    value: node.value,
    depth,
    x0,
    y0,
    x1,
    y1,
    color: node.color ?? '',
    hatched: node.hatched,
    parentId,
    hasChildren: node.children.length > 0,
    path
  };
  out.push(rect);
  if (node.children.length > 0) {
    subdivide(node, x0, y0, x1, y1, depth + 1, path, out);
  }
}

export function resolveBranchColors(
  nodes: ReadonlyArray<TreemapRect>,
  palette: ReadonlyArray<string> = TREEMAP_PALETTE
): Map<string, string> {
  const safePalette = palette.length > 0 ? palette : TREEMAP_PALETTE;
  const colors = new Map<string, string>();
  let branchIndex = 0;

  for (const node of nodes) {
    if (node.depth === 1) {
      const fallback = safeColor(safePalette[branchIndex % safePalette.length], TREEMAP_PALETTE[0]);
      colors.set(node.id, safeColor(node.color, fallback));
      branchIndex++;
    }
  }
  return colors;
}

export function layoutTreemap(
  root: TreemapNodeInput,
  width = 100,
  height = 100,
  palette: ReadonlyArray<string> = TREEMAP_PALETTE
): TreemapLayout {
  const w = Number.isFinite(width) && width > 0 ? width : 0;
  const h = Number.isFinite(height) && height > 0 ? height : 0;
  if (w === 0 || h === 0) return { width: w, height: h, total: 0, nodes: [] };

  const resolved = resolveNode(root);
  if (resolved === null) return { width: w, height: h, total: 0, nodes: [] };

  const nodes: TreemapRect[] = [];
  emitSubtree(resolved, 0, 0, w, h, 0, null, [], nodes);

  const activePalette = palette.length > 0 ? palette : TREEMAP_PALETTE;
  const defaultColor = safeColor(activePalette[0], TREEMAP_PALETTE[0]);
  const branchColors = resolveBranchColors(nodes, activePalette);
  for (const node of nodes) {
    const branchId = node.path.length > 1 ? node.path[1] : node.id;
    const inherited = branchColors.get(branchId) ?? defaultColor;
    node.color = safeColor(node.color, inherited);
  }

  return { width: w, height: h, total: resolved.value, nodes };
}
