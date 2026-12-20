import { assignAnnotationLanes } from '../../core/annotations.js';
import { formatDelta } from '../../core/format.js';
import { clamp, isFin } from '../../core/num.js';
import { toEpochMs } from '../../core/scales.js';
import { formatUtcTick, niceTicks } from '../../core/ticks.js';
import type {
  AnnotationSpec,
  AxisConfig,
  AxisTickSpec,
  SeriesSpec,
  ThresholdSpec,
  TooltipContext,
  XDatum,
  ZoneSpec
} from '../../core/types.js';
import { resolveYTickCount } from '../context.svelte.js';
import type { ChartContext } from '../context.svelte.js';
import { resolveGrid } from '../grid.js';
import type { ResolvedGrid } from '../grid.js';
import { fmtN, formatTipVal, isDataEmpty, safeCol, seriesStroke } from './cartesian-shared.js';
import type { FormatTipOptions, PlotBase, PlotHover, PlotPath, SharedCartesianProps } from './cartesian-shared.js';

export interface CartesianFrameProps extends SharedCartesianProps {
  variantClass: string;
  yAxes?: Record<string, AxisConfig>;
  leftKey?: string;
  rightKey?: string;
  formatRightY?: (value: number) => string;
  stacked?: boolean;
  stackMode?: 'normal' | 'percent';
  includeZero?: boolean;
  padXForBars?: boolean;
  extraThresh?: ReadonlyArray<ThresholdSpec>;
  spaghetti?: boolean;
  forecastFrom?: number;
  buildBase: (ctx: ChartContext) => PlotBase;
  buildHover?: (ctx: ChartContext) => PlotHover;
  plotAttach?: (ctx: ChartContext) => (node: HTMLElement) => void | (() => void);
}

export function computeFrameMeta(p: CartesianFrameProps) {
  const yAxes = p.yAxes ?? {};
  const lKey = p.leftKey ?? ('left' in yAxes ? 'left' : undefined);
  const rKey = p.rightKey ?? ('right' in yAxes ? 'right' : Object.keys(yAxes).find((k) => k !== lKey));
  return {
    h: p.height ?? 240,
    empty: isDataEmpty(p.data),
    lKey,
    rKey,
    grid: resolveGrid(p.grid, p.xAxis?.grid, p.yAxis?.grid, p.showGrid),
    pad: !rKey || p.padding?.right != null ? p.padding : { ...p.padding, right: (p.width ?? 640) <= 420 ? 44 : 52 },
    hm: p.hoverMode ?? (p.spaghetti ? 'point' : 'slice'),
    tipFmt: (v: number, s: SeriesSpec) => formatTipVal(p, v, s)
  };
}

export interface OverlayDiv {
  c: string;
  s: string;
  bg?: string;
  t?: string;
  tc?: string;
  ts?: string;
}
export interface AxisModel {
  c: string;
  tc: string;
  lc: string;
  l: string;
  ticks: Array<{ s: string; v: string }>;
}
export interface TipRow {
  c: string;
  l: string;
  v?: string;
  sw?: string;
  st?: string;
}

export interface FrameLayoutOpts extends FormatTipOptions {
  xAxis?: AxisConfig;
  yAxis?: AxisConfig;
  zones?: ReadonlyArray<ZoneSpec>;
  thresholds?: ReadonlyArray<ThresholdSpec>;
  extraThresh?: ReadonlyArray<ThresholdSpec>;
  annotations?: ReadonlyArray<AnnotationSpec>;
  formatX?: (value: XDatum) => string;
  showCrosshair?: boolean;
  forecastFrom?: number;
}

