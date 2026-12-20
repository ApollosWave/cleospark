<script lang="ts">
  import type { Snippet } from 'svelte';

  import { formatPct, normalizeDistribution } from '../../core/presets/distribution.js';
  import type { DistributionSegment } from '../../core/types.js';
  import EmptyState from '../EmptyState.svelte';

  interface Props {
    segments: ReadonlyArray<DistributionSegment>;
    height?: number;
    value?: string;
    ariaLabel?: string;
    empty?: string | Snippet;
    class?: string;
  }

  let { segments, height = 5, value, ariaLabel, empty, class: className = '' }: Props = $props();

  const layout = $derived(normalizeDistribution(segments));
</script>

{#if empty && layout.total === 0}
  <EmptyState {empty} class="cs-root cs-dist-strip-empty {className}" />
{:else if value !== undefined}
  <div class="cs-root cs-dist-strip-row {className}">
    <div class="cs-dist-strip" role="img" aria-label={ariaLabel} style="height: {height}px">
      {#each layout.segments as seg (seg.id)}
        {#if seg.pct > 0}
          <span
            class="cs-dist-strip-seg"
            style="width: {formatPct(seg.pct)}%; background: {seg.color}"
            title="{seg.label}: {formatPct(seg.pct)}%"
          ></span>
        {/if}
      {/each}
    </div>
    <span class="cs-dist-strip-val">{value}</span>
  </div>
{:else}
  <div class="cs-root cs-dist-strip {className}" role="img" aria-label={ariaLabel} style="height: {height}px">
    {#each layout.segments as seg (seg.id)}
      {#if seg.pct > 0}
        <span
          class="cs-dist-strip-seg"
          style="width: {formatPct(seg.pct)}%; background: {seg.color}"
          title="{seg.label}: {formatPct(seg.pct)}%"
        ></span>
      {/if}
    {/each}
  </div>
{/if}

<style>
  .cs-dist-strip-row {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    font-variant-numeric: tabular-nums;
  }

  .cs-dist-strip {
    display: flex;
    flex: 1 1 0;
    gap: 1px;
    width: 100%;
    overflow: hidden;
    border-radius: 2px;
    background: var(--cs-bg, #ffffff);
  }

  .cs-dist-strip-seg {
    height: 100%;
    border-radius: 1px;
    opacity: 0.88;
    transition:
      width var(--cs-motion-duration, 220ms) var(--cs-motion-ease, cubic-bezier(0.22, 1, 0.36, 1)),
      opacity 120ms ease;
  }

  .cs-dist-strip:hover .cs-dist-strip-seg {
    opacity: 0.5;
  }

  .cs-dist-strip .cs-dist-strip-seg:hover {
    opacity: 1;
  }

  .cs-dist-strip-val {
    font-size: 12px;
    color: var(--cs-text, #0f172a);
    white-space: nowrap;
  }

  :global(.cs-dist-strip-empty) {
    font-size: 12px;
    color: var(--cs-text-muted, #64748b);
  }
</style>
