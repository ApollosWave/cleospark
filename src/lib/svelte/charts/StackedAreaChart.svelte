<script lang="ts">
  import { buildAreaPath, buildDivergingAreaPaths, buildLinePath } from '../../core/path.js';
  import { cumulative as toCumulative, stackSeries } from '../../core/stack.js';
  import type { SeriesSpec, ZoomRange } from '../../core/types.js';
  import type { ChartContext } from '../context.svelte.js';
  import CartesianFrame from './CartesianFrame.svelte';
  import { safeCol, seriesStroke, xPositions } from './cartesian-shared.js';
  import type { PlotBase, PlotDot, PlotHover, PlotPath, SharedCartesianProps } from './cartesian-shared.js';

  interface Props extends SharedCartesianProps {
    mode?: 'normal' | 'percent';
    diverging?: boolean;
    positiveColor?: string;
    negativeColor?: string;
    fillOpacity?: number;
    cumulative?: boolean;
  }

  let { zoomRange = $bindable<ZoomRange | null | undefined>(undefined), ...p }: Props = $props();
  const chartData = $derived(p.cumulative ? toCumulative(p.data) : p.data);

  let stackCache: {
    x: ReadonlyArray<unknown>;
    vis: ReadonlyArray<SeriesSpec>;
    mode: 'normal' | 'percent';
    layers: ReturnType<typeof stackSeries>;
  } | null = null;

  function getStacked(ctx: ChartContext) {
    const mode = p.mode ?? 'normal';
    if (stackCache && stackCache.x === ctx.data.x && stackCache.vis === ctx.visibleSeries && stackCache.mode === mode) {
      return stackCache.layers;
    }
    const layers = stackSeries({ x: ctx.data.x, series: ctx.visibleSeries }, mode);
    stackCache = { x: ctx.data.x, vis: ctx.visibleSeries, mode, layers };
    return layers;
  }

  function withZeroCrossings(
    xs: number[],
    ys: Array<number | null>,
    zY: number,
    connectNulls: boolean
  ): [number[], Array<number | null>] {
    const outX: number[] = [];
    const outY: Array<number | null> = [];
    let prevX: number | null = null;
    let prevY: number | null = null;
    for (let i = 0; i < xs.length; i++) {
      const x = xs[i];
      const y = ys[i];
      if (y != null && Number.isFinite(y)) {
        if (prevX !== null && prevY !== null && ((prevY < zY && y > zY) || (prevY > zY && y < zY))) {
          const t = (zY - prevY) / (y - prevY);
          outX.push(prevX + t * (x - prevX));
          outY.push(zY);
        }
        prevX = x;
        prevY = y;
      } else if (!connectNulls) {
        prevX = null;
        prevY = null;
      }
      outX.push(x);
      outY.push(y);
    }
    return [outX, outY];
  }

  function buildBase(ctx: ChartContext): PlotBase {
    const xs = xPositions(ctx);
    const opD = p.fillOpacity ?? 0.24;
    const paths: PlotPath[] = [];
    if (p.diverging) {
      const pos = safeCol(p.positiveColor, 'var(--cs-good)');
      const neg = safeCol(p.negativeColor, 'var(--cs-poor)');
      for (const s of ctx.visibleSeries) {
        const yS = ctx.getYScale(s.yAxisId);
        const zY = yS(0);
        const ys = s.y.map((v) => (v == null ? null : yS(v)));
        const curve = p.curve ?? s.curve ?? 'monotone';
        const cn = s.connectNulls ?? p.connectNulls ?? false;
        const po = { curve, connectNulls: cn };
        const [dXs, dYs] =
          curve === 'step-before' || curve === 'step-after' ? [xs, ys] : withZeroCrossings(xs, ys, zY, cn);
        const pt = buildDivergingAreaPaths(dXs, dYs, zY, po);
        const sk = buildLinePath(dXs, dYs, po);
        const op = s.fillOpacity ?? opD;
        if (pt.positive)
          paths.push({ key: `${s.id}-p`, cls: 'cs-diverging-pos', d: pt.positive, fill: pos, fillOp: op });
        if (pt.negative)
          paths.push({ key: `${s.id}-n`, cls: 'cs-diverging-neg', d: pt.negative, fill: neg, fillOp: op });
        if (sk)
          paths.push({
            key: `${s.id}-l`,
            cls: 'cs-line',
            d: sk,
            stroke: seriesStroke(ctx, s),
            width: s.strokeWidth ?? 1.8
          });
      }
      return { paths };
    }
    getStacked(ctx).forEach((l, idx) => {
      const s = ctx.visibleSeries[idx];
      const yS = ctx.getYScale(s.yAxisId);
      const col = seriesStroke(ctx, s);
      const curve = p.curve ?? s.curve ?? 'monotone';
      const safeY = (v: number) => {
        const y = yS(v);
        return Number.isFinite(y) ? y : 100;
      };
      const topYs = l.y1.map(safeY);
      const d = buildAreaPath(xs, topYs, l.y0.map(safeY), { curve });
      const topLine = buildLinePath(xs, topYs, { curve });
      if (d) paths.push({ key: `${s.id}-a`, cls: 'cs-stacked-area', d, fill: col, fillOp: s.fillOpacity ?? opD });
      if (topLine) {
        paths.push({
          key: `${s.id}-l`,
          cls: 'cs-stacked-line',
          d: topLine,
          stroke: col,
          width: s.strokeWidth ?? 1.8,
          dash: s.dashed
        });
      }
    });
    return { paths };
  }

  function buildHover(ctx: ChartContext): PlotHover {
    const act = ctx.active;
    if (!act) return {};
    const cx = (ctx.xScale(ctx.xNums[act.pointIndex]) / 100) * ctx.plotWidth;
    const dots: PlotDot[] = [];
    if (p.diverging) {
      const list = act.mode === 'point' ? [{ series: act.series, y: act.y }] : act.items;
      for (const it of list) {
        dots.push({
          cx,
          cy: (ctx.getYScale(it.series.yAxisId)(it.y) / 100) * ctx.plotHeight,
          r: 4,
          fill: seriesStroke(ctx, it.series)
        });
      }
      return { dots };
    }
    getStacked(ctx).forEach((l, idx) => {
      const s = ctx.visibleSeries[idx];
      const yv = l.y1[act.pointIndex];
      if (yv == null || !Number.isFinite(yv)) return;
      dots.push({ cx, cy: (ctx.getYScale(s.yAxisId)(yv) / 100) * ctx.plotHeight, r: 4, fill: seriesStroke(ctx, s) });
    });
    return { dots };
  }
</script>

<CartesianFrame
  {...p}
  variantClass="cs-area-chart"
  data={chartData}
  yAxis={p.diverging
    ? { ...p.yAxis, softMin: Math.min(p.yAxis?.softMin ?? 0, 0), softMax: Math.max(p.yAxis?.softMax ?? 0, 0) }
    : p.yAxis}
  stacked={!p.diverging}
  stackMode={p.mode ?? 'normal'}
  extraThresh={p.diverging ? [{ value: 0, style: 'solid', color: 'var(--cs-axis)' }] : []}
  ariaLabel={p.ariaLabel ?? 'Stacked area chart'}
  bind:zoomRange
  {buildBase}
  {buildHover}
/>
