import { clamp, isFin } from '../num.js';
import { SERIES_COLORS } from '../palette.js';

export type FlameDirection = 'icicle' | 'flame';
export type FlameColorMode = 'monochrome' | 'module' | 'self-heat' | 'diff';
export type FlameView = 'icicle' | 'flame' | 'table' | 'sandwich';
export type FlameTableSort = 'self' | 'total';

export interface FlameNode {
  id?: string;
  name: string;
  value: number;
  selfValue?: number;
  module?: string;
  file?: string;
  line?: number;
  kind?: string;
  diff?: number;
  children?: ReadonlyArray<FlameNode>;
}

export interface FlameLayoutFrame {
  id: string;
  node: FlameNode;
  depth: number;
  xPct: number;
  widthPct: number;
  value: number;
  totalPct: number;
  selfValue: number;
  selfPct: number;
  parentId: string | null;
  isRoot: boolean;
  isAncestor: boolean;
  isFocused: boolean;
  isMatched: boolean;
  color: string;
}

export interface FlameLayoutOptions {
  focusId?: string | null;
  minWidthPct?: number;
  query?: string;
  colorMode?: FlameColorMode;
  sort?: 'input' | 'name' | 'value';
  /** @internal Override denominator for totalPct/selfPct (used by sandwich callers/callees). */
  pctBase?: number;
  /** @internal Always exclude depth-0 root from search matching (used by sandwich hidden root). */
  excludeRootMatch?: boolean;
}

export interface FlameLayout {
  totalValue: number;
  focusValue: number;
  maxDepth: number;
  focusId: string | null;
  hasQuery: boolean;
  matchedValue: number;
  matchedPct: number;
  frames: FlameLayoutFrame[];
}

export interface NormFlameNode {
  id: string;
  node: FlameNode;
  parent: NormFlameNode | null;
  value: number;
  selfValue: number;
  children: NormFlameNode[];
}

export interface MutFlameStack {
  name: string;
  value: number;
  selfValue: number;
  module?: string;
  file?: string;
  line?: number;
  diff?: number;
  kids: Map<string, MutFlameStack>;
}

const FOLD_LINE = /^(.+?)\s+([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)$/i;
const REGEX_LIT = /^\/(.+)\/([gimsuy]*)$/;
const BAR_BG = 'var(--cs-flame-bar,#dde3ec)';
const ROOT_BG = 'var(--cs-flame-root,#b4a7e8)';

export function copyFlameMeta(
  dst: { module?: string; file?: string; line?: number; diff?: number },
  src?: Pick<FlameNode, 'module' | 'file' | 'line' | 'diff'>
): void {
  if (!src) return;
  if (!dst.module && src.module) dst.module = src.module;
  if (!dst.file && src.file) dst.file = src.file;
  if (dst.line === undefined && src.line !== undefined) dst.line = src.line;
  if (dst.diff === undefined && isFin(src.diff)) dst.diff = src.diff;
}

export function toFlameTree(root: MutFlameStack, rootId: string): FlameNode {
  const mk = (n: MutFlameStack, id: string): FlameNode & { children: FlameNode[] } => {
    const { kids: _, ...meta } = n;
    return { ...meta, id, children: [] };
  };
  const q: Array<[MutFlameStack, FlameNode & { children: FlameNode[] }]> = [[root, mk(root, rootId)]];
  for (let k = 0; k < q.length; k++) {
    const [src, dst] = q[k];
    let i = 0;
    for (const c of src.kids.values()) {
      const child = mk(c, `${dst.id}.${i++}`);
      dst.children.push(child);
      q.push([c, child]);
    }
  }
  return q[0][1];
}

export function getOrAddChild(parent: MutFlameStack, name: string, meta?: FlameNode): MutFlameStack {
  let next = parent.kids.get(name);
  if (!next) {
    next = { name, value: 0, selfValue: 0, kids: new Map() };
    parent.kids.set(name, next);
  }
  copyFlameMeta(next, meta);
  return next;
}

export function parseFoldedStacks(text: string, rootName = 'root'): FlameNode {
  const root: MutFlameStack = { name: rootName, value: 0, selfValue: 0, kids: new Map() };
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line[0] === '#') continue;
    const m = FOLD_LINE.exec(line);
    if (!m) continue;
    const weight = Number(m[2]);
    if (!isFin(weight) || weight <= 0) continue;
    const parts = m[1]
      .split(';')
      .map((p) => p.trim())
      .filter(Boolean);
    if (!parts.length) continue;
    root.value += weight;
    let cur = root;
    for (const name of parts) {
      cur = getOrAddChild(cur, name);
      cur.value += weight;
    }
    cur.selfValue += weight;
  }
  return toFlameTree(root, 'root');
}

