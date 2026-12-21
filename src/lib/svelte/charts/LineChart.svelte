<script lang="ts">
  import { isFin } from '../../core/num.js';
  import { cumulative as toCumulative, summaryStats } from '../../core/stack.js';
  import { classifyThreshold, thresholdGradientStops } from '../../core/thresholds.js';
  import type { AxisConfig, SeriesSpec, ShowPointsMode, SliceContext, ZoomRange } from '../../core/types.js';
  import type { ChartContext } from '../context.svelte.js';
  import { attachQuadtree } from '../quadtree-attach.js';
  import CartesianFrame from './CartesianFrame.svelte';
  import {
    fmtN,
    formatTipVal,
    linePathD,
    missingGapRanges,
    rangeBandPathD,
    safeCol,
    seriesStroke,
    xPositions,
    yThresholdsFor
  } from './cartesian-shared.js';
  import type { PlotBase, PlotDef, PlotDot, PlotHover, PlotPath, SharedCartesianProps } from './cartesian-shared.js';

  interface Props extends SharedCartesianProps {
    yAxes?: Record<string, AxisConfig>;
    cumulative?: boolean;
    showPoints?: ShowPointsMode;
    spaghetti?: boolean;
    inlineHover?: boolean;
    showStats?: boolean;
    hatchMissing?: boolean;
    forecastFrom?: number;
  }

  const uid = $props.id();
  const SP_COL = 'var(--cs-series-1)';

  let { zoomRange = $bindable<ZoomRange | null | undefined>(undefined), ...p }: Props = $props();
  const chartData = $derived(p.cumulative ? toCumulative(p.data) : p.data);

  function buildBase(ctx: ChartContext): PlotBase {
    const xs = xPositions(ctx);
    const { plotWidth: w, plotHeight: h } = ctx;
    const { spaghetti: sp = false, thresholds: ts, curve, connectNulls, forecastFrom, showPoints, hatchMissing } = p;
    const hasCls = ts?.some((t) => t.classifyBand);
    const defs: PlotDef[] = [];
    const paths: PlotPath[] = [];
    const dots: PlotDot[] = [];
    let gc = 0;

    for (const s of ctx.visibleSeries) {
      const yS = ctx.getYScale(s.yAxisId);
      const col = seriesStroke(ctx, s);
      let st = col;
      const sw = s.strokeWidth ?? (sp ? 0.9 : 2);
      const add = (
        key: string,
        cls: string,
        x: ReadonlyArray<number>,
        v: ReadonlyArray<number | null | undefined>,
        width: number,
        dash?: boolean,
        opacity?: number,
        stroke = st
      ) => {
        const d = linePathD(x, s, yS, v, curve, connectNulls);
        if (d) paths.push({ key, cls, d, stroke, width, dash, opacity });
      };
      if (sp) {
        add(s.id, 'cs-spaghetti-line', xs, s.y, sw, s.dashed, 0.16, 'var(--cs-text, #0f172a)');
        continue;
      }
      const yList = s.colorMode === 'threshold' || hasCls ? yThresholdsFor(ts, s) : [];
      if (s.colorMode === 'threshold') {
        const gid = `cs-lg-${uid}-${gc++}`;
        st = `url(#${gid})`;
        defs.push({ id: gid, stops: thresholdGradientStops(yList, yS, col) });
      }
      if (s.bandLower && s.bandUpper) {
        const d = rangeBandPathD(xs, s, yS, curve, connectNulls);
        if (d) paths.push({ key: `${s.id}-b`, cls: 'cs-band-fill', d, fill: col, fillOp: s.bandOpacity ?? 0.16 });
      }
      const split = Math.floor(s.forecastFrom ?? forecastFrom ?? -1);
      if (split > 0 && split < xs.length - 1) {
        add(s.id, 'cs-line', xs.slice(0, split + 1), s.y.slice(0, split + 1), sw, s.dashed);
        add(`${s.id}-fc`, 'cs-line cs-line-forecast', xs.slice(split), s.y.slice(split), sw, true, 0.85);
      } else {
        add(s.id, 'cs-line', xs, s.y, sw, s.dashed, s.fillOpacity);
      }
      if (s.comparison) add(`${s.id}-c`, 'cs-line', xs, s.comparison, 1.5, true, 0.5);
      const pm = s.showPoints ?? showPoints ?? 'auto';
      const allPts = pm === 'always' || (pm === 'auto' && xs.length <= 30);
      if (pm !== 'never') {
        const r = allPts ? (xs.length > 100 ? 1.25 : 2.5) : 3;
        let prev: number | null = null;
        for (let i = 0; i < xs.length; i++) {
          const yv = s.y[i];
          const xp = xs[i];
          if (!isFin(yv) || xp < 0 || xp > 100) continue;
          if (allPts || (!isFin(s.y[i - 1]) && !isFin(s.y[i + 1]))) {
            const fill = yList.length ? safeCol(classifyThreshold(yv, prev, yList, col, s), col) : col;
            dots.push({ cx: (xp / 100) * w, cy: (yS(yv) / 100) * h, r, fill, op: s.fillOpacity });
          }
          prev = yv;
        }
      }
    }
    const under = hatchMissing
      ? missingGapRanges(ctx, xs).map(([l, w]) => ({
          c: 'cs-missing-gap cs-p cs-y cs-pe',
          s: `left:${l}%;width:${w}%`
        }))
      : undefined;
    return { defs, paths, dots, under };
  }

  function buildHover(ctx: ChartContext): PlotHover {
    const act = ctx.active;
    const pt = act?.mode === 'point' ? act : null;
    const { plotWidth: w, plotHeight: h } = ctx;
    let stats: string[] | undefined;
    if (p.showStats) {
      const tgt = pt?.series ?? ctx.visibleSeries[0] ?? ctx.data.series[0];
      if (tgt) {
        const s = summaryStats(tgt.y);
        const fmt = (v: number | null) => (v === null ? 'no data' : (p.formatY?.(v) ?? fmtN(v, ctx.locale)));
        stats = [...(['latest', 'min', 'max', 'mean'] as const).map((k) => `${k} ${fmt(s[k])}`), `${s.count} pts`];
      }
    }
    if (!act) return { stats };
    const xPct = ctx.xScale(ctx.xNums[act.pointIndex]);
    const cx = (xPct / 100) * w;
    const dots: PlotDot[] = [];
    const colOf = (s: SeriesSpec) => (p.spaghetti ? SP_COL : seriesStroke(ctx, s));
    for (const it of pt ? [pt] : (act as SliceContext).items) {
      const yS = ctx.getYScale(it.series.yAxisId);
      dots.push({ cx, cy: (yS(it.y) / 100) * h, r: 4.5, fill: colOf(it.series) });
      if (isFin(it.comparison)) dots.push({ cx, cy: (yS(it.comparison) / 100) * h, r: 4, fill: '#84cbea' });
    }
    const ptY = pt ? ctx.getYScale(pt.series.yAxisId) : null;
    const d =
      p.spaghetti && pt && ptY ? linePathD(xPositions(ctx), pt.series, ptY, pt.series.y, p.curve, p.connectNulls) : '';
    return {
      path: d ? { key: 'hl', cls: 'cs-spaghetti-highlight', d, stroke: SP_COL, width: 2.5 } : undefined,
      dots,
      stats,
      label:
        p.inlineHover && pt && ptY
          ? {
              xPct,
              yPct: ptY(pt.y),
              text: `${pt.series.label ?? pt.series.id}: ${formatTipVal(p, pt.y, pt.series)}`,
              color: colOf(pt.series)
            }
          : undefined
    };
  }
</script>

<CartesianFrame
  {...p}
  variantClass="cs-line-chart"
  data={chartData}
  ariaLabel={p.ariaLabel ?? 'Line chart'}
  bind:zoomRange
  {buildBase}
  {buildHover}
  plotAttach={p.spaghetti || p.hoverMode === 'point' ? attachQuadtree : undefined}
/>
