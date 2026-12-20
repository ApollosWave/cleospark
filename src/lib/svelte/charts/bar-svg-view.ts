import {
  DUMMY_HIST_SERIES,
  buildWaterfallTipRows,
  computeBarRects,
  computeBarSlots,
  isCategoricalX,
  resolveBarFill,
  type BarSvgMode
} from '../../core/presets/bar.js';
import {
  buildBarOverlays,
  resolvePointColor,
  resolveStackOpacity,
  type BarColorResolver,
  type BarPatternResolver
} from '../../core/presets/bar-decor.js';
import type { WaterfallBar } from '../../core/stack.js';
import type {
  AnnotationSpec,
  AxisConfig,
  ColorMode,
  ColumnarData,
  HistogramBin,
  SeriesSpec,
  ThresholdSpec,
  TooltipContext,
  XDatum,
  ZoneSpec
} from '../../core/types.js';
import { resolveBarGap, resolveBarRadius, type BarGapValue } from '../bar-gap.js';
import type { ChartContext } from '../context.svelte.js';
import type { ResolvedGrid } from '../grid.js';
import { buildFrameLayout, buildHoverDivs } from './cartesian-frame.js';

export interface BarSvgViewInput {
  data: ColumnarData;
  mode: BarSvgMode;
  visibleSeries: ReadonlyArray<SeriesSpec>;
  resolvedBins: ReadonlyArray<HistogramBin>;
  waterfallBars: ReadonlyArray<WaterfallBar>;
  safeBase: string;
  fmtY: (v: number) => string;
  formatX?: (v: XDatum) => string;
  formatBarValue?: (v: number, i: number) => string;
  xAxis?: AxisConfig;
  userXAxis?: AxisConfig;
  yAxis?: AxisConfig;
  zones: ReadonlyArray<ZoneSpec>;
  thresholds: ReadonlyArray<ThresholdSpec>;
  annotations: ReadonlyArray<AnnotationSpec>;
  grid: ResolvedGrid;
  stackMode: 'normal' | 'percent';
  colorMode: ColorMode;
  opacity: number;
  gap?: BarGapValue;
  barRadius?: number;
  style?: string;
  barColor?: BarColorResolver;
  barPattern?: BarPatternResolver;
  stackShade?: boolean | ReadonlyArray<number>;
  showValues?: boolean;
  showTotals?: boolean;
  showTracks?: boolean;
  showAllCatTicks: boolean;
}

export function buildBarChartConfig(
  mode: BarSvgMode,
  data: ColumnarData,
  visibleSeries: ReadonlyArray<SeriesSpec>,
  resolvedBins: ReadonlyArray<HistogramBin>,
  waterfallBars: ReadonlyArray<WaterfallBar>,
  safeBase: string,
  xAxis?: AxisConfig,
  yAxis?: AxisConfig
) {
  const isCat = isCategoricalX(data.x);
  let chartData: ColumnarData = isCat ? { x: data.x.map((_, i) => i), series: data.series } : data;
  if (mode === 'histogram') {
    chartData = {
      x: resolvedBins.map((b) => (b.from + b.to) / 2),
      series: [{ id: 'histogram', label: 'Count', y: resolvedBins.map((b) => b.count), color: safeBase }]
    };
  } else if (mode === 'waterfall') {
    chartData = {
      x: data.x.map((_, i) => i),
      series: [
        {
          id: visibleSeries[0]?.id ?? 'waterfall',
          label: visibleSeries[0]?.label ?? 'Delta',
          y: waterfallBars.map((b) => b.end)
        }
      ]
    };
  }

  let resolvedXAxis: AxisConfig = { ...xAxis };
  if (mode === 'histogram' && resolvedBins.length > 0) {
    resolvedXAxis = {
      scale: 'linear',
      min: resolvedBins[0].from,
      max: resolvedBins[resolvedBins.length - 1].to,
      ...xAxis
    };
  } else if (mode === 'waterfall' || isCat) {
    resolvedXAxis = {
      scale: 'linear',
      min: -0.5,
      max: Math.max(0.5, data.x.length - 0.5),
      format: (v: XDatum) => String(data.x[Math.round(Number(v))] ?? ''),
      ...xAxis
    };
  }

  let resolvedYAxis: AxisConfig = { softMin: 0, ...yAxis };
  if (mode === 'waterfall' && waterfallBars.length > 0) {
    let lo = 0;
    let hi = 0;
    for (const b of waterfallBars) {
      lo = Math.min(lo, b.start, b.end);
      hi = Math.max(hi, b.start, b.end);
    }
    resolvedYAxis = { min: lo, max: hi === lo ? lo + 1 : hi, ...yAxis };
  }
  return { isCat, chartData, resolvedXAxis, resolvedYAxis };
}

