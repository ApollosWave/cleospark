import { ringArc, semiGaugeArc } from '../arc.js';
import { safeColor } from '../escape.js';
import type { ThresholdDirection } from '../types.js';
import { STATUS_COLORS } from './distribution.js';

export type GaugeBand = 'good' | 'warn' | 'poor';

export interface GaugeThresholds {
  warn?: number;
  poor?: number;
  direction?: ThresholdDirection;
}

export interface GaugeGeometry {
  track: string;
  fill: string;
  ratio: number;
  cx: number;
  cy: number;
  radius: number;
  width: number;
  height: number;
}

export function classifyGaugeStatus(value: number, thresholds?: GaugeThresholds): GaugeBand {
  if (!thresholds || !Number.isFinite(value)) return 'good';
  const dir = thresholds.direction ?? 'above';
  if (dir === 'below') {
    if (thresholds.poor !== undefined && value <= thresholds.poor) return 'poor';
    if (thresholds.warn !== undefined && value <= thresholds.warn) return 'warn';
    return 'good';
  }
  if (thresholds.poor !== undefined && value >= thresholds.poor) return 'poor';
  if (thresholds.warn !== undefined && value >= thresholds.warn) return 'warn';
  return 'good';
}

export function gaugeColor(value: number, thresholds?: GaugeThresholds, explicitColor?: string): string {
  return safeColor(explicitColor, STATUS_COLORS[classifyGaugeStatus(value, thresholds)]);
}

function finiteOpt(value: number | undefined, fallback: number, min?: number): number {
  if (value === undefined || !Number.isFinite(value)) return fallback;
  return min !== undefined && value < min ? fallback : value;
}

export function computeSemiGauge(
  value: number,
  opts: { min?: number; max?: number; size?: number; strokeWidth?: number } = {}
): GaugeGeometry {
  const min = finiteOpt(opts.min, 0);
  const max = finiteOpt(opts.max, 100);
  const width = finiteOpt(opts.size, 160, 1);
  const strokeWidth = finiteOpt(opts.strokeWidth, 14, 0);
  const pad = Math.ceil(strokeWidth / 2) + 4;
  const radius = Math.max(1, (width - pad * 2) / 2);
  const cx = width / 2;
  const cy = radius + pad;
  const height = cy + pad;
  const safeVal = Number.isFinite(value) ? value : min;
  const safeMax = max > min ? max : min;
  const arc = semiGaugeArc(safeVal, min, safeMax, radius, cx, cy);
  return { ...arc, cx, cy, radius, width, height };
}

export function computeRingGauge(
  value: number,
  opts: { max?: number; size?: number; strokeWidth?: number } = {}
): GaugeGeometry {
  const max = finiteOpt(opts.max, 100);
  const size = finiteOpt(opts.size, 88, 1);
  const strokeWidth = finiteOpt(opts.strokeWidth, 8, 0);
  const pad = Math.ceil(strokeWidth / 2) + 2;
  const radius = Math.max(1, (size - pad * 2) / 2);
  const cx = size / 2;
  const cy = size / 2;
  const safeVal = Number.isFinite(value) ? value : 0;
  const safeMax = max > 0 ? max : 0;
  const arc = ringArc(safeVal, safeMax, radius, cx, cy);
  return { ...arc, cx, cy, radius, width: size, height: size };
}
