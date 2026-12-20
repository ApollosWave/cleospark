import { safeColor } from '../escape.js';
import { isFin } from '../num.js';
import { SERIES_COLORS, STATUS_COLORS, seriesColor } from '../palette.js';
import { toEpochMs } from '../scales.js';
import { stackSeries, waterfallLayout } from '../stack.js';
import type { WaterfallBar } from '../stack.js';
import { classifyThreshold } from '../thresholds.js';
import type { ColorMode, ColumnarData, HistogramBin, SeriesSpec, ThresholdSpec, XDatum } from '../types.js';
import {
  resolvePointColor,
  resolvePointPattern,
  resolveStackOpacity,
  type BarColorResolver,
  type BarPattern,
  type BarPatternResolver
} from './bar-decor.js';
export {
  computeHtmlBarRows,
  computePyramidItems,
  type ComputeHtmlBarRowsInput,
  type HtmlBarRow,
  type HtmlBarSegment,
  type PyramidItem
} from './bar-html.js';

export type BarHtmlMode = 'horizontal' | 'track' | 'paired-comparison' | 'pyramid';
export type BarSvgMode = 'column' | 'grouped' | 'stacked' | 'histogram' | 'waterfall';
export type BarMode = BarSvgMode | BarHtmlMode;
export type BarSlots = { xs: number[]; barW: number; offset: number };
export type WaterfallTipRow = { label: string; valueText: string; color: string | null; sub: boolean };

export interface SvgRectItem {
  key: string;
  cls?: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rx?: number;
  ry?: number;
  fill: string;
  index?: number;
  value?: number;
  opacity?: number;
  pattern?: BarPattern;
  dataStart?: number;
  dataEnd?: number;
  dataValue?: number;
  dataTotal?: string;
  dataZero?: string;
  dataFrom?: number;
  dataTo?: number;
  dataCount?: number;
  connX1?: number;
  connX2?: number;
  connY?: number;
}

export type BarGapInput = number | ((stepPct: number) => number);

export interface ComputeBarRectsInput {
  mode: BarSvgMode;
  data: ColumnarData;
  visibleSeries: ReadonlyArray<SeriesSpec>;
  xScale: (value: number) => number;
  yScale: (value: number) => number;
  plotHeight: number;
  gap: BarGapInput;
  stackMode: 'normal' | 'percent';
  colorMode: ColorMode;
  thresholds: ReadonlyArray<ThresholdSpec>;
  safeBase: string;
  bins: ReadonlyArray<HistogramBin>;
  waterfallBars: ReadonlyArray<WaterfallBar>;
  rawX?: ReadonlyArray<XDatum>;
  barColor?: BarColorResolver;
  barPattern?: BarPatternResolver;
  stackShade?: boolean | ReadonlyArray<number>;
  baseOpacity?: number;
}

const HTML_MODES: ReadonlySet<BarMode> = new Set<BarMode>(['horizontal', 'track', 'paired-comparison', 'pyramid']);

export const WATERFALL_NEUTRAL_COLOR = SERIES_COLORS[7];
export const PYRAMID_SINGLE_FALLBACK = SERIES_COLORS[4];
export const DUMMY_HIST_SERIES: SeriesSpec = { id: 'hist', y: [] };

export const isHtmlBarMode = (mode: BarMode): mode is BarHtmlMode => HTML_MODES.has(mode);
export const isCategoricalX = (x: ReadonlyArray<XDatum>): boolean =>
  x.some((v) => typeof v === 'string' && !Number.isFinite(Date.parse(v)));
export const hasNumericBarSeries = (series: ReadonlyArray<SeriesSpec>): boolean => series.some((s) => s.y.some(isFin));

export function waterfallBarColor(bar: WaterfallBar): string {
  if (bar.isTotal || bar.value === 0) return WATERFALL_NEUTRAL_COLOR;
  return bar.value > 0 ? SERIES_COLORS[0] : STATUS_COLORS.poor;
}

export function resolveBarFill(
  val: number,
  prev: number | null,
  series: SeriesSpec,
  seriesIndex: number,
  colorMode: ColorMode,
  thresholds: ReadonlyArray<ThresholdSpec>,
  baseOverride?: string
): string {
  const base = baseOverride ?? seriesColor(seriesIndex, series.color);
  return colorMode === 'threshold' && thresholds.length > 0
    ? safeColor(classifyThreshold(val, prev, thresholds, base, series), base)
    : base;
}

export function computeWaterfallBars(
  mode: BarSvgMode,
  xLen: number,
  primary: SeriesSpec | undefined,
  waterfallTotals?: ReadonlyArray<number>
): WaterfallBar[] {
  if (mode !== 'waterfall' || !primary) return [];
  return waterfallLayout(
    Array.from({ length: xLen }, (_, i) => (isFin(primary.y[i]) ? (primary.y[i] as number) : 0)),
    waterfallTotals
  );
}

export function computeBarSlots(
  xValues: ReadonlyArray<XDatum>,
  xScale: (value: number) => number,
  gap: BarGapInput,
  groupCount = 1,
  groupIndex = 0
): BarSlots {
  const xs = xValues.map((v) => xScale(toEpochMs(v)));
  let step = xs.length > 1 ? Infinity : 100 / Math.max(1, xs.length);
  for (let i = 1; i < xs.length; i++) {
    const diff = Math.abs(xs[i] - xs[i - 1]);
    if (diff > 0 && diff < step) step = diff;
  }
  if (!Number.isFinite(step)) step = 100 / Math.max(1, xs.length);
  const slotW = step * (1 - (typeof gap === 'function' ? gap(step) : gap));
  const barW = slotW / Math.max(1, groupCount);
  return { xs, barW, offset: -slotW / 2 + groupIndex * barW };
}

