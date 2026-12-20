<script lang="ts">
  import type { ColumnarData, XDatum } from '../core/types.js';
  import { tryGetChartContext } from './context.svelte.js';

  interface Props {
    caption?: string;
    data?: ColumnarData;
    formatX?: (value: XDatum) => string;
    formatY?: (value: number) => string;
    collapsible?: boolean;
    summary?: string;
    class?: string;
  }

  let {
    caption = 'Chart data',
    data,
    formatX,
    formatY,
    collapsible = false,
    summary = 'View chart data',
    class: className = ''
  }: Props = $props();
  const ctx = tryGetChartContext();

  const source = $derived(data ?? ctx?.data ?? { x: [], series: [] });
  const fmtX = $derived(formatX ?? ctx?.formatX ?? ((v: XDatum) => (v instanceof Date ? v.toISOString() : String(v))));
  const fmtY = $derived(formatY ?? ctx?.formatY ?? ((v: number) => String(v)));

  function formatCell(val: number | null | undefined): string {
    return val == null || Number.isNaN(val) ? '—' : fmtY(val);
  }
</script>

{#snippet tableMarkup(cls: string)}
  <table class={cls}>
    <caption>
      {caption}
    </caption>
    <thead>
      <tr>
        <th scope="col">X</th>
        {#each source.series as spec (spec.id)}
          <th scope="col">{spec.label ?? spec.id}</th>
        {/each}
      </tr>
    </thead>
    <tbody>
      {#each source.x as xVal, rowIdx (rowIdx)}
        <tr>
          <th scope="row">{fmtX(xVal)}</th>
          {#each source.series as spec (spec.id)}
            <td>{formatCell(spec.y[rowIdx])}</td>
          {/each}
        </tr>
      {/each}
    </tbody>
  </table>
{/snippet}

{#if collapsible}
  <details class={['cs-a11y-details', className]}>
    <summary>{summary}</summary>
    <div class="cs-a11y-scroll">
      {@render tableMarkup('cs-a11y-table')}
    </div>
  </details>
{:else}
  {@render tableMarkup(`cs-sr-only ${className}`)}
{/if}

<style>
  .cs-sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border: 0;
  }

  .cs-a11y-details {
    margin-top: 10px;
    border-top: 1px solid var(--cs-grid);
    padding-top: 8px;
    font-size: 13px;
  }

  .cs-a11y-details summary {
    cursor: pointer;
    color: var(--cs-series-5, #2a6f97);
    font-weight: 500;
    user-select: none;
  }

  .cs-a11y-scroll {
    margin-top: 8px;
    max-height: 220px;
    overflow: auto;
  }

  .cs-a11y-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 12px;
    font-variant-numeric: tabular-nums;
  }

  .cs-a11y-scroll :global(caption) {
    text-align: left;
    color: var(--cs-text-muted);
    padding-bottom: 6px;
  }

  .cs-a11y-scroll :global(th),
  .cs-a11y-scroll :global(td) {
    text-align: left;
    padding: 5px 8px;
    border-bottom: 1px solid var(--cs-grid);
  }
</style>