export function buildFrameLayout(
  ctx: ChartContext,
  p: FrameLayoutOpts,
  lKey: string | undefined,
  rKey: string | undefined,
  grid: ResolvedGrid
) {
  const yAxes = p.yAxes ?? {};
  const xPos = (v: XDatum) =>
    ctx.xScale(ctx.xScaleType === 'band' && typeof v === 'string' ? ctx.data.x.indexOf(v) : toEpochMs(v));
  const tVal = (t: number | AxisTickSpec) => (typeof t === 'number' ? t : t.value);
  const yCfg = (k?: string) => (k ? yAxes[k] : undefined) ?? p.yAxis;
  const yList = (k?: string): ReadonlyArray<number | AxisTickSpec> => {
    const cfg = yCfg(k);
    const sc = ctx.getYScale(k);
    return cfg?.ticks?.length
      ? cfg.ticks
      : niceTicks(sc.domain[0], sc.domain[1], resolveYTickCount(undefined, cfg?.tickCount, ctx.plotHeight));
  };

  const under: OverlayDiv[] = [];
  const over: OverlayDiv[] = [];
  const addZone = (z: {
    from: number;
    to: number;
    axis?: string;
    yAxisId?: string;
    color?: string;
    opacity?: number;
    label?: string;
  }) => {
    const isX = z.axis === 'x';
    const sc = isX ? ctx.xScale : ctx.getYScale(z.yAxisId);
    const a = clamp(sc(z.from), 0, 100);
    const b = clamp(sc(z.to), 0, 100);
    const sz = Math.abs(b - a);
    if (!Number.isFinite(sz) || sz <= 0) return;
    under.push({
      c: `cs-zone cs-p cs-pe ${isX ? 'cs-y' : 'cs-x'}`,
      s: `${isX ? 'left' : 'top'}:${Math.min(a, b)}%;${isX ? 'width' : 'height'}:${sz}%`,
      bg: `background:${safeCol(z.color, 'var(--cs-good)')};opacity:${z.opacity ?? 0.1}`,
      t: z.label,
      tc: 'cs-zl cs-p cs-l'
    });
  };
  for (const z of p.zones ?? []) addZone(z);
  for (const a of p.annotations ?? []) if (a.kind === 'band') addZone(a);

  const lTicks = yList(lKey);
  const lSc = ctx.getYScale(lKey);
  const [d0, d1] = ctx.xDomain;
  let xList: ReadonlyArray<number | AxisTickSpec> = p.xAxis?.ticks ?? [];
  if (!xList.length) {
    let xt = niceTicks(d0, d1, p.xAxis?.tickCount ?? 6, ctx.plotWidth);
    const isInt =
      ctx.xScaleType === 'band' ||
      (ctx.xScaleType === 'linear' &&
        ctx.xNums.length > 0 &&
        ctx.xNums.every(Number.isInteger) &&
        Math.abs(d1 - d0) >= 3);
    if (isInt && xt.length) {
      const ints = xt.filter(Number.isInteger);
      xt = ints.length >= 2 ? ints : [...new Set(xt.map(Math.round))].filter((t) => t >= d0 && t <= d1);
    }
    xList = xt;
  }
  const front = grid.layer === 'front';
  const gDst = front ? over : under;
  const gExt = grid.color ? `;border-color:${safeCol(grid.color, 'var(--cs-grid)')};opacity:1` : '';
  if (grid.horizontal) {
    const hc = `cs-grid-h${grid.dashed ? ' cs-grid-d' : ''} cs-p cs-x cs-pe`;
    for (const t of lTicks) {
      const pos = lSc(tVal(t));
      if (!front || (pos > 0.1 && pos < 99.9)) gDst.push({ c: hc, s: `top:${pos}%${gExt}` });
    }
  }
  if (grid.vertical) {
    for (const t of xList) gDst.push({ c: 'cs-grid-v cs-p cs-y cs-pe', s: `left:${ctx.xScale(tVal(t))}%${gExt}` });
  }

  const fX = (t: number) =>
    p.xAxis?.format
      ? p.xAxis.format(t)
      : p.formatX
        ? p.formatX(t)
        : ctx.xScaleType === 'time'
          ? formatUtcTick(t, ctx.xDomain[1] - ctx.xDomain[0], ctx.locale, ctx.timeZone)
          : ctx.xScaleType === 'band'
            ? String(ctx.data.x[Math.round(t)] ?? '')
            : fmtN(t, ctx.locale);
  const mkY = (side: string, k?: string, fmt?: (v: number) => string, lbl?: string): AxisModel => {
    const cfg = yCfg(k);
    const sc = ctx.getYScale(k);
    const list = k === lKey ? lTicks : yList(k);
    const marks = Boolean(cfg?.tickMarks || list.some((t) => typeof t !== 'number' && t.color));
    const ticks = list.map((t) => {
      const v = typeof t === 'number' ? t : t.value;
      const o = typeof t === 'number' ? null : t;
      return {
        s: `top:${sc(v)}%${o?.color ? `;--m:${safeCol(o.color, 'var(--cs-text)')}` : ''}`,
        v: o?.label ?? (fmt ? fmt(v) : fmtN(v, ctx.locale))
      };
    });
    return {
      c: `cs-axis-y cs-axis-y-${side}${ctx.isAxisDimmed(k) ? ' cs-axis-dim' : ''} cs-p cs-y cs-pe`,
      tc: `cs-tick-y cs-p cs-tk${marks ? ' cs-tm' : ''}`,
      lc: 'cs-axis-label-y cs-p cs-tk',
      l: lbl ?? '',
      ticks
    };
  };
  const lCfg = yCfg(lKey);
  const axes: AxisModel[] = [
    {
      c: 'cs-axis-x cs-p cs-x cs-pe',
      tc: `cs-tick-x cs-p cs-tk${p.xAxis?.tickMarks ? ' cs-xm' : ''}`,
      lc: 'cs-axis-label-x cs-p cs-tk',
      l: p.xAxis?.label ?? '',
      ticks: xList.map((t) => {
        const v = tVal(t);
        return { s: `left:${ctx.xScale(v)}%`, v: (typeof t !== 'number' && t.label) || fX(v) };
      })
    },
    mkY(
      lCfg?.position === 'right' ? 'right' : 'left',
      lKey,
      (lKey ? yAxes[lKey]?.format : undefined) ?? p.formatY,
      lCfg?.label
    )
  ];
  if (rKey) axes.push(mkY('right', rKey, p.formatRightY ?? yAxes[rKey]?.format, yAxes[rKey]?.label));

  const sloped: PlotPath[] = [];
  (p.annotations ?? []).forEach((a, i) => {
    if (a.kind !== 'sloped') return;
    const sc = ctx.getYScale(a.yAxisId);
    const [x1, y1, x2, y2] = [xPos(a.x1), sc(a.y1), xPos(a.x2), sc(a.y2)];
    if (Number.isFinite(x1 + y1 + x2 + y2)) {
      sloped.push({
        key: `sl-${i}`,
        cls: 'cs-sloped',
        d: `M ${x1} ${y1} L ${x2} ${y2}`,
        stroke: safeCol(a.color, 'var(--cs-axis)'),
        width: 1.25,
        dash: a.style !== 'solid'
      });
    }
  });

  const addThr = (t: {
    value: number;
    axis?: string;
    yAxisId?: string;
    style?: string;
    color?: string;
    label?: string;
  }) => {
    if (t.style === 'none') return;
    const isX = t.axis === 'x';
    const pos = isX ? ctx.xScale(t.value) : ctx.getYScale(t.yAxisId)(t.value);
    if (!Number.isFinite(pos) || pos < -0.5 || pos > 100.5) return;
    const cl = safeCol(t.color, 'var(--cs-warn)');
    const side = isX ? 'left' : 'top';
    over.push({
      c: `cs-threshold cs-p cs-pe ${isX ? 'cs-thx cs-y' : 'cs-thy cs-x'}`,
      s: `${side}:${pos}%;border-${side}-style:${t.style === 'solid' ? 'solid' : 'dashed'};border-color:${cl}`,
      t: t.label,
      tc: 'cs-tl cs-p cs-l',
      ts: `color:${cl}`
    });
  };
  for (const t of [...(p.extraThresh ?? []), ...(p.thresholds ?? [])]) addThr(t);
  for (const a of p.annotations ?? []) if (a.kind === 'horizontal') addThr(a);
  const laneFn = (v: XDatum) => (xPos(v) / 100) * ctx.plotWidth;
  for (const it of assignAnnotationLanes(p.annotations ?? [], laneFn, ctx.plotWidth)) {
    if (it.xPct < 0 || it.xPct > 100) continue;
    const cl = safeCol(it.color, 'var(--cs-axis)');
    over.push({
      c: 'cs-annotation-v cs-p cs-pe cs-y',
      s: `left:${it.xPct}%;border-left-style:${it.style === 'solid' ? 'solid' : 'dashed'};border-color:${cl}`,
      t: it.label,
      tc: 'cs-annotation-label cs-p cs-l',
      ts: `top:${it.lane * 15}px;color:${cl}`
    });
  }
  return { under, axes, sloped, over };
}

