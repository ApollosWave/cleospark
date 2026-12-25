import {
  buildFlameMatcher,
  copyFlameMeta,
  getOrAddChild,
  layoutFlame,
  normalizeFlame,
  toFlameTree,
  type FlameLayout,
  type FlameLayoutOptions,
  type FlameNode,
  type FlameTableSort,
  type MutFlameStack,
  type NormFlameNode
} from './flame.js';

export interface FlameTableRow {
  name: string;
  module?: string;
  file?: string;
  line?: number;
  selfValue: number;
  selfPct: number;
  totalValue: number;
  totalPct: number;
  calls: number;
  focusId: string;
}

export interface FlameSandwich {
  targetName: string;
  totalValue: number;
  targetValue: number;
  targetPct: number;
  selfValue: number;
  selfPct: number;
  callers: FlameLayout;
  callees: FlameLayout;
}

export function aggregateFlameTable(
  root: FlameNode,
  opts: { sortBy?: FlameTableSort; query?: string } = {}
): FlameTableRow[] {
  const norm = normalizeFlame(root, '0', 'input');
  if (norm.value <= 0) return [];
  const total = norm.value;
  const hasKids = norm.children.length > 0;
  const matcher = buildFlameMatcher(opts.query);
  const map = new Map<string, FlameTableRow>();
  const maxVal = new Map<string, number>();
  const active = new Set<string>();

  const st: Array<[NormFlameNode, boolean]> = [[norm, false]];
  while (st.length) {
    const item = st.pop();
    if (!item) break;
    const [cur, leaving] = item;
    const key = cur.node.name;
    if (leaving) {
      active.delete(key);
      continue;
    }
    const include = (cur.parent !== null || !hasKids) && (!matcher || matcher(cur.node));
    const rec = include && active.has(key);
    if (include) {
      let row = map.get(key);
      if (!row) {
        row = { name: key, selfValue: 0, selfPct: 0, totalValue: 0, totalPct: 0, calls: 0, focusId: cur.id };
        map.set(key, row);
        maxVal.set(key, -1);
      }
      copyFlameMeta(row, cur.node);
      row.selfValue += cur.selfValue;
      if (!rec) row.totalValue += cur.value;
      row.calls += 1;
      if (cur.value > (maxVal.get(key) ?? -1)) {
        maxVal.set(key, cur.value);
        row.focusId = cur.id;
      }
    }
    if (include && !rec) {
      active.add(key);
      st.push([cur, true]);
    }
    for (let i = cur.children.length - 1; i >= 0; i--) st.push([cur.children[i], false]);
  }

  const rows = [...map.values()];
  for (const r of rows) {
    r.selfPct = (r.selfValue / total) * 100;
    r.totalPct = (r.totalValue / total) * 100;
  }
  const byTotal = opts.sortBy === 'total';
  rows.sort(
    (a, b) =>
      (byTotal
        ? b.totalValue - a.totalValue || b.selfValue - a.selfValue
        : b.selfValue - a.selfValue || b.totalValue - a.totalValue) || a.name.localeCompare(b.name)
  );
  return rows;
}

function mergeBranch(dstRoot: MutFlameStack, srcRoot: NormFlameNode): void {
  const q: Array<[MutFlameStack, NormFlameNode]> = [[dstRoot, srcRoot]];
  for (let k = 0; k < q.length; k++) {
    const [dst, src] = q[k];
    for (const child of src.children) {
      const next = getOrAddChild(dst, child.node.name, child.node);
      next.value += child.value;
      next.selfValue += child.selfValue;
      if (child.children.length) q.push([next, child]);
    }
  }
}

export function buildSandwich(
  root: FlameNode,
  targetName?: string | null,
  opts: Pick<FlameLayoutOptions, 'minWidthPct' | 'query' | 'colorMode'> = {}
): FlameSandwich | null {
  const norm = normalizeFlame(root, '0', 'input');
  if (norm.value <= 0) return null;
  const hasKids = norm.children.length > 0;
  const buildFor = (name: string): FlameSandwich | null => {
    if (!name) return null;
    const mkStack = (): MutFlameStack => ({ name, value: 0, selfValue: 0, kids: new Map() });
    const up = mkStack();
    const dn = mkStack();
    let selfSum = 0;

    const q: Array<[NormFlameNode, boolean]> = [[norm, false]];
    for (let k = 0; k < q.length; k++) {
      const [cur, inside] = q[k];
      const hit = (cur.parent !== null || !hasKids) && cur.node.name === name;
      if (hit) {
        selfSum += cur.selfValue;
        if (!inside) {
          up.value += cur.value;
          dn.value += cur.value;
          dn.selfValue += cur.selfValue;
          let ptr = up;
          for (let p = cur.parent; p; p = p.parent) {
            ptr = getOrAddChild(ptr, p.node.name, p.node);
            ptr.value += cur.value;
          }
          mergeBranch(dn, cur);
        }
      }
      for (const c of cur.children) q.push([c, inside || hit]);
    }
    if (dn.value <= 0) return null;

    const subOpts: FlameLayoutOptions = {
      minWidthPct: opts.minWidthPct,
      query: opts.query,
      colorMode: opts.colorMode,
      sort: 'value',
      pctBase: norm.value,
      excludeRootMatch: true
    };
    return {
      targetName: name,
      totalValue: norm.value,
      targetValue: dn.value,
      targetPct: (dn.value / norm.value) * 100,
      selfValue: selfSum,
      selfPct: (selfSum / norm.value) * 100,
      callers: layoutFlame(toFlameTree(up, 'c-up'), subOpts),
      callees: layoutFlame(toFlameTree(dn, 'c-dn'), subOpts)
    };
  };

  const req = targetName?.trim() || '';
  return (req ? buildFor(req) : null) ?? buildFor(aggregateFlameTable(root)[0]?.name || '');
}
