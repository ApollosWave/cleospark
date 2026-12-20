<script lang="ts">
  import { safeColor } from '../../core/escape.js';
  import { clamp } from '../../core/num.js';
  import { getChartContext } from '../context.svelte.js';

  interface Props {
    from: number;
    to: number;
    axis?: 'x' | 'y';
    yAxisId?: string;
    color?: string;
    label?: string;
    opacity?: number;
    class?: string;
  }

  let { from, to, axis = 'y', yAxisId, color, label, opacity = 0.1, class: className = '' }: Props = $props();

  const ctx = getChartContext();
  const resolvedColor = $derived(safeColor(color, 'var(--cs-good, #1e8e5a)'));
  const bounds = $derived.by(() => {
    const scale = axis === 'y' ? ctx.getYScale(yAxisId) : ctx.xScale;
    const p0 = clamp(scale(from), 0, 100);
    const p1 = clamp(scale(to), 0, 100);
    const start = Math.min(p0, p1);
    const size = Math.abs(p1 - p0);
    return Number.isFinite(size) && size > 0 ? { start, size } : null;
  });
  const bandStyle = $derived.by(() => {
    if (!bounds) return '';
    const posProp = axis === 'y' ? 'top' : 'left';
    const sizeProp = axis === 'y' ? 'height' : 'width';
    return `${posProp}: ${bounds.start}%; ${sizeProp}: ${bounds.size}%`;
  });
</script>

{#if bounds}
  <div class="cs-zone cs-zone-{axis} {className}" style={bandStyle} aria-hidden="true">
    <span class="cs-zone-bg" style="background: {resolvedColor}; opacity: {opacity}"></span>
    {#if label}
      <span class="cs-zone-label">{label}</span>
    {/if}
  </div>
{/if}

<style>
  .cs-zone {
    position: absolute;
    pointer-events: none;
  }

  .cs-zone-y {
    left: 0;
    right: 0;
  }

  .cs-zone-x {
    top: 0;
    bottom: 0;
  }

  .cs-zone-bg {
    position: absolute;
    inset: 0;
  }

  .cs-zone-label {
    position: absolute;
    left: 6px;
    top: 3px;
    font-size: 10px;
    font-weight: 600;
    color: var(--cs-text, #0f172a);
    white-space: nowrap;
  }
</style>