export function buildHoverDivs(ctx: ChartContext, p: FrameLayoutOpts, hover: PlotHover): OverlayDiv[] {
  const out: OverlayDiv[] = [];
  const lb = hover.label;
  if (lb) {
    out.push({ c: 'cs-il cs-p cs-l', s: `left:${lb.xPct}%;top:${lb.yPct}%;color:${lb.color}`, t: lb.text, tc: '' });
  }
  const a = ctx.active;
  if ((p.showCrosshair ?? true) && a) {
    out.push({ c: 'cs-cv cs-p cs-y', s: `left:${ctx.xScale(ctx.xNums[a.pointIndex] ?? toEpochMs(a.x))}%` });
    if (ctx.hoverMode === 'point' && a.mode === 'point') {
      out.push({ c: 'cs-ch cs-p cs-x', s: `top:${ctx.getYScale(a.series.yAxisId)(a.y)}%` });
    }
  }
  return out;
}

export function buildTipRows(ctx: ChartContext, p: FrameLayoutOpts, a: TooltipContext): TipRow[] {
  const rows: TipRow[] = [{ c: 'cs-th', l: p.formatX ? p.formatX(a.x) : String(a.x) }];
  const push = (s: SeriesSpec, y: number, idx: number, cmp?: number | null, dPct?: number | null) => {
    const st = `background:${seriesStroke(ctx, s)}`;
    const fv = (v: number) => formatTipVal(p, v, s);
    const fc = s.forecastFrom ?? p.forecastFrom;
    rows.push({
      c: 'cs-tr',
      l: (s.label ?? s.id) + (fc !== undefined && idx >= fc ? ' (forecast)' : ''),
      v: fv(y),
      sw: 'cs-sw',
      st
    });
    const lo = s.bandLower?.[idx];
    const hi = s.bandUpper?.[idx];
    if (isFin(lo) && isFin(hi)) rows.push({ c: 'cs-td', l: `${s.bandLabel ?? 'Range'}: ${fv(lo)}–${fv(hi)}` });
    if (cmp != null) {
      if (dPct != null) {
        const dc = dPct > 0 ? ' cs-td-u' : dPct < 0 ? ' cs-td-d' : '';
        rows.push({ c: `cs-td${dc}`, l: `${formatDelta(dPct, 1)} vs prior` });
      }
      rows.push({ c: 'cs-tr cs-tm', l: s.comparisonLabel ?? 'Prior', v: fv(cmp), sw: 'cs-sw cs-sw-d', st });
    }
  };
  if (a.mode === 'point') push(a.series, a.y, a.pointIndex, a.comparison, a.deltaPct);
  else {
    for (const it of a.items) push(it.series, it.y, it.pointIndex, it.comparison, it.deltaPct);
    for (const m of a.missing) rows.push({ c: 'cs-tr cs-tm', l: m, v: 'no measured value' });
  }
  return rows;
}

export function buildReadout(ctx: ChartContext, p: FormatTipOptions): string[] {
  const a = ctx.active;
  const fmt = (s: SeriesSpec, y: number) => `${s.label ?? s.id}: ${formatTipVal(p, y, s)}`;
  if (a?.mode === 'slice' && a.items.length) return a.items.map((it) => fmt(it.series, it.y));
  if (a?.mode === 'point') return [fmt(a.series, a.y)];
  return ctx.visibleSeries.flatMap((s) => {
    for (let i = s.y.length - 1; i >= 0; i--) {
      if (isFin(s.y[i])) return [fmt(s, s.y[i] as number)];
    }
    return [];
  });
}