export function barRowLabel(
  data: ColumnarData,
  i: number,
  formatX?: (v: XDatum) => string,
  xAxis?: AxisConfig
): string {
  return formatX ? formatX(data.x[i]) : xAxis?.format ? xAxis.format(data.x[i]) : String(data.x[i]);
}

export function barTipHeader(
  a: TooltipContext,
  mode: BarSvgMode,
  isCat: boolean,
  data: ColumnarData,
  bins: ReadonlyArray<HistogramBin>,
  fmtX: (v: XDatum) => string,
  rowLabel: (i: number) => string
): string {
  if (mode === 'histogram') {
    const bin = bins[a.pointIndex];
    return bin ? `${fmtX(bin.from)}–${fmtX(bin.to)}` : fmtX(a.x);
  }
  if (mode === 'waterfall' || isCat) {
    return a.pointIndex >= 0 && a.pointIndex < data.x.length ? rowLabel(a.pointIndex) : fmtX(a.x);
  }
  return fmtX(a.x);
}

export function barTipSwatchStyle(
  ctx: ChartContext,
  s: SeriesSpec,
  val: number,
  pointIndex: number,
  opts: BarSvgViewInput
): string {
  if (opts.mode === 'histogram') {
    const prev = pointIndex > 0 ? (opts.resolvedBins[pointIndex - 1]?.count ?? null) : null;
    const fill = resolveBarFill(val, prev, DUMMY_HIST_SERIES, 0, opts.colorMode, opts.thresholds, opts.safeBase);
    return `background:${fill}`;
  }
  const sIdx = Math.max(
    0,
    ctx.visibleSeries.findIndex((item) => item.id === s.id)
  );
  const prev = pointIndex > 0 ? (s.y[pointIndex - 1] ?? null) : null;
  const base = resolveBarFill(val, prev, s, sIdx, opts.colorMode, opts.thresholds);
  const bg = resolvePointColor(opts.barColor, pointIndex, opts.data.x[pointIndex] ?? pointIndex, val, s, sIdx, base);
  const op =
    opts.mode === 'stacked'
      ? resolveStackOpacity(sIdx, ctx.visibleSeries.length, opts.stackShade, opts.opacity)
      : opts.opacity;
  return `background:${bg};opacity:${op}`;
}

export interface BarTipRow {
  k: string;
  label: string;
  val: string;
  sw?: string;
  sub?: boolean;
}

export function buildBarTipRows(
  ctx: ChartContext,
  a: TooltipContext,
  opts: BarSvgViewInput,
  tipVal: (v: number, s: SeriesSpec) => string
): BarTipRow[] {
  if (opts.mode === 'waterfall') {
    const spec = opts.visibleSeries[0] ?? DUMMY_HIST_SERIES;
    return buildWaterfallTipRows(opts.waterfallBars[a.pointIndex], spec, tipVal).map((r) => ({
      k: r.label,
      label: r.label,
      val: r.valueText,
      sw: r.color ? `background:${r.color}` : undefined,
      sub: r.sub
    }));
  }
  const items = a.mode === 'point' ? [a] : a.items;
  const rows: BarTipRow[] = items.map((it) => ({
    k: it.series.id,
    label: it.series.label ?? it.series.id,
    val: tipVal(it.y, it.series),
    sw: barTipSwatchStyle(ctx, it.series, it.y, it.pointIndex, opts)
  }));
  if (a.mode === 'slice') {
    for (let i = 0; i < a.missing.length; i++) rows.push({ k: `m:${i}`, label: a.missing[i], val: '—', sub: true });
  }
  return rows;
}

