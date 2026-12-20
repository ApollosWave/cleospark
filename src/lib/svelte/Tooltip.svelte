<script lang="ts">
  import type { Snippet } from 'svelte';

  import type { Rect, TooltipContext } from '../core/types.js';
  import { tryGetChartContext } from './context.svelte.js';
  import { placeAnchorRect, portalTooltip } from './tooltip-portal.js';

  interface Props {
    id?: string;
    open?: boolean;
    anchor?: Rect | null;
    boundary?: HTMLElement | null;
    portalTarget?: HTMLElement;
    pad?: number;
    class?: string;
    children?: Snippet<[TooltipContext | null]>;
  }

  let { id, open, anchor, boundary = null, portalTarget, pad = 8, class: className = '', children }: Props = $props();

  const ctx = tryGetChartContext();
  const active = $derived(ctx?.active ?? null);
  const isOpen = $derived(open !== undefined ? open : active !== null);

  const effectiveAnchor = $derived.by<Rect | null>(() => {
    if (anchor !== undefined) return anchor;
    if (!ctx?.plotEl || !ctx.cursorPx) return null;
    const rect = ctx.plotEl.getBoundingClientRect();
    return {
      left: rect.left + ctx.cursorPx[0],
      top: rect.top + ctx.cursorPx[1],
      width: 0,
      height: 0
    };
  });

  const hostEl = $derived(ctx?.plotEl?.closest('.cs-root') ?? ctx?.plotEl ?? null);
  const chartEl = $derived(ctx?.plotEl?.closest('.cs-chart') ?? ctx?.plotEl ?? null);
</script>

{#if isOpen}
  <div
    {id}
    class="cs-tip cs-tooltip {className}"
    role="tooltip"
    {@attach portalTooltip(hostEl, portalTarget)}
    {@attach placeAnchorRect(effectiveAnchor, boundary, chartEl, pad)}
  >
    {#if children}
      {@render children(active)}
    {:else if active}
      {#each active.mode === 'point' ? [active] : active.items as item (item.series.id)}
        <div class="cs-tooltip-row">
          <span>{item.series.label ?? item.series.id}</span>
          <span>{ctx?.formatTooltipValue ? ctx.formatTooltipValue(item.y, item.series) : item.y}</span>
        </div>
      {/each}
    {/if}
  </div>
{/if}

<style>
  .cs-tooltip-row {
    display: flex;
    justify-content: space-between;
    gap: 12px;
  }
</style>
