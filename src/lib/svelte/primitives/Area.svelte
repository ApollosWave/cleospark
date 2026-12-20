<script lang="ts">
  import { safeColor } from '../../core/escape.js';
  import { buildAreaPath } from '../../core/path.js';
  import { toEpochMs } from '../../core/scales.js';
  import type { CurveType, SeriesSpec, XDatum } from '../../core/types.js';
  import { getChartContext, resolveSeriesIndex, seriesColor } from '../context.svelte.js';

  interface Props {
    series: SeriesSpec;
    seriesIndex?: number;
    x?: ReadonlyArray<XDatum>;
    baseline?: number | ReadonlyArray<number>;
    curve?: CurveType;
    connectNulls?: boolean;
    fillOpacity?: number;
    color?: string;
    yAxisId?: string;
    class?: string;
  }

  let {
    series,
    seriesIndex,
    x,
    baseline,
    curve,
    connectNulls,
    fillOpacity,
    color,
    yAxisId,
    class: className = ''
  }: Props = $props();

  const ctx = getChartContext();
  const visible = $derived(ctx.isSeriesVisible(series.id));
  const yScale = $derived(ctx.getYScale(yAxisId ?? series.yAxisId));
  const fill = $derived(safeColor(color, seriesColor(series, seriesIndex ?? resolveSeriesIndex(ctx, series))));
  const d = $derived.by(() => {
    if (!visible) return '';
    const xRaw = x ? x.map(toEpochMs) : (ctx.xNums ?? ctx.data.x.map(toEpochMs));
    const xs = xRaw.map((v) => ctx.xScale(v));
    const ys = series.y.map((v) => (v == null ? null : yScale(v)));
    const base = Array.isArray(baseline)
      ? baseline.map((v) => yScale(v))
      : yScale(typeof baseline === 'number' ? baseline : Math.max(0, yScale.domain[0]));
    return buildAreaPath(xs, ys, base, {
      curve: curve ?? series.curve,
      connectNulls: connectNulls ?? series.connectNulls
    });
  });
</script>

{#if d}
  <path class="cs-area {className}" {d} {fill} fill-opacity={fillOpacity ?? series.fillOpacity ?? 0.16} stroke="none" />
{/if}
