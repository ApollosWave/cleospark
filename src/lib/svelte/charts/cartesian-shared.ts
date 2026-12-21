import type { Snippet } from 'svelte';

import { safeColor } from '../../core/escape.js';
import { clamp, isFin } from '../../core/num.js';
import { buildLinePath } from '../../core/path.js';
import type { NumericScale } from '../../core/scales.js';
import { normalizeZoomDrag } from '../../core/zoom.js';
import type {
  AnnotationSpec,
  AxisConfig,
  ChartPadding,
  ColumnarData,
  CurveType,
  HoverMode,
  SeriesSpec,
  SyncGroup,
  ThresholdSpec,
  TooltipContext,
  XDatum,
  ZoneSpec,
  ZoomRange
} from '../../core/types.js';
import { seriesColor } from '../context.svelte.js';
import type { ChartContext } from '../context.svelte.js';
import type { GridProp } from '../grid.js';

export interface SharedCartesianProps {
  id?: string;
  data: ColumnarData;
  xAxis?: AxisConfig;
  yAxis?: AxisConfig;
  curve?: CurveType;
  connectNulls?: boolean;
  thresholds?: ReadonlyArray<ThresholdSpec>;
  zones?: ReadonlyArray<ZoneSpec>;
  annotations?: ReadonlyArray<AnnotationSpec>;
  grid?: GridProp;
  showGrid?: boolean;
  showLegend?: boolean;
  showTooltip?: boolean;
  showCrosshair?: boolean;
  showReadout?: boolean;
  hoverMode?: HoverMode;
  followLive?: boolean;
  zoomable?: boolean;
  zoomRange?: ZoomRange | null;
  autoScaleY?: boolean;
  sync?: SyncGroup;
  width?: number;
  height?: number;
  padding?: Partial<ChartPadding>;
  timeZone?: string;
  locale?: string;
  formatX?: (value: XDatum) => string;
  formatY?: (value: number) => string;
  formatValue?: (value: number, series: SeriesSpec) => string;
  formatTooltipValue?: (value: number, series: SeriesSpec) => string;
  baseColor?: string;
  ariaLabel?: string;
  loading?: boolean;
  emptyText?: string;
  class?: string;
  style?: string;
  onHover?: (ctx: TooltipContext | null) => void;
  onZoomChange?: (range: ZoomRange | null) => void;
  children?: Snippet<[ChartContext]>;
  tooltip?: Snippet<[TooltipContext | null]>;
  legend?: Snippet<[ChartContext]>;
  empty?: string | Snippet;
  zoomReset?: Snippet<[() => void]>;
}

export interface FormatTipOptions {
  formatTooltipValue?: (value: number, series: SeriesSpec) => string;
  formatValue?: (value: number, series: SeriesSpec) => string;
  formatRightY?: (value: number) => string;
  formatY?: (value: number) => string;
  yAxes?: Readonly<Record<string, AxisConfig>>;
  rightKey?: string;
  locale?: string;
}

export interface PlotDef {
  id: string;
  stops: ReadonlyArray<{ offset: number; color: string }>;
}
export interface PlotPath {
  key: string;
  cls: string;
  d: string;
  stroke?: string;
  width?: number;
  dash?: boolean;
  opacity?: number;
  fill?: string;
  fillOp?: number;
}
export interface PlotRect {
  cls: string;
  x: number;
  y: number;
  w: number;
  h: number;
  rx?: number;
  ry?: number;
  fill: string;
  op: number;
}
export interface PlotDot {
  cx: number;
  cy: number;
  r: number;
  fill: string;
  op?: number;
}
export interface PlotUnder {
  c: string;
  s: string;
}
export interface PlotBase {
  defs?: ReadonlyArray<PlotDef>;
  rects?: ReadonlyArray<PlotRect>;
  paths?: ReadonlyArray<PlotPath>;
  dots?: ReadonlyArray<PlotDot>;
  under?: ReadonlyArray<PlotUnder>;
}
export interface PlotHover {
  path?: PlotPath;
  dots?: ReadonlyArray<PlotDot>;
  label?: { xPct: number; yPct: number; text: string; color: string };
  stats?: ReadonlyArray<string>;
}

const nfCache = new Map<string, Intl.NumberFormat>();
export function fmtN(v: number, loc: string): string {
  if (!isFin(v)) return '—';
  let f = nfCache.get(loc);
  if (!f) {
    f = new Intl.NumberFormat(loc, { maximumFractionDigits: 2 });
    nfCache.set(loc, f);
  }
  return f.format(v);
}

export const safeCol = safeColor;
export const seriesStroke = (ctx: ChartContext, s: SeriesSpec): string => seriesColor(s, ctx.seriesIndexOf(s));
export const xPositions = (ctx: ChartContext): number[] => ctx.xNums.map((v) => ctx.xScale(v));
export const yThresholdsFor = (ts: ReadonlyArray<ThresholdSpec> | undefined, s: SeriesSpec): ThresholdSpec[] =>
  (ts ?? []).filter((t) => t.axis !== 'x' && (!t.yAxisId || t.yAxisId === s.yAxisId));
export const isDataEmpty = (d: ColumnarData): boolean =>
  !d.x.length || !d.series.length || d.series.every((s) => s.y.every((v) => !isFin(v)));

