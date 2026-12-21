import { safeColor } from './escape.js';
import { clamp, fmtCoord, isFin } from './num.js';
import { SERIES_COLORS } from './palette.js';
import type {
  ParetoGoal,
  ParetoOptions,
  PlottedScatterPoint,
  PlottedScatterTrajectory,
  ScatterGroupItem,
  ScatterLabelPos,
  ScatterLayout,
  ScatterLayoutOptions,
  ScatterPoint,
  ScatterQuadrant,
  ScatterQuadrantBox,
  ScatterShape,
  ScatterTrajectory,
  ScatterZoneLabelPos
} from './pareto-types.js';
import { createScale } from './scales.js';
import { logTicks, niceTicks } from './ticks.js';

export type {
  ParetoGoal,
  ParetoOptions,
  PlottedScatterPoint,
  PlottedScatterTrajectory,
  ScatterGroupItem,
  ScatterLabelPos,
  ScatterLayout,
  ScatterLayoutOptions,
  ScatterPoint,
  ScatterQuadrant,
  ScatterQuadrantBox,
  ScatterShape,
  ScatterTrajectory,
  ScatterZoneLabelPos
};

export function computeParetoFrontier<T extends { x: number; y: number }>(
  points: ReadonlyArray<T>,
  opts: ParetoOptions = {}
): T[] {
  const xMin = (opts.xGoal ?? 'min') === 'min';
  const yMax = (opts.yGoal ?? 'max') === 'max';
  const sorted = points
    .filter((p) => isFin(p.x) && isFin(p.y))
    .sort((a, b) => (xMin ? a.x - b.x : b.x - a.x) || (yMax ? b.y - a.y : a.y - b.y));
  const out: T[] = [];
  let bestY = yMax ? -Infinity : Infinity;
  for (const p of sorted) {
    if (yMax ? p.y > bestY : p.y < bestY) {
      out.push(p);
      bestY = p.y;
    }
  }
  return out.sort((a, b) => a.x - b.x);
}

