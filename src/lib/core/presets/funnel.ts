import { safeColor } from '../escape.js';
import { formatValue as formatNum } from '../format.js';
import { SERIES_COLORS } from '../palette.js';

export interface FunnelStage {
  id?: string;
  label: string;
  value: number;
  delta?: number | null;
  color?: string;
}

export type FunnelScale = 'auto' | 'linear' | 'log';

export interface FunnelStageContext {
  index: number;
  stage: FunnelStage;
  value: number;
  droppedCount: number;
  pctOfStart: number | null;
  pctOfPrev: number | null;
  dropOffPct: number | null;
  color: string;
}

export interface ComputedFunnelStage extends FunnelStageContext {
  ratio: number;
  isLogScaled: boolean;
  deltaClass: 'cs-delta-up' | 'cs-delta-down' | 'cs-delta-flat';
  connectorD: string | null;
  nextDropOffPct: number | null;
}

const clamp01 = (r: number): number => (Number.isFinite(r) ? Math.max(0, Math.min(1, r)) : 0);

export function connectorPath(fromRatio: number, toRatio: number): string {
  const y0 = Math.round((100 - clamp01(fromRatio) * 100) * 100) / 100;
  const y1 = Math.round((100 - clamp01(toRatio) * 100) * 100) / 100;
  return `M 0 ${y0} C 50 ${y0} 50 ${y1} 100 ${y1} L 100 100 L 0 100 Z`;
}

export function formatFunnelPct(pct: number | null): string {
  return pct === null ? '—' : formatNum(pct, { kind: 'percent', decimals: 1 });
}

export function funnelGridTemplate(count: number): string {
  if (count <= 1) return 'minmax(0, 1fr)';
  return `repeat(${count - 1}, minmax(0, 1fr) minmax(16px, 0.4fr)) minmax(0, 1fr)`;
}

export function computeFunnelStages(
  data: ReadonlyArray<FunnelStage>,
  color?: string,
  scale: FunnelScale = 'auto'
): ComputedFunnelStage[] {
  const baseColor = safeColor(color, SERIES_COLORS[0]);
  const startValue = data[0]?.value ?? 0;
  const validStart = Number.isFinite(startValue) && startValue > 0;

  const cleanValues = data.map((s) => (Number.isFinite(s.value) && s.value > 0 ? s.value : 0));
  let maxVal = 0;
  let minPos = Infinity;
  for (const v of cleanValues) {
    if (v > maxVal) maxVal = v;
    if (v > 0 && v < minPos) minPos = v;
  }
  const useLog = scale === 'log' || (scale === 'auto' && maxVal > 0 && minPos < Infinity && maxVal / minPos >= 20);
  const logMax = useLog ? Math.log1p(maxVal) : 0;

  const items = data.map((stage, index) => {
    const isFin = Number.isFinite(stage.value);
    const value = cleanValues[index];
    const pctOfStart = validStart && isFin ? (value / startValue) * 100 : null;
    let pctOfPrev: number | null = null;
    let dropOffPct: number | null = null;
    let droppedCount = 0;
    if (index > 0) {
      const prevValue = data[index - 1].value;
      if (Number.isFinite(prevValue) && prevValue > 0 && isFin) {
        pctOfPrev = (value / prevValue) * 100;
        dropOffPct = Math.max(0, 100 - pctOfPrev);
        droppedCount = Math.max(0, prevValue - value);
      }
    }
    const ratio = maxVal > 0 ? clamp01(useLog ? (value > 0 ? Math.log1p(value) / logMax : 0) : value / maxVal) : 0;
    const d = stage.delta;
    const deltaClass: 'cs-delta-up' | 'cs-delta-down' | 'cs-delta-flat' =
      d != null && Number.isFinite(d) && d !== 0 ? (d > 0 ? 'cs-delta-up' : 'cs-delta-down') : 'cs-delta-flat';
    return {
      index,
      stage,
      value,
      droppedCount,
      ratio,
      isLogScaled: useLog,
      pctOfStart,
      pctOfPrev,
      dropOffPct,
      deltaClass,
      color: safeColor(stage.color, baseColor),
      connectorD: null as string | null,
      nextDropOffPct: null as number | null
    };
  });

  for (let i = 0; i < items.length - 1; i++) {
    const next = items[i + 1];
    items[i].connectorD = connectorPath(items[i].ratio, next.ratio);
    items[i].nextDropOffPct = next.dropOffPct;
  }

  return items;
}
