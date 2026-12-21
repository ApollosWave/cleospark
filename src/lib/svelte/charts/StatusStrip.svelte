<script lang="ts">
  import type { Snippet } from 'svelte';

  import { statusColor, type StatusBlock } from '../../core/presets/distribution.js';
  import type { Rect } from '../../core/types.js';
  import EmptyState from '../EmptyState.svelte';
  import Tooltip from '../Tooltip.svelte';
  import { toRect } from '../tooltip-portal.js';

  interface Props {
    blocks: ReadonlyArray<StatusBlock>;
    height?: number;
    gap?: number;
    startLabel?: string;
    endLabel?: string;
    tooltip?: Snippet<[StatusBlock]>;
    ariaLabel?: string;
    empty?: string | Snippet;
    class?: string;
  }

  let {
    blocks,
    height = 18,
    gap = 2,
    startLabel,
    endLabel,
    tooltip,
    ariaLabel,
    empty,
    class: className = ''
  }: Props = $props();

  let hoveredBlock = $state<StatusBlock | null>(null);
  let hoverAnchor = $state<Rect | null>(null);

  function anchorFrom(e: PointerEvent, el: Element): Rect {
    return e.clientX || e.clientY
      ? { left: e.clientX, top: e.clientY, width: 0, height: 0 }
      : toRect(el.getBoundingClientRect());
  }

  function enterBlock(block: StatusBlock, e: PointerEvent): void {
    hoveredBlock = block;
    hoverAnchor = anchorFrom(e, e.currentTarget as Element);
  }

  function moveBlock(e: PointerEvent): void {
    hoverAnchor = anchorFrom(e, e.currentTarget as Element);
  }

  function focusBlock(block: StatusBlock, el: Element): void {
    hoveredBlock = block;
    hoverAnchor = toRect(el.getBoundingClientRect());
  }

  function leaveBlock(): void {
    hoveredBlock = null;
    hoverAnchor = null;
  }
</script>

{#if blocks.length === 0 && empty}
  <EmptyState {empty} class="cs-root cs-status-empty {className}" />
{:else}
  <div class="cs-root cs-status-wrap {className}">
    <div class="cs-status-strip" role="group" aria-label={ariaLabel} style="height: {height}px; gap: {gap}px">
      {#each blocks as block, idx (block.id ?? idx)}
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <span
          class="cs-status-block"
          role="img"
          tabindex="0"
          aria-label={block.title ?? block.label ?? block.status}
          data-status={block.status}
          style="background: {statusColor(block)}"
          onpointerenter={(e) => enterBlock(block, e)}
          onpointermove={moveBlock}
          onpointerleave={leaveBlock}
          onfocus={(e) => focusBlock(block, e.currentTarget)}
          onblur={leaveBlock}
        ></span>
      {/each}
    </div>
    {#if startLabel || endLabel}
      <div class="cs-status-caption">
        <span>{startLabel ?? ''}</span>
        <span>{endLabel ?? ''}</span>
      </div>
    {/if}
    {#if hoveredBlock}
      <Tooltip open={true} anchor={hoverAnchor}>
        {#if tooltip}
          {@render tooltip(hoveredBlock)}
        {:else}
          <span class="cs-status-tip">
            <span class="cs-status-tip-dot" style="background: {statusColor(hoveredBlock)}"></span>
            <span>{hoveredBlock.title ?? hoveredBlock.label ?? hoveredBlock.status}</span>
          </span>
        {/if}
      </Tooltip>
    {/if}
  </div>
{/if}

<style>
  .cs-status-wrap {
    display: flex;
    flex-direction: column;
    gap: 4px;
    width: 100%;
  }

  .cs-status-strip {
    display: flex;
    width: 100%;
  }

  .cs-status-block {
    flex: 1 1 0;
    min-width: 1px;
    border-radius: 2px;
    transform-origin: center;
    transform: scaleY(1);
    transition:
      background var(--cs-motion-duration, 220ms) var(--cs-motion-ease, cubic-bezier(0.22, 1, 0.36, 1)),
      transform 140ms ease,
      filter 140ms ease;
  }

  .cs-status-block:hover,
  .cs-status-block:focus-visible {
    transform: scaleY(1.22);
    filter: brightness(1.08);
  }

  .cs-status-block:focus-visible {
    outline: 2px solid var(--cs-series-2, #2a6f97);
    outline-offset: 1px;
  }

  .cs-status-caption {
    display: flex;
    justify-content: space-between;
    font-size: 11px;
    color: var(--cs-text-muted, #64748b);
  }

  .cs-status-tip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    white-space: nowrap;
  }

  .cs-status-tip-dot {
    width: 7px;
    height: 7px;
    flex: 0 0 auto;
    border-radius: 2px;
  }

  :global(.cs-status-empty) {
    font-size: 12px;
    color: var(--cs-text-muted, #64748b);
  }

  @media (prefers-reduced-motion: reduce) {
    .cs-status-block {
      transition: none;
    }

    .cs-status-block:hover,
    .cs-status-block:focus-visible {
      transform: none;
    }
  }
</style>
