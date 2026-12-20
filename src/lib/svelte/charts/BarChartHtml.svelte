<script lang="ts">
  import type { Snippet } from 'svelte';

  import { computeHtmlBarRows, computePyramidItems } from '../../core/presets/bar.js';
  import type { BarHtmlMode } from '../../core/presets/bar.js';
  import type { AxisConfig, ColorMode, ColumnarData, SeriesSpec, ThresholdSpec, XDatum } from '../../core/types.js';
  import Legend from '../Legend.svelte';

  interface Props {
    data: ColumnarData;
    mode: BarHtmlMode;
    visibleSeries: ReadonlyArray<SeriesSpec>;
    safeBase: string;
    fmtY: (value: number) => string;
    stackMode?: 'normal' | 'percent';
    thresholds?: ReadonlyArray<ThresholdSpec>;
    colorMode?: ColorMode;
    showTotals?: boolean;
    showLegend?: boolean;
    deltaDecimals?: number;
    invertDelta?: boolean;
    height?: number;
    xAxis?: AxisConfig;
    formatX?: (value: XDatum) => string;
    ariaLabel?: string;
    class?: string;
    style?: string;
    barRadius?: number;
    legend?: Snippet;
  }

  let p: Props = $props();

  const rowLabel = (i: number): string => {
    if (p.formatX) return p.formatX(p.data.x[i]);
    if (p.xAxis?.format) return p.xAxis.format(p.data.x[i]);
    return String(p.data.x[i]);
  };

  const htmlRows = $derived.by(() =>
    p.mode === 'pyramid'
      ? []
      : computeHtmlBarRows({
          mode: p.mode,
          data: p.data,
          visibleSeries: p.visibleSeries,
          stackMode: p.stackMode ?? 'normal',
          colorMode: p.colorMode ?? 'series',
          thresholds: p.thresholds ?? [],
          safeBase: p.safeBase,
          deltaDecimals: p.deltaDecimals ?? 0,
          rowLabel
        })
  );

  const pyramidItems = $derived(p.mode === 'pyramid' ? computePyramidItems(p.data, p.visibleSeries) : []);
  const rootStyle = $derived(
    p.barRadius !== undefined ? `${p.style ? `${p.style};` : ''}--cs-bar-radius:${p.barRadius}px` : p.style
  );
</script>

<div
  class="cs-root cs-bar-html cs-bar-{p.mode} {p.class ?? ''}"
  style={rootStyle}
  role="img"
  aria-label={p.ariaLabel ?? 'Bar chart'}
