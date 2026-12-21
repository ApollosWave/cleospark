import type { HistogramBin } from './types.js';

export function binValues(
  values: ReadonlyArray<number>,
  opts?: { count?: number; min?: number; max?: number; thresholds?: ReadonlyArray<number> }
): HistogramBin[] {
  const valid = values.filter((v) => Number.isFinite(v));

  if (opts?.thresholds && opts.thresholds.length > 0) {
    const edges = [...new Set(opts.thresholds.filter((e) => Number.isFinite(e)))].sort((a, b) => a - b);
    if (edges.length < 2) return [];
    const bins: HistogramBin[] = [];
    for (let i = 0; i < edges.length - 1; i++) {
      bins.push({ from: edges[i], to: edges[i + 1], count: 0 });
    }
    const lastIdx = bins.length - 1;
    const minEdge = edges[0];
    const maxEdge = edges[edges.length - 1];
    for (const v of valid) {
      if (v < minEdge || v > maxEdge) continue;
      if (v === maxEdge) {
        bins[lastIdx].count++;
        continue;
      }
      for (let i = 0; i < bins.length; i++) {
        if (v >= bins[i].from && v < bins[i].to) {
          bins[i].count++;
          break;
        }
      }
    }
    return bins;
  }

  const hasMin = opts?.min !== undefined && Number.isFinite(opts.min);
  const hasMax = opts?.max !== undefined && Number.isFinite(opts.max);
  if (valid.length === 0 && (!hasMin || !hasMax)) {
    return [];
  }
  let lo = hasMin ? opts!.min! : Number.POSITIVE_INFINITY;
  let hi = hasMax ? opts!.max! : Number.NEGATIVE_INFINITY;
  if (!hasMin || !hasMax) {
    for (const v of valid) {
      if (!hasMin && v < lo) lo = v;
      if (!hasMax && v > hi) hi = v;
    }
  }
  if (lo > hi) return [];
  if (lo === hi) {
    let count = 0;
    for (const v of valid) if (v === lo) count++;
    return [{ from: lo, to: hi, count }];
  }

  const rawCount =
    opts?.count !== undefined && Number.isFinite(opts.count) && opts.count > 0
      ? opts.count
      : Math.ceil(Math.sqrt(valid.length));
  const count = Math.max(1, Math.round(rawCount));
  const step = (hi - lo) / count;
  const bins: HistogramBin[] = Array.from({ length: count }, (_, i) => ({
    from: lo + i * step,
    to: i === count - 1 ? hi : lo + (i + 1) * step,
    count: 0
  }));
  for (const v of valid) {
    if (v < lo || v > hi) continue;
    const idx = Math.min(count - 1, Math.max(0, Math.floor((v - lo) / step)));
    bins[idx].count++;
  }
  return bins;
}
