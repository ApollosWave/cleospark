<script lang="ts">
  import type { TreemapRect } from '../../core/treemap.js';

  interface Props {
    breadcrumbs: ReadonlyArray<TreemapRect>;
    total: number;
    showLegend: boolean;
    legendItems: ReadonlyArray<TreemapRect>;
    hasHatched: boolean;
    hatchLabel: string;
    formatValue: (value: number) => string;
    onZoom: (id: string) => void;
  }

  let { breadcrumbs, total, showLegend, legendItems, hasHatched, hatchLabel, formatValue, onZoom }: Props = $props();
</script>

<div class="cs-treemap-bar">
  <nav class="cs-treemap-crumbs" aria-label="Treemap hierarchy">
    {#each breadcrumbs as crumb, idx (crumb.id)}
      {#if idx > 0}
        <span class="cs-treemap-sep" aria-hidden="true">/</span>
      {/if}
      {#if idx < breadcrumbs.length - 1}
        <button
          type="button"
          class="cs-treemap-crumb is-ancestor"
          data-crumb-id={crumb.id}
          onclick={() => onZoom(crumb.id)}
        >
          {crumb.label}
        </button>
      {:else}
        <span class="cs-treemap-crumb is-current" data-crumb-id={crumb.id} aria-current="location">{crumb.label}</span>
      {/if}
    {/each}
  </nav>
  <span class="cs-treemap-total">{formatValue(total)}</span>
</div>

{#if showLegend && legendItems.length > 0}
  <div class="cs-tm-legend" aria-hidden="true">
    {#each legendItems as item (item.id)}
      <span class="cs-tm-leg-item">
        <span class="cs-tm-leg-sw" style="background: {item.color};"></span>{item.label}
      </span>
    {/each}
    {#if hasHatched}
      <span class="cs-tm-leg-item"><span class="cs-tm-leg-sw is-hatched"></span>{hatchLabel}</span>
    {/if}
  </div>
{/if}

<style>
  :is(.cs-treemap-bar, .cs-treemap-crumbs, .cs-tm-legend) {
    display: flex;
    align-items: center;
  }
  .cs-treemap-bar {
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 6px;
    min-height: 26px;
  }
  .cs-treemap-crumbs {
    flex-wrap: wrap;
    gap: 4px;
    min-width: 0;
  }
  :is(.cs-treemap-sep, .cs-treemap-total, .cs-tm-legend) {
    color: var(--cs-text-muted, #64748b);
  }
  .cs-treemap-sep {
    user-select: none;
  }
  .cs-treemap-crumb {
    font: inherit;
    line-height: 1.3;
    padding: 2px 5px;
    border: 0;
    border-radius: 4px;
    background: transparent;
    color: var(--cs-text, #0f172a);
  }
  .cs-treemap-crumb.is-ancestor {
    color: var(--cs-series-5, #2a6f97);
    cursor: pointer;
    font-weight: 500;
  }
  .cs-treemap-crumb.is-ancestor:hover {
    background: var(--cs-surface, #f8fafc);
    text-decoration: underline;
  }
  .cs-treemap-crumb.is-ancestor:focus-visible {
    outline: 2px solid var(--cs-series-1, #13acf0);
    outline-offset: 1px;
  }
  .cs-treemap-crumb.is-current {
    font-weight: 600;
  }
  .cs-treemap-total {
    font-size: 12px;
    white-space: nowrap;
  }
  .cs-tm-legend {
    flex-wrap: wrap;
    gap: 6px 14px;
    margin-bottom: 8px;
    font-size: 11.5px;
  }
  .cs-tm-leg-item {
    display: inline-flex;
    align-items: center;
    gap: 5px;
  }
  .cs-tm-leg-sw {
    width: 9px;
    height: 9px;
    border-radius: 2px;
    flex: 0 0 auto;
  }
  .cs-tm-leg-sw.is-hatched {
    border: 1px solid var(--cs-axis, #94a3b8);
    background: repeating-linear-gradient(
      -45deg,
      transparent 0 2px,
      color-mix(in srgb, var(--cs-text-muted, #64748b) 45%, transparent) 2px 3.5px
    );
  }
</style>
