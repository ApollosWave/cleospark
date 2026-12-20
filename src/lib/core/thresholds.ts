import { clamp } from './num.js';
import type { NumericScale } from './scales.js';
import type { SeriesSpec, ThresholdSpec } from './types.js';

export function classifyThreshold(
  value: number,
  prev: number | null,
  thresholds: ReadonlyArray<ThresholdSpec>,
  baseColor: string,
  series: SeriesSpec,
  axis: 'x' | 'y' = 'y'
): string {
  let hiV = -Infinity;
  let hiC: string | null = null;
  let loV = Infinity;
  let loC: string | null = null;

  for (const t of thresholds) {
    if ((t.axis ?? 'y') !== axis) continue;
    if (t.classifyBand) return t.classifyBand(value, prev, series);
    if (!t.color) continue;
    const dir = t.direction ?? 'above';
    if (dir === 'above' && value >= t.value && (hiC === null || t.value >= hiV)) {
      hiV = t.value;
      hiC = t.color;
    } else if (dir === 'below' && value <= t.value && (loC === null || t.value <= loV)) {
      loV = t.value;
      loC = t.color;
    }
  }
  return hiC ?? loC ?? baseColor;
}

export function thresholdGradientStops(
  thresholds: ReadonlyArray<ThresholdSpec>,
  yScale: NumericScale,
  baseColor: string
): Array<{ offset: number; color: string }> {
  const yTh = thresholds.filter((t) => t.axis !== 'x' && (t.color !== undefined || t.classifyBand !== undefined));
  const [r0, r1] = yScale.range;
  const rMin = Math.min(r0, r1);
  const rSpan = Math.abs(r1 - r0);
  if (!yTh.length || !rSpan) {
    return [
      { offset: 0, color: baseColor },
      { offset: 100, color: baseColor }
    ];
  }

  const cuts = new Set([0, 100]);
  for (const t of yTh) {
    if (Number.isFinite(t.value)) {
      cuts.add(clamp(Math.round(((yScale(t.value) - rMin) / rSpan) * 100 * 1000) / 1000, 0, 100));
    }
  }
  const sorted = [...cuts].sort((a, b) => a - b);
  const dummy: SeriesSpec = { id: '', y: [] };
  const stops: Array<{ offset: number; color: string }> = [];

  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    const color = classifyThreshold(yScale.invert(rMin + ((a + b) / 200) * rSpan), null, yTh, baseColor, dummy);
    const prev = stops[stops.length - 1];
    if (prev && prev.color === color) prev.offset = b;
    else stops.push({ offset: a, color }, { offset: b, color });
  }
  return stops;
}
