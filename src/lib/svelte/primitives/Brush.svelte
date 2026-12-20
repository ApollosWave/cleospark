<script lang="ts">
  import { clamp } from '../../core/num.js';
  import { normalizeZoomDrag } from '../../core/zoom.js';
  import { getChartContext } from '../context.svelte.js';

  interface Props {
    enabled?: boolean;
    minPx?: number;
    class?: string;
  }

  let { enabled = true, minPx = 4, class: className = '' }: Props = $props();
  const ctx = getChartContext();

  let dragEl = $state<HTMLElement | null>(null);
  let activePointerId = $state<number | null>(null);
  let startX = $state(0);
  let currentX = $state(0);

  const dragging = $derived(activePointerId !== null);
  const selStyle = $derived.by(() => {
    if (!dragging || ctx.plotWidth <= 0) return '';
    const left = (Math.min(startX, currentX) / ctx.plotWidth) * 100;
    const width = (Math.abs(currentX - startX) / ctx.plotWidth) * 100;
    return `left: ${left}%; width: ${width}%`;
  });

  function localX(event: PointerEvent): number {
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    return clamp(event.clientX - rect.left, 0, ctx.plotWidth);
  }

  function clearDrag(pid: number): void {
    activePointerId = null;
    if (dragEl?.hasPointerCapture?.(pid)) {
      dragEl.releasePointerCapture(pid);
    }
  }

  function handlePointerDown(event: PointerEvent): void {
    if (event.button !== 0 || ctx.plotWidth <= 0) return;
    const x = localX(event);
    activePointerId = event.pointerId;
    startX = x;
    currentX = x;
    dragEl?.setPointerCapture?.(event.pointerId);
  }

  function handlePointerMove(event: PointerEvent): void {
    if (event.pointerId !== activePointerId) return;
    currentX = localX(event);
  }

  function handlePointerUp(event: PointerEvent): void {
    if (event.pointerId !== activePointerId) return;
    const endX = localX(event);
    clearDrag(event.pointerId);
    const norm = normalizeZoomDrag(startX, endX, minPx);
    if (!norm || ctx.plotWidth <= 0) return;
    const x0 = ctx.xScale.invert((norm[0] / ctx.plotWidth) * 100);
    const x1 = ctx.xScale.invert((norm[1] / ctx.plotWidth) * 100);
    ctx.setZoom([Math.min(x0, x1), Math.max(x0, x1)]);
  }

  function handlePointerCancel(event: PointerEvent): void {
    if (event.pointerId !== activePointerId) return;
    clearDrag(event.pointerId);
  }

  function handleDblClick(): void {
    ctx.resetZoom();
  }
</script>

{#if enabled}
  <div
    bind:this={dragEl}
    class="cs-brush-layer {className}"
    role="presentation"
    onpointerdown={handlePointerDown}
    onpointermove={handlePointerMove}
    onpointerup={handlePointerUp}
    onpointercancel={handlePointerCancel}
    onlostpointercapture={handlePointerCancel}
    ondblclick={handleDblClick}
  >
    {#if dragging}
      <div class="cs-brush-selection" style={selStyle}></div>
    {/if}
  </div>
{/if}

<style>
  .cs-brush-layer {
    position: absolute;
    inset: 0;
    cursor: crosshair;
  }

  .cs-brush-selection {
    position: absolute;
    top: 0;
    bottom: 0;
    background: var(--cs-selection, rgba(42, 111, 151, 0.16));
    border-left: 1px solid var(--cs-series-2, #2a6f97);
    border-right: 1px solid var(--cs-series-2, #2a6f97);
    pointer-events: none;
  }
</style>
