<script lang="ts">
  import { safeColor } from '../../core/escape.js';
  import { computeBarSlots } from '../../core/presets/bar.js';
  import type { SeriesSpec, XDatum } from '../../core/types.js';
  import { resolveBarGap, type BarGapValue } from '../bar-gap.js';
  import { getChartContext, seriesColor } from '../context.svelte.js';

  interface Props {
    series: SeriesSpec;
    seriesIndex?: number;
    x?: ReadonlyArray<XDatum>;
    groupIndex?: number;
    groupCount?: number;
    baseline?: number;
    gap?: BarGapValue;
    opacity?: number;
    color?: string;
    yAxisId?: string;
    class?: string;
  }

  let {
    series,
    seriesIndex = 0,
    x,
    groupIndex = 0,
    groupCount = 1,
    baseline = 0,
    gap,
    opacity = 0.9,
    color,
    yAxisId,
    class: className = ''
  }: Props = $props();

  const ctx = getChartContext();
  const visible = $derived(ctx.isSeriesVisible(series.id));
  const yScale = $derived(ctx.getYScale(yAxisId ?? series.yAxisId));
  const xSource = $derived(x ?? ctx.data.x);
  const fill = $derived(safeColor(color, seriesColor(series, seriesIndex)));

  const rects = $derived.by(() => {
    if (!visible || xSource.length === 0) return [];
    const { xs, barW, offset } = computeBarSlots(
      xSource,
      ctx.xScale,
      (step) => resolveBarGap(gap, ctx.plotEl, undefined, (step / 100) * ctx.plotWidth),
      groupCount,
      groupIndex
    );
    const zeroY = yScale(baseline);

    const out: Array<{ i: number; x: number; y: number; width: number; height: number }> = [];
    for (let i = 0; i < xs.length; i++) {
      const val = series.y[i];
      if (val == null || !Number.isFinite(val)) continue;
      const valY = yScale(val);
      out.push({
        i,
        x: xs[i] + offset,
        y: Math.min(valY, zeroY),
        width: barW,
        height: Math.abs(valY - zeroY)
      });
    }
    return out;
  });
</script>

{#each rects as bar (bar.i)}
  <rect
    class="cs-bar {className}"
    x={bar.x}
    y={bar.y}
    width={bar.width}
    height={bar.height}
    {fill}
    fill-opacity={opacity}
  />
{/each}