export function normalizeFlame(root: FlameNode, rootId: string, sort: 'input' | 'name' | 'value'): NormFlameNode {
  const seen = new Set<string>();
  const alloc = (node: FlameNode, pathId: string, parent: NormFlameNode | null): NormFlameNode => {
    let id = node.id || pathId;
    if (seen.has(id)) id = seen.has(pathId) ? `${pathId}#${seen.size}` : pathId;
    seen.add(id);
    return { id, node, parent, value: 0, selfValue: 0, children: [] };
  };
  const q: Array<[NormFlameNode, string]> = [[alloc(root, rootId, null), rootId]];
  for (let k = 0; k < q.length; k++) {
    const [cur, pId] = q[k];
    const rawKids = cur.node.children;
    if (!rawKids) continue;
    for (let i = 0; i < rawKids.length; i++) {
      const child = alloc(rawKids[i], `${pId}.${i}`, cur);
      cur.children.push(child);
      q.push([child, `${pId}.${i}`]);
    }
  }
  for (let k = q.length - 1; k >= 0; k--) {
    const cur = q[k][0];
    const kept: NormFlameNode[] = [];
    let childSum = 0;
    for (const c of cur.children) {
      if (c.value > 0) {
        kept.push(c);
        childSum += c.value;
      }
    }
    if (sort !== 'input') {
      kept.sort((a, b) => (sort === 'value' ? b.value - a.value : 0) || a.node.name.localeCompare(b.node.name));
    }
    cur.children = kept;
    const rawVal = isFin(cur.node.value) && cur.node.value > 0 ? cur.node.value : 0;
    cur.value = Math.max(rawVal, childSum);
    const maxSelf = Math.max(0, cur.value - childSum);
    cur.selfValue =
      isFin(cur.node.selfValue) && cur.node.selfValue >= 0 ? Math.min(cur.node.selfValue, maxSelf) : maxSelf;
  }
  return q[0][0];
}

function findPath(root: NormFlameNode, targetId: string): NormFlameNode[] {
  const q = [root];
  for (let k = 0; k < q.length; k++) {
    const n = q[k];
    if (n.id === targetId) {
      const p: NormFlameNode[] = [];
      for (let cur: NormFlameNode | null = n; cur; cur = cur.parent) p.push(cur);
      return p.reverse();
    }
    for (const c of n.children) q.push(c);
  }
  return [];
}

