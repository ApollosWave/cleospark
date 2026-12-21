import { safeColor } from '../escape.js';
import { niceTicks } from '../ticks.js';

export type PhaseTone = 'hollow' | 'line' | 'solid' | 'muted' | 'accent';

export interface PhaseSegment {
  id: string;
  label: string;
  value: number;
  tone?: PhaseTone;
  color?: string;
}

export interface PhaseTooltipInfo {
  kind: 'phase' | 'delta';
  label: string;
  value: number;
  start: number;
  end: number;
  pct: number;
  tone?: PhaseTone;
  color?: string;
  afterValue?: number;
  delta?: number;
}

export interface NormalizedPhase extends PhaseSegment {
  start: number;
  tone: PhaseTone;
}

export interface PhaseLayout {
  clean: NormalizedPhase[];
  total: number;
  hasAfter: boolean;
  delta: number | null;
  improved: boolean;
  scaleMax: number;
  totalPct: number;
  afterPct: number | null;
  ticks: number[];
  arrowLeft: number;
  arrowWidth: number;
  placeAfterAbove: boolean;
  aboveLeft: number;
  pct: (v: number) => number;
}

export function formatPhaseValue(v: number, unit: string, custom?: (value: number) => string): string {
  if (custom) return custom(v);
  const abs = Math.abs(v);
  const str = abs >= 100 ? Math.round(v).toString() : abs >= 10 ? Number(v.toFixed(1)).toString() : v.toFixed(2);
  return unit ? `${str} ${unit}` : str;
}

export function formatPhaseTick(v: number, isLast: boolean, unit: string): string {
  const s = Number.isInteger(v) ? String(v) : Number(v.toFixed(2)).toString();
  return isLast && unit ? `${s} ${unit}` : s;
}

export function computePhaseLayout(
  phases: ReadonlyArray<PhaseSegment>,
  opts: { afterValue?: number; afterLabel?: string; max?: number; tickCount?: number }
): PhaseLayout {
  let cursor = 0;
  const clean: NormalizedPhase[] = phases.map((p) => {
    const val = typeof p.value === 'number' && Number.isFinite(p.value) && p.value > 0 ? p.value : 0;
    const start = cursor;
    cursor += val;
    return {
      ...p,
      value: val,
      start,
      tone: p.tone ?? 'solid',
      color: p.color ? safeColor(p.color, '') || undefined : undefined
    };
  });
  const total = cursor;
  const hasAfter = typeof opts.afterValue === 'number' && Number.isFinite(opts.afterValue) && opts.afterValue >= 0;
  const delta = hasAfter ? (opts.afterValue as number) - total : null;
  const improved = delta !== null && delta <= 0;
  const rawMax = Math.max(total, hasAfter ? (opts.afterValue as number) : 0);
  const scaleMax =
    typeof opts.max === 'number' && Number.isFinite(opts.max) && opts.max > 0
      ? opts.max
      : rawMax <= 0
        ? 1
        : hasAfter
          ? rawMax * 1.24
          : rawMax * 1.08;
  const pct = (v: number): number => (scaleMax > 0 ? Math.max(0, Math.min(100, (v / scaleMax) * 100)) : 0);
  const totalPct = pct(total);
  const afterPct = hasAfter ? pct(opts.afterValue as number) : null;
  const cap = hasAfter ? rawMax * 1.01 : scaleMax;
  const rawTicks = rawMax > 0 ? niceTicks(0, scaleMax, opts.tickCount ?? 5).filter((t) => t >= 0 && t <= cap) : [];
  const ticks = rawMax <= 0 ? [] : rawTicks.length >= 2 ? rawTicks : [0, Number(rawMax.toFixed(2))];
  const arrowLeft = afterPct !== null ? Math.min(totalPct, afterPct) : 0;
  const arrowWidth = afterPct !== null ? Math.abs(totalPct - afterPct) : 0;
  const placeAfterAbove = afterPct !== null && improved && afterPct < (opts.afterLabel ? 52 : 24);
  const aboveLeft = afterPct !== null ? (opts.afterLabel ? 0 : Math.min(afterPct, 70)) : 0;
  return {
    clean,
    total,
    hasAfter,
    delta,
    improved,
    scaleMax,
    totalPct,
    afterPct,
    ticks,
    arrowLeft,
    arrowWidth,
    placeAfterAbove,
    aboveLeft,
    pct
  };
}