export function buildBarSvgView(ctx: ChartContext, opts: BarSvgViewInput) {
  const isCat = isCategoricalX(opts.data.x);
  const mapCatX = (v: XDatum): XDatum => {
    if (!isCat || typeof v !== 'string') return v;
    const idx = opts.data.x.indexOf(v);
    return idx >= 0 ? idx : v;
  };
  let annotations = opts.annotations;
  if (isCat && annotations.length) {
    annotations = annotations.map((a) => {
      if (a.kind === 'vertical') return { ...a, x: mapCatX(a.x) };
      if (a.kind === 'sloped') return { ...a, x1: mapCatX(a.x1), x2: mapCatX(a.x2) };
      return a;
    });
  }
  const fOpts = {
    xAxis: opts.xAxis,
    yAxis: opts.yAxis,
    zones: opts.zones,
    thresholds: opts.thresholds,
    annotations,
    formatY: opts.fmtY
  };
  const frame = buildFrameLayout(ctx, fOpts, undefined, undefined, opts.grid);
  const hover = buildHoverDivs(ctx, fOpts, {});
  let ticks: Array<{ val: XDatum; s: string; label: string }>;
  if (opts.showAllCatTicks) {
    ticks = [];
    for (let i = 0; i < opts.data.x.length; i++) {
      if (i >= ctx.xDomain[0] - 1e-9 && i <= ctx.xDomain[1] + 1e-9) {
        ticks.push({
          val: i,
          s: `left:${ctx.xScale(i)}%`,
          label: barRowLabel(opts.data, i, opts.formatX, opts.userXAxis)
        });
      }
    }
  } else {
    ticks = frame.axes[0].ticks.map((tk, i) => ({
      val: (opts.data.x[i] ?? i) as XDatum,
      s: tk.s,
      label: tk.v
    }));
  }
  const gapFn = (step: number) => resolveBarGap(opts.gap, ctx.plotEl, opts.style, (step / 100) * ctx.plotWidth);
  const bars = computeBarRects({
    mode: opts.mode,
    data: ctx.data,
    visibleSeries: ctx.visibleSeries,
    xScale: ctx.xScale,
    yScale: ctx.yScale,
    plotHeight: ctx.plotHeight,
    gap: gapFn,
    stackMode: opts.stackMode,
    colorMode: opts.colorMode,
    thresholds: opts.thresholds,
    safeBase: opts.safeBase,
    bins: opts.resolvedBins,
    waterfallBars: opts.waterfallBars,
    rawX: opts.data.x,
    barColor: opts.barColor,
    barPattern: opts.barPattern,
    stackShade: opts.stackShade,
    baseOpacity: opts.opacity
  });
  const rPx = resolveBarRadius(opts.barRadius, ctx.plotEl, opts.style);
  if (rPx > 0 && ctx.plotWidth > 0 && ctx.plotHeight > 0) {
    const rxB = (rPx / ctx.plotWidth) * 100;
    const ryB = (rPx / ctx.plotHeight) * 100;
    for (const b of bars) {
      b.rx = Math.min(b.width / 2, rxB);
      b.ry = Math.min(b.height / 2, ryB);
    }
  }
  const rects = [...bars];
  if (opts.showTracks && (opts.mode === 'column' || opts.mode === 'stacked')) {
    const g = computeBarSlots(ctx.data.x, ctx.xScale, gapFn);
    rects.unshift(
      ...g.xs.map((x, i) => ({
        key: `tr:${i}`,
        cls: 'cs-bar-track',
        x: x + g.offset,
        y: 0,
        width: g.barW,
        height: 100,
        fill: 'var(--cs-surface-2, #e5e9ee)',
        opacity: 0.48
      }))
    );
  }
  const fmt = (v: number, idx: number) => (opts.formatBarValue ? opts.formatBarValue(v, idx) : opts.fmtY(v));
  const ov = buildBarOverlays(bars, {
    xCount: opts.data.x.length,
    plotW: ctx.plotWidth,
    plotH: ctx.plotHeight,
    showValues: Boolean(opts.showValues),
    showTotals: Boolean(opts.showTotals && (opts.mode === 'stacked' || opts.mode === 'column')),
    fmt
  });
  return { frame, hover, ticks, rects, ov, xTickCls: frame.axes[0].tc, yAxis: frame.axes[1] };
}
