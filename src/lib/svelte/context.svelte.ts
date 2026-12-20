import { getContext, setContext } from 'svelte';

import { formatSI } from '../core/format.js';
import { fmtCoord } from '../core/num.js';
import { SERIES_COLORS, seriesColor as paletteSeriesColor } from '../core/palette.js';
import type { NumericScale } from '../core/scales.js';
import { logTicks, niceTicks, timeTicks } from '../core/ticks.js';
import type {
  AxisConfig,
  ChartPadding,
  ColumnarData,
  HoverMode,
  ScaleType,
  SeriesSpec,
  SyncGroup,
  TooltipContext,
  XDatum,
  ZoomRange
} from '../core/types.js';

export const CHART_CONTEXT_KEY = Symbol('cleospark:chart');
export { SERIES_COLORS };

export function seriesColor(series: SeriesSpec, index: number): string {
  return paletteSeriesColor(index, series.color);
}

export function resolveSeriesIndex(ctx: ChartContext, series: SeriesSpec): number {
  return ctx.seriesIndexOf(series);
}

export function formatAxisTick(value: number): string {
  if (!Number.isFinite(value)) return '—';
  return Math.abs(value) >= 1e4 ? formatSI(value) : fmtCoord(value, 2);
}

export function resolveYTickCount(
  explicit: number | undefined,
  cfgCount: number | undefined,
  plotHeight: number
): number {
  return explicit ?? cfgCount ?? Math.min(5, Math.max(2, Math.floor(plotHeight / 44)));
}

export function computeAxisTicks(
  scale: ScaleType | undefined,
  d0: number,
  d1: number,
  count: number,
  widthPx?: number,
  intSource?: ReadonlyArray<number>
): number[] {
  if (scale === 'time') return timeTicks(d0, d1, count, widthPx);
  if (scale === 'log') return logTicks(d0, d1, count);
  const ticks = niceTicks(d0, d1, count, widthPx);
  const isIntLinear =
    scale === 'linear' &&
    intSource !== undefined &&
    intSource.length > 0 &&
    intSource.every(Number.isInteger) &&
    Math.abs(d1 - d0) >= 3;
  if ((scale === 'band' || isIntLinear) && ticks.length > 0) {
    const ints = ticks.filter(Number.isInteger);
    if (ints.length >= 2) return ints;
    const out: number[] = [];
    for (const t of ticks) {
      const r = Math.round(t);
      if (r >= d0 && r <= d1 && out[out.length - 1] !== r) out.push(r);
    }
    return out;
  }
  return ticks;
}

export interface ChartContext {
  readonly id: string;
  readonly data: ColumnarData;
  readonly width: number;
  readonly height: number;
  readonly padding: ChartPadding;
  readonly plotWidth: number;
  readonly plotHeight: number;
  readonly xDomain: readonly [number, number];
  readonly yDomain: readonly [number, number];
  readonly xScaleType: ScaleType;
  readonly xAxis: AxisConfig | undefined;
  readonly yAxis: AxisConfig | undefined;
  readonly yAxes: Readonly<Record<string, AxisConfig>>;
  readonly xScale: NumericScale;
  readonly yScale: NumericScale;
  readonly xNums: ReadonlyArray<number>;
  readonly xIndices: ReadonlyArray<number>;
  readonly active: TooltipContext | null;
  readonly activeIndex: number | null;
  readonly cursorPx: readonly [number, number] | null;
  readonly zoomRange: ZoomRange | null;
  readonly hoverMode: HoverMode;
  readonly sync: SyncGroup | undefined;
  readonly visibleSeries: ReadonlyArray<SeriesSpec>;
  readonly timeZone: string;
  readonly locale: string;
  readonly baseColor: string;
  readonly plotEl: HTMLElement | null;
  readonly formatX: ((value: XDatum) => string) | undefined;
  readonly formatY: ((value: number) => string) | undefined;
  readonly formatTooltipValue: ((value: number, series: SeriesSpec) => string) | undefined;
  getYScale(yAxisId?: string): NumericScale;
  isAxisDimmed(yAxisId?: string): boolean;
  seriesIndexOf(series: SeriesSpec): number;
  isSeriesVisible(id: string): boolean;
  toggleSeries(id: string, solo?: boolean): void;
  setHover(x: XDatum | null, pointCtx?: TooltipContext | null, pointer?: readonly [number, number]): void;
  setZoom(range: ZoomRange | null): void;
  resetZoom(): void;
  registerQuadtree(active: boolean): void;
}

export function setChartContext(ctx: ChartContext): ChartContext {
  setContext(CHART_CONTEXT_KEY, ctx);
  return ctx;
}

export function getChartContext(): ChartContext {
  const ctx = getContext<ChartContext | undefined>(CHART_CONTEXT_KEY);
  if (!ctx) {
    throw new Error('cleospark chart primitive must be used inside <Chart>');
  }
  return ctx;
}

export function tryGetChartContext(): ChartContext | undefined {
  return getContext<ChartContext | undefined>(CHART_CONTEXT_KEY);
}
