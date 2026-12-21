<script lang="ts">
  import type { Snippet } from 'svelte';

  import { safeColor } from '../../core/escape.js';
  import {
    DEFAULT_MAP_RAMP,
    layoutWorldMap,
    WORLD_MAP_HEIGHT,
    WORLD_MAP_WIDTH,
    type MapDatum,
    type MapPaths,
    type MapRegionLayout
  } from '../../core/presets/map.js';
  import EmptyState from '../EmptyState.svelte';
  import { createHoverAnchor } from '../hover.svelte.js';
  import { placeTooltip, portalTooltip } from '../tooltip-portal.js';

  interface Props {
    paths: MapPaths;
    data: ReadonlyArray<MapDatum>;
    width?: number;
    height?: number;
    ramp?: ReadonlyArray<string>;
    emptyColor?: string;
    max?: number;
    stroke?: string;
    strokeWidth?: number;
    ariaLabel?: string;
    formatValue?: (value: number) => string;
    collapsibleTable?: boolean;
    tableSummary?: string;
    tooltip?: Snippet<[MapRegionLayout]>;
    empty?: string | Snippet;
    class?: string;
  }

  let {
    paths,
    data,
    width = WORLD_MAP_WIDTH,
    height = WORLD_MAP_HEIGHT,
    ramp,
    emptyColor,
    max,
    stroke = 'var(--cs-bg, #ffffff)',
    strokeWidth = 0.6,
    ariaLabel = 'World choropleth map',
    formatValue = (v: number) => v.toLocaleString('en-US'),
    collapsibleTable = false,
    tableSummary = 'View chart data',
    tooltip,
    empty,
    class: className = ''
  }: Props = $props();

  let rootEl = $state<HTMLElement>();
  const hover = createHoverAnchor<string>();

  const layout = $derived(layoutWorldMap(paths, data, { width, height, ramp, emptyColor, max }));
  const legendRamp = $derived(
    (ramp && ramp.length > 0 ? ramp : DEFAULT_MAP_RAMP).map((c) => safeColor(c, DEFAULT_MAP_RAMP[2]))
  );
  const safeStroke = $derived(safeColor(stroke, 'var(--cs-bg, #ffffff)'));
  const activeRegion = $derived(hover.active ? (layout.regions.find((r) => r.code === hover.active) ?? null) : null);
  const tableRows = $derived(
    layout.regions.filter((r) => r.value > 0).sort((a, b) => b.value - a.value || a.name.localeCompare(b.name))
  );
</script>

