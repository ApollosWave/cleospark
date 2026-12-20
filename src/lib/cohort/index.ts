import { escapeHtml } from '../core/escape.js';
import {
  cohortCellColors,
  computeCohortSummary,
  formatCohortValue,
  isFiniteCohortNum
} from '../core/presets/cohort.js';
import type { CohortRow } from '../core/types.js';

export type { CohortRow };

export interface CohortGridRenderOptions {
  caption?: string;
  cohortLabel?: string;
  sizeLabel?: string;
  summaryLabel?: string;
  periodPrefix?: string;
  periodLabels?: ReadonlyArray<string>;
  showSummary?: boolean;
  max?: number;
  decimals?: number;
  empty?: string;
  className?: string;
}

export function renderCohortGrid(
  rows: ReadonlyArray<CohortRow>,
  {
    caption,
    cohortLabel = 'Cohort',
    sizeLabel = 'Customers',
    summaryLabel = 'All cohorts',
    periodPrefix = 'Month ',
    periodLabels = [],
    showSummary = true,
    max = 100,
    decimals = 0,
    empty = 'No cohort data',
    className
  }: CohortGridRenderOptions = {}
): string {
  const cls = className ? ` ${escapeHtml(className)}` : '';
  if (!rows.length) return `<div class="cs-root cs-cohort-empty-state${cls}">${escapeHtml(empty)}</div>`;
  const { totalSize, colCount, summary } = computeCohortSummary(rows);
  const all: ReadonlyArray<CohortRow & { s?: boolean }> = showSummary
    ? [{ label: summaryLabel, size: totalSize, values: summary, s: true }, ...rows]
    : rows;
  let h = `<th>${escapeHtml(cohortLabel)}</th><th>${escapeHtml(sizeLabel)}</th>`;
  for (let i = 0; i < colCount; i++) h += `<th>${escapeHtml(periodLabels[i] ?? periodPrefix + i)}</th>`;
  let b = '';
  for (const r of all) {
    b +=
      `<tr${r.s ? ' class="cs-cohort-summary"' : ''}>` +
      `<th>${escapeHtml(r.label)}</th><td>${isFiniteCohortNum(r.size) && r.size > 0 ? r.size : 0}</td>`;
    for (let i = 0; i < colCount; i++) {
      const v = r.values[i];
      if (!isFiniteCohortNum(v)) b += '<td class="cs-cohort-empty"></td>';
      else {
        const st = cohortCellColors(v, max);
        b +=
          `<td class="cs-cohort-cell" style="background:${st.background};color:${st.color}">` +
          `${formatCohortValue(v, decimals)}</td>`;
      }
    }
    b += '</tr>';
  }
  return (
    `<div class="cs-root cs-cohort${cls}"><table class="cs-cohort-table">` +
    `${caption ? `<caption>${escapeHtml(caption)}</caption>` : ''}` +
    `<thead><tr>${h}</tr></thead><tbody>${b}</tbody></table></div>`
  );
}
