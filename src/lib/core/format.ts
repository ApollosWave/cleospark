import { isFin } from './num.js';
import type { FormatPreset } from './types.js';

const numberCache = new Map<string, Intl.NumberFormat>();

function getNumberFormatter(locale: string, key: string, options: Intl.NumberFormatOptions): Intl.NumberFormat {
  const cacheKey = `${locale}|${key}`;
  let fmt = numberCache.get(cacheKey);
  if (!fmt) {
    fmt = new Intl.NumberFormat(locale, options);
    numberCache.set(cacheKey, fmt);
  }
  return fmt;
}

function formatMinorUnitsCurrency(value: number, currency: string, locale: string): string {
  const fmt = getNumberFormatter(locale, `cur|${currency}`, { style: 'currency', currency });
  const d = fmt.resolvedOptions().maximumFractionDigits ?? 2;
  const total = Math.trunc(value);
  if (!d) return fmt.format(total);
  const neg = total < 0;
  const abs = Math.abs(total);
  const scale = 10 ** d;
  const whole = Math.trunc(abs / scale);
  const frac = String(abs % scale).padStart(d, '0');
  let hasMinus = false;
  let out = '';
  for (const part of fmt.formatToParts(neg ? -whole : whole)) {
    if (part.type === 'minusSign') hasMinus = true;
    out += part.type === 'fraction' ? frac : part.value;
  }
  return neg && !hasMinus ? `-${out}` : out;
}

export function formatSI(value: number, decimals = 1): string {
  if (!isFin(value)) return '—';
  let v = Math.abs(value);
  let i = 0;
  while (v >= 1e3 && i < 4) {
    v /= 1e3;
    i++;
  }
  let s = v.toFixed(decimals);
  if (i < 4 && +s >= 1e3) {
    s = (v / 1e3).toFixed(decimals);
    i++;
  }
  s = s.replace(/\.0+$/, '');
  return s === '0' ? '0' : `${value < 0 ? '-' : ''}${s}${i ? 'kMBT'[i - 1] : ''}`;
}

export function formatValue(value: number | null | undefined, preset: FormatPreset): string {
  if (!isFin(value)) return '—';
  const locale = ('locale' in preset ? preset.locale : undefined) ?? 'en-US';
  switch (preset.kind) {
    case 'number': {
      const maxD = preset.decimals ?? 2;
      const minD = preset.decimals ?? 0;
      return getNumberFormatter(locale, `num|${minD}|${maxD}`, {
        minimumFractionDigits: minD,
        maximumFractionDigits: maxD
      }).format(value);
    }
    case 'compact':
      return formatSI(value, preset.decimals ?? 1);
    case 'currency': {
      if (preset.minorUnits) return formatMinorUnitsCurrency(value, preset.currency, locale);
      const d = preset.decimals ?? 2;
      return getNumberFormatter(locale, `cur|${preset.currency}|${d}`, {
        style: 'currency',
        currency: preset.currency,
        minimumFractionDigits: d,
        maximumFractionDigits: d
      }).format(value);
    }
    case 'percent': {
      const d = preset.decimals ?? 1;
      const fmt = getNumberFormatter(locale, `pct|${d}`, { minimumFractionDigits: d, maximumFractionDigits: d });
      return `${fmt.format(value)}%`;
    }
    case 'fx': {
      const d = preset.decimals ?? 4;
      return getNumberFormatter(locale, `fx|${d}`, { minimumFractionDigits: d, maximumFractionDigits: d }).format(
        value
      );
    }
    case 'duration-s':
      return `${value.toFixed(preset.decimals ?? 1)}s`;
    case 'duration-ms':
      return `${value.toFixed(preset.decimals ?? 0)}ms`;
  }
}

export const deltaPct = (cur: number | null | undefined, prev: number | null | undefined): number | null =>
  isFin(cur) && isFin(prev) && prev ? ((cur - prev) / Math.abs(prev)) * 100 : null;

export const formatDelta = (delta: number | null, decimals = 0): string =>
  isFin(delta) ? `${delta > 0 ? '↗ ' : delta < 0 ? '↘ ' : ''}${Math.abs(delta).toFixed(decimals)}%` : '—';
