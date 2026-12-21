<script lang="ts">
  import type { Snippet } from 'svelte';

  import type { SeriesSpec } from '../core/types.js';
  import { seriesColor, tryGetChartContext } from './context.svelte.js';

  interface Props {
    series?: ReadonlyArray<SeriesSpec>;
    hiddenIds?: ReadonlySet<string>;
    onToggle?: (id: string, solo: boolean) => void;
    class?: string;
    item?: Snippet<[SeriesSpec, boolean, number]>;
  }

  let { series, hiddenIds, onToggle, class: className = '', item }: Props = $props();
  const ctx = tryGetChartContext();
  const list = $derived(series ?? ctx?.data.series ?? []);

  const isVis = (s: SeriesSpec) =>
    hiddenIds ? !hiddenIds.has(s.id) && s.visible !== false : ctx ? ctx.isSeriesVisible(s.id) : s.visible !== false;

  function onClick(s: SeriesSpec, e: MouseEvent): void {
    const solo = e.shiftKey || e.metaKey || e.ctrlKey;
    if (onToggle) onToggle(s.id, solo);
    else ctx?.toggleSeries(s.id, solo);
  }
</script>

<div class="cs-legend {className}" role="group" aria-label="Series legend">
  {#each list as spec, idx (spec.id)}
    {const vis = $derived(isVis(spec))}
    {const col = $derived(seriesColor(spec, idx))}
    <button
      type="button"
      class="cs-legend-item"
      aria-pressed={vis}
      data-series-id={spec.id}
      data-visible={vis}
      onclick={(e) => onClick(spec, e)}
    >
      {#if item}
        {@render item(spec, vis, idx)}
      {:else}
        <span class="cs-legend-swatch" style="background:{col}"></span><span>{spec.label ?? spec.id}</span>
      {/if}
    </button>
    {#if spec.comparison && spec.comparisonLabel}
      <span class="cs-legend-cmp" data-comparison-of={spec.id} data-visible={vis}>
        <span class="cs-legend-dash" style="background:{col}"></span>
        <span>{spec.comparisonLabel}</span>
      </span>
    {/if}
  {/each}
</div>

<style>
  :global(.cs-legend) {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 12px;
    :global {
      .cs-legend-item,
      .cs-legend-cmp {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 2px 4px;
        font-size: 12px;
      }
      .cs-legend-item {
        border: 0;
        background: none;
        color: var(--cs-text);
        font: inherit;
        cursor: pointer;
      }
      .cs-legend-cmp {
        color: var(--cs-text-muted);
      }
      .cs-legend-item[aria-pressed='false'],
      .cs-legend-cmp[data-visible='false'],
      .cs-legend-dash {
        opacity: 0.45;
      }
      .cs-legend-swatch,
      .cs-legend-dash {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        flex-shrink: 0;
      }
    }
  }
</style>