export const linePathD = (
  xs: ReadonlyArray<number>,
  s: SeriesSpec,
  yScale: NumericScale,
  vals: ReadonlyArray<number | null | undefined>,
  curve?: CurveType,
  connectNulls = false
): string =>
  buildLinePath(
    xs,
    vals.map((v) => (v == null ? null : yScale(v))),
    { curve: curve ?? s.curve, connectNulls: s.connectNulls ?? connectNulls }
  );

export function rangeBandPathD(
  xs: ReadonlyArray<number>,
  s: SeriesSpec,
  yScale: NumericScale,
  curve?: CurveType,
  connectNulls = false
): string {
  const { bandLower: lb, bandUpper: ub } = s;
  if (!lb || !ub) return '';
  const n = Math.min(xs.length, lb.length, ub.length);
  const c = curve ?? s.curve;
  const rc: CurveType | undefined = c === 'step-before' ? 'step-after' : c === 'step-after' ? 'step-before' : c;
  const bridge = s.connectNulls ?? connectNulls;
  const parts: string[] = [];
  const rx: number[] = [];
  const rh: number[] = [];
  const rl: number[] = [];
  const flush = () => {
    if (rx.length > 1) {
      const top = buildLinePath(rx, rh, { curve: c });
      const bot = buildLinePath(rx.reverse(), rl.reverse(), { curve: rc }).slice(2);
      parts.push(`${top} L ${bot} Z`);
    }
    rx.length = rh.length = rl.length = 0;
  };
  for (let i = 0; i < n; i++) {
    const a = lb[i];
    const b = ub[i];
    if (isFin(a) && isFin(b)) {
      rx.push(xs[i]);
      rh.push(yScale(Math.max(a, b)));
      rl.push(yScale(Math.min(a, b)));
    } else if (!bridge) flush();
  }
  flush();
  return parts.join(' ');
}

export function missingGapRanges(ctx: ChartContext, xs = xPositions(ctx)): Array<readonly [number, number]> {
  const n = xs.length;
  const vis = ctx.visibleSeries;
  const out: Array<readonly [number, number]> = [];
  if (!n || !vis.length) return out;
  const miss = (k: number) => vis.every((s) => !isFin(s.y[k]));
  for (let i = 0; i < n; i++) {
    if (!miss(i)) continue;
    let j = i;
    while (j + 1 < n && miss(j + 1)) j++;
    const a = clamp(i > 0 ? (xs[i - 1] + xs[i]) / 2 : xs[0], 0, 100);
    const b = clamp(j < n - 1 ? (xs[j] + xs[j + 1]) / 2 : xs[n - 1], 0, 100);
    if (b - a > 0.2) out.push([a, b - a]);
    i = j;
  }
  return out;
}

export function formatTipVal(p: FormatTipOptions, v: number, s: SeriesSpec): string {
  const fTip = p.formatTooltipValue ?? p.formatValue;
  if (fTip) return fTip(v, s);
  const rKey = p.rightKey ?? (p.yAxes && 'right' in p.yAxes ? 'right' : undefined);
  if (s.yAxisId && s.yAxisId === rKey && p.formatRightY) return p.formatRightY(v);
  const axFmt = s.yAxisId ? p.yAxes?.[s.yAxisId]?.format : undefined;
  return axFmt ? axFmt(v) : p.formatY ? p.formatY(v) : fmtN(v, p.locale ?? 'en-US');
}

export function createBrushAttach(
  ctx: ChartContext,
  plotEl: HTMLElement | null,
  setDrag: (style: string | null) => void
) {
  return (node: HTMLElement) => {
    const host = plotEl ?? node;
    let id: number | null = null;
    let a = 0;
    const lx = (e: PointerEvent) => {
      const r = host.getBoundingClientRect();
      return clamp(e.clientX - (r.width > 0 ? r : node.getBoundingClientRect()).left, 0, ctx.plotWidth);
    };
    const pct = (v: number) => (v / ctx.plotWidth) * 100;
    const emit = (x: number, y: number) => setDrag(`left:${pct(Math.min(x, y))}%;width:${pct(Math.abs(y - x))}%`);
    const clr = () => {
      if (id !== null && host.hasPointerCapture?.(id)) host.releasePointerCapture(id);
      id = null;
      setDrag(null);
    };
    const evs: ReadonlyArray<readonly [string, (e: Event) => void]> = [
      [
        'pointerdown',
        (ev) => {
          const e = ev as PointerEvent;
          if (e.button !== 0 || ctx.plotWidth <= 0 || (e.target as Element)?.closest?.('button')) return;
          id = e.pointerId;
          a = lx(e);
          emit(a, a);
          host.setPointerCapture?.(id);
        }
      ],
      [
        'pointermove',
        (ev) => {
          const e = ev as PointerEvent;
          if (e.pointerId === id) emit(a, lx(e));
        }
      ],
      [
        'pointerup',
        (ev) => {
          const e = ev as PointerEvent;
          if (e.pointerId !== id) return;
          const norm = normalizeZoomDrag(a, lx(e), 4);
          clr();
          if (!norm) return;
          const x0 = ctx.xScale.invert(pct(norm[0]));
          const x1 = ctx.xScale.invert(pct(norm[1]));
          ctx.setZoom([Math.min(x0, x1), Math.max(x0, x1)]);
        }
      ],
      ['pointercancel', clr],
      ['lostpointercapture', clr],
      ['dblclick', () => ctx.resetZoom()]
    ];
    for (const [k, fn] of evs) host.addEventListener(k, fn);
    return () => {
      for (const [k, fn] of evs) host.removeEventListener(k, fn);
    };
  };
}
