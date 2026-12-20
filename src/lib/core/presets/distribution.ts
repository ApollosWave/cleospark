import { safeColor } from '../escape.js';
import { STATUS_COLORS, type StatusKind } from '../palette.js';
import type { DistributionSegment } from '../types.js';

export { STATUS_COLORS };
export type { StatusKind };

export interface NormalizedSegment {
  id: string;
  label: string;
  value: number;
  pct: number;
  color: string;
}

export interface DistributionOptions {
  marker?: number;
  min?: number;
  max?: number;
}

export interface DistributionLayout {
  total: number;
  segments: NormalizedSegment[];
  markerPct: number | null;
}

export interface DistributionStatsItem {
  label: string;
  value: string | number;
}

export interface StatusBlock {
  id?: string;
  label?: string;
  status: StatusKind;
  color?: string;
  title?: string;
}

function clampPct(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return value < 0 ? 0 : value > 100 ? 100 : value;
}

export function positiveFinite(v: number | undefined): number {
  return v !== undefined && Number.isFinite(v) && v > 0 ? v : 0;
}

export function formatPct(pct: number): string {
  return `${Math.round(pct * 10) / 10 || 0}`;
}

export function scaleSegments(segments: ReadonlyArray<DistributionSegment>): {
  total: number;
  segments: NormalizedSegment[];
} {
  let total = 0;
  for (const s of segments) total += positiveFinite(s.value);
  return {
    total,
    segments: segments.map((s) => {
      const value = positiveFinite(s.value);
      return {
        ...s,
        value,
        pct: total ? (value / total) * 100 : 0,
        color: safeColor(s.color, '#475569')
      };
    })
  };
}

export function normalizeDistribution(
  segments: ReadonlyArray<DistributionSegment>,
  opts: DistributionOptions = {}
): DistributionLayout {
  const { total, segments: normalized } = scaleSegments(segments);
  let markerPct: number | null = null;
  if (opts.marker !== undefined && Number.isFinite(opts.marker)) {
    if (opts.min !== undefined && opts.max !== undefined) {
      const span = opts.max - opts.min;
      markerPct = span > 0 ? clampPct(((opts.marker - opts.min) / span) * 100) : 0;
    } else {
      markerPct = clampPct(opts.marker);
    }
  }

  return { total, segments: normalized, markerPct };
}

export function statusColor(block: StatusBlock): string {
  const fallback = STATUS_COLORS[block.status] ?? STATUS_COLORS.unknown;
  return safeColor(block.color, fallback);
}
