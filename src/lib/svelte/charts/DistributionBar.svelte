<script lang="ts">
  import type { Snippet } from 'svelte';

  import {
    formatPct,
    normalizeDistribution,
    type DistributionStatsItem,
    type NormalizedSegment
  } from '../../core/presets/distribution.js';
  import type { DistributionSegment, Rect } from '../../core/types.js';
  import EmptyState from '../EmptyState.svelte';
  import Tooltip from '../Tooltip.svelte';
  import { toRect } from '../tooltip-portal.js';

  interface Props {
    segments: ReadonlyArray<DistributionSegment>;
    marker?: number;
    markerLabel?: string;
    min?: number;
    max?: number;
    height?: number;
    stats?: ReadonlyArray<DistributionStatsItem>;
    showCounts?: boolean;
    formatValue?: (value: number) => string;
    tooltip?: Snippet<[NormalizedSegment]>;
    ariaLabel?: string;
    empty?: string | Snippet;
    loading?: boolean;
    class?: string;
  }

  let {
    segments,
    marker,
    markerLabel = '',
    min,
    max,
    height = 10,
    stats,
    showCounts = false,
    formatValue = (v: number) => String(v),
    tooltip,
    ariaLabel,
    empty,
    loading = false,
    class: className = ''
  }: Props = $props();

  const layout = $derived(normalizeDistribution(segments, { marker, min, max }));
  let hoveredSeg = $state<NormalizedSegment | null>(null);
  let hoverAnchor = $state<Rect | null>(null);

  function anchorFrom(e: PointerEvent, el: Element): Rect {
    return e.clientX || e.clientY
      ? { left: e.clientX, top: e.clientY, width: 0, height: 0 }
      : toRect(el.getBoundingClientRect());
  }

  function enterSeg(seg: NormalizedSegment, e: PointerEvent): void {
    hoveredSeg = seg;
    hoverAnchor = anchorFrom(e, e.currentTarget as Element);
  }

  function moveSeg(e: PointerEvent): void {
    hoverAnchor = anchorFrom(e, e.currentTarget as Element);
  }

  function focusSeg(seg: NormalizedSegment, el: Element): void {
    hoveredSeg = seg;
    hoverAnchor = toRect(el.getBoundingClientRect());
  }

  function leaveSeg(): void {
    hoveredSeg = null;
    hoverAnchor = null;
  }
</script>

<div
  class="cs-root cs-dist-bar {className}"
  role="group"
  aria-label={ariaLabel}
  aria-busy={loading ? 'true' : undefined}
