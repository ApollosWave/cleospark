import { safeColor } from './escape.js';
import { isFin } from './num.js';

export const SERIES_COLORS: readonly string[] = /*#__PURE__*/ (() =>
  '13acf0 10b981 0d9488 f59e0b 2a6f97 d94e28 c93b3b 475569'
    .split(' ')
    .map((h, i) => `var(--cs-series-${i + 1}, #${h})`))();

export type StatusKind = 'good' | 'warn' | 'poor' | 'unknown';

export const STATUS_COLORS: Readonly<Record<StatusKind, string>> = {
  good: 'var(--cs-good, #078d4e)',
  warn: 'var(--cs-warn, #f59e0b)',
  poor: 'var(--cs-poor, #c93b3b)',
  unknown: 'var(--cs-axis, #94a3b8)'
};

export function seriesColor(index: number, explicit?: string): string {
  return safeColor(explicit, SERIES_COLORS[isFin(index) ? ((Math.trunc(index) % 8) + 8) % 8 : 0]);
}
