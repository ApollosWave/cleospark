import { clamp, minMaxFinite } from '../../core/num.js';
import { bisectNearestX } from '../../core/quadtree.js';
import { createScale, inferXScaleType, resolveXIndices, resolveYDomain, toEpochMs } from '../../core/scales.js';
import type { NumericScale } from '../../core/scales.js';
import { buildSliceContext } from '../../core/tooltip-context.js';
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
} from '../../core/types.js';
import type { ChartContext } from '../context.svelte.js';

export interface ChartLayoutProps {
  data: ColumnarData;
  xAxis?: AxisConfig;
  yAxis?: AxisConfig;
  yAxes?: Record<string, AxisConfig>;
  width?: number;
  height?: number;
  padding?: Partial<ChartPadding>;
  hoverMode?: HoverMode;
  autoScaleY?: boolean;
  stacked?: boolean;
  stackMode?: 'normal' | 'percent';
  includeZero?: boolean;
  padXForBars?: boolean;
  yPad?: number;
  sync?: SyncGroup;
  timeZone?: string;
  locale?: string;
  formatX?: (value: XDatum) => string;
  formatY?: (value: number) => string;
  formatTooltipValue?: (value: number, series: SeriesSpec) => string;
  baseColor?: string;
}

export interface ChartLayout
  extends Omit<
    ChartContext,
    | 'active'
    | 'activeIndex'
    | 'cursorPx'
    | 'plotEl'
    | 'toggleSeries'
    | 'setHover'
    | 'setZoom'
    | 'resetZoom'
    | 'registerQuadtree'
  > {
  readonly fullXBounds: ZoomRange;
}

const EMPTY_AXES: Readonly<Record<string, AxisConfig>> = {};

export function computeChartLayout(
  id: string,
  p: ChartLayoutProps,
  zoom: ZoomRange | null,
  visO: Readonly<Record<string, boolean>>,
  width: number
): ChartLayout {
  const yAxes = p.yAxes ?? EMPTY_AXES;
  const height = p.height ?? 240;
  const pd = p.padding;
  const yRightOnly = p.yAxis?.position === 'right' && !('left' in yAxes);
  const padding: ChartPadding = {
    top: pd?.top ?? 16,
    right: pd?.right ?? (yRightOnly ? 48 : 16),
    bottom: pd?.bottom ?? 28,
    left: pd?.left ?? (yRightOnly ? 12 : 48)
  };
  const plotWidth = Math.max(0, width - padding.left - padding.right);
  const plotHeight = Math.max(0, height - padding.top - padding.bottom);
  const xScaleType: ScaleType = inferXScaleType(p.data.x, p.xAxis?.scale);
  const xNums = xScaleType === 'band' ? p.data.x.map((_, i) => i) : p.data.x.map(toEpochMs);
  const fullXBounds: ZoomRange = minMaxFinite(xNums) ?? [0, 1];
  const xIndices = resolveXIndices(p.data.x, zoom, xScaleType);

  let lo = p.xAxis?.min ?? fullXBounds[0];
  let hi = p.xAxis?.max ?? fullXBounds[1];
  if (zoom === null && p.padXForBars && xScaleType !== 'log' && xNums.length > 1) {
    let step = (fullXBounds[1] - fullXBounds[0]) / (xNums.length - 1);
    for (let i = 1; i < xNums.length; i++) {
      const d = Math.abs(xNums[i] - xNums[i - 1]);
      if (d > 0 && d < step) step = d;
    }
    if (step > 0) {
      if (p.xAxis?.min === undefined) lo = fullXBounds[0] - step / 2;
      if (p.xAxis?.max === undefined) hi = fullXBounds[1] + step / 2;
    }
  }
  const xDomain: readonly [number, number] = zoom ?? [lo, hi];
  const xScale = createScale(xScaleType, xDomain, [0, 100]);

  const isSeriesVisible = (sid: string): boolean =>
    sid in visO ? visO[sid] : p.data.series.find((s) => s.id === sid)?.visible !== false;
  const visibleSeries = p.data.series.filter((s) => isSeriesVisible(s.id));
  const yIdx = (p.autoScaleY ?? true) ? xIndices : p.data.x.map((_, i) => i);
  const defAx = p.yAxis?.id ?? ('left' in yAxes ? 'left' : undefined) ?? 'default';

  const yDom = (target: ReadonlyArray<SeriesSpec>, cfg: AxisConfig | undefined): readonly [number, number] => {
    const act = target.some((s) => s.visible === false)
      ? target.map((s) => (s.visible === false ? { ...s, visible: true } : s))
      : target;
    return resolveYDomain(act, yIdx, cfg, {
      stacked: p.stacked ?? false,
      stackMode: p.stackMode ?? 'normal',
      includeZero: (p.includeZero ?? false) || target.some((s) => s.kind === 'bar' || s.kind === 'area'),
      pad: p.yPad ?? 0,
      defaultAxisId: defAx
    });
  };

  const fullP = p.data.series.filter((s) => !s.yAxisId || !(s.yAxisId in yAxes));
  const visP = visibleSeries.filter((s) => !s.yAxisId || !(s.yAxisId in yAxes));
  const yDomain = yDom(
    visP.length ? visP : fullP.length ? fullP : visibleSeries.length ? visibleSeries : p.data.series,
    p.yAxis
  );
  const yScale = createScale(p.yAxis?.scale, yDomain, [100, 0]);

  const scales: Record<string, NumericScale> = {};
  const dimmed: Record<string, boolean> = {};
  for (const [k, cfg] of Object.entries(yAxes)) {
    const fSub = p.data.series.filter((s) => (s.yAxisId ?? defAx) === k);
    const vSub = visibleSeries.filter((s) => (s.yAxisId ?? defAx) === k);
    dimmed[k] = fSub.length > 0 && vSub.length === 0;
    scales[k] = createScale(cfg.scale, yDom(vSub.length ? vSub : fSub, cfg), [100, 0]);
  }

  return {
    id,
    data: p.data,
    width,
    height,
    padding,
    plotWidth,
    plotHeight,
    xDomain,
    yDomain,
    xScaleType,
    xAxis: p.xAxis,
    yAxis: p.yAxis,
    yAxes,
    xScale,
    yScale,
    xNums,
    xIndices,
    fullXBounds,
    zoomRange: zoom,
    hoverMode: p.hoverMode ?? 'slice',
    sync: p.sync,
    visibleSeries,
    timeZone: p.timeZone ?? 'UTC',
    locale: p.locale ?? 'en-US',
    baseColor: p.baseColor ?? 'var(--cs-series-1, #13acf0)',
    formatX: p.formatX,
    formatY: p.formatY,
    formatTooltipValue: p.formatTooltipValue,
    getYScale: (k?: string) => (k && scales[k]) || yScale,
    isAxisDimmed: (k?: string) =>
      k && k in dimmed
        ? dimmed[k]
        : fullP.length > 0
          ? visP.length === 0
          : p.data.series.length > 0 && visibleSeries.length === 0,
    seriesIndexOf: (s: SeriesSpec) => Math.max(0, p.data.series.indexOf(s)),
    isSeriesVisible
  };
}

