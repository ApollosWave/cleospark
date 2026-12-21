import type { CohortRow } from '../types.js';

export interface CohortSummary {
  totalSize: number;
  colCount: number;
  summary: Array<number | null>;
}

export interface CohortCellStyle {
  background: string;
  color: string;
  ratio: number;
}

export const isFiniteCohortNum = Number.isFinite as (v: unknown) => v is number;

export function computeCohortSummary(rows: ReadonlyArray<CohortRow>): CohortSummary {
  let totalSize = 0;
  let colCount = 0;
  const valid: CohortRow[] = [];
  for (const r of rows) {
    if (r.values.length > colCount) colCount = r.values.length;
    if (isFiniteCohortNum(r.size) && r.size > 0) {
      totalSize += r.size;
      valid.push(r);
    }
  }

  const summary: Array<number | null> = [];
  for (let c = 0; c < colCount; c++) {
    let w = 0;
    let n = 0;
    for (const r of valid) {
      const v = r.values[c];
      if (isFiniteCohortNum(v)) {
        w += r.size * v;
        n += r.size;
      }
    }
    summary[c] = n > 0 ? w / n : null;
  }

  return { totalSize, colCount, summary };
}

export function cohortCellColors(value: number | null, max = 100): CohortCellStyle {
  if (!isFiniteCohortNum(value) || !isFiniteCohortNum(max) || max <= 0) return { background: '', color: '', ratio: 0 };
  const ratio = value < 0 ? 0 : value > max ? 1 : value / max;
  return {
    background: `rgba(14,132,196,${+(0.08 + ratio * 0.84).toFixed(3)})`,
    color: ratio >= 0.55 ? '#f8fafc' : 'inherit',
    ratio
  };
}

export function formatCohortValue(value: number, decimals = 0): string {
  const f = 10 ** decimals;
  return isFiniteCohortNum(value) ? `${(Math.round(value * f) / f || 0).toFixed(decimals)}%` : '—';
}
