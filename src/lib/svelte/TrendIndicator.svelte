<script lang="ts">
  import { formatDelta } from '../core/format.js';

  interface Props {
    value?: number | null;
    decimals?: number;
    invert?: boolean;
    label?: string;
    ariaLabel?: string;
    class?: string;
  }

  let { value = null, decimals = 1, invert = false, label, ariaLabel, class: className = '' }: Props = $props();

  const finite = $derived(value != null && Number.isFinite(value) ? value : null);
  const dir = $derived<'up' | 'down' | 'flat'>(finite === null || finite === 0 ? 'flat' : finite > 0 ? 'up' : 'down');
  const tone = $derived<'good' | 'poor' | 'flat'>(
    dir === 'flat' ? 'flat' : (dir === 'up') !== invert ? 'good' : 'poor'
  );
  const text = $derived(formatDelta(finite, decimals));
  const computedAria = $derived(
    ariaLabel ??
      (dir === 'flat'
        ? 'No change'
        : `${dir === 'up' ? 'Up' : 'Down'} ${Math.abs(finite!).toFixed(decimals)}%${label ? ` ${label}` : ''}`)
  );
</script>

<span
  class="cs-root cs-trend cs-trend-{tone} {className}"
  role="img"
  data-dir={dir}
  data-trend={tone}
  aria-label={computedAria}
>
  <span class="cs-trend-val">{text}</span>
  {#if label}
    <span class="cs-trend-label">{label}</span>
  {/if}
</span>

<style>
  .cs-trend {
    display: inline-flex;
    align-items: baseline;
    gap: 4px;
    font-size: 12px;
    font-weight: 600;
    line-height: 1.2;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .cs-trend-good {
    color: var(--cs-good, #078d4e);
  }
  .cs-trend-poor {
    color: var(--cs-poor, #c93b3b);
  }
  .cs-trend-flat {
    color: var(--cs-text-muted, #64748b);
  }
  .cs-trend-label {
    font-weight: 400;
    color: var(--cs-text-muted, #64748b);
  }
</style>
