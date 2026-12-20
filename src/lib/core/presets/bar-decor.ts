import { safeColor } from '../escape.js';
import type { SeriesSpec, XDatum } from '../types.js';

export type BarPattern = 'checker' | 'hatch';

export type BarPointFn<T> = (index: number, x: XDatum, y: number, series: SeriesSpec, seriesIndex: number) => T;
export type BarColorResolver = ReadonlyArray<string | undefined> | BarPointFn<string | undefined>;
export type BarPatternValue = BarPattern | null | undefined;
export type BarPatternResolver = ReadonlyArray<BarPatternValue> | BarPointFn<BarPatternValue>;

export interface BarOverlayItem {
  k: string;
  c: string;
  s: string;
  t: string;
}

export function resolvePointColor(
  resolver: BarColorResolver | undefined,
  index: number,
  x: XDatum,
  y: number,
  series: SeriesSpec,
  seriesIndex: number,
  fallback: string
): string {
  if (!resolver) return fallback;
  const raw = typeof resolver === 'function' ? resolver(index, x, y, series, seriesIndex) : resolver[index];
  return raw ? safeColor(raw, fallback) : fallback;
}

export function resolvePointPattern(
  resolver: BarPatternResolver | undefined,
  index: number,
  x: XDatum,
  y: number,
  series: SeriesSpec,
  seriesIndex: number
): BarPattern | undefined {
  if (!resolver) return undefined;
  const raw = typeof resolver === 'function' ? resolver(index, x, y, series, seriesIndex) : resolver[index];
  return raw === 'checker' || raw === 'hatch' ? raw : undefined;
}

export function resolveStackOpacity(
  seriesIndex: number,
  seriesCount: number,
  stackShade: boolean | ReadonlyArray<number> | undefined,
  baseOpacity: number
): number {
  if (!stackShade) return baseOpacity;
  if (Array.isArray(stackShade)) return stackShade[seriesIndex] ?? baseOpacity;
  if (seriesCount <= 1) return baseOpacity;
  return Number((0.32 + (seriesIndex / (seriesCount - 1)) * 0.68).toFixed(2));
}

export function buildBarOverlays(
  rects: ReadonlyArray<{
    key: string;
    x: number;
    y: number;
    width: number;
    height: number;
    index?: number;
    value?: number;
    pattern?: BarPattern;
  }>,
  opts: {
    xCount: number;
    plotW: number;
    plotH: number;
    showValues: boolean;
    showTotals: boolean;
    fmt: (val: number, index: number) => string;
  }
): BarOverlayItem[] {
  const out: BarOverlayItem[] = [];
  const sums = opts.showTotals ? new Float64Array(opts.xCount) : null;
  const tops = opts.showTotals ? new Float64Array(opts.xCount).fill(100) : null;
  const cxs = opts.showTotals ? new Float64Array(opts.xCount).fill(-1) : null;

  for (const r of rects) {
    const box = `left:${r.x}%;top:${r.y}%;width:${r.width}%;height:${r.height}%`;
    if (r.pattern) out.push({ k: `p:${r.key}`, c: `cs-bar-pat is-${r.pattern}`, s: box, t: '' });
    if (
      opts.showValues &&
      r.value !== undefined &&
      r.value > 0 &&
      (r.height / 100) * opts.plotH >= 15 &&
      (r.width / 100) * opts.plotW >= 14
    ) {
      out.push({ k: `v:${r.key}`, c: 'cs-bar-val', s: box, t: opts.fmt(r.value, r.index ?? 0) });
    }
    if (sums && tops && cxs && r.index !== undefined && r.index >= 0 && r.index < opts.xCount && (r.value ?? 0) > 0) {
      sums[r.index] += r.value!;
      if (r.y < tops[r.index]) tops[r.index] = r.y;
      cxs[r.index] = r.x + r.width / 2;
    }
  }
  if (sums && tops && cxs) {
    for (let i = 0; i < opts.xCount; i++) {
      if (cxs[i] >= 0 && sums[i] > 0) {
        out.push({ k: `t:${i}`, c: 'cs-bar-tot', s: `left:${cxs[i]}%;top:${tops[i]}%`, t: opts.fmt(sums[i], i) });
      }
    }
  }
  return out;
}
