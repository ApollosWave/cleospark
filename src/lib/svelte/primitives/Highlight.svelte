<script lang="ts">
  import { safeColor } from '../../core/escape.js';
  import { toEpochMs } from '../../core/scales.js';
  import type { SeriesSpec } from '../../core/types.js';
  import { getChartContext, resolveSeriesIndex, seriesColor } from '../context.svelte.js';

  interface Props {
    radius?: number;
    color?: string;
    class?: string;
  }

  let { radius = 4, color, class: className = '' }: Props = $props();
  const ctx = getChartContext();

  const dotColor = (series: SeriesSpec): string =>
    safeColor(color, seriesColor(series, resolveSeriesIndex(ctx, series)));

  const dots = $derived.by(() => {
    const active = ctx.active;
    if (!active) return [];
    const cx = (ctx.xScale(ctx.xNums[active.pointIndex] ?? toEpochMs(active.x)) / 100) * ctx.plotWidth;
    if (active.mode === 'point') {
      const cy = (ctx.getYScale(active.series.yAxisId)(active.y) / 100) * ctx.plotHeight;
      return [{ id: active.series.id, cx, cy, color: dotColor(active.series) }];
    }
    return active.items.map((item) => ({
      id: item.series.id,
      cx,
      cy: (ctx.getYScale(item.series.yAxisId)(item.y) / 100) * ctx.plotHeight,
      color: dotColor(item.series)
    }));
  });
</script>

{#if dots.length > 0}
  <svg class="cs-highlight {className}" viewBox="0 0 {ctx.plotWidth} {ctx.plotHeight}" aria-hidden="true">
    {#each dots as dot (dot.id)}
      <circle cx={dot.cx} cy={dot.cy} r={radius} fill={dot.color} stroke="var(--cs-bg, #ffffff)" stroke-width="2" />
    {/each}
  </svg>
{/if}

<style>
  .cs-highlight {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    overflow: visible;
    pointer-events: none;
  }
</style>
