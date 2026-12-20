<script lang="ts">
  import { safeColor } from '../../core/escape.js';
  import { toEpochMs } from '../../core/scales.js';
  import { getChartContext } from '../context.svelte.js';

  interface Props {
    horizontal?: boolean;
    color?: string;
    class?: string;
  }

  const DEFAULT_COLOR = 'var(--cs-crosshair, #64748b)';

  let { horizontal = false, color, class: className = '' }: Props = $props();
  const ctx = getChartContext();

  const strokeColor = $derived(safeColor(color, DEFAULT_COLOR));
  const xPct = $derived(ctx.active ? ctx.xScale(ctx.xNums[ctx.active.pointIndex] ?? toEpochMs(ctx.active.x)) : null);
  const yPct = $derived(
    horizontal && ctx.active?.mode === 'point' ? ctx.getYScale(ctx.active.series.yAxisId)(ctx.active.y) : null
  );
</script>

{#if xPct !== null}
  <div
    class="cs-crosshair-v {className}"
    style="left: {xPct}%; border-left-color: {strokeColor}"
    aria-hidden="true"
  ></div>
{/if}
{#if yPct !== null}
  <div
    class="cs-crosshair-h {className}"
    style="top: {yPct}%; border-top-color: {strokeColor}"
    aria-hidden="true"
  ></div>
{/if}

<style>
  .cs-crosshair-v {
    position: absolute;
    top: 0;
    bottom: 0;
    border-left: 1px dashed var(--cs-crosshair, #64748b);
    pointer-events: none;
  }

  .cs-crosshair-h {
    position: absolute;
    left: 0;
    right: 0;
    border-top: 1px dashed var(--cs-crosshair, #64748b);
    pointer-events: none;
  }
</style>
