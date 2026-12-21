<script module lang="ts">
  import type { Snippet } from 'svelte';

  export interface DonutItem {
    id?: string;
    label: string;
    value: number;
    color?: string;
  }

  export interface DonutSliceContext {
    index: number;
    item: DonutItem;
    value: number;
    share: number;
    color: string;
  }

  export interface DonutCenterContext {
    total: number;
    items: ReadonlyArray<DonutItem>;
  }

  export interface DonutChartProps {
    data: ReadonlyArray<DonutItem>;
    size?: number;
    innerRadius?: number;
    padAngle?: number;
    loading?: boolean;
    hideZeroRows?: boolean;
    showLegend?: boolean;
    showTable?: boolean;
    activeIndex?: number | null;
    ariaLabel?: string;
    emptyText?: string;
    formatValue?: (value: number) => string;
    center?: Snippet<[DonutCenterContext]>;
    tooltip?: Snippet<[DonutSliceContext]>;
    empty?: string | Snippet;
    class?: string;
  }
</script>

<script lang="ts">
  import { arcSlices } from '../../core/arc.js';
  import { safeColor } from '../../core/escape.js';
  import { formatValue as formatNum } from '../../core/format.js';
  import { SERIES_COLORS } from '../../core/palette.js';
  import EmptyState from '../EmptyState.svelte';
  import { createHoverAnchor } from '../hover.svelte.js';
  import { placeTooltip, portalTooltip } from '../tooltip-portal.js';

  let {
    data,
    size = 200,
    innerRadius = 0.62,
    padAngle = 0,
    loading = false,
    hideZeroRows = false,
    showLegend = true,
    showTable = false,
    activeIndex = $bindable(null),
    ariaLabel = 'Donut chart',
    emptyText = 'No data',
    formatValue = (value: number) => formatNum(value, { kind: 'number' }),
    center,
    tooltip,
    empty,
    class: className = ''
  }: DonutChartProps = $props();

  let rootEl = $state<HTMLDivElement>();
  const hover = createHoverAnchor<number>();

  const clampedInner = $derived(Math.max(0, Math.min(1, innerRadius)));
  const radius = $derived(Math.max(0, size / 2 - 2));
  const half = $derived(size / 2);

  const cleanValues = $derived(data.map((item) => (Number.isFinite(item.value) && item.value > 0 ? item.value : 0)));
  const total = $derived(cleanValues.reduce((sum, v) => sum + v, 0));

  const allRows = $derived(
    data.map((item, index) => {
      const value = cleanValues[index];
      return {
        index,
        key: item.id ?? `${index}:${item.label}`,
        item,
        label: item.label,
        value,
        share: total > 0 ? value / total : 0,
        color: safeColor(item.color, SERIES_COLORS[index % SERIES_COLORS.length])
      };
    })
  );

  const rows = $derived(hideZeroRows ? allRows.filter((row) => row.value > 0) : allRows);

  const sliceData = $derived(
    arcSlices(cleanValues, { radius, innerRadius: clampedInner, padAngle, cx: half, cy: half }).map((arc) => {
      const row = allRows[arc.index];
      return { ...arc, key: row.key, item: row.item, label: row.label, color: row.color };
    })
  );

  const hasActive = $derived(activeIndex !== null && activeIndex >= 0 && activeIndex < data.length);
  const withState = <T extends { index: number }>(item: T) => ({
    ...item,
    isActive: hasActive && activeIndex === item.index,
    isDimmed: hasActive && activeIndex !== item.index
  });
  const slices = $derived(sliceData.map(withState));
  const rowViews = $derived(rows.map(withState));
  const activeSlice = $derived.by((): DonutSliceContext | null => {
    if (!hasActive || hover.active !== activeIndex) return null;
    const found = sliceData.find((s) => s.index === activeIndex);
    if (!found) return null;
    return { index: found.index, item: found.item, value: found.value, share: found.share, color: found.color };
  });
  const tipAnchor = $derived(
    activeSlice
      ? hover.anchorEl?.getAttribute('data-index') === String(activeSlice.index)
        ? hover.anchorEl
        : (rootEl?.querySelector(`[data-index="${activeSlice.index}"]`) ?? null)
      : null
  );

  const trackRadius = $derived((radius * (1 + clampedInner)) / 2);
  const trackStroke = $derived(clampedInner > 0 ? Math.max(0, radius * (1 - clampedInner)) : radius);

  function shareText(share: number): string {
    return total > 0 ? formatNum(share * 100, { kind: 'percent', decimals: 1 }) : '—';
  }

  function setActive(index: number, el: Element, e?: PointerEvent): void {
    activeIndex = index;
    hover.enter(index, el, e && Number.isFinite(e.clientX) && Number.isFinite(e.clientY) ? e : undefined);
  }

  function movePointer(e: PointerEvent): void {
    if (Number.isFinite(e.clientX) && Number.isFinite(e.clientY)) hover.move(e);
  }

  function clearActive(index: number): void {
    hover.leave(index);
    if (activeIndex === index) activeIndex = null;
  }
