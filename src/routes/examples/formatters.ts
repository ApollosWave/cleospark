import { formatSI, formatValue } from '$lib/core/format.js';
import { formatUtcTick } from '$lib/core/ticks.js';
import type { ColumnarData, XDatum } from '$lib/core/types.js';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const dayTs = (idx: number): number => Date.UTC(2026, 0, 1 + idx);

export const days14: ReadonlyArray<number> = Array.from({ length: 14 }, (_, i) => dayTs(i));

export const fmtMonthX = (v: XDatum): string => {
  const n = Number(v);
  const yr = Math.floor(n);
  const mo = Math.min(11, Math.max(0, Math.round((n - yr) * 12)));
  return `${MONTHS[mo]} ${yr}`;
};

export const fmtDay = (v: XDatum): string =>
  formatUtcTick(typeof v === 'number' ? v : Date.parse(String(v)), 14 * 86400e3);

export const fmtUsdCents = (v: number): string =>
  formatValue(v, { kind: 'currency', currency: 'USD', minorUnits: true });

export const fmtFx = (v: number): string => formatValue(v, { kind: 'fx', decimals: 4 });

export const fmtUsd = (v: number): string => `$${v.toLocaleString('en-US')}`;

export const fmtUsdSI = (v: number): string => `$${formatSI(v, 1)}`;

export const fmtSec1 = (v: XDatum): string => `${Number(v).toFixed(1)}s`;

export const fmtUsdRound = (v: number): string => `$${Math.round(v).toLocaleString('en-US')}`;

export const emptyData: ColumnarData = { x: [], series: [] };
