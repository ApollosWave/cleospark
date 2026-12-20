<script lang="ts">
  import type { SeriesSpec, XDatum } from '../core/types.js';
  import { formatAxisTick, getChartContext, resolveSeriesIndex, seriesColor } from './context.svelte.js';

  interface Props {
    formatX?: (value: XDatum) => string;
    formatValue?: (value: number, series: SeriesSpec) => string;
    class?: string;
  }

  let { formatX, formatValue: fmtVal, class: className = '' }: Props = $props();
  const ctx = getChartContext();

  const fmt = $derived(
    fmtVal ?? ctx.formatTooltipValue ?? ((v: number) => (ctx.formatY ? ctx.formatY(v) : formatAxisTick(v)))
  );
  const fmtX = $derived(formatX ?? ctx.formatX ?? ((v: XDatum) => String(v)));

  const fallbackIndex = $derived(ctx.data.x.length - 1);
  const activeX = $derived(ctx.active ? ctx.active.x : fallbackIndex >= 0 ? ctx.data.x[fallbackIndex] : null);
  const entries = $derived.by(() => {
    if (ctx.active?.mode === 'point') {
      return [{ series: ctx.active.series, y: ctx.active.y }];
    }
    if (ctx.active?.mode === 'slice') {
      return ctx.active.items.map((i) => ({ series: i.series, y: i.y }));
    }
    if (fallbackIndex < 0) return [];
    return ctx.visibleSeries.map((s) => ({ series: s, y: s.y[fallbackIndex] ?? null }));
  });
</script>

<div class="cs-readout {className}" aria-live="polite">
  {#if activeX !== null}
    <span class="cs-readout-x">{fmtX(activeX)}</span>
  {/if}
  {#each entries as entry (entry.series.id)}
    <span class="cs-readout-item">
      <span
        class="cs-readout-swatch"
        style="background: {seriesColor(entry.series, resolveSeriesIndex(ctx, entry.series))}"
      ></span>
      <span class="cs-readout-label">{entry.series.label ?? entry.series.id}</span>
      <span class="cs-readout-val">
        {entry.y == null || !Number.isFinite(entry.y) ? '—' : fmt(entry.y, entry.series)}
      </span>
    </span>
  {/each}
</div>

<style>
  .cs-readout {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 14px;
    font-size: 12px;
    color: var(--cs-text, #0f172a);
    font-variant-numeric: tabular-nums;
  }

  .cs-readout-x,
  .cs-readout-label {
    color: var(--cs-text-muted, #64748b);
  }

  .cs-readout-item {
    display: inline-flex;
    align-items: center;
    gap: 5px;
  }

  .cs-readout-swatch {
    width: 7px;
    height: 7px;
    border-radius: 2px;
  }

  .cs-readout-val {
    font-weight: 600;
  }
</style>
