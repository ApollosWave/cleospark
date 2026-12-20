import type { AxisTickSpec } from './types.js';

const formatCache = new Map<string, Intl.DateTimeFormat>();

const DAY = 864e5;
const YEAR = 365 * DAY;
const NICE_FACTORS = [1, 2, 2.5, 5, 10];
// Positive = seconds; negative = UTC calendar months.
const TIME_STEPS = [
  1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 10800, 14400, 21600, 43200, 86400, 172800, 604800, -1,
  -2, -3, -6, -12
];

const D2 = '2-digit' as const;
const HM: Intl.DateTimeFormatOptions = { hour: D2, minute: D2, hourCycle: 'h23' };
const FMT_OPTS: ReadonlyArray<Intl.DateTimeFormatOptions> = [
  { ...HM, second: D2 },
  HM,
  { month: 'short', day: 'numeric' },
  { month: 'short', year: 'numeric' },
  { year: 'numeric' }
];

const normRange = (a: number, b: number): [number, number] | null =>
  Number.isFinite(a - b) ? (a < b ? [a, b] : [b, a]) : null;

const resolveTarget = (count: number, w?: number): number => {
  const t = Math.max(2, Math.round(Number.isFinite(count) ? count : 5));
  return w !== undefined && Number.isFinite(w) ? Math.min(t, Math.max(2, Math.floor(w / 72))) : t;
};

const prec = (s: number): number => 10 ** Math.max(0, -Math.floor(Math.log10(s)) + 2);
const roundBy = (v: number, f: number): number => Math.round(v * f) / f || 0;

function stepDown(raw: number, factors: readonly number[], gen: (step: number) => number[]): number[] {
  let exp = Math.floor(Math.log10(raw));
  let mag = 10 ** exp;
  let i = factors.findIndex((f) => raw / mag <= f);
  if (i < 0) i = factors.length - 1;
  for (let a = 0; a < 7; a++) {
    const out = gen(factors[i] * mag);
    if (out.length >= 2) return out;
    if (i > 0) i--;
    else {
      mag = 10 ** --exp;
      i = factors.length - 2;
    }
  }
  return [];
}

const stepMs = (s: number): number => (s > 0 ? s * 1000 : -s * 30 * DAY);

function collectTime(lo: number, hi: number, s: number): number[] {
  const out: number[] = [];
  if (s < 0) {
    const d = new Date(lo);
    const step = -s;
    let m = Math.floor((d.getUTCFullYear() * 12 + d.getUTCMonth()) / step) * step;
    for (let t = Date.UTC(1970, m - 23640, 1); t <= hi; ) {
      if (t >= lo) out.push(t);
      m += step;
      t = Date.UTC(1970, m - 23640, 1);
    }
    return out;
  }
  const ms = s * 1000;
  const off = s === 604800 ? 4 * DAY : 0;
  for (let t = Math.ceil((lo - off) / ms) * ms + off; t <= hi; t += ms) out.push(t);
  return out;
}

export function niceTicks(min: number, max: number, count = 5, axisWidthPx?: number): number[] {
  const r = normRange(min, max);
  if (!r) return [];
  const [lo, hi] = r;
  if (lo === hi) return [lo];
  const target = resolveTarget(count, axisWidthPx);

  const ticks = stepDown((hi - lo) / (target - 1), NICE_FACTORS, (step) => {
    const f = prec(step);
    const eps = step * 1e-10;
    const end = Math.floor((hi + eps) / step) * step;
    const out: number[] = [];
    for (let v = Math.ceil((lo - eps) / step) * step; v <= end + eps; v += step) out.push(roundBy(v, f));
    return out;
  });
  if (ticks.length >= 2) return ticks;
  const f = prec(hi - lo);
  return [roundBy(lo, f), roundBy(hi, f)];
}

export function logTicks(min: number, max: number, maxCount = 6): number[] {
  const r = normRange(min, max);
  if (!r || r[0] <= 0) return [];
  const [lo, hi] = r;
  if (lo === hi) return [lo];
  const lim = Number.isFinite(maxCount) ? Math.max(2, Math.round(maxCount)) : 6;
  const e0 = Math.floor(Math.log10(lo));
  const e1 = Math.ceil(Math.log10(hi));
  const pick = (ms: number[]): number[] => {
    const out: number[] = [];
    for (let e = e0; e <= e1; e++) {
      for (const m of ms) {
        const v = +`${m}e${e}`;
        if (v >= lo * (1 - 1e-10) && v <= hi * (1 + 1e-10)) out.push(v);
      }
    }
    return out;
  };
  const stride = (ts: number[]): number[] => ts.filter((_, i) => !(i % Math.ceil(ts.length / lim)));
  const dec = pick([1]);
  if (dec.length > lim) return stride(dec);
  const s125 = pick([1, 2, 5]);
  for (const cand of [s125, dec, pick([1, 5])]) {
    if (cand.length >= 2 && cand.length <= lim) return cand;
  }
  return s125.length >= 2 ? stride(s125) : niceTicks(lo, hi, lim);
}

export function timeTicks(minMs: number, maxMs: number, count = 5, axisWidthPx?: number): number[] {
  const r = normRange(minMs, maxMs);
  if (!r) return [];
  const [lo, hi] = r;
  if (lo === hi) return [lo];
  const target = resolveTarget(count, axisWidthPx);
  const span = hi - lo;
  if (span < 1000) return niceTicks(lo, hi, target);

  const raw = span / (target - 1);
  if (raw > YEAR) {
    const yr = stepDown(raw / (365.25 * DAY), [1, 2, 5, 10], (y) =>
      y >= 1 ? collectTime(lo, hi, -Math.round(y) * 12) : []
    );
    if (yr.length >= 2) return yr;
  }

  let idx = TIME_STEPS.findIndex((s) => stepMs(s) >= raw);
  if (idx < 0) idx = TIME_STEPS.length - 1;
  else if (idx > 0 && raw / stepMs(TIME_STEPS[idx - 1]) < stepMs(TIME_STEPS[idx]) / raw) idx--;

  for (let i = idx; i >= 0; i--) {
    const ticks = collectTime(lo, hi, TIME_STEPS[i]);
    if (ticks.length >= 2) return ticks;
  }
  return niceTicks(lo, hi, target);
}

export function formatUtcTick(ms: number, spanMs: number, locale = 'en-US', timeZone = 'UTC'): string {
  const s = Math.abs(spanMs);
  const b = s < 6e4 ? 0 : s < DAY ? 1 : s < 60 * DAY ? 2 : s < 2 * YEAR ? 3 : 4;
  const key = `${locale}|${timeZone}|${b}`;
  let fmt = formatCache.get(key);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat(locale, { ...FMT_OPTS[b], timeZone });
    formatCache.set(key, fmt);
  }
  return fmt.format(ms);
}

export function resolveAxisTicks(ticks: ReadonlyArray<number | AxisTickSpec> | undefined): AxisTickSpec[] | null {
  if (!ticks?.length) return null;
  const out: AxisTickSpec[] = [];
  for (const t of ticks) {
    const spec = typeof t === 'number' ? { value: t } : t;
    if (Number.isFinite(spec.value)) out.push(spec);
  }
  return out.length ? out : null;
}
