import { clamp, isFin } from './num.js';
import type { AxisConfig, ScaleType, SeriesSpec, XDatum, ZoomRange } from './types.js';

export interface NumericScale {
  (value: number): number;
  invert(px: number): number;
  domain: readonly [number, number];
  range: readonly [number, number];
}

export interface BandScale {
  (value: string): number;
  bandwidth: number;
  step: number;
  domain: readonly string[];
  range: readonly [number, number];
}

export const toEpochMs = (v: XDatum): number => (v instanceof Date ? +v : typeof v === 'string' ? Date.parse(v) : v);

function makeNumeric(
  domain: readonly [number, number],
  range: readonly [number, number],
  clamped: boolean,
  log: boolean
): NumericScale {
  const [d0, d1] = domain;
  const [r0, r1] = range;
  if (log && !(d0 > 0 && d1 > 0)) throw new RangeError(`Log domain > 0: [${d0}, ${d1}]`);
  const a0 = log ? Math.log(d0) : d0;
  const span = (log ? Math.log(d1) : d1) - a0;
  const rSpan = r1 - r0;
  const mid = (r0 + r1) / 2;

  const scale = ((v: number): number => {
    if (!span) return mid;
    if (log && !(v > 0)) return clamped ? (d0 <= d1 ? r0 : r1) : NaN;
    const t = ((log ? Math.log(v) : v) - a0) / span;
    return r0 + (clamped ? clamp(t, 0, 1) : t) * rSpan;
  }) as NumericScale;

  scale.invert = (px: number): number => {
    if (!span || !rSpan) return d0;
    const u = (px - r0) / rSpan;
    const out = a0 + (clamped ? clamp(u, 0, 1) : u) * span;
    return log ? Math.exp(out) : out;
  };
  scale.domain = domain;
  scale.range = range;
  return scale;
}

export const createLinearScale = (
  domain: readonly [number, number],
  range: readonly [number, number],
  opts?: { clamp?: boolean }
): NumericScale => makeNumeric(domain, range, Boolean(opts?.clamp), false);

export const createLogScale = (
  domain: readonly [number, number],
  range: readonly [number, number],
  opts?: { clamp?: boolean }
): NumericScale => makeNumeric(domain, range, Boolean(opts?.clamp), true);

export const createTimeScale = createLinearScale;

export const createScale = (
  type: ScaleType | undefined,
  domain: readonly [number, number],
  range: readonly [number, number],
  opts?: { clamp?: boolean }
): NumericScale => makeNumeric(domain, range, Boolean(opts?.clamp), type === 'log');

const DATE_RE = /\d{4}[-/]\d|^[a-z]+ \d+,? \d{4}|^\d+ [a-z]+ \d{4}/i;

export function inferXScaleType(values: ReadonlyArray<XDatum>, explicit?: ScaleType): ScaleType {
  if (explicit) return explicit;
  const x0 = values[0];
  return x0 instanceof Date
    ? 'time'
    : typeof x0 === 'string'
      ? values.every((v) => typeof v === 'string' && DATE_RE.test(v) && isFin(toEpochMs(v)))
        ? 'time'
        : 'band'
      : 'linear';
}

export function createBandScale(values: readonly string[], range: readonly [number, number], padding = 0.1): BandScale {
  const seen = new Map<string, number>();
  const domain: string[] = [];
  for (const v of values) {
    if (!seen.has(v)) {
      seen.set(v, domain.length);
      domain.push(v);
    }
  }
  const [r0, r1] = range;
  const p = clamp(padding, 0, 0.99);
  const step = domain.length ? (r1 - r0) / domain.length : 0;
  const start = r0 + (step * p) / 2;
  const scale = ((v: string): number => {
    const idx = seen.get(v);
    return idx === undefined ? NaN : start + idx * step;
  }) as BandScale;
  scale.bandwidth = step * (1 - p);
  scale.step = step;
  scale.domain = domain;
  scale.range = range;
  return scale;
}

export interface ResolveYDomainOpts {
  stacked?: boolean;
  stackMode?: 'normal' | 'percent';
  includeZero?: boolean;
  pad?: number;
  defaultAxisId?: string;
}

export function resolveYDomain(
  series: ReadonlyArray<SeriesSpec>,
  xIndices: ReadonlyArray<number>,
  cfg?: AxisConfig,
  opts?: ResolveYDomainOpts
): readonly [number, number] {
  const { scale, id } = cfg ?? {};
  const { stacked, stackMode, includeZero, pad = 0, defaultAxisId = 'default' } = opts ?? {};
  const isLog = scale === 'log';
  const ok = (v?: number) => (isLog && (v ?? 1) <= 0 ? undefined : v);
  const [min, max, softMin, softMax] = [ok(cfg?.min), ok(cfg?.max), ok(cfg?.softMin), ok(cfg?.softMax)];
  if (stacked && stackMode === 'percent') return [min ?? (isLog ? 1 : 0), max ?? 100];
  const active = series.filter((s) => s.visible !== false && (id === undefined || (s.yAxisId ?? defaultAxisId) === id));

  let lo = Infinity;
  let hi = -Infinity;
  const scan = (v: number | null | undefined): void => {
    if (!isFin(v) || (isLog && v <= 0)) return;
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  };

  if (stacked) {
    for (const idx of xIndices) {
      let pos = 0;
      let neg = 0;
      let any = false;
      for (const s of active) {
        const v = s.y[idx];
        if (!isFin(v) || (isLog && v <= 0)) continue;
        any = true;
        if (v >= 0) {
          pos += v;
          if (isLog) scan(v);
        } else neg += v;
      }
      if (any) {
        scan(neg);
        scan(pos);
      }
    }
  } else {
    for (const s of active) {
      for (const idx of xIndices) {
        scan(s.y[idx]);
        scan(s.comparison?.[idx]);
        scan(s.bandLower?.[idx]);
        scan(s.bandUpper?.[idx]);
      }
    }
  }

  if (!isFin(lo - hi)) return [min ?? (isLog ? 1 : 0), max ?? (isLog ? 10 : 1)];
  if (includeZero && !isLog) {
    lo = Math.min(lo, 0);
    hi = Math.max(hi, 0);
  }
  if (softMin != null) lo = Math.min(lo, softMin);
  if (softMax != null) hi = Math.max(hi, softMax);
  if (pad > 0 && !isLog && hi > lo) {
    const d = (hi - lo) * pad;
    const pin = Boolean(includeZero || stacked);
    if (!(pin && lo === 0) && min == null) lo -= d;
    if (!(pin && hi === 0) && max == null) hi += d;
  }
  if (min != null) lo = min;
  if (max != null) hi = max;

  if (lo === hi && min == null && max == null) {
    if (isLog) return [lo * 0.5, hi * 2];
    const d = Math.abs(lo) * 0.1;
    return lo ? [lo - d, hi + d] : [0, 1];
  }
  return [lo, hi];
}

export function resolveXIndices(
  x: ReadonlyArray<XDatum>,
  zoomRange: ZoomRange | null,
  scaleType?: ScaleType
): number[] {
  if (!zoomRange) return x.map((_, i) => i);
  const lo = Math.min(zoomRange[0], zoomRange[1]);
  const hi = Math.max(zoomRange[0], zoomRange[1]);
  const out: number[] = [];
  for (let i = 0; i < x.length; i++) {
    const pos = scaleType === 'band' ? i : toEpochMs(x[i]);
    if (pos >= lo && pos <= hi) out.push(i);
  }
  return out;
}
