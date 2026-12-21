import { safeColor } from '../escape.js';
import { fmtCoord } from '../num.js';
import { bisectNearestX } from '../quadtree.js';
import { toEpochMs } from '../scales.js';
import type { XDatum } from '../types.js';

export interface SparklineOptions {
  values: ReadonlyArray<number | null | undefined>;
  x?: ReadonlyArray<XDatum>;
  comparison?: ReadonlyArray<number | null | undefined>;
  splitIndex?: number;
  width?: number;
  height?: number;
  stroke?: string;
  comparisonStroke?: string;
  strokeWidth?: number;
  baseline?: number | null;
  min?: number;
  max?: number;
  ariaLabel?: string;
  crosshair?: boolean;
  compact?: boolean;
  onHover?: (point: SparklineHoverPoint | null) => void;
}

export interface SparklineHoverPoint {
  index: number;
  x: XDatum;
  value: number | null;
  comparison: number | null;
  px: number;
  py: number | null;
}

export interface SparklineHandle {
  update(next: SparklineOptions): void;
  destroy(): void;
}

export interface SparklineGeometry {
  w: number;
  h: number;
  e: string;
  c: string;
  r: string;
  b: number | null;
  dot: [number, number] | null;
  xs: number[];
  xPx: number[];
  yPx: Array<number | null>;
}

export const DEFAULT_SPARKLINE_STROKE = 'var(--cs-series-1, #13acf0)';
export const DEFAULT_SPARKLINE_COMPARISON_STROKE = '#84cbea';

const ok = (v: number | null | undefined): v is number => typeof v === 'number' && Number.isFinite(v);

export function snapX(xs: ReadonlyArray<number>, t: number): number {
  return bisectNearestX(xs, t) ?? -1;
}

function mkPath(
  xp: ReadonlyArray<number>,
  vals: ReadonlyArray<number | null | undefined>,
  yOf: (v: number) => number,
  from: number,
  to: number
): string {
  let d = '';
  let pen = 0;
  for (let i = Math.max(0, from); i <= Math.min(to, vals.length - 1, xp.length - 1); i++) {
    const v = vals[i];
    if (ok(v)) {
      d += `${pen ? 'L' : 'M'}${fmtCoord(xp[i])} ${fmtCoord(yOf(v))}`;
      pen = 1;
    } else pen = 0;
  }
  return d;
}

