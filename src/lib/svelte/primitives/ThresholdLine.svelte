<script lang="ts">
  import { safeColor } from '../../core/escape.js';
  import { getChartContext } from '../context.svelte.js';

  interface Props {
    value: number;
    axis?: 'x' | 'y';
    yAxisId?: string;
    color?: string;
    label?: string;
    style?: 'dashed' | 'solid';
    class?: string;
  }

  let { value, axis = 'y', yAxisId, color, label, style = 'dashed', class: className = '' }: Props = $props();

  const ctx = getChartContext();
  const resolvedColor = $derived(safeColor(color, 'var(--cs-warn, #d9822b)'));
  const posPct = $derived(axis === 'y' ? ctx.getYScale(yAxisId)(value) : ctx.xScale(value));
  const visible = $derived(Number.isFinite(posPct) && posPct >= -0.5 && posPct <= 100.5);
  const propPos = $derived(axis === 'y' ? 'top' : 'left');
  const lineStyle = $derived(
    `${propPos}: ${posPct}%; border-${propPos}-style: ${style === 'solid' ? 'solid' : 'dashed'}; border-color: ${resolvedColor}`
  );
</script>

{#if visible}
  <div class="cs-threshold cs-threshold-{axis} {className}" style={lineStyle} aria-hidden="true">
    {#if label}
      <span class="cs-threshold-label" style="color: {resolvedColor}">{label}</span>
    {/if}
  </div>
{/if}

<style>
  .cs-threshold {
    position: absolute;
    pointer-events: none;
  }

  .cs-threshold-y {
    left: 0;
    right: 0;
    border-top: 1px dashed var(--cs-warn, #d9822b);
  }

  .cs-threshold-x {
    top: 0;
    bottom: 0;
    border-left: 1px dashed var(--cs-warn, #d9822b);
  }

  .cs-threshold-label {
    position: absolute;
    right: 4px;
    top: -15px;
    padding: 0 3px;
    border-radius: 3px;
    background: var(--cs-bg, #ffffff);
    font-size: 10px;
    font-weight: 600;
    white-space: nowrap;
  }

  .cs-threshold-x .cs-threshold-label {
    right: auto;
    left: 4px;
    top: 2px;
  }
</style>
