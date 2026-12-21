import { isFin } from './num.js';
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
const YR = 'numeric' as const;
const HM: Intl.DateTimeFormatOptions = { hour: D2, minute: D2, hourCycle: 'h23' };
const FMT_OPTS: ReadonlyArray<Intl.DateTimeFormatOptions> = [
  { ...HM, second: D2 },
  HM,
  { month: 'short', day: YR },
  { month: 'short', year: YR },
  { year: YR },
  { month: 'short', day: YR, ...HM }
];

const normRange = (a: number, b: number): [number, number] | null => (isFin(a - b) ? (a < b ? [a, b] : [b, a]) : null);

const resolveTarget = (count: number, w?: number): number => {
  const t = Math.max(2, Math.round(isFin(count) ? count : 5));
  return isFin(w) ? Math.min(t, Math.max(2, Math.floor(w / 72))) : t;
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

const getFmt = (k: string, loc: string, o: Intl.DateTimeFormatOptions): Intl.DateTimeFormat => {
  let f = formatCache.get(k);
  if (!f) {
    f = new Intl.DateTimeFormat(loc, o);
    formatCache.set(k, f);
  }
  return f;
};

const tzOff = (ms: number, tz: string): number => {
  const s = Math.floor(ms / 1e3) * 1e3;
  const f = getFmt(`z|${tz}`, 'en-US', { ...FMT_OPTS[0], year: YR, month: D2, day: D2, timeZone: tz });
  return Date.parse(`${f.format(s)} GMT`) - s;
};

function collectTime(lo: number, hi: number, s: number, tz: string): number[] {
  const off = (x: number): number => (tz === 'UTC' ? 0 : tzOff(x, tz));
  const o0 = off(lo);
  const o1 = off(hi);
  const a = lo + Math.min(o0, o1);
  const b = hi + Math.max(o0, o1);
  const out: number[] = [];
  const add = (w: number): void => {
    const t = w - off(w - off(w));
    if (t >= lo && t <= hi && out[out.length - 1] !== t) out.push(t);
  };
  if (s < 0) {
    const d = new Date(a);
    let m = Math.floor((d.getUTCFullYear() * 12 + d.getUTCMonth()) / -s) * -s;
    for (; ; m -= s) {
      const t = Date.UTC(1970, m - 23640, 1);
      if (t > b) break;
      if (t >= a) add(t);
    }
  } else {
    const ms = s * 1e3;
    const base = s === 604800 ? 4 * DAY : 0;
    for (let t = Math.ceil((a - base) / ms) * ms + base; t <= b; t += ms) add(t);
  }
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
  const lim = isFin(maxCount) ? Math.max(2, Math.round(maxCount)) : 6;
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

export function timeTicks(minMs: number, maxMs: number, count = 5, axisWidthPx?: number, timeZone = 'UTC'): number[] {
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
      y >= 1 ? collectTime(lo, hi, -Math.round(y) * 12, timeZone) : []
    );
    if (yr.length >= 2) return yr;
  }

  let idx = TIME_STEPS.findIndex((s) => stepMs(s) >= raw);
  if (idx < 0) idx = TIME_STEPS.length - 1;
  else if (idx > 0 && raw / stepMs(TIME_STEPS[idx - 1]) < stepMs(TIME_STEPS[idx]) / raw) idx--;

  for (let i = idx; i >= 0; i--) {
    const ticks = collectTime(lo, hi, TIME_STEPS[i], timeZone);
    if (ticks.length >= 2) return ticks;
  }
  return niceTicks(lo, hi, target);
}

export function formatUtcTick(ms: number, spanMs: number, locale = 'en-US', timeZone = 'UTC'): string {
  const s = Math.abs(spanMs);
  const b =
    s < 6e4
      ? 0
      : s < DAY
        ? 1
        : s < 4 * DAY && formatUtcTick(ms, 6e4, 'en-US', timeZone) !== '00:00'
          ? 5
          : s < 60 * DAY
            ? 2
            : s < 2 * YEAR
              ? 3
              : 4;
  return getFmt(`${locale}|${timeZone}|${b}`, locale, { ...FMT_OPTS[b], timeZone }).format(ms);
}

export function resolveAxisTicks(ticks: ReadonlyArray<number | AxisTickSpec> | undefined): AxisTickSpec[] | null {
  if (!ticks?.length) return null;
  const out: AxisTickSpec[] = [];
  for (const t of ticks) {
    const spec = typeof t === 'number' ? { value: t } : t;
    if (isFin(spec.value)) out.push(spec);
  }
  return out.length ? out : null;
}