>
  {#if p.mode === 'pyramid'}
    <div class="cs-pyramid-stage" style="height: {p.height ?? 240}px">
      {#each pyramidItems as item (item.key)}
        <div class="cs-pyramid-slot" data-cohort={item.key}>
          <div class="cs-pyramid-track">
            <span class="cs-pyramid-val">{p.fmtY(item.value)}</span>
            <div class="cs-pyramid-col" style="height: {item.heightPct}%; background: {item.color}"></div>
          </div>
          <span class="cs-pyramid-label">{item.label}</span>
        </div>
      {/each}
    </div>
  {:else}
    {#each htmlRows as row (row.i)}
      {#if p.mode === 'paired-comparison'}
        <div class="cs-paired-row">
          <span class="cs-paired-label">{row.label}</span>
          <div class="cs-paired-bars">
            <div class="cs-paired-line">
              <div class="cs-paired-primary" style="width: {row.valPct}%; background: {row.fill}"></div>
              <span class="cs-paired-val">{p.fmtY(row.val)}</span>
              <span
                class={['cs-bar-delta', row.deltaClass, p.invertDelta && 'is-inverted']}
                data-delta={row.dPct === null ? 'none' : String(row.dPct)}
              >
                {row.deltaText}
              </span>
            </div>
            {#if row.prev !== null}
              <div class="cs-paired-line">
                <div class="cs-paired-prev" style="width: {row.prevPct}%"></div>
                <span class="cs-paired-prev-val">{p.fmtY(row.prev)}</span>
              </div>
            {/if}
          </div>
        </div>
      {:else if p.mode === 'track'}
        <div class="cs-bar-row cs-track-row">
          <span class="cs-bar-row-label">{row.label}</span>
          <div class="cs-track-rail">
            <div class="cs-track-fill" style="width: {row.valPct}%; background: {row.fill}"></div>
          </div>
          {#if p.showTotals ?? true}
            <span class="cs-bar-total">{p.fmtY(row.val)}</span>
          {/if}
        </div>
      {:else}
        <div class="cs-bar-row">
          <span class="cs-bar-row-label">{row.label}</span>
          <div class="cs-hbar-wrap">
            <div class="cs-hbar-rail" style="width: {row.barPct}%">
              {#each row.segs as seg (seg.id)}
                <div class="cs-hbar-seg" style="width: {seg.pct}%; background: {seg.fill}"></div>
              {/each}
            </div>
            {#if p.showTotals ?? true}
              <span class="cs-bar-total">{p.fmtY(row.rowSum)}</span>
            {/if}
          </div>
        </div>
      {/if}
    {/each}
  {/if}
  {#if p.legend}
    {@render p.legend()}
  {:else if p.showLegend}
    <Legend series={p.data.series} />
  {/if}
</div>

<style>
  .cs-bar-html {
    display: flex;
    flex-direction: column;
    gap: var(--cs-bar-gap, 8px);
    font-variant-numeric: tabular-nums;
  }
  .cs-bar-row {
    display: grid;
    grid-template-columns: minmax(72px, 120px) 1fr auto;
    align-items: center;
    gap: 10px;
    font-size: 12px;
  }
  .cs-bar-row-label {
    color: var(--cs-text-muted);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .cs-hbar-wrap {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
  }
  .cs-hbar-rail,
  .cs-track-rail {
    display: flex;
    height: 14px;
    border-radius: var(--cs-bar-radius, 3px);
    overflow: hidden;
  }
  .cs-hbar-rail,
  .cs-hbar-seg,
  .cs-track-fill,
  .cs-paired-primary,
  .cs-paired-prev {
    transform-origin: left;
    transform: scaleX(1);
    transition:
      width var(--cs-motion-duration) var(--cs-motion-ease),
      transform var(--cs-motion-duration) var(--cs-motion-ease),
      filter 160ms ease,
      opacity 160ms ease;
  }
  .cs-track-rail {
    background: var(--cs-grid);
  }
  .cs-hbar-seg,
  .cs-track-fill {
    height: 100%;
  }
  .cs-bar-total {
    min-width: 44px;
    text-align: right;
    color: var(--cs-text);
    white-space: nowrap;
  }
  .cs-paired-row,
  .cs-paired-bars {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .cs-paired-row {
    font-size: 12px;
    min-width: 0;
  }
  .cs-paired-label {
    color: var(--cs-text);
    font-weight: 500;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .cs-paired-line {
    display: flex;
    align-items: center;
    gap: 6px;
    width: 100%;
    padding-right: 116px;
    box-sizing: border-box;
  }
  .cs-paired-primary {
    flex: 0 0 auto;
    height: 10px;
    border-radius: 0 var(--cs-bar-radius, 3px) var(--cs-bar-radius, 3px) 0;
  }
  .cs-paired-prev {
    flex: 0 0 auto;
    height: 6px;
    border-radius: 0 2px 2px 0;
    background: var(--cs-text-muted);
    opacity: 0.45;
  }
  .cs-paired-val {
    font-size: 12px;
    font-weight: 600;
    color: var(--cs-text);
    white-space: nowrap;
  }
  .cs-paired-prev-val,
  .cs-bar-delta {
    font-size: 11px;
    white-space: nowrap;
  }
  .cs-paired-prev-val,
  .cs-delta-flat {
    color: var(--cs-text-muted);
  }
  .cs-bar-delta {
    font-weight: 500;
  }
  .cs-delta-up,
  .cs-delta-down.is-inverted {
    color: var(--cs-good);
  }
  .cs-delta-down,
  .cs-delta-up.is-inverted {
    color: var(--cs-poor);
  }
  .cs-pyramid-stage {
    display: flex;
    align-items: stretch;
    gap: var(--cs-bar-gap, 10px);
    width: 100%;
    padding: 8px 4px 0;
    box-sizing: border-box;
  }
  .cs-pyramid-slot {
    flex: 1 1 0;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }
  .cs-pyramid-track {
    flex: 1;
    display: flex;
    flex-direction: column;
    justify-content: flex-end;
    align-items: center;
    gap: 4px;
    border-bottom: 1px solid var(--cs-axis);
    min-height: 0;
    overflow: hidden;
  }
  .cs-pyramid-val {
    font-size: 11px;
    line-height: 1;
    flex: 0 0 auto;
    color: var(--cs-text-muted);
    white-space: nowrap;
  }
  .cs-pyramid-col {
    width: 100%;
    max-width: 56px;
    max-height: calc(100% - 20px);
    border-radius: var(--cs-bar-radius, 3px) var(--cs-bar-radius, 3px) 0 0;
    opacity: 0.9;
    transform-origin: bottom;
    transform: scaleY(1);
    transition:
      height var(--cs-motion-duration) var(--cs-motion-ease),
      background var(--cs-motion-duration) var(--cs-motion-ease),
      transform var(--cs-motion-duration) var(--cs-motion-ease),
      opacity 160ms ease,
      filter 160ms ease;
  }
  .cs-pyramid-label {
    padding-top: 6px;
    text-align: center;
    font-size: 11px;
    color: var(--cs-text-muted);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .cs-bar-row:hover .cs-hbar-seg,
  .cs-bar-row:hover .cs-track-fill,
  .cs-paired-row:hover .cs-paired-primary,
  .cs-pyramid-slot:hover .cs-pyramid-col {
    filter: brightness(1.08);
    opacity: 1;
  }
  .cs-paired-row:hover .cs-paired-prev {
    opacity: 0.65;
  }
  @starting-style {
    .cs-hbar-rail,
    .cs-track-fill,
    .cs-paired-primary,
    .cs-paired-prev {
      transform: scaleX(0);
    }
    .cs-pyramid-col {
      transform: scaleY(0);
    }
  }
</style>
