import type { TreemapRect } from '../../core/treemap.js';

export interface TreemapTooltipContext {
  node: TreemapRect;
  parent: TreemapRect | null;
  pctOfTotal: number;
  pctOfParent: number;
}

export type ViewExtents = { x0: number; y0: number; x1: number; y1: number };

export const MIX_STEPS = [13, 19, 25, 16] as const;

export interface ProjectedBox {
  width: number;
  height: number;
  style: string;
}

export interface ChildBoxItem {
  node: TreemapRect;
  mix: number;
  stageW: number;
  stageH: number;
  style: string;
}

export function indexTreemapNodes(nodes: ReadonlyArray<TreemapRect>): {
  byId: Record<string, TreemapRect>;
  byParent: Record<string, TreemapRect[]>;
} {
  const byId: Record<string, TreemapRect> = Object.create(null);
  const byParent: Record<string, TreemapRect[]> = Object.create(null);
  for (const node of nodes) {
    byId[node.id] = node;
    if (node.parentId !== null) {
      let list = byParent[node.parentId];
      if (!list) {
        list = [];
        byParent[node.parentId] = list;
      }
      list.push(node);
    }
  }
  return { byId, byParent };
}

export function projectRect(node: TreemapRect, view: ViewExtents): ProjectedBox {
  const vw = view.x1 - view.x0 || 100;
  const vh = view.y1 - view.y0 || 100;
  const left = ((node.x0 - view.x0) / vw) * 100;
  const top = ((node.y0 - view.y0) / vh) * 100;
  const width = ((node.x1 - node.x0) / vw) * 100;
  const height = ((node.y1 - node.y0) / vh) * 100;
  return { width, height, style: `left:${left}%;top:${top}%;width:${width}%;height:${height}%;` };
}

export interface ActiveTooltipState extends TreemapTooltipContext {
  zoomParent: string | null;
}

export function buildActiveTiles(
  selectedNode: TreemapRect | null,
  byParent: Record<string, TreemapRect[]>
): Array<{ node: TreemapRect; mix: number; pctOfParent: number }> {
  if (!selectedNode) return [];
  const children = byParent[selectedNode.id] ?? [];
  const list = children.length > 0 ? children : [selectedNode];
  return list.map((node, i) => ({
    node,
    mix: MIX_STEPS[i % MIX_STEPS.length],
    pctOfParent: selectedNode.value > 0 ? (node.value / selectedNode.value) * 100 : 0
  }));
}

export function buildTreemapTooltip(
  byId: Record<string, TreemapRect>,
  total: number,
  hoveredId: string | null,
  hoveredSubId: string | null
): ActiveTooltipState | null {
  const targetId = hoveredSubId ?? hoveredId;
  const node = targetId !== null ? byId[targetId] : undefined;
  if (!node) return null;
  const parent = node.parentId !== null ? (byId[node.parentId] ?? null) : null;
  const pctOfTotal = total > 0 ? (node.value / total) * 100 : 0;
  const pctOfParent = parent && parent.value > 0 ? (node.value / parent.value) * 100 : pctOfTotal;
  const groupNode = hoveredId !== null ? byId[hoveredId] : undefined;
  return {
    node,
    parent,
    pctOfTotal,
    pctOfParent,
    zoomParent: groupNode?.hasChildren && hoveredSubId ? groupNode.label : null
  };
}

export function buildChildBoxes(
  kids: ReadonlyArray<TreemapRect>,
  parent: TreemapRect,
  parentW: number,
  parentH: number
): ChildBoxItem[] {
  const pw = parent.x1 - parent.x0 || 1;
  const ph = parent.y1 - parent.y0 || 1;
  return kids.map((node, i) => {
    const left = ((node.x0 - parent.x0) / pw) * 100;
    const top = ((node.y0 - parent.y0) / ph) * 100;
    const width = ((node.x1 - node.x0) / pw) * 100;
    const height = ((node.y1 - node.y0) / ph) * 100;
    return {
      node,
      mix: MIX_STEPS[i % MIX_STEPS.length],
      stageW: (width / 100) * parentW,
      stageH: (height / 100) * parentH,
      style: `left:${left}%;top:${top}%;width:${width}%;height:${height}%;`
    };
  });
}
