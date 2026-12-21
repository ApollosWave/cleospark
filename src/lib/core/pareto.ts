import { safeColor } from './escape.js';
import { clamp, fmtCoord, isFin } from './num.js';
import { SERIES_COLORS } from './palette.js';
import { createScale } from './scales.js';
import { logTicks, niceTicks } from './ticks.js';

export type ParetoGoal = 'min' | 'max';

export interface ParetoOptions {
  xGoal?: ParetoGoal;
  yGoal?: ParetoGoal;
}

export interface ScatterPoint {
  id: string;
  label: string;
  x: number;
  y: number;
  group?: string;
  family?: string;
  color?: string;
  radius?: number;
}

export interface ScatterQuadrant {
  xMin?: number;
  xMax?: number;
  yMin?: number;
  yMax?: number;
  color?: string;
  opacity?: number;
  label?: string;
}

export interface ScatterLayoutOptions {
  xScale?: 'linear' | 'log';
  yScale?: 'linear' | 'log';
  xMin?: number;
  xMax?: number;
  yMin?: number;
  yMax?: number;
  xTickCount?: number;
  yTickCount?: number;
  pareto?: boolean | (ParetoOptions & { label?: string; color?: string });
  quadrant?: ScatterQuadrant;
}

export type ScatterLabelPos = 'tl' | 'tr' | 'br' | 'bl' | 't' | 'b' | 'r' | 'l';

export interface PlottedScatterPoint {
  point: ScatterPoint;
  xPct: number;
  yPct: number;
  color: string;
  radius: number;
  isPareto: boolean;
  showDefaultLabel: boolean;
  labelPos: ScatterLabelPos;
}

export interface ScatterQuadrantBox {
  left: number;
  top: number;
  width: number;
  height: number;
  color: string;
  opacity: number;
  label: string;
}

export interface ScatterGroupItem {
  name: string;
  color: string;
}

export interface ScatterLayout {
  xDomain: readonly [number, number];
  yDomain: readonly [number, number];
  xTicks: Array<{ value: number; pct: number }>;
  yTicks: Array<{ value: number; pct: number }>;
  points: PlottedScatterPoint[];
  paretoIds: Set<string>;
  paretoPath: string;
  quadrant: ScatterQuadrantBox | null;
  families: Record<string, { d: string; color: string; points: PlottedScatterPoint[] }>;
  groups: ScatterGroupItem[];
}

export function computeParetoFrontier<T extends { x: number; y: number }>(
  points: ReadonlyArray<T>,
  opts: ParetoOptions = {}
): T[] {
  const xGoal = opts.xGoal ?? 'min';
  const yGoal = opts.yGoal ?? 'max';
  const valid = points.filter((p) => isFin(p.x) && isFin(p.y));
  if (valid.length === 0) return [];
  const sorted = [...valid].sort((a, b) => {
    const dx = xGoal === 'min' ? a.x - b.x : b.x - a.x;
    if (dx !== 0) return dx;
    return yGoal === 'max' ? b.y - a.y : a.y - b.y;
  });
  const frontier: T[] = [];
  let bestY = yGoal === 'max' ? -Infinity : Infinity;
  for (const p of sorted) {
    const better = yGoal === 'max' ? p.y > bestY : p.y < bestY;
    if (better) {
      frontier.push(p);
      bestY = p.y;
    }
  }
  return frontier.sort((a, b) => a.x - b.x);
}

