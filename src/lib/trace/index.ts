import { escapeAttr, escapeHtml } from '../core/escape.js';
import {
  formatDurationMs,
  formatOffsetMs,
  isErrorStatus,
  layoutTrace,
  TRACE_KIND_COLORS,
  traceSpanColor,
  type TraceLayout,
  type TraceLayoutOptions,
  type TraceLayoutRow,
  type TraceSpan
} from '../core/presets/trace.js';

export { formatDurationMs, formatOffsetMs, layoutTrace, TRACE_KIND_COLORS, traceSpanColor };
export type { TraceLayout, TraceLayoutOptions, TraceLayoutRow, TraceSpan };

export interface TraceRenderOptions extends TraceLayoutOptions {
  ariaLabel?: string;
  emptyText?: string;
  showDetails?: boolean;
  className?: string;
}

const GRID_COLS = 'clamp(140px,34%,280px) minmax(100px,1fr) 76px';
const ROW_STYLE = `display:grid;grid-template-columns:${GRID_COLS};align-items:center;gap:8px;padding:3px 6px`;
const TRACK_STYLE =
  'position:relative;display:block;height:14px;border-radius:3px;' +
  'background:var(--cs-surface,#f8fafc);overflow:hidden';
const NUM_STYLE = 'text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap';
const DUR_STYLE = `${NUM_STYLE};color:var(--cs-text,#0f172a)`;
const LABEL_BASE_STYLE = 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--cs-text,#0f172a)';
const META_STYLE = 'padding:4px 6px;max-width:260px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap';

function renderDetailsTable(rows: ReadonlyArray<TraceLayoutRow>): string {
  const head =
    '<thead><tr>' +
    '<th scope="col" style="text-align:left;padding:4px 6px">Span</th>' +
    '<th scope="col" style="text-align:left;padding:4px 6px">Kind</th>' +
    '<th scope="col" style="text-align:right;padding:4px 6px">Offset</th>' +
    '<th scope="col" style="text-align:right;padding:4px 6px">Duration</th>' +
    '<th scope="col" style="text-align:left;padding:4px 6px">Status</th>' +
    '<th scope="col" style="text-align:left;padding:4px 6px">Details</th>' +
    '</tr></thead>';

  const body = rows
    .map((row) => {
      const { span, offsetMs } = row;
      const statusText = span.status === undefined || span.status === null ? '' : String(span.status);
      const errStyle = isErrorStatus(span.status)
        ? 'color:var(--cs-poor,#c93b3b);font-weight:600'
        : 'color:var(--cs-text-muted,#64748b)';
      const metaText = span.meta ?? '';
      const metaAttr = metaText ? ` title="${escapeAttr(metaText)}"` : '';
      const kindText = escapeHtml(span.kind ?? 'internal');
      return (
        '<tr>' +
        `<td style="padding:4px 6px">${escapeHtml(span.label)}</td>` +
        `<td style="padding:4px 6px;color:var(--cs-text-muted,#64748b)">${kindText}</td>` +
        `<td style="padding:4px 6px;${NUM_STYLE}">${formatOffsetMs(offsetMs)}</td>` +
        `<td style="padding:4px 6px;${NUM_STYLE}">${formatDurationMs(span.durationMs)}</td>` +
        `<td style="padding:4px 6px;${errStyle}">${escapeHtml(statusText)}</td>` +
        `<td style="${META_STYLE}"${metaAttr}>${escapeHtml(metaText)}</td>` +
        '</tr>'
      );
    })
    .join('');

  return (
    '<table class="cs-trace-details" ' +
    'style="width:100%;border-collapse:collapse;margin-top:8px;font-size:11px">' +
    `${head}<tbody>${body}</tbody></table>`
  );
}

export function renderTraceWaterfall(spans: ReadonlyArray<TraceSpan>, opts: TraceRenderOptions = {}): string {
  const { ariaLabel = 'Trace waterfall', emptyText = 'No trace spans', showDetails = false, className } = opts;
  const cls = className ? `cs-root cs-trace ${escapeAttr(className)}` : 'cs-root cs-trace';
  const layout = layoutTrace(spans, opts);

  if (layout.rows.length === 0) {
    return (
      `<div class="${cls}" role="region" aria-label="${escapeAttr(ariaLabel)}">` +
      `<div class="cs-trace-state">${escapeHtml(emptyText)}</div></div>`
    );
  }

  const axisEnd = formatDurationMs(layout.totalMs);
  const header =
    `<div class="cs-trace-header" style="${ROW_STYLE};font-size:11px;color:var(--cs-text-muted,#64748b)">` +
    '<span>Span</span>' +
    `<span style="display:flex;justify-content:space-between"><span>0.00ms</span><span>${axisEnd}</span></span>` +
    '<span style="text-align:right">Duration</span></div>';

  const rowsHtml = layout.rows
    .map((row) => {
      const { span, depth, leftPct, widthPct } = row;
      const color = traceSpanColor(span);
      const indent = Math.min(depth, 8) * 14;
      const kindAttr = span.kind ? ` data-kind="${escapeAttr(span.kind)}"` : '';
      const hasStatus = span.status !== undefined && span.status !== null;
      const statusAttr = hasStatus ? ` data-status="${escapeAttr(String(span.status))}"` : '';
      const barStyle =
        `position:absolute;top:2px;bottom:2px;left:${leftPct.toFixed(3)}%;` +
        `width:${widthPct.toFixed(3)}%;background:${color};border-radius:2px`;
      const metaAttr = span.meta ? ` title="${escapeAttr(span.meta)}"` : '';
      const labelStyle = `${LABEL_BASE_STYLE};padding-left:${indent}px`;
      const rowAttrs = `data-span-id="${escapeAttr(span.id)}" data-depth="${depth}"${kindAttr}${statusAttr}`;
      return (
        `<div class="cs-trace-row" ${rowAttrs} style="${ROW_STYLE}">` +
        `<span class="cs-trace-label" style="${labelStyle}"${metaAttr}>${escapeHtml(span.label)}</span>` +
        `<span class="cs-trace-track" style="${TRACK_STYLE}">` +
        `<span class="cs-trace-bar" style="${barStyle}"></span></span>` +
        `<span class="cs-trace-duration" style="${DUR_STYLE}">${formatDurationMs(span.durationMs)}</span>` +
        '</div>'
      );
    })
    .join('');

  const detailsHtml = showDetails ? renderDetailsTable(layout.rows) : '';
  const rootStyle = 'font-size:12px;font-variant-numeric:tabular-nums';

  return (
    `<div class="${cls}" role="region" aria-label="${escapeAttr(ariaLabel)}" style="${rootStyle}">` +
    `${header}<div class="cs-trace-rows">${rowsHtml}</div>${detailsHtml}</div>`
  );
}