<div class={['cs-root cs-map-wrap', className]} bind:this={rootEl}>
  {#if layout.regions.length === 0 || (empty !== undefined && layout.activeCount === 0)}
    <EmptyState {empty} fallback="No map regions" class="cs-map-empty" />
  {:else}
    <svg
      class="cs-map"
      viewBox={layout.viewBox}
      role="group"
      aria-label={ariaLabel}
      onpointerleave={() => hover.clear()}
    >
      {#each layout.regions as region (region.code)}
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <path
          data-code={region.code}
          data-active={region.value > 0 ? 'true' : undefined}
          d={region.d}
          fill={region.color}
          stroke={hover.active === region.code ? 'var(--cs-text, #0f172a)' : safeStroke}
          stroke-width={hover.active === region.code ? Math.max(strokeWidth * 2, 1.2) : strokeWidth}
          opacity={hover.active && hover.active !== region.code ? 0.65 : 1}
          tabindex={region.value > 0 ? 0 : undefined}
          role={region.value > 0 ? 'button' : 'img'}
          aria-label="{region.label ? `${region.name} (${region.label})` : region.name}: {formatValue(region.value)}"
          onpointerenter={(e) => hover.enter(region.code, e.currentTarget, e)}
          onpointermove={hover.move}
          onfocus={region.value > 0 ? (e) => hover.enter(region.code, e.currentTarget) : undefined}
          onblur={region.value > 0 ? () => hover.clear() : undefined}
        />
      {/each}
    </svg>

    {#if layout.maxValue > 0}
      <div class="cs-map-legend" role="img" aria-label="Scale from {formatValue(0)} to {formatValue(layout.maxValue)}">
        <span class="cs-map-legend-min">{formatValue(0)}</span>
        <span class="cs-map-legend-swatches" aria-hidden="true">
          {#each legendRamp as swatch, idx (idx)}
            <span class="cs-map-legend-swatch" style="background: {swatch}"></span>
          {/each}
        </span>
        <span class="cs-map-legend-max">{formatValue(layout.maxValue)}</span>
      </div>
    {/if}

    {#if activeRegion}
      <div
        class="cs-tip cs-map-tip"
        role="tooltip"
        {@attach portalTooltip(rootEl)}
        {@attach placeTooltip(hover.pointer, hover.anchorEl, rootEl)}
      >
        {#if tooltip}
          {@render tooltip(activeRegion)}
        {:else}
          <strong>{activeRegion.label ? `${activeRegion.name} (${activeRegion.label})` : activeRegion.name}</strong>
          <span class="cs-map-tip-val">{formatValue(activeRegion.value)}</span>
        {/if}
      </div>
    {/if}

    {#if collapsibleTable}
      <details class="cs-map-details">
        <summary>{tableSummary}</summary>
        <div class="cs-map-table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">Country</th>
                <th scope="col">Code</th>
                <th scope="col" class="num">Value</th>
              </tr>
            </thead>
            <tbody>
              {#each tableRows as row (row.code)}
                <tr>
                  <td>{row.label ? `${row.name} (${row.label})` : row.name}</td>
                  <td class="mono">{row.code}</td>
                  <td class="num">{formatValue(row.value)}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      </details>
    {/if}
  {/if}
</div>

<style>
  .cs-map-wrap {
    width: 100%;
  }

  .cs-map-wrap :global(.cs-map-empty) {
    padding: 12px;
    font-size: 12px;
    color: var(--cs-text-muted, #64748b);
  }

  .cs-map {
    display: block;
    width: 100%;
    height: auto;
  }

  .cs-map path {
    transition:
      fill 180ms ease,
      opacity 160ms ease,
      stroke 140ms ease,
      stroke-width 140ms ease;
    outline: none;
  }

  .cs-map path[role='button'] {
    cursor: pointer;
  }

  .cs-map-legend {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 6px;
    margin-top: 8px;
    font-size: 11px;
    color: var(--cs-text-muted, #64748b);
    font-variant-numeric: tabular-nums;
  }

  .cs-map-legend-swatches {
    display: inline-flex;
    height: 8px;
    border-radius: 2px;
    overflow: hidden;
  }

  .cs-map-legend-swatch {
    width: 18px;
    height: 8px;
  }

  .cs-map-tip {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 6px 9px;
    border-radius: 5px;
    line-height: 1.35;
    white-space: nowrap;
  }

  .cs-map-tip-val {
    font-variant-numeric: tabular-nums;
    opacity: 0.9;
  }

  .cs-map-details {
    margin-top: 10px;
    border-top: 1px solid var(--cs-grid);
    padding-top: 8px;
    font-size: 13px;
  }

  .cs-map-details summary {
    cursor: pointer;
    color: var(--cs-series-2);
    font-weight: 500;
    user-select: none;
  }

  .cs-map-table-wrap {
    margin-top: 8px;
    max-height: 220px;
    overflow: auto;
  }

  .cs-map-details table {
    width: 100%;
    border-collapse: collapse;
    font-size: 12px;
  }

  .cs-map-details th,
  .cs-map-details td {
    text-align: left;
    padding: 5px 8px;
    border-bottom: 1px solid var(--cs-grid);
  }

  .cs-map-details th.num,
  .cs-map-details td.num {
    text-align: right;
    font-variant-numeric: tabular-nums;
  }

  .mono {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 11px;
    color: var(--cs-text-muted);
  }

  @media (prefers-reduced-motion: reduce) {
    .cs-map path {
      transition: none;
    }
  }
</style>
