import { safeColor } from './escape.js';
import { clamp, fmtCoord, isFin } from './num.js';
import { SERIES_COLORS } from './palette.js';

export interface RadarAxis {
  id: string;
  label: string;
  max?: number;
}

export interface RadarSeries {
  id: string;
  label: string;
  values: ReadonlyArray<number | null | undefined>;
  color?: string;
}

export interface RadarLayoutOptions {
  min?: number;
  max?: number;
  levels?: number;
  size?: number;
  radius?: number;
}

export interface RadarRing {
  level: number;
  value: number;
  points: string;
  labelX: number;
  labelY: number;
}

export interface RadarSpoke {
  id: string;
  label: string;
  x2: number;
  y2: number;
  labelX: number;
  labelY: number;
  anchor: 'start' | 'middle' | 'end';
  baseline: 'auto' | 'middle' | 'hanging';
}

export interface RadarVertex {
  axisId: string;
  axisLabel: string;
  value: number;
  x: number;
  y: number;
}

export interface RadarPolygon {
  id: string;
  label: string;
  color: string;
  points: string;
  vertices: RadarVertex[];
}

export interface RadarLayout {
  size: number;
  cx: number;
  cy: number;
  radius: number;
  rings: RadarRing[];
  spokes: RadarSpoke[];
  polygons: RadarPolygon[];
}

export function computeRadarLayout(
  axes: ReadonlyArray<RadarAxis>,
  series: ReadonlyArray<RadarSeries>,
  opts: RadarLayoutOptions = {}
): RadarLayout {
  const size = Math.max(120, opts.size ?? 360);
  const cx = size / 2;
  const cy = size / 2;
  const radius = opts.radius ?? size * 0.34;
  const n = axes.length;
  if (n < 3) return { size, cx, cy, radius, rings: [], spokes: [], polygons: [] };

  const min = isFin(opts.min) ? (opts.min as number) : 0;
  let max = isFin(opts.max) ? (opts.max as number) : 0;
  if (!isFin(opts.max)) {
    for (const s of series) {
      for (const v of s.values) {
        if (isFin(v) && (v as number) > max) max = v as number;
      }
    }
    if (max <= min) max = min + 100;
  }

  const levels = Math.max(2, Math.round(opts.levels ?? 4));
  const angleAt = (i: number): number => -Math.PI / 2 + (i * Math.PI * 2) / n;
  const ptAt = (i: number, r: number): [number, number] => {
    const a = angleAt(i);
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
  };

  const rings: RadarRing[] = [];
  for (let lv = 1; lv <= levels; lv++) {
    const frac = lv / levels;
    const r = radius * frac;
    const pts = axes.map((_, i) => ptAt(i, r).map(fmtCoord).join(',')).join(' ');
    const val = Number((min + (max - min) * frac).toFixed(2));
    rings.push({ level: lv, value: val, points: pts, labelX: cx, labelY: cy - r - 3 });
  }

  const labelPad = radius + 16;
  const spokes: RadarSpoke[] = axes.map((ax, i) => {
    const a = angleAt(i);
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    const anchor: 'start' | 'middle' | 'end' = Math.abs(cos) < 0.15 ? 'middle' : cos > 0 ? 'start' : 'end';
    const baseline: 'auto' | 'middle' | 'hanging' = Math.abs(sin) < 0.15 ? 'middle' : sin < 0 ? 'auto' : 'hanging';
    return {
      id: ax.id,
      label: ax.label,
      x2: cx + cos * radius,
      y2: cy + sin * radius,
      labelX: cx + cos * labelPad,
      labelY: cy + sin * labelPad,
      anchor,
      baseline
    };
  });

  const polygons: RadarPolygon[] = series.map((s, sIdx) => {
    const color = safeColor(s.color, SERIES_COLORS[sIdx % SERIES_COLORS.length]);
    const vertices: RadarVertex[] = axes.map((ax, i) => {
      const raw = s.values[i];
      const val = isFin(raw) ? (raw as number) : min;
      const axMax = isFin(ax.max) && (ax.max as number) > min ? (ax.max as number) : max;
      const frac = clamp((val - min) / (axMax - min || 1), 0, 1);
      const [x, y] = ptAt(i, radius * frac);
      return { axisId: ax.id, axisLabel: ax.label, value: val, x, y };
    });
    const points = vertices.map((v) => `${fmtCoord(v.x)},${fmtCoord(v.y)}`).join(' ');
    return { id: s.id, label: s.label, color, points, vertices };
  });

  return { size, cx, cy, radius, rings, spokes, polygons };
}

function pointToSegDistSq(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return (px - x1) * (px - x1) + (py - y1) * (py - y1);
  const t = clamp(((px - x1) * dx + (py - y1) * dy) / lenSq, 0, 1);
  const nx = x1 + t * dx;
  const ny = y1 + t * dy;
  return (px - nx) * (px - nx) + (py - ny) * (py - ny);
}

/** Finds the polygon whose perimeter edge or vertex is closest to (x, y) within maxDist SVG units. */
export function findNearestRadarSeries(layout: RadarLayout, x: number, y: number, maxDist = 14): string | null {
  let bestId: string | null = null;
  let bestD2 = maxDist * maxDist;
  for (const poly of layout.polygons) {
    const verts = poly.vertices;
    const len = verts.length;
    if (len < 2) continue;
    for (let i = 0; i < len; i++) {
      const a = verts[i];
      const b = verts[(i + 1) % len];
      const d2 = pointToSegDistSq(x, y, a.x, a.y, b.x, b.y);
      if (d2 < bestD2) {
        bestD2 = d2;
        bestId = poly.id;
      }
    }
  }
  return bestId;
}
