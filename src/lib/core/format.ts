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
  const totalCents = Math.trunc(value);
  const neg = totalCents < 0;
  const absCents = Math.abs(totalCents);
  const whole = Math.trunc(absCents / 100);
  const cents = String(absCents % 100).padStart(2, '0');
  const fmt = getNumberFormatter(locale, `cur|${currency}|2`, {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
  let hasMinus = false;
  let out = '';
  for (const part of fmt.formatToParts(neg ? -whole : whole)) {
    if (part.type === 'minusSign') hasMinus = true;
    out += part.type === 'fraction' ? cents : part.value;
  }
  return neg && !hasMinus ? `-${out}` : out;
}

export function formatSI(value: number, decimals = 1): string {
  if (!Number.isFinite(value)) return '—';
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  const fmt = (n: number): string => n.toFixed(decimals).replace(/\.0+$/, '');
  for (const [m, u] of [
    [1e12, 'T'],
    [1e9, 'B'],
    [1e6, 'M'],
    [1e3, 'k']
  ] as const) {
    if (abs >= m) return `${sign}${fmt(abs / m)}${u}`;
  }
  const f = fmt(abs);
  return f === '0' ? '0' : `${sign}${f}`;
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
