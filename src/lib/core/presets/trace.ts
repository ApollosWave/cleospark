import { safeColor } from '../escape.js';
import { formatValue } from '../format.js';
import { SERIES_COLORS, STATUS_COLORS } from '../palette.js';

export interface TraceSpan {
  id: string;
  parentId?: string | null;
  label: string;
  kind?: string;
  startMs: number;
  durationMs: number;
  color?: string;
  status?: string | number;
  meta?: string;
}

export interface TraceLayoutRow {
  span: TraceSpan;
  depth: number;
  leftPct: number;
  widthPct: number;
  offsetMs: number;
  hasChildren: boolean;
}

export interface TraceLayoutOptions {
  totalMs?: number;
  minBarPct?: number;
}

export interface TraceLayout {
  rows: TraceLayoutRow[];
  minStartMs: number;
  totalMs: number;
}

export const TRACE_KIND_COLORS: Readonly<Record<string, string>> = Object.freeze(
  Object.assign(Object.create(null), {
    http: SERIES_COLORS[4],
    http_server: SERIES_COLORS[4],
    db: STATUS_COLORS.good,
    view: SERIES_COLORS[2],
    internal: SERIES_COLORS[7],
    queue: STATUS_COLORS.warn,
    error: STATUS_COLORS.poor
  })
);

function clampDuration(ms: number): number {
  return Number.isFinite(ms) && ms > 0 ? ms : 0;
}

function safeStart(ms: number): number {
  return Number.isFinite(ms) ? ms : 0;
}

export function traceSpanColor(span: TraceSpan): string {
  const key = span.kind?.trim().toLowerCase() ?? '';
  const fallback = Object.hasOwn(TRACE_KIND_COLORS, key) ? TRACE_KIND_COLORS[key] : TRACE_KIND_COLORS.internal;
  return safeColor(span.color, fallback);
}

export function isErrorStatus(status: string | number | undefined): boolean {
  if (typeof status === 'number') return status >= 400;
  if (typeof status === 'string') {
    const s = status.trim().toLowerCase();
    return s === 'error' || s === 'err' || s === 'fail' || s === 'failed';
  }
  return false;
}

export function formatDurationMs(ms: number): string {
  return formatValue(clampDuration(ms), { kind: 'duration-ms', decimals: 2 });
}

export function formatOffsetMs(ms: number): string {
  return `+${formatDurationMs(ms)}`;
}

export function layoutTrace(spans: ReadonlyArray<TraceSpan>, opts: TraceLayoutOptions = {}): TraceLayout {
  if (spans.length === 0) {
    return { rows: [], minStartMs: 0, totalMs: 0 };
  }

  let minStartMs = Infinity;
  let maxEndMs = -Infinity;
  const starts = new Float64Array(spans.length);
  const durations = new Float64Array(spans.length);
  const byId = new Map<string, number>();
  const children = new Map<string, number[]>();

  for (let i = 0; i < spans.length; i++) {
    const span = spans[i];
    const start = safeStart(span.startMs);
    const duration = clampDuration(span.durationMs);
    starts[i] = start;
    durations[i] = duration;
    const end = start + duration;
    if (start < minStartMs) minStartMs = start;
    if (end > maxEndMs) maxEndMs = end;
    if (!byId.has(span.id)) byId.set(span.id, i);
  }

  const rawTotal = maxEndMs - minStartMs;
  const totalMs =
    opts.totalMs !== undefined && Number.isFinite(opts.totalMs) && opts.totalMs >= 0 ? opts.totalMs : rawTotal;
  const minBarPct =
    opts.minBarPct !== undefined && Number.isFinite(opts.minBarPct) ? Math.min(100, Math.max(0, opts.minBarPct)) : 0.4;

  const order = spans.map((_, i) => i).sort((a, b) => starts[a] - starts[b] || a - b);
  const roots: number[] = [];

  for (const i of order) {
    const parentId = spans[i].parentId;
    if (parentId === null || parentId === undefined || !byId.has(parentId)) {
      roots.push(i);
      continue;
    }
    let list = children.get(parentId);
    if (!list) {
      list = [];
      children.set(parentId, list);
    }
    list.push(i);
  }

  const rows: TraceLayoutRow[] = [];
  const visited = new Set<number>();

  function visit(idx: number, depth: number): void {
    if (visited.has(idx)) return;
    visited.add(idx);

    const span = spans[idx];
    const duration = durations[idx];
    const offsetMs = starts[idx] - minStartMs;

    let leftPct = 0;
    let widthPct = 0;
    if (totalMs > 0) {
      leftPct = Math.min(100, (offsetMs / totalMs) * 100);
      if (duration > 0) {
        const rawWidth = (duration / totalMs) * 100;
        widthPct = Math.min(100 - leftPct, Math.max(minBarPct, rawWidth));
      }
    }

    const rowIndex = rows.length;
    rows.push({ span, depth, leftPct, widthPct, offsetMs, hasChildren: false });

    const kids = children.get(span.id);
    if (!kids) return;
    const before = rows.length;
    for (const childIdx of kids) {
      visit(childIdx, depth + 1);
    }
    if (rows.length > before) {
      rows[rowIndex].hasChildren = true;
    }
  }

  for (const i of roots) visit(i, 0);
  for (const i of order) {
    if (!visited.has(i)) visit(i, 0);
  }

  return { rows, minStartMs, totalMs };
}
