<script lang="ts">
  import { clamp, minMaxFinite } from '../../core/num.js';
  import { inferXScaleType, toEpochMs } from '../../core/scales.js';
  import { classifyThreshold } from '../../core/thresholds.js';
  import type { AxisConfig, ColumnarData, ZoomRange } from '../../core/types.js';
  import { resolveBarGap, resolveBarRadius, type BarGapValue } from '../bar-gap.js';
  import type { ChartContext } from '../context.svelte.js';
  import CartesianFrame from './CartesianFrame.svelte';
  import { linePathD, safeCol, seriesStroke, xPositions, yThresholdsFor } from './cartesian-shared.js';
  import type { PlotBase, PlotDot, PlotHover, PlotPath, PlotRect, SharedCartesianProps } from './cartesian-shared.js';

  interface Props extends Omit<SharedCartesianProps, 'connectNulls'> {
    yAxes?: Record<string, AxisConfig>;
    barGap?: BarGapValue;
    barRadius?: number;
    barAlignment?: 'center' | 'before' | 'after' | 'edge';
    formatRightY?: (value: number) => string;
  }

  let { zoomRange = $bindable<ZoomRange | null | undefined>(undefined), ...p }: Props = $props();

  const chartData = $derived<ColumnarData>(
    p.data.series.length === 0 || p.data.series.some((s) => s.kind !== undefined)
      ? p.data
      : { x: p.data.x, series: p.data.series.map((s, i) => (i === 0 ? { ...s, kind: 'bar' as const } : s)) }
  );

  const cfg = $derived.by(() => {
    const yAxes = p.yAxes ?? {};
    const ts = p.thresholds ?? [];
    const zs = p.zones ?? [];
    const w = p.width ?? 640;
    const leftKey = 'left' in yAxes ? 'left' : undefined;
    const rightKey =
      'right' in yAxes
        ? 'right'
        : (Object.keys(yAxes).find((k) => k !== leftKey) ??
          ([...chartData.series, ...ts, ...zs].some((x) => x.yAxisId === 'right') ? 'right' : undefined));
    const expand = (ax: AxisConfig | undefined, axisId: string | undefined): AxisConfig | undefined => {
      let lo = ax?.softMin;
      let hi = ax?.softMax;
      const hit = (t?: string) =>
        rightKey && axisId === rightKey ? t === rightKey : t === leftKey || (!t && axisId === leftKey);
      for (const t of ts) {
        if (t.axis !== 'x' && hit(t.yAxisId)) {
          lo = lo === undefined ? t.value : Math.min(lo, t.value);
          hi = hi === undefined ? t.value : Math.max(hi, t.value);
        }
      }
      for (const z of zs) {
        if (z.axis !== 'x' && hit(z.yAxisId)) {
          lo = lo === undefined ? Math.min(z.from, z.to) : Math.min(lo, z.from, z.to);
          hi = hi === undefined ? Math.max(z.from, z.to) : Math.max(hi, z.from, z.to);
        }
      }
      return lo === ax?.softMin && hi === ax?.softMax ? ax : { ...ax, softMin: lo, softMax: hi };
    };
    const out: Record<string, AxisConfig> = {};
    for (const [k, ax] of Object.entries(yAxes)) out[k] = expand(ax, k) ?? ax;
    if (rightKey && !(rightKey in out))
      out[rightKey] = expand({ position: 'right' }, rightKey) ?? { position: 'right' };
    const pd = p.padding;
    const fmt = (k: string | undefined, fb?: (v: number) => string) => fb ?? (k ? yAxes[k]?.format : undefined);
    const align = p.barAlignment ?? 'edge';
    let xAxis = p.xAxis;
    if ((align === 'after' || align === 'before') && chartData.x.length > 1) {
      const xType = inferXScaleType(chartData.x, p.xAxis?.scale);
      if (xType !== 'log') {
        const xNums = xType === 'band' ? chartData.x.map((_, i) => i) : chartData.x.map(toEpochMs);
        const bounds = minMaxFinite(xNums);
        if (bounds) {
          let step = (bounds[1] - bounds[0]) / (xNums.length - 1);
          for (let i = 1; i < xNums.length; i++) {
            const d = Math.abs(xNums[i] - xNums[i - 1]);
            if (d > 0 && d < step) step = d;
          }
          if (step > 0) {
            xAxis = {
              ...p.xAxis,
              min: p.xAxis?.min ?? (align === 'before' ? bounds[0] - step : bounds[0]),
              max: p.xAxis?.max ?? (align === 'after' ? bounds[1] + step : bounds[1])
            };
          }
        }
      }
    }
    return {
      align,
      xAxis,
      leftKey,
      rightKey,
      yAxis: leftKey ? p.yAxis : expand(p.yAxis, undefined),
      yAxes: out,
      padding: {
        top: pd?.top ?? 28,
        right: pd?.right ?? (rightKey ? (w <= 420 ? 44 : 52) : 16),
        bottom: pd?.bottom ?? 32,
        left: pd?.left ?? (w <= 420 ? 42 : 48)
      },
      formatY: fmt(leftKey, p.formatY),
      formatRightY: fmt(rightKey, p.formatRightY)
    };
  });

  function buildBase(ctx: ChartContext): PlotBase {
    const xs = xPositions(ctx);
    const ts = p.thresholds ?? [];
    const xTs = ts.filter((t) => t.axis === 'x');
    let step = 100 / Math.max(1, ctx.data.x.length);
    for (let i = 1; i < xs.length; i++) {
      const d = Math.abs(xs[i] - xs[i - 1]);
      if (d > 0 && d < step) step = d;
    }
    const align = p.barAlignment ?? 'edge';
    const bars = ctx.visibleSeries.filter((s) => s.kind === 'bar');
    const spanPx = align === 'edge' ? ctx.plotWidth / Math.max(1, ctx.data.x.length - 1) : (step / 100) * ctx.plotWidth;
    const gap = resolveBarGap(p.barGap, ctx.plotEl, p.style, spanPx);
    const slotW = (align === 'edge' ? 100 / Math.max(1, ctx.data.x.length) : step) * (1 - gap);
    const barW = slotW / Math.max(1, bars.length);
    const rPx = resolveBarRadius(p.barRadius, ctx.plotEl, p.style);
    const rxBase = rPx > 0 && ctx.plotWidth > 0 ? (rPx / ctx.plotWidth) * 100 : 0;
    const ryBase = rPx > 0 && ctx.plotHeight > 0 ? (rPx / ctx.plotHeight) * 100 : 0;
    const baseOff = align === 'after' ? 0 : align === 'before' ? -slotW : -slotW / 2;
    const rects: PlotRect[] = [];

    bars.forEach((s, bi) => {
      const yS = ctx.getYScale(s.yAxisId);
      const zY = yS(0);
      const fb = seriesStroke(ctx, s);
      const yList = yThresholdsFor(ts, s);
      let prevX: number | null = null;
      let prevY: number | null = null;
      for (let i = 0; i < xs.length; i++) {
        const yv = s.y[i];
        if (yv == null || !Number.isFinite(yv)) continue;
        const yP = yS(yv);
        const xv = ctx.xNums[i];
        const fill =
          s.colorMode === 'threshold'
            ? xTs.length
              ? safeCol(classifyThreshold(xv, prevX, xTs, fb, s, 'x'), fb)
              : safeCol(classifyThreshold(yv, prevY, yList, fb, s), fb)
            : fb;
        const groupX = align === 'edge' ? xs[i] - (clamp(xs[i], 0, 100) / 100) * slotW : xs[i] + baseOff;
        const h = Math.abs(yP - zY);
        rects.push({
          cls: s.colorMode === 'threshold' ? 'cs-combo-bar' : 'cs-bar',
          x: groupX + bi * barW,
          y: Math.min(yP, zY),
          w: barW,
          h,
          rx: rxBase ? Math.min(barW / 2, rxBase) : undefined,
          ry: ryBase ? Math.min(h / 2, ryBase) : undefined,
          fill,
          op: s.fillOpacity ?? 0.72
        });
        prevX = xv;
        prevY = yv;
      }
    });

    const paths: PlotPath[] = [];
    for (const s of ctx.visibleSeries) {
      if (s.kind === 'bar') continue;
      const d = linePathD(xs, s, ctx.getYScale(s.yAxisId), s.y, p.curve);
      if (d)
        paths.push({
          key: s.id,
          cls: 'cs-line',
          d,
          stroke: seriesStroke(ctx, s),
          width: s.strokeWidth ?? 2,
          dash: s.dashed
        });
    }
    return { rects, paths };
  }

  function buildHover(ctx: ChartContext): PlotHover {
    const act = ctx.active;
    if (!act) return {};
    const cx = (ctx.xScale(ctx.xNums[act.pointIndex]) / 100) * ctx.plotWidth;
    const list = act.mode === 'point' ? [{ series: act.series, y: act.y }] : act.items;
    const dots: PlotDot[] = [];
    for (const it of list) {
      if (it.series.kind === 'bar') continue;
      dots.push({
        cx,
        cy: (ctx.getYScale(it.series.yAxisId)(it.y) / 100) * ctx.plotHeight,
        r: 4.5,
        fill: seriesStroke(ctx, it.series)
      });
    }
    return { dots };
  }
</script>

<CartesianFrame
  {...p}
  {...cfg}
  data={chartData}
  padXForBars={cfg.align === 'center'}
  variantClass="cs-combo-chart"
  ariaLabel={p.ariaLabel ?? 'Combo chart'}
  bind:zoomRange
  {buildBase}
  {buildHover}
/>