export function computeSparkline(o: SparklineOptions): SparklineGeometry {
  const { values: vs, comparison: cs = [], compact = false, strokeWidth: sw = 1.5, baseline: bl } = o;
  const w = Math.max(1, o.width ?? (compact ? 64 : 120));
  const h = Math.max(1, o.height ?? (compact ? 20 : 28));
  const p = Math.max(1, sw);
  const n = vs.length;
  const xs = vs.map((_, i) => {
    const xv = o.x?.[i];
    const t = xv !== undefined ? toEpochMs(xv) : Number.NaN;
    return Number.isFinite(t) ? t : i;
  });

  let lo = Infinity;
  let hi = -Infinity;
  let cnt = 0;
  for (const arr of [vs, cs]) {
    for (const v of arr) {
      if (!ok(v)) continue;
      if (arr === vs) cnt++;
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
  }
  if (!Number.isFinite(lo)) return { w, h, e: '', c: '', r: '', b: null, dot: null, xs, xPx: [], yPx: [] };

  if (bl === 0 || (bl === undefined && lo < 0 && hi > 0)) {
    lo = Math.min(lo, 0);
    hi = Math.max(hi, 0);
  }
  lo = o.min ?? lo;
  hi = o.max ?? hi;
  if (lo === hi) {
    if (lo === 0) hi = 1;
    else {
      lo -= 1;
      hi += 1;
    }
  }

  const x0 = xs[0] ?? 0;
  const xSpan = (n > 1 ? xs[n - 1] - x0 : 1) || 1;
  const xPx = xs.map((xv) => (n <= 1 ? w / 2 : p + ((xv - x0) / xSpan) * Math.max(0, w - p * 2)));
  const yOf = (v: number): number => p + (1 - (v - lo) / (hi - lo || 1)) * Math.max(0, h - p * 2);
  const yPx = vs.map((v) => (ok(v) ? yOf(v) : null));
  const sp = o.splitIndex !== undefined && n > 0;
  const si = sp ? Math.max(0, Math.min(n - 1, Math.floor(o.splitIndex!))) : n - 1;
  const bv = bl !== undefined ? bl : lo < 0 && hi > 0 ? 0 : null;
  const di = cnt === 1 ? yPx.findIndex((y) => y !== null) : -1;

  return {
    w,
    h,
    e: mkPath(xPx, vs, yOf, 0, si),
    r: sp && si < n - 1 ? mkPath(xPx, vs, yOf, si, n - 1) : '',
    c: cs.length ? mkPath(xPx, cs, yOf, 0, cs.length - 1) : '',
    b: bv !== null && bv >= lo && bv <= hi ? Number(fmtCoord(yOf(bv))) : null,
    dot: di >= 0 ? [Number(fmtCoord(xPx[di])), Number(fmtCoord(yPx[di]!))] : null,
    xs,
    xPx,
    yPx
  };
}

export interface SparkBarThreshold {
  value: number;
  color: string;
}

export interface SparkBarItem {
  i: number;
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
  val: number;
  color?: string;
}

export interface SparkBarTrack {
  i: number;
  x: number;
  w: number;
}

export interface SparkBarGeometry {
  w: number;
  h: number;
  bars: SparkBarItem[];
  tracks: SparkBarTrack[];
  baselineY: number;
  targetY: number | null;
}

function resolveBandColor(val: number, bands?: ReadonlyArray<SparkBarThreshold>): string | undefined {
  if (!bands || bands.length === 0) return undefined;
  for (const band of bands) {
    if (val <= band.value) return safeColor(band.color, '') || undefined;
  }
  return safeColor(bands[bands.length - 1].color, '') || undefined;
}

export function computeSparkBars(opts: {
  values: ReadonlyArray<number | null | undefined>;
  width: number;
  height: number;
  min?: number;
  max?: number;
  targetLine?: number | null;
  gap?: number;
  thresholds?: ReadonlyArray<SparkBarThreshold>;
}): SparkBarGeometry {
  const w = Math.max(1, opts.width);
  const h = Math.max(1, opts.height);
  const n = opts.values.length;
  let lo = 0;
  let hi = 0;
  let hasAny = false;
  for (const v of opts.values) {
    if (!ok(v)) continue;
    hasAny = true;
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  if (!hasAny) return { w, h, bars: [], tracks: [], baselineY: h, targetY: null };
  if (ok(opts.targetLine)) {
    lo = Math.min(lo, opts.targetLine);
    hi = Math.max(hi, opts.targetLine);
  }
  lo = opts.min ?? lo;
  hi = opts.max ?? hi;
  if (hi <= lo) hi = lo + 1;
  const pad = 1;
  const yOf = (v: number): number => pad + (1 - (v - lo) / (hi - lo)) * Math.max(1, h - pad * 2);
  const baseY = yOf(lo < 0 && hi > 0 ? 0 : lo);
  const gap = Math.max(0, Math.min(0.8, opts.gap ?? 0.2));
  const step = w / Math.max(1, n);
  const bw = Math.max(1, step * (1 - gap));
  const bars: SparkBarItem[] = [];
  const tracks: SparkBarTrack[] = [];
  for (let i = 0; i < n; i++) {
    const x = i * step + (step - bw) / 2;
    const rx = Number(fmtCoord(x));
    const rw = Number(fmtCoord(bw));
    tracks.push({ i, x: rx, w: rw });
    const v = opts.values[i];
    if (!ok(v)) continue;
    const yv = yOf(v);
    bars.push({
      i,
      x: rx,
      y: Number(fmtCoord(Math.min(yv, baseY))),
      w: rw,
      h: Number(fmtCoord(Math.max(1.5, Math.abs(baseY - yv)))),
      cx: x + bw / 2,
      val: v,
      color: resolveBandColor(v, opts.thresholds)
    });
  }
  const targetY = ok(opts.targetLine) ? Number(fmtCoord(yOf(opts.targetLine))) : null;
  return { w, h, bars, tracks, baselineY: Number(fmtCoord(baseY)), targetY };
}