>
  {#if loading}
    <div class="cs-dist-track cs-dist-loading" style="height: {height}px"></div>
  {:else if empty && layout.total === 0 && layout.markerPct === null}
    <EmptyState {empty} class="cs-dist-empty" />
  {:else}
    <div class="cs-dist-track" style="height: {height}px; {markerLabel ? 'margin-top: 24px' : ''}">
      <div class={['cs-dist-fill', hoveredSeg !== null && 'has-hover']}>
        {#each layout.segments as seg (seg.id)}
          {#if seg.pct > 0}
            <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
            <span
              class={['cs-dist-seg', hoveredSeg?.id === seg.id && 'is-hovered']}
              role="img"
              tabindex="0"
              aria-label="{seg.label}: {formatValue(seg.value)} ({formatPct(seg.pct)}%)"
              data-segment={seg.id}
              style="width: {formatPct(seg.pct)}%; background: {seg.color}"
              onpointerenter={(e) => enterSeg(seg, e)}
              onpointermove={moveSeg}
              onpointerleave={leaveSeg}
              onfocus={(e) => focusSeg(seg, e.currentTarget)}
              onblur={leaveSeg}
            ></span>
          {/if}
        {/each}
      </div>
      {#if layout.markerPct !== null}
        <span class="cs-dist-pin" style="left: {formatPct(layout.markerPct)}%" title={markerLabel}>
          {#if markerLabel}
            <span class="cs-dist-pin-label">{markerLabel}</span>
          {/if}
        </span>
      {/if}
    </div>
  {/if}

  {#if !loading && stats && stats.length > 0}
    <div class="cs-dist-stats">
      {#each stats as item, idx (`${idx}-${item.label}`)}
        <span class="cs-dist-stat">{item.label}: <strong>{item.value}</strong></span>
      {/each}
    </div>
  {/if}

  {#if !loading && showCounts}
    <div class="cs-dist-counts">
      {#each layout.segments as seg (seg.id)}
        <span class="cs-dist-count">
          <span class="cs-dist-dot" style="background: {seg.color}"></span>
          <span>{seg.label}: {formatValue(seg.value)} ({formatPct(seg.pct)}%)</span>
        </span>
      {/each}
    </div>
  {/if}

  {#if hoveredSeg}
    <Tooltip open={true} anchor={hoverAnchor}>
      {#if tooltip}
        {@render tooltip(hoveredSeg)}
      {:else}
        <span class="cs-dist-tip">
          <span class="cs-dist-dot" style="background: {hoveredSeg.color}"></span>
          <span>{hoveredSeg.label}: {formatValue(hoveredSeg.value)} ({formatPct(hoveredSeg.pct)}%)</span>
        </span>
      {/if}
    </Tooltip>
  {/if}
</div>

<style>
  .cs-dist-bar {
    display: flex;
    flex-direction: column;
    gap: 8px;
    font-size: 12px;
    font-variant-numeric: tabular-nums;
  }

  .cs-dist-track {
    position: relative;
    width: 100%;
    border-radius: 4px;
    background: var(--cs-grid, #e2e8f0);
  }

  .cs-dist-fill {
    display: flex;
    gap: var(--cs-bar-gap, 2px);
    width: 100%;
    height: 100%;
    overflow: hidden;
    border-radius: 3px;
    background: var(--cs-bg, #ffffff);
    transform-origin: left;
    transform: scaleX(1);
    transition: transform var(--cs-motion-duration, 320ms) var(--cs-motion-ease, cubic-bezier(0.22, 1, 0.36, 1));
  }

  @starting-style {
    .cs-dist-fill {
      transform: scaleX(0);
    }
  }

  .cs-dist-seg {
    height: 100%;
    border-radius: 2px;
    opacity: 0.9;
    transition:
      width var(--cs-motion-duration, 320ms) var(--cs-motion-ease, cubic-bezier(0.22, 1, 0.36, 1)),
      filter 140ms ease,
      opacity 140ms ease;
  }

  .cs-dist-fill.has-hover .cs-dist-seg:not(.is-hovered) {
    opacity: 0.36;
  }

  .cs-dist-seg:hover,
  .cs-dist-seg:focus-visible {
    opacity: 1;
    filter: brightness(1.06);
  }

  .cs-dist-seg:focus-visible {
    outline: 2px solid var(--cs-series-2, #2a6f97);
    outline-offset: -2px;
  }

  .cs-dist-pin {
    position: absolute;
    top: -4px;
    bottom: -4px;
    width: 2px;
    transform: translateX(-50%);
    background: var(--cs-text, #0f172a);
    box-shadow: 0 0 0 1.5px var(--cs-bg, #ffffff);
    transition: left var(--cs-motion-duration, 220ms) var(--cs-motion-ease, cubic-bezier(0.22, 1, 0.36, 1));
  }

  .cs-dist-pin-label {
    position: absolute;
    bottom: 100%;
    left: 50%;
    transform: translateX(-50%);
    margin-bottom: 4px;
    padding: 2px 6px;
    border-radius: 3px;
    background: var(--cs-text, #0f172a);
    color: var(--cs-bg, #ffffff);
    font-size: 10px;
    font-weight: 600;
    line-height: 1.25;
    white-space: nowrap;
    user-select: none;
  }

  .cs-dist-stats {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 14px;
    color: var(--cs-text-muted, #64748b);
  }

  .cs-dist-counts {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 20px;
    color: var(--cs-text-muted, #64748b);
    font-size: 11.5px;
    line-height: 1.3;
  }

  .cs-dist-count {
    display: flex;
    align-items: baseline;
    gap: 5px;
    min-width: 0;
  }

  .cs-dist-dot {
    width: 7px;
    height: 7px;
    flex: 0 0 auto;
    align-self: center;
    border-radius: 2px;
  }

  .cs-dist-tip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    white-space: nowrap;
  }

  .cs-dist-bar :global(.cs-dist-empty) {
    color: var(--cs-text-muted, #64748b);
  }

  .cs-dist-loading {
    opacity: 0.6;
  }

  @media (prefers-reduced-motion: reduce) {
    .cs-dist-fill,
    .cs-dist-seg,
    .cs-dist-pin {
      transition: none;
    }
  }
</style>
