<script lang="ts">
  import { safeColor } from '../../core/escape.js';
  import { buildScatterPath } from '../../core/path.js';
  import { toEpochMs } from '../../core/scales.js';
  import type { SeriesSpec, XDatum } from '../../core/types.js';
  import { getChartContext, resolveSeriesIndex, seriesColor } from '../context.svelte.js';

  interface Props {
    series: SeriesSpec;
    seriesIndex?: number;
    x?: ReadonlyArray<XDatum>;
    radius?: number;
    opacity?: number;
    color?: string;
    yAxisId?: string;
    class?: string;
  }

  let { series, seriesIndex, x, radius = 3, opacity = 0.85, color, yAxisId, class: className = '' }: Props = $props();

  const ctx = getChartContext();
  const visible = $derived(ctx.isSeriesVisible(series.id));
  const yScale = $derived(ctx.getYScale(yAxisId ?? series.yAxisId));
  const stroke = $derived(safeColor(color, seriesColor(series, seriesIndex ?? resolveSeriesIndex(ctx, series))));
  const d = $derived.by(() => {
    if (!visible) return '';
    const xRaw = x ? x.map(toEpochMs) : (ctx.xNums ?? ctx.data.x.map(toEpochMs));
    const xs = xRaw.map((v) => ctx.xScale(v));
    const ys = series.y.map((v) => (v == null ? null : yScale(v)));
    return buildScatterPath(xs, ys);
  });
</script>

{#if d}
  <path
    class="cs-scatter {className}"
    {d}
    fill="none"
    {stroke}
    stroke-width={radius * 2}
    stroke-linecap="round"
    stroke-opacity={opacity}
  />
{/if}