</script>

<div class="cs-root cs-donut {className}" aria-busy={loading ? 'true' : undefined} bind:this={rootEl}>
  {#if loading}
    <div class="cs-donut-state" role="status"><span class="cs-donut-skel"></span></div>
  {:else if data.length === 0}
    <EmptyState empty={empty ?? emptyText} fallback="No data" class="cs-donut-state" />
  {:else}
    <div class="cs-donut-body">
      <div class="cs-donut-wrap" style="width: {size}px; height: {size}px">
        <svg
          class="cs-donut-svg"
          viewBox="0 0 {size} {size}"
          width={size}
          height={size}
          role="group"
          aria-label={ariaLabel}
        >
          {#if slices.length === 0}
            <circle
              class="cs-donut-track"
              cx={half}
              cy={half}
              r={clampedInner > 0 ? trackRadius : radius / 2}
              fill="none"
              stroke="var(--cs-grid, #e2e8f0)"
              stroke-width={trackStroke}
            />
          {/if}
          {#each slices as slice (slice.index)}
            <path
              class={['cs-donut-slice', slice.isActive && 'is-active', slice.isDimmed && 'is-dimmed']}
              style="transform-origin: {half}px {half}px"
              d={slice.path}
              fill={slice.color}
              fill-rule="evenodd"
              stroke="var(--cs-bg, #ffffff)"
              stroke-width={slices.length > 1 ? 2 : 0}
              stroke-linejoin="round"
              opacity={slice.isDimmed ? 0.58 : 1}
              role="button"
              tabindex="0"
              aria-label="{slice.label}: {formatValue(slice.value)} ({shareText(slice.share)})"
              data-index={slice.index}
              data-active={slice.isActive ? 'true' : undefined}
              onpointerenter={(e) => setActive(slice.index, e.currentTarget, e)}
              onpointermove={movePointer}
              onpointerleave={() => clearActive(slice.index)}
              onfocus={(e) => setActive(slice.index, e.currentTarget)}
              onblur={() => clearActive(slice.index)}
            />
          {/each}
        </svg>
        {#if center && clampedInner > 0}
          <div class="cs-donut-center">
            {@render center({ total, items: data })}
          </div>
        {/if}
      </div>

      {#if showLegend && rowViews.length > 0}
        <ul class="cs-donut-legend" aria-label="{ariaLabel} legend">
          {#each rowViews as row (row.index)}
            <li class="cs-donut-legend-li">
              <button
                type="button"
                class={['cs-donut-legend-item', row.isActive && 'is-active', row.isDimmed && 'is-dimmed']}
                data-index={row.index}
                data-active={row.isActive ? 'true' : undefined}
                onpointerenter={(e) => setActive(row.index, e.currentTarget, e)}
                onpointermove={movePointer}
                onpointerleave={() => clearActive(row.index)}
                onfocus={(e) => setActive(row.index, e.currentTarget)}
                onblur={() => clearActive(row.index)}
              >
                <span class="cs-donut-swatch" style="background: {row.color}" aria-hidden="true"></span>
                <span class="cs-donut-legend-label">{row.label}</span>
                <span class="cs-donut-legend-value">{shareText(row.share)}</span>
              </button>
            </li>
          {/each}
        </ul>
      {/if}
    </div>

    {#if showTable && rowViews.length > 0}
      <table class="cs-donut-table" aria-label="{ariaLabel} breakdown">
        <thead>
          <tr>
            <th scope="col">Category</th>
            <th scope="col" class="cs-donut-num">Value</th>
            <th scope="col" class="cs-donut-num">Share</th>
          </tr>
        </thead>
        <tbody>
          {#each rowViews as row (row.index)}
            <tr
              class={['cs-donut-row', row.isActive && 'is-active', row.isDimmed && 'is-dimmed']}
              tabindex="0"
              data-index={row.index}
              data-active={row.isActive ? 'true' : undefined}
              onpointerenter={(e) => setActive(row.index, e.currentTarget, e)}
              onpointermove={movePointer}
              onpointerleave={() => clearActive(row.index)}
              onfocus={(e) => setActive(row.index, e.currentTarget)}
              onblur={() => clearActive(row.index)}
            >
              <td>
                <span class="cs-donut-cell-label">
                  <span class="cs-donut-swatch" style="background: {row.color}" aria-hidden="true"></span>
                  <span>{row.label}</span>
                </span>
              </td>
              <td class="cs-donut-num">{formatValue(row.value)}</td>
              <td class="cs-donut-num">{shareText(row.share)}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    {/if}

    {#if activeSlice}
      <div
        class="cs-tip cs-donut-tip"
        role="tooltip"
        {@attach portalTooltip(rootEl)}
        {@attach placeTooltip(hover.pointer, tipAnchor, rootEl, 12)}
      >
        {#if tooltip}
          {@render tooltip(activeSlice)}
        {:else}
          <div class="cs-donut-tip-title">{activeSlice.item.label}</div>
          <div class="cs-donut-tip-row">
            <span>{formatValue(activeSlice.value)}</span>
            <span>{shareText(activeSlice.share)}</span>
          </div>
        {/if}
      </div>
    {/if}
  {/if}
</div>

<style>
  .cs-donut {
    display: inline-flex;
    flex-direction: column;
    gap: 14px;
    max-width: 100%;
    font-size: 13px;
    font-variant-numeric: tabular-nums;
  }
  .cs-donut-body {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 20px;
  }
  .cs-donut-wrap {
    position: relative;
    flex: 0 0 auto;
    line-height: 0;
  }
  .cs-donut-svg {
    display: block;
    max-width: 100%;
    height: auto;
    overflow: visible;
    opacity: 1;
    transform: scale(1);
    transition:
      transform var(--cs-motion-duration, 320ms) var(--cs-motion-ease, cubic-bezier(0.22, 1, 0.36, 1)),
      opacity var(--cs-motion-duration, 320ms) var(--cs-motion-ease, cubic-bezier(0.22, 1, 0.36, 1));
  }
  @starting-style {
    .cs-donut-svg {
      opacity: 0;
      transform: scale(0.92);
    }
  }
  .cs-donut-slice {
    cursor: pointer;
    transform: scale(1);
    transition:
      transform 220ms cubic-bezier(0.22, 1, 0.36, 1),
      opacity 180ms ease;
  }
  .cs-donut-slice.is-active {
    transform: scale(1.035);
  }
  .cs-donut-slice.is-dimmed {
    opacity: 0.58;
  }
  .cs-donut-slice:focus {
    outline: none;
  }
  .cs-donut-slice:focus-visible {
    stroke: var(--cs-text, #0f172a);
    stroke-width: 2;
  }
  .cs-donut-center {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    text-align: center;
    line-height: 1.2;
    pointer-events: none;
  }
  .cs-donut-legend {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 140px;
  }
  .cs-donut-legend-item {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    padding: 3px 6px;
    border: 0;
    border-radius: 4px;
    background: transparent;
    color: var(--cs-text, #0f172a);
    font: inherit;
    text-align: left;
  }
  .cs-donut-legend-item,
  .cs-donut-row {
    cursor: pointer;
    transition:
      opacity var(--cs-motion-duration, 220ms) var(--cs-motion-ease, cubic-bezier(0.22, 1, 0.36, 1)),
      background var(--cs-motion-duration, 220ms) var(--cs-motion-ease, cubic-bezier(0.22, 1, 0.36, 1));
  }
  .cs-donut-legend-item.is-active,
  .cs-donut-row.is-active {
    background: var(--cs-selection, #13acf026);
  }
  .cs-donut-legend-item.is-dimmed,
  .cs-donut-row.is-dimmed {
    opacity: 0.45;
  }
  .cs-donut-legend-label {
    flex: 1 1 auto;
  }
  .cs-donut-legend-value {
    color: var(--cs-text-muted, #64748b);
  }
  .cs-donut-swatch {
    width: 8px;
    height: 8px;
    border-radius: 2px;
    flex: 0 0 auto;
  }
  .cs-donut-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 12px;
  }
  .cs-donut-table th,
  .cs-donut-table td {
    padding: 6px 8px;
    border-bottom: 1px solid var(--cs-grid, #e2e8f0);
    text-align: left;
  }
  .cs-donut-table th {
    color: var(--cs-text-muted, #64748b);
    font-weight: 500;
  }
  .cs-donut-table th.cs-donut-num,
  .cs-donut-table td.cs-donut-num {
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
  .cs-donut-cell-label {
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }
  .cs-donut :global(.cs-donut-state) {
    color: var(--cs-text-muted, #64748b);
    padding: 12px;
  }
  .cs-donut-tip-title {
    font-weight: 600;
    margin-bottom: 2px;
  }
  .cs-donut-tip-row {
    display: flex;
    gap: 8px;
  }
  @media (prefers-reduced-motion: reduce) {
    .cs-donut-svg,
    .cs-donut-slice,
    .cs-donut-legend-item,
    .cs-donut-row {
      transition: none;
    }
    .cs-donut-slice.is-active {
      transform: none;
    }
  }
</style>
