import { deltaPct } from './format.js';
import { isFin } from './num.js';
import { seriesColor } from './palette.js';
import type { PointContext, SeriesSpec, SliceContext, SliceItem, XDatum } from './types.js';

const validIdx = (i: number, n: number): boolean => Number.isInteger(i) && i >= 0 && i < n;

function makeItem(series: SeriesSpec, idx: number, pointIndex: number): SliceItem | null {
  const y = series.y[pointIndex];
  if (!isFin(y)) return null;
  const raw = series.comparison ? series.comparison[pointIndex] : undefined;
  const comparison = isFin(raw) ? raw : null;
  return {
    series,
    y,
    pointIndex,
    color: seriesColor(idx, series.color),
    comparison,
    deltaPct: comparison === null ? null : deltaPct(y, comparison)
  };
}

export function buildSliceContext(
  x: ReadonlyArray<XDatum>,
  series: ReadonlyArray<SeriesSpec>,
  pointIndex: number
): SliceContext | null {
  if (!validIdx(pointIndex, x.length)) return null;
  const items: SliceItem[] = [];
  const missing: string[] = [];
  series.forEach((s, i) => {
    const it = makeItem(s, i, pointIndex);
    if (it) items.push(it);
    else missing.push(s.label ?? s.id);
  });
  return { mode: 'slice', x: x[pointIndex], pointIndex, items, missing };
}

export function buildPointContext(
  x: ReadonlyArray<XDatum>,
  series: SeriesSpec,
  pointIndex: number,
  seriesIndex = 0
): PointContext | null {
  if (!validIdx(pointIndex, x.length)) return null;
  const it = makeItem(series, seriesIndex, pointIndex);
  return it ? { mode: 'point', x: x[pointIndex], ...it } : null;
}
