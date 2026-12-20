import { isFin } from './num.js';
import type { ColumnarData, SummaryStats } from './types.js';

export interface StackedSeries {
  id: string;
  y0: number[];
  y1: number[];
}

export interface WaterfallBar {
  index: number;
  start: number;
  end: number;
  value: number;
  isTotal?: boolean;
}

export function stackSeries(data: ColumnarData, mode: 'normal' | 'percent' = 'normal'): StackedSeries[] {
  const vis = data.series.filter((s) => s.visible !== false);
  const cols = data.x.length;
  const pct = mode === 'percent';
  const out: StackedSeries[] = vis.map((s) => ({ id: s.id, y0: new Array<number>(cols), y1: new Array<number>(cols) }));

  for (let i = 0; i < cols; i++) {
    let total = 0;
    if (pct) {
      for (const s of vis) {
        const v = s.y[i];
        if (isFin(v)) total += Math.abs(v);
      }
    }
    let pos = 0;
    let neg = 0;
    vis.forEach((s, k) => {
      const raw = s.y[i];
      const num = isFin(raw) ? raw : 0;
      const val = pct ? (total ? (num / total) * 100 : 0) : num;
      if (val >= 0) {
        out[k].y0[i] = pos;
        out[k].y1[i] = pos += val;
      } else {
        out[k].y0[i] = neg;
        out[k].y1[i] = neg += val;
      }
    });
  }
  return out;
}

export function waterfallLayout(values: ReadonlyArray<number>, totals?: ReadonlyArray<number>): WaterfallBar[] {
  const totalSet = new Set(totals ?? []);
  let run = 0;
  return values.map((raw, i) => {
    const v = Number.isFinite(raw) ? raw : 0;
    if (totalSet.has(i)) {
      if (i === 0 && v !== 0) run = v;
      return { index: i, start: 0, end: run, value: run, isTotal: true };
    }
    const start = run;
    run += v;
    return { index: i, start, end: run, value: v };
  });
}

function runningSum(vals: ReadonlyArray<number | null | undefined>): Array<number | null> {
  let sum = 0;
  let seen = false;
  return vals.map((v) => {
    if (!isFin(v)) return seen ? sum : null;
    seen = true;
    sum += v;
    return sum;
  });
}

export function cumulative(data: ColumnarData): ColumnarData {
  return {
    x: data.x,
    series: data.series.map((s) => ({
      ...s,
      y: runningSum(s.y),
      ...(s.comparison ? { comparison: runningSum(s.comparison) } : {})
    }))
  };
}

export function summaryStats(values: ReadonlyArray<number | null | undefined>): SummaryStats {
  let count = 0;
  let sum = 0;
  let min = Infinity;
  let max = -Infinity;
  let latest: number | null = null;
  for (const v of values) {
    if (!isFin(v)) continue;
    count++;
    sum += v;
    if (v < min) min = v;
    if (v > max) max = v;
    latest = v;
  }
  return count
    ? { latest, min, max, mean: sum / count, count }
    : { latest: null, min: null, max: null, mean: null, count: 0 };
}
