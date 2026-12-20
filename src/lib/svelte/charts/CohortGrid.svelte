<script lang="ts">
  import type { Snippet } from 'svelte';

  import {
    cohortCellColors,
    computeCohortSummary,
    formatCohortValue,
    isFiniteCohortNum
  } from '../../core/presets/cohort.js';
  import type { CohortRow } from '../../core/types.js';
  import EmptyState from '../EmptyState.svelte';

  export interface CohortCellContext {
    row: CohortRow | null;
    periodIndex: number;
    value: number;
    isSummary: boolean;
  }

  export interface CohortHoverContext extends CohortCellContext {
    rect: DOMRect;
  }

  interface Props {
    rows: ReadonlyArray<CohortRow>;
    summaryLabel?: string;
    cohortLabel?: string;
    sizeLabel?: string;
    periodPrefix?: string;
    periodLabels?: ReadonlyArray<string>;
    showSummary?: boolean;
    max?: number;
    autoScale?: boolean;
    decimals?: number;
    formatValue?: (value: number) => string;
    formatSize?: (size: number) => string;
    caption?: string;
    empty?: string | Snippet;
    loading?: boolean;
    cell?: Snippet<[CohortCellContext]>;
    onCellHover?: (info: CohortHoverContext | null) => void;
    class?: string;
  }

  let {
    rows,
    summaryLabel = 'All cohorts',
    cohortLabel = 'Cohort',
    sizeLabel = 'Customers',
    periodPrefix = 'Month ',
    periodLabels,
    showSummary = true,
    max = 100,
    autoScale = false,
    decimals = 0,
    formatValue,
    formatSize = (n: number) => n.toLocaleString('en-US'),
    caption,
    empty,
    loading = false,
    cell,
    onCellHover,
    class: className = ''
  }: Props = $props();

  const summary = $derived(computeCohortSummary(rows));
  const scaleMax = $derived.by(() => {
    if (!autoScale) return max;
    let peak = 0;
    for (const r of rows) {
      for (const v of r.values) {
        if (isFiniteCohortNum(v) && v > peak) peak = v;
      }
    }
    return peak > 0 ? peak : max;
  });
  const periods = $derived(
    Array.from({ length: summary.colCount }, (_, i) => periodLabels?.[i] ?? `${periodPrefix}${i}`)
  );
  const fmtVal = $derived(formatValue ?? ((v: number) => formatCohortValue(v, decimals)));
  const summaryCells = $derived(summary.summary.map((val, pIdx) => ({ val, pIdx })));
  const bodyRows = $derived(
    rows.map((row, rIdx) => ({
      key: `${rIdx}-${row.label}`,
      row,
      cells: Array.from({ length: summary.colCount }, (_, pIdx) => {
        const raw = row.values[pIdx];
        const val = isFiniteCohortNum(raw) ? raw : null;
        return { val, pIdx, style: cohortCellColors(val, scaleMax) };
      })
    }))
  );

  function handleEnter(
    e: PointerEvent,
    row: CohortRow | null,
    periodIndex: number,
    value: number | null,
    isSummary: boolean
  ) {
    if (!onCellHover || value === null) return;
    const target = e.currentTarget as HTMLElement;
    onCellHover({ row, periodIndex, value, isSummary, rect: target.getBoundingClientRect() });
  }
</script>