function resolveExtent(vals: ReadonlyArray<number>, log: boolean, min?: number, max?: number): [number, number] {
  let lo = Infinity;
  let hi = -Infinity;
  for (const v of vals) {
    if (!isFin(v) || (log && v <= 0)) continue;
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  if (!isFin(lo)) return log ? [1, 10] : [0, 1];
  const d0 = isFin(min) ? (min as number) : log ? lo * 0.78 : lo - (hi - lo || 1) * 0.08;
  const d1 = isFin(max) ? (max as number) : log ? hi * 1.25 : hi + (hi - lo || 1) * 0.08;
  if (log) return [Math.max(1e-9, d0), Math.max(d0 * 1.5, d1)];
  return d0 === d1 ? [d0 - 1, d1 + 1] : [Math.min(d0, d1), Math.max(d0, d1)];
}

const CND: ReadonlyArray<readonly [ScatterLabelPos, number, number, number]> = [
  ['tl', -1.4, -4.2, -1],
  ['br', 1.4, 2.2, 0],
  ['t', 0, -4.6, -0.5],
  ['r', 1.6, -1.6, 0],
  ['l', -1.6, -1.6, -1],
  ['tr', 1.4, -4.2, 0],
  ['bl', -1.4, 2.2, -1],
  ['b', 0, 2.8, -0.5]
];

function placeScatterLabels(plotted: PlottedScatterPoint[]): void {
  const boxes: Array<readonly [number, number, number, number]> = [];
  const order = [...plotted].sort(
    (a, b) =>
      Number(Boolean(b.point.pinLabel)) - Number(Boolean(a.point.pinLabel)) ||
      Number(b.isPareto) - Number(a.isPareto) ||
      b.point.y - a.point.y
  );
  for (const it of order) {
    const w = clamp(it.point.label.length * 0.92, 6, 20);
    let bestPos: ScatterLabelPos = it.xPct > 78 ? 'tl' : 'br';
    let bestPen = Infinity;
    let bestBox: readonly [number, number, number, number] = [0, 0, 0, 0];
    for (let i = 0; i < CND.length; i++) {
      const [pos, dx, dy, ax] = CND[i];
      const x0 = it.xPct + dx + ax * w;
      const y0 = it.yPct + dy;
      const x1 = x0 + w;
      const y1 = y0 + 4.2;
      let pen = i * 0.15 + (x0 < 1 || x1 > 99 || y0 < 1 || y1 > 97 ? 100 : 0);
      for (const [bx0, by0, bx1, by1] of boxes) {
        if (x0 < bx1 + 1 && x1 + 1 > bx0 && y0 < by1 + 0.8 && y1 + 0.8 > by0) pen += 40;
      }
      for (const o of plotted) {
        if (o !== it && o.xPct >= x0 - 1.5 && o.xPct <= x1 + 1.5 && o.yPct >= y0 - 1.5 && o.yPct <= y1 + 1.5) pen += 25;
      }
      if (pen < bestPen) {
        bestPen = pen;
        bestPos = pos;
        bestBox = [x0, y0, x1, y1];
      }
    }
    it.labelPos = bestPos;
    if (it.point.pinLabel || bestPen < 35) {
      it.showDefaultLabel = true;
      boxes.push(bestBox);
    }
  }
}

export function layoutScatterCore(
  rawPoints: ReadonlyArray<ScatterPoint>,
  opts: ScatterLayoutOptions = {}
): ScatterLayout {
  const xType = opts.xScale ?? 'linear';
  const yType = opts.yScale ?? 'linear';
  const xLog = xType === 'log';
  const yLog = yType === 'log';
  const valid = rawPoints.filter((p) => isFin(p.x) && isFin(p.y) && (!xLog || p.x > 0) && (!yLog || p.y > 0));
  const xDomain = resolveExtent(
    valid.map((p) => p.x),
    xLog,
    opts.xMin,
    opts.xMax
  );
  const yDomain = resolveExtent(
    valid.map((p) => p.y),
    yLog,
    opts.yMin,
    opts.yMax
  );
  const xSc = createScale(xType, xDomain, [0, 100]);
  const ySc = createScale(yType, yDomain, [100, 0]);
  const mkTicks = (d: readonly [number, number], log: boolean, sc: (n: number) => number, n: number) =>
    (log ? logTicks(d[0], d[1], n) : niceTicks(d[0], d[1], n))
      .map((value) => ({ value, pct: sc(value) }))
      .filter((t) => t.pct >= -0.5 && t.pct <= 100.5);
  const xTicks = mkTicks(xDomain, xLog, xSc, opts.xTickCount ?? (xLog ? 12 : 6));
  const yTicks = mkTicks(yDomain, yLog, ySc, opts.yTickCount ?? 6);

  const groupMap = new Map<string, string>();
  let nextIdx = 0;
  const colorFor = (p: ScatterPoint): string => {
    const col = p.color ? safeColor(p.color, SERIES_COLORS[0]) : undefined;
    if (col) {
      if (p.group && !groupMap.has(p.group)) groupMap.set(p.group, col);
      return col;
    }
    if (p.group) {
      const ex = groupMap.get(p.group);
      if (ex) return ex;
      const c = SERIES_COLORS[nextIdx++ % SERIES_COLORS.length];
      groupMap.set(p.group, c);
      return c;
    }
    return SERIES_COLORS[nextIdx++ % SERIES_COLORS.length];
  };

  const paretoPts = valid.filter((p) => !p.excludeFromPareto);
  const paretoCfg = typeof opts.pareto === 'object' ? opts.pareto : {};
  const frontier = opts.pareto ? computeParetoFrontier(paretoPts, paretoCfg) : [];
  const paretoIds = new Set(frontier.map((p) => p.id));

  const plotted: PlottedScatterPoint[] = valid.map((point) => ({
    point,
    xPct: clamp(xSc(point.x), 0, 100),
    yPct: clamp(ySc(point.y), 0, 100),
    color: colorFor(point),
    radius: isFin(point.radius) && (point.radius as number) > 0 ? (point.radius as number) : 4.5,
    shape: point.shape === 'diamond' || point.shape === 'square' ? point.shape : 'circle',
    hollow: Boolean(point.hollow),
    isPareto: paretoIds.has(point.id),
    showDefaultLabel: false,
    labelPos: 'br'
  }));

  const polyD = (pts: ReadonlyArray<{ xPct: number; yPct: number }>): string =>
    pts.map((p, i) => `${i ? 'L' : 'M'}${fmtCoord(p.xPct)} ${fmtCoord(p.yPct)}`).join(' ');
  const byId = new Map(plotted.map((p) => [p.point.id, p]));
  const paretoPath = polyD(frontier.map((p) => byId.get(p.id)).filter((p): p is PlottedScatterPoint => Boolean(p)));

  const families: Record<string, { d: string; color: string; points: PlottedScatterPoint[] }> = Object.create(null);
  for (const it of plotted) {
    const fam = it.point.family;
    if (!fam) continue;
    if (!families[fam]) families[fam] = { d: '', color: it.color, points: [] };
    families[fam].points.push(it);
  }
  for (const fam of Object.values(families)) {
    fam.points.sort((a, b) => a.xPct - b.xPct);
    fam.d = fam.points.length >= 2 ? polyD(fam.points) : '';
  }

  const edge = (val: number | undefined, sc: (n: number) => number, fb: number): number => {
    if (!isFin(val)) return fb;
    const m = sc(val as number);
    return isFin(m) ? clamp(m, 0, 100) : fb;
  };
  const zones: ScatterQuadrantBox[] = [];
  for (const q of [...(opts.quadrant ? [opts.quadrant] : []), ...(opts.zones ?? [])]) {
    const x0 = edge(q.xMin, xSc, 0);
    const x1 = edge(q.xMax, xSc, 100);
    const y0 = edge(q.yMax, ySc, 0);
    const y1 = edge(q.yMin, ySc, 100);
    const width = Math.abs(x1 - x0);
    const height = Math.abs(y1 - y0);
    if (width <= 0 || height <= 0) continue;
    const color = safeColor(q.color, 'var(--cs-good, #10b981)');
    zones.push({
      left: Math.min(x0, x1),
      top: Math.min(y0, y1),
      width,
      height,
      color,
      opacity: q.opacity ?? 0.12,
      label: q.label ?? '',
      subtitle: q.subtitle ?? '',
      borderStyle: q.borderStyle ?? 'none',
      borderColor: safeColor(q.borderColor, color),
      labelPosition: q.labelPosition ?? 'legend'
    });
  }

  const trajectories: PlottedScatterTrajectory[] = [];
  const rawTraj = opts.trajectories ?? [];
  for (let i = 0; i < rawTraj.length; i++) {
    const t = rawTraj[i];
    const pts = t.pointIds?.length
      ? t.pointIds.map((id) => byId.get(id)).filter((p): p is PlottedScatterPoint => Boolean(p))
      : t.family
        ? (families[t.family]?.points ?? [])
        : [];
    if (pts.length < 2) continue;
    trajectories.push({
      id: t.id ?? t.family ?? `traj-${i}`,
      label: t.label ?? t.family ?? '',
      color: safeColor(t.color, pts[0].color),
      dashed: t.dashed ?? true,
      strokeWidth: isFin(t.strokeWidth) && (t.strokeWidth as number) > 0 ? (t.strokeWidth as number) : 2,
      points: pts
    });
  }

  const groups = [...groupMap.entries()].map(([name, color]) => ({ name, color }));
  return {
    xDomain,
    yDomain,
    xTicks,
    yTicks,
    points: plotted,
    paretoIds,
    paretoPath,
    quadrant: zones[0] ?? null,
    zones,
    trajectories,
    families,
    groups
  };
}

export function computeScatterLayout(
  rawPoints: ReadonlyArray<ScatterPoint>,
  opts: ScatterLayoutOptions = {}
): ScatterLayout {
  const lay = layoutScatterCore(rawPoints, opts);
  placeScatterLabels(lay.points);
  return lay;
}
