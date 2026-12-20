<script lang="ts">
  import type { Snippet } from 'svelte';
  import { SvelteSet } from 'svelte/reactivity';

  import { formatDurationMs, formatOffsetMs, isErrorStatus, type TraceLayoutRow } from '../../core/presets/trace.js';

  interface Props {
    rows: ReadonlyArray<TraceLayoutRow>;
    details?: Snippet<[TraceLayoutRow]>;
  }

  let { rows, details }: Props = $props();

  const expandedMeta = new SvelteSet<string>();

  function toggleMeta(id: string): void {
    if (expandedMeta.has(id)) expandedMeta.delete(id);
    else expandedMeta.add(id);
  }
</script>

{#snippet rowCells(row: TraceLayoutRow, expanded: boolean)}
  <span role="cell">{row.span.label}</span>
  <span role="cell" class="cs-trace-num">{formatOffsetMs(row.offsetMs)}</span>
  <span role="cell" class="cs-trace-num">{formatDurationMs(row.span.durationMs)}</span>
  <span role="cell">
    {#if row.span.status !== undefined && row.span.status !== null}
      <span class={['cs-trace-status', isErrorStatus(row.span.status) && 'is-error']}>
        {row.span.status}
      </span>
    {/if}
  </span>
  <span role="cell" class={['cs-trace-meta', expanded && 'is-expanded']} title={row.span.meta || undefined}>
    {row.span.meta ?? ''}
  </span>
{/snippet}

<div class="cs-trace-details-wrap">
  {#if details}
    {#each rows as row, idx (`d-${row.span.id}-${idx}`)}
      {@render details(row)}
    {/each}
  {:else}
    <div class="cs-trace-details" role="table" aria-label="Span details">
      <div class="cs-trace-detail-row cs-trace-detail-head" role="row">
        <span role="columnheader">Span</span>
        <span role="columnheader" class="cs-trace-num">Offset</span>
        <span role="columnheader" class="cs-trace-num">Duration</span>
        <span role="columnheader">Status</span>
        <span role="columnheader">Details</span>
      </div>
      <div role="rowgroup">
        {#each rows as row, idx (`t-${row.span.id}-${idx}`)}
          {#if row.span.meta}
            <div
              class={['cs-trace-detail-row', 'has-meta', expandedMeta.has(row.span.id) && 'is-expanded']}
              role="row"
              data-detail-id={row.span.id}
            >
              <button
                type="button"
                class="cs-trace-detail-trigger"
                aria-expanded={expandedMeta.has(row.span.id)}
                data-detail-id={row.span.id}
                onclick={() => toggleMeta(row.span.id)}
              >
                {@render rowCells(row, expandedMeta.has(row.span.id))}
              </button>
            </div>
          {:else}
            <div class="cs-trace-detail-row" role="row" data-detail-id={row.span.id}>
              {@render rowCells(row, false)}
            </div>
          {/if}
        {/each}
      </div>
    </div>
  {/if}
</div>

<style>
  .cs-trace-details-wrap {
    margin-top: 8px;
    overflow-x: auto;
  }

  .cs-trace-details {
    width: 100%;
    font-size: 11px;
  }

  .cs-trace-num {
    text-align: right;
  }

  .cs-trace-detail-row,
  .cs-trace-detail-trigger {
    display: grid;
    grid-template-columns: minmax(120px, 1.3fr) 72px 72px 72px minmax(120px, 2fr);
    align-items: center;
    gap: 8px;
    padding: 4px 6px;
    width: 100%;
    box-sizing: border-box;
  }

  .cs-trace-detail-row {
    border-bottom: 1px solid var(--cs-grid, #e2e8f0);
  }

  .cs-trace-detail-row.has-meta {
    display: block;
    padding: 0;
  }

  .cs-trace-detail-row.is-expanded .cs-trace-detail-trigger {
    align-items: start;
    background: var(--cs-surface, #f8fafc);
  }

  .cs-trace-detail-trigger {
    appearance: none;
    -webkit-appearance: none;
    margin: 0;
    border: 0;
    background: transparent;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .cs-trace-detail-trigger:hover {
    background: var(--cs-surface, #f8fafc);
  }

  .cs-trace-detail-trigger:focus-visible {
    outline: 2px solid var(--cs-series-2, #2a6f97);
    outline-offset: -2px;
  }

  .cs-trace-detail-head {
    color: var(--cs-text-muted, #64748b);
    font-weight: 600;
  }

  .cs-trace-status {
    color: var(--cs-text-muted, #64748b);
  }

  .cs-trace-status.is-error {
    color: var(--cs-poor, #c93b3b);
    font-weight: 600;
  }

  .cs-trace-meta {
    max-width: 260px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--cs-text-muted, #64748b);
  }

  .cs-trace-meta.is-expanded {
    max-width: none;
    overflow: visible;
    text-overflow: clip;
    white-space: pre-wrap;
    word-break: break-word;
    color: var(--cs-text, #0f172a);
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  }
</style>