<div class="cs-root cs-cohort {className}" aria-busy={loading ? 'true' : undefined}>
  {#if loading}
    <div class="cs-cohort-state">Loading cohorts</div>
  {:else if rows.length === 0}
    <EmptyState {empty} fallback="No cohort data" class="cs-cohort-state" />
  {:else}
    <table class="cs-cohort-table">
      {#if caption}
        <caption>
          {caption}
        </caption>
      {/if}
      <thead>
        <tr>
          <th scope="col">{cohortLabel}</th>
          <th scope="col" class="cs-cohort-num">{sizeLabel}</th>
          {#each periods as label, pIdx (`${pIdx}-${label}`)}
            <th scope="col" class="cs-cohort-period">{label}</th>
          {/each}
        </tr>
      </thead>
      <tbody>
        {#if showSummary}
          <tr class="cs-cohort-summary">
            <th scope="row">{summaryLabel}</th>
            <td class="cs-cohort-num">{formatSize(summary.totalSize)}</td>
            {#each summaryCells as c (c.pIdx)}
              {#if c.val === null}
                <td class="cs-cohort-empty"></td>
              {:else}
                <td
                  class="cs-cohort-cell cs-cohort-summary-cell"
                  onpointerenter={(e) => handleEnter(e, null, c.pIdx, c.val, true)}
                  onpointerleave={() => onCellHover?.(null)}
                >
                  {#if cell}
                    {@render cell({ row: null, periodIndex: c.pIdx, value: c.val, isSummary: true })}
                  {:else}
                    {fmtVal(c.val)}
                  {/if}
                </td>
              {/if}
            {/each}
          </tr>
        {/if}
        {#each bodyRows as item (item.key)}
          <tr>
            <th scope="row">{item.row.label}</th>
            <td class="cs-cohort-num">{formatSize(item.row.size)}</td>
            {#each item.cells as c (c.pIdx)}
              {#if c.val === null}
                <td class="cs-cohort-empty"></td>
              {:else}
                <td
                  class="cs-cohort-cell"
                  style="background: {c.style.background}; color: {c.style.color}"
                  onpointerenter={(e) => handleEnter(e, item.row, c.pIdx, c.val, false)}
                  onpointerleave={() => onCellHover?.(null)}
                >
                  {#if cell}
                    {@render cell({ row: item.row, periodIndex: c.pIdx, value: c.val, isSummary: false })}
                  {:else}
                    {fmtVal(c.val)}
                  {/if}
                </td>
              {/if}
            {/each}
          </tr>
        {/each}
      </tbody>
    </table>
  {/if}
</div>

<style>
  .cs-cohort {
    overflow-x: auto;
    font-size: 12px;
    font-variant-numeric: tabular-nums;
  }

  .cs-cohort-table {
    width: 100%;
    border-collapse: separate;
    border-spacing: 2px;
  }

  .cs-cohort-table caption {
    text-align: left;
    color: var(--cs-text-muted, #64748b);
    padding: 0 4px 8px;
    font-size: 12px;
  }

  .cs-cohort-table th,
  .cs-cohort-table td {
    padding: 6px 8px;
    text-align: left;
    white-space: nowrap;
  }

  .cs-cohort-table thead th {
    color: var(--cs-text-muted, #64748b);
    font-weight: 500;
    padding-bottom: 8px;
  }

  .cs-cohort-table thead th.cs-cohort-period {
    text-align: center;
  }

  .cs-cohort-num {
    text-align: right;
  }

  .cs-cohort-summary th,
  .cs-cohort-summary td {
    font-weight: 600;
    color: var(--cs-text, #0f172a);
    padding-bottom: 8px;
  }

  .cs-cohort-summary-cell {
    background: transparent;
  }

  .cs-cohort-cell {
    position: relative;
    text-align: center;
    border-radius: 2px;
    transform: scale(1);
    transition:
      transform 140ms ease,
      box-shadow 140ms ease,
      background-color 180ms ease,
      outline-color 120ms ease;
  }

  .cs-cohort-cell:hover {
    z-index: 1;
    transform: scale(1.04);
    box-shadow: 0 2px 6px rgba(15, 23, 42, 0.14);
    outline: 1px solid var(--cs-series-2, #2a6f97);
    outline-offset: -1px;
  }

  .cs-cohort :global(.cs-cohort-state) {
    color: var(--cs-text-muted, #64748b);
  }

  @media (prefers-reduced-motion: reduce) {
    .cs-cohort-cell {
      transition: none;
    }

    .cs-cohort-cell:hover {
      transform: none;
    }
  }
</style>
