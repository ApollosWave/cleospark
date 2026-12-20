<script lang="ts">
  import { buildAreaPath, buildLinePath } from '../../core/path.js';
  import { toEpochMs } from '../../core/scales.js';
  import { stackSeries } from '../../core/stack.js';
  import type { ColumnarData, CurveType } from '../../core/types.js';
  import { getChartContext, resolveSeriesIndex, seriesColor } from '../context.svelte.js';

  interface Props {
    data?: ColumnarData;
    mode?: 'normal' | 'percent';
    curve?: CurveType;
    fillOpacity?: number;
    showStroke?: boolean;
    class?: string;
  }

  let { data, mode = 'normal', curve, fillOpacity = 0.72, showStroke = false, class: className = '' }: Props = $props();

  const ctx = getChartContext();
  const source = $derived(data ?? ctx.data);
  const layers = $derived.by(() => {
    const visible = source.series.filter((s) => ctx.isSeriesVisible(s.id));
    if (visible.length === 0 || source.x.length === 0) return [];
    const xRaw = data ? data.x.map(toEpochMs) : ctx.xNums;
    const xs = xRaw.map((v) => ctx.xScale(v));
    const stacked = stackSeries({ x: source.x, series: visible }, mode);
    return stacked.map((layer, idx) => {
      const spec = visible[idx];
      const yScale = ctx.getYScale(spec.yAxisId);
      const y1 = layer.y1.map((v) => yScale(v));
      const y0 = layer.y0.map((v) => yScale(v));
      const layerCurve = curve ?? spec.curve;
      const colorIdx = data ? Math.max(0, data.series.indexOf(spec)) : resolveSeriesIndex(ctx, spec);
      return {
        id: layer.id,
        color: seriesColor(spec, colorIdx),
        d: buildAreaPath(xs, y1, y0, { curve: layerCurve }),
        lineD: showStroke ? buildLinePath(xs, y1, { curve: layerCurve }) : '',
        strokeWidth: spec.strokeWidth ?? 1.8,
        dashed: spec.dashed ?? false,
        opacity: spec.fillOpacity ?? fillOpacity
      };
    });
  });
</script>

{#each layers as layer (layer.id)}
  {#if layer.d}
    <path
      class="cs-stacked-area {className}"
      d={layer.d}
      fill={layer.color}
      fill-opacity={layer.opacity}
      stroke="none"
    />
  {/if}
  {#if layer.lineD}
    <path
      class="cs-stacked-line"
      d={layer.lineD}
      fill="none"
      stroke={layer.color}
      stroke-width={layer.strokeWidth}
      stroke-dasharray={layer.dashed ? '4 4' : undefined}
      stroke-linejoin="round"
      stroke-linecap="round"
    />
  {/if}
{/each}