function resolveExtent(
  vals: ReadonlyArray<number>,
  type: 'linear' | 'log',
  min?: number,
  max?: number
): [number, number] {
  let lo = Infinity;
  let hi = -Infinity;
  for (const v of vals) {
    if (!isFin(v) || (type === 'log' && v <= 0)) continue;
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  if (!Number.isFinite(lo)) return type === 'log' ? [1, 10] : [0, 1];
  const padLo = type === 'log' ? lo * 0.78 : lo - (hi - lo || 1) * 0.08;
  const padHi = type === 'log' ? hi * 1.25 : hi + (hi - lo || 1) * 0.08;
  const d0 = min !== undefined && isFin(min) ? min : padLo;
  const d1 = max !== undefined && isFin(max) ? max : padHi;
  if (type === 'log') return [Math.max(1e-9, d0), Math.max(d0 * 1.5, d1)];
  return d0 === d1 ? [d0 - 1, d1 + 1] : [Math.min(d0, d1), Math.max(d0, d1)];
}

const LABEL_CANDIDATES: ReadonlyArray<{ pos: ScatterLabelPos; dx: number; dy: number; ax: number }> = [
  { pos: 'tl', dx: -1.4, dy: -4.2, ax: -1 },
  { pos: 'br', dx: 1.4, dy: 2.2, ax: 0 },
  { pos: 't', dx: 0, dy: -4.6, ax: -0.5 },
  { pos: 'r', dx: 1.6, dy: -1.6, ax: 0 },
  { pos: 'l', dx: -1.6, dy: -1.6, ax: -1 },
  { pos: 'tr', dx: 1.4, dy: -4.2, ax: 0 },
  { pos: 'bl', dx: -1.4, dy: 2.2, ax: -1 },
  { pos: 'b', dx: 0, dy: 2.8, ax: -0.5 }
];

function placeScatterLabels(plotted: PlottedScatterPoint[]): void {
  const boxes: Array<{ x0: number; y0: number; x1: number; y1: number }> = [];
  const order = [...plotted].sort((a, b) => Number(b.isPareto) - Number(a.isPareto) || b.point.y - a.point.y);
  for (const item of order) {
    const w = Math.max(6, Math.min(20, item.point.label.length * 0.92));
    const h = 4.2;
    let bestPos: ScatterLabelPos = item.xPct > 78 ? 'tl' : 'br';
    let bestPen = Infinity;
    let bestBox = { x0: 0, y0: 0, x1: 0, y1: 0 };
    for (let ci = 0; ci < LABEL_CANDIDATES.length; ci++) {
      const c = LABEL_CANDIDATES[ci];
      const x0 = item.xPct + c.dx + c.ax * w;
      const y0 = item.yPct + c.dy;
      const x1 = x0 + w;
      const y1 = y0 + h;
      let pen = ci * 0.15;
      if (x0 < 1 || x1 > 99 || y0 < 1 || y1 > 97) pen += 100;
      for (const b of boxes) {
        if (x0 < b.x1 + 1 && x1 + 1 > b.x0 && y0 < b.y1 + 0.8 && y1 + 0.8 > b.y0) pen += 40;
      }
      for (const other of plotted) {
        if (other === item) continue;
        if (other.xPct >= x0 - 1.5 && other.xPct <= x1 + 1.5 && other.yPct >= y0 - 1.5 && other.yPct <= y1 + 1.5) {
          pen += 25;
        }
      }
      if (pen < bestPen) {
        bestPen = pen;
        bestPos = c.pos;
        bestBox = { x0, y0, x1, y1 };
      }
    }
    item.labelPos = bestPos;
    if (bestPen < 35) {
      item.showDefaultLabel = true;
      boxes.push(bestBox);
    }
  }
}

export function computeScatterLayout(
  rawPoints: ReadonlyArray<ScatterPoint>,
  opts: ScatterLayoutOptions = {}
): ScatterLayout {
  const xType = opts.xScale ?? 'linear';
  const yType = opts.yScale ?? 'linear';
  const valid = rawPoints.filter(
    (p) => isFin(p.x) && isFin(p.y) && (xType !== 'log' || p.x > 0) && (yType !== 'log' || p.y > 0)
  );
  const xDomain = resolveExtent(
    valid.map((p) => p.x),
    xType,
    opts.xMin,
    opts.xMax
  );
  const yDomain = resolveExtent(
    valid.map((p) => p.y),
    yType,
    opts.yMin,
    opts.yMax
  );
  const xSc = createScale(xType, xDomain, [0, 100]);
  const ySc = createScale(yType, yDomain, [100, 0]);

  const xRaw =
    xType === 'log'
      ? logTicks(xDomain[0], xDomain[1], opts.xTickCount ?? 12)
      : niceTicks(xDomain[0], xDomain[1], opts.xTickCount ?? 6);
  const yRaw =
    yType === 'log'
      ? logTicks(yDomain[0], yDomain[1], opts.yTickCount ?? 6)
      : niceTicks(yDomain[0], yDomain[1], opts.yTickCount ?? 6);
  const xTicks = xRaw.map((value) => ({ value, pct: xSc(value) })).filter((t) => t.pct >= -0.5 && t.pct <= 100.5);
  const yTicks = yRaw.map((value) => ({ value, pct: ySc(value) })).filter((t) => t.pct >= -0.5 && t.pct <= 100.5);

  const groupMap = new Map<string, string>();
  let nextIdx = 0;
  const colorFor = (p: ScatterPoint): string => {
    if (p.color) {
      const c = safeColor(p.color, SERIES_COLORS[0]);
      if (p.group && !groupMap.has(p.group)) groupMap.set(p.group, c);
      return c;
    }
    if (p.group) {
      const existing = groupMap.get(p.group);
      if (existing) return existing;
      const c = SERIES_COLORS[nextIdx++ % SERIES_COLORS.length];
      groupMap.set(p.group, c);
      return c;
    }
    return SERIES_COLORS[nextIdx++ % SERIES_COLORS.length];
  };

  const paretoOpts = typeof opts.pareto === 'object' ? opts.pareto : {};
  const frontier = opts.pareto ? computeParetoFrontier(valid, paretoOpts) : [];
  const paretoIds = new Set(frontier.map((p) => p.id));

  const plotted: PlottedScatterPoint[] = valid.map((point) => ({
    point,
    xPct: clamp(xSc(point.x), 0, 100),
    yPct: clamp(ySc(point.y), 0, 100),
    color: colorFor(point),
    radius: Number.isFinite(point.radius) && (point.radius as number) > 0 ? (point.radius as number) : 4.5,
    isPareto: paretoIds.has(point.id),
    showDefaultLabel: false,
    labelPos: 'br'
  }));

  placeScatterLabels(plotted);

  const polyD = (pts: ReadonlyArray<{ xPct: number; yPct: number }>): string =>
    pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${fmtCoord(p.xPct)} ${fmtCoord(p.yPct)}`).join(' ');
  const byId = new Map(plotted.map((p) => [p.point.id, p]));
  const paretoPath = polyD(frontier.map((p) => byId.get(p.id)!).filter(Boolean));

  const families: Record<string, { d: string; color: string; points: PlottedScatterPoint[] }> = Object.create(null);
  for (const item of plotted) {
    const fam = item.point.family;
    if (!fam) continue;
    let entry = families[fam];
    if (!entry) {
      entry = { d: '', color: item.color, points: [] };
      families[fam] = entry;
    }
    entry.points.push(item);
  }
  for (const fam of Object.values(families)) {
    fam.points.sort((a, b) => a.xPct - b.xPct);
    fam.d = fam.points.length >= 2 ? polyD(fam.points) : '';
  }

  let quadrant: ScatterQuadrantBox | null = null;
  if (opts.quadrant) {
    const q = opts.quadrant;
    const x0 = clamp(q.xMin !== undefined ? xSc(q.xMin) : 0, 0, 100);
    const x1 = clamp(q.xMax !== undefined ? xSc(q.xMax) : 100, 0, 100);
    const y0 = clamp(q.yMax !== undefined ? ySc(q.yMax) : 0, 0, 100);
    const y1 = clamp(q.yMin !== undefined ? ySc(q.yMin) : 100, 0, 100);
    const width = Math.abs(x1 - x0);
    const height = Math.abs(y1 - y0);
    if (width > 0 && height > 0) {
      quadrant = {
        left: Math.min(x0, x1),
        top: Math.min(y0, y1),
        width,
        height,
        color: safeColor(q.color, 'var(--cs-good, #10b981)'),
        opacity: q.opacity ?? 0.12,
        label: q.label ?? ''
      };
    }
  }

  const groups = [...groupMap.entries()].map(([name, color]) => ({ name, color }));
  return { xDomain, yDomain, xTicks, yTicks, points: plotted, paretoIds, paretoPath, quadrant, families, groups };
}