export function buildWaterfallTipRows(
  bar: WaterfallBar | undefined,
  spec: SeriesSpec,
  formatVal: (val: number, s: SeriesSpec) => string
): WaterfallTipRow[] {
  if (!bar) return [];
  const color = waterfallBarColor(bar);
  if (bar.isTotal) return [{ label: 'Total', valueText: formatVal(bar.end, spec), color, sub: false }];
  const rawFmt = formatVal(bar.value, spec);
  const signed = bar.value > 0 && !rawFmt.startsWith('+') ? `+${rawFmt}` : rawFmt;
  return [
    { label: 'Change', valueText: signed, color, sub: false },
    { label: 'Running total', valueText: formatVal(bar.end, spec), color: null, sub: true }
  ];
}

export function computeBarRects(input: ComputeBarRectsInput): SvgRectItem[] {
  const { mode, data, visibleSeries, xScale, yScale, plotHeight, gap, stackMode, colorMode, thresholds, safeBase } =
    input;
  const rx = input.rawX ?? data.x;
  const baseOp = input.baseOpacity ?? 0.9;
  if (mode === 'histogram') {
    const y0 = yScale(0);
    return input.bins.map((bin, bi) => {
      const [x0, x1, y1] = [xScale(bin.from), xScale(bin.to), yScale(bin.count)];
      const prev = bi > 0 ? input.bins[bi - 1].count : null;
      return {
        key: `h:${bi}`,
        x: Math.min(x0, x1),
        y: Math.min(y0, y1),
        width: Math.max(0.5, Math.abs(x1 - x0)),
        height: Math.abs(y0 - y1),
        fill: resolveBarFill(bin.count, prev, DUMMY_HIST_SERIES, 0, colorMode, thresholds, safeBase),
        dataFrom: bin.from,
        dataTo: bin.to,
        dataCount: bin.count
      };
    });
  }
  if (mode === 'waterfall') {
    const g = computeBarSlots(data.x, xScale, gap);
    const zeroH = plotHeight > 0 ? (2 / plotHeight) * 100 : 1;
    return input.waterfallBars.map((bar, bi) => {
      const [yA, yB] = [yScale(bar.start), yScale(bar.end)];
      const rawH = Math.abs(yB - yA);
      const isZero = rawH === 0;
      const next = input.waterfallBars[bi + 1];
      return {
        key: `w:${bar.index}`,
        x: g.xs[bi] + g.offset,
        y: isZero ? Math.min(100 - zeroH, Math.max(0, yB - zeroH / 2)) : Math.min(yA, yB),
        width: g.barW,
        height: isZero ? zeroH : rawH,
        fill: resolvePointColor(
          input.barColor,
          bi,
          rx[bi] ?? bi,
          bar.value,
          visibleSeries[0] ?? DUMMY_HIST_SERIES,
          0,
          waterfallBarColor(bar)
        ),
        index: bi,
        dataStart: bar.start,
        dataEnd: bar.end,
        dataValue: bar.value,
        dataTotal: bar.isTotal ? 'true' : 'false',
        dataZero: isZero ? 'true' : undefined,
        connX1: next ? g.xs[bi] + g.offset + g.barW : undefined,
        connX2: next ? g.xs[bi + 1] + g.offset : undefined,
        connY: next ? yB : undefined
      };
    });
  }
  const out: SvgRectItem[] = [];
  if (mode === 'stacked') {
    const g = computeBarSlots(data.x, xScale, gap);
    const nSer = visibleSeries.length;
    stackSeries({ ...data, series: visibleSeries }, stackMode).forEach((sc, sIdx) => {
      const spec = visibleSeries[sIdx];
      const op = resolveStackOpacity(sIdx, nSer, input.stackShade, baseOp);
      sc.y0.forEach((y0Val, i) => {
        const val = sc.y1[i] - y0Val;
        if (val === 0) return;
        const [yA, yB] = [yScale(y0Val), yScale(sc.y1[i])];
        const prev = i > 0 ? sc.y1[i - 1] - sc.y0[i - 1] : null;
        const baseFill = resolveBarFill(val, prev, spec, sIdx, colorMode, thresholds);
        out.push({
          key: `s:${sc.id}:${i}`,
          x: g.xs[i] + g.offset,
          y: Math.min(yA, yB),
          width: g.barW,
          height: Math.abs(yB - yA),
          fill: resolvePointColor(input.barColor, i, rx[i] ?? i, val, spec, sIdx, baseFill),
          index: i,
          value: val,
          opacity: op,
          pattern: resolvePointPattern(input.barPattern, i, rx[i] ?? i, val, spec, sIdx)
        });
      });
    });
    return out;
  }
  const y0 = yScale(0);
  const grp = mode === 'grouped';
  visibleSeries.forEach((s, sIdx) => {
    const g = computeBarSlots(data.x, xScale, gap, grp ? visibleSeries.length : 1, grp ? sIdx : 0);
    s.y.forEach((raw, i) => {
      if (!isFin(raw)) return;
      const y1 = yScale(raw);
      const prevRaw = i > 0 ? s.y[i - 1] : null;
      const baseFill = resolveBarFill(raw, isFin(prevRaw) ? prevRaw : null, s, sIdx, colorMode, thresholds);
      out.push({
        key: `t:${s.id}:${i}`,
        x: g.xs[i] + g.offset,
        y: Math.min(y0, y1),
        width: g.barW,
        height: Math.abs(y0 - y1),
        fill: resolvePointColor(input.barColor, i, rx[i] ?? i, raw, s, sIdx, baseFill),
        index: i,
        value: raw,
        opacity: baseOp,
        pattern: resolvePointPattern(input.barPattern, i, rx[i] ?? i, raw, s, sIdx)
      });
    });
  });
  return out;
}