export function buildFlameMatcher(query?: string): ((node: FlameNode) => boolean) | null {
  const q = query?.trim();
  if (!q) return null;
  const fields = (fn: (s: string) => boolean) => (n: FlameNode) =>
    fn(n.name) || Boolean(n.module && fn(n.module)) || Boolean(n.file && fn(n.file));
  const rx = REGEX_LIT.exec(q);
  if (rx) {
    try {
      const re = new RegExp(rx[1], rx[2].replace(/[gy]/g, '') || 'i');
      return fields((s) => re.test(s));
    } catch {
      /* Invalid regex falls back to case-insensitive substring match. */
    }
  }
  const low = q.toLowerCase();
  return fields((s) => s.toLowerCase().includes(low));
}

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function flameFrameColor(
  node: FlameNode,
  isRoot: boolean,
  selfPct: number,
  mode: FlameColorMode = 'monochrome'
): string {
  if (isRoot) return ROOT_BG;
  const mix = (c: string, p: number) => `color-mix(in srgb,${c} ${p}%,${BAR_BG})`;
  if (mode === 'module') {
    const idx = node.name.search(/::|[.#/]/);
    const mod = node.module ?? (idx > 0 ? node.name.slice(0, idx) : node.name);
    return mix(SERIES_COLORS[hashStr(mod) % SERIES_COLORS.length], 24);
  }
  if (mode === 'self-heat') {
    const pct = Math.round(clamp(selfPct / 25, 0, 1) * 46);
    return pct > 2 ? mix('var(--cs-poor,#c93b3b)', pct) : BAR_BG;
  }
  if (mode === 'diff') {
    const d = isFin(node.diff) ? node.diff : 0;
    if (!d) return BAR_BG;
    const tone = d > 0 ? 'var(--cs-poor,#c93b3b)' : 'var(--cs-good,#078d4e)';
    return mix(tone, Math.round(clamp(Math.abs(d), 0.08, 1) * 44));
  }
  return BAR_BG;
}

function sumMatched(root: NormFlameNode, match: (n: FlameNode) => boolean, skipRoot: boolean): number {
  let sum = 0;
  const q: NormFlameNode[] = skipRoot ? [...root.children] : [root];
  for (let k = 0; k < q.length; k++) {
    const cur = q[k];
    if (match(cur.node)) sum += cur.value;
    else for (const c of cur.children) q.push(c);
  }
  return sum;
}

export function layoutFlame(root: FlameNode, opts: FlameLayoutOptions = {}): FlameLayout {
  const minW = isFin(opts.minWidthPct) ? clamp(opts.minWidthPct, 0, 50) : 0.15;
  const mode = opts.colorMode ?? 'monochrome';
  const norm = normalizeFlame(root, '0', opts.sort ?? 'input');
  const totalValue = norm.value;
  const pctDenom = isFin(opts.pctBase) && opts.pctBase > 0 ? opts.pctBase : totalValue;
  const matcher = buildFlameMatcher(opts.query);
  const hasQuery = matcher !== null;
  const frames: FlameLayoutFrame[] = [];
  let focusValue = 0;
  let maxDepth = 0;
  let focusId: string | null = null;
  let matchedValue = 0;

  if (totalValue > 0) {
    const path = opts.focusId ? findPath(norm, opts.focusId) : [];
    const hit = path.length > 0;
    const focus = hit ? path[path.length - 1] : norm;
    focusId = hit && focus !== norm ? focus.id : null;
    focusValue = focus.value;
    const skipRoot = Boolean(opts.excludeRootMatch) || norm.children.length > 0;

    const push = (
      cur: NormFlameNode,
      depth: number,
      xPct: number,
      widthPct: number,
      parentId: string | null,
      isAncestor: boolean,
      isFocused: boolean
    ): void => {
      if (depth > maxDepth) maxDepth = depth;
      const isRoot = depth === 0;
      const selfPct = (cur.selfValue / pctDenom) * 100;
      frames.push({
        id: cur.id,
        node: cur.node,
        depth,
        xPct,
        widthPct,
        value: cur.value,
        totalPct: (cur.value / pctDenom) * 100,
        selfValue: cur.selfValue,
        selfPct,
        parentId,
        isRoot,
        isAncestor,
        isFocused,
        isMatched: !isAncestor && (!isRoot || !skipRoot) && Boolean(matcher?.(cur.node)),
        color: flameFrameColor(cur.node, isRoot, selfPct, mode)
      });
    };

    const d0 = hit ? path.length - 1 : 0;
    for (let d = 0; d <= d0; d++) {
      push(path[d] ?? focus, d, 0, 100, d > 0 ? path[d - 1].id : null, d < d0, d === d0 && d0 > 0);
    }

    const q: Array<[NormFlameNode, number, number]> = [[focus, d0 + 1, 0]];
    for (let k = 0; k < q.length; k++) {
      const [cur, depth, x0] = q[k];
      let cursor = x0;
      for (const child of cur.children) {
        const w = (child.value / focusValue) * 100;
        if (w >= minW) {
          push(child, depth, cursor, w, cur.id, false, false);
          if (child.children.length) q.push([child, depth + 1, cursor]);
        }
        cursor += w;
      }
    }
    matchedValue = matcher ? sumMatched(focus, matcher, focus === norm && skipRoot) : 0;
  }

  return {
    totalValue,
    focusValue,
    maxDepth,
    focusId,
    hasQuery,
    matchedValue,
    matchedPct: focusValue > 0 ? (matchedValue / focusValue) * 100 : 0,
    frames
  };
}