export function findLayoutXIndex(l: ChartLayout, x: XDatum, tol?: number): number | null {
  if (l.xScaleType === 'band' && typeof x === 'string') {
    const i = l.data.x.indexOf(x);
    return i >= 0 ? i : null;
  }
  return bisectNearestX(l.xNums, toEpochMs(x), tol);
}

export function pointerToSlice(
  l: ChartLayout,
  plotEl: HTMLElement,
  e: PointerEvent
): [TooltipContext, readonly [number, number]] | null {
  if (!l.data.x.length || !l.plotWidth) return null;
  const r = plotEl.getBoundingClientRect();
  const px = clamp(e.clientX - r.left, 0, l.plotWidth);
  const py = clamp(e.clientY - r.top, 0, l.plotHeight);
  const idx = bisectNearestX(l.xNums, l.xScale.invert((px / l.plotWidth) * 100));
  const sl = idx === null ? null : buildSliceContext(l.data.x, l.visibleSeries, idx);
  return sl ? [sl, [px, py]] : null;
}

export function keyToSlice(
  l: ChartLayout,
  active: TooltipContext | null,
  e: KeyboardEvent
): TooltipContext | null | undefined {
  const xi = l.xIndices;
  if (!xi.length) return undefined;
  const k = e.key;
  if (k === 'Escape') {
    e.preventDefault();
    return null;
  }
  const cur = active === null ? -1 : xi.indexOf(active.pointIndex);
  const st = e.shiftKey ? Math.max(1, Math.round(xi.length / 10)) : 1;
  const pos =
    k === 'ArrowRight'
      ? Math.min(xi.length - 1, cur < 0 ? 0 : cur + st)
      : k === 'ArrowLeft'
        ? Math.max(0, cur < 0 ? xi.length - 1 : cur - st)
        : k === 'Home'
          ? 0
          : k === 'End'
            ? xi.length - 1
            : null;
  if (pos === null) return undefined;
  e.preventDefault();
  return buildSliceContext(l.data.x, l.visibleSeries, xi[pos]);
}
