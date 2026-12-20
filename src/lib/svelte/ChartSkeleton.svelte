<script lang="ts">
  export type SkeletonKind = 'line' | 'bar' | 'donut' | 'funnel' | 'spark' | 'normalized';

  interface Props {
    kind?: SkeletonKind;
    height?: number;
    ariaLabel?: string;
    class?: string;
  }

  const BARS: Readonly<Record<'bar' | 'funnel' | 'spark', readonly number[]>> = {
    bar: [42, 74, 56, 86, 62, 48],
    funnel: [94, 68, 46, 26],
    spark: [36, 68, 48, 84, 58, 74]
  };

  let { kind = 'line', height, ariaLabel = 'Loading chart', class: className = '' }: Props = $props();
  const resolvedH = $derived(height ?? (kind === 'spark' ? 28 : kind === 'normalized' ? 32 : 220));
  const ringSize = $derived(Math.max(48, Math.min(resolvedH - 16, 180)));
</script>

<div
  class="cs-root cs-skel cs-skel-{kind} {className}"
  style="height: {resolvedH}px"
  role="status"
  aria-busy="true"
  aria-label={ariaLabel}
  data-skeleton={kind}
>
  {#if kind === 'donut'}
    <span class="cs-skel-ring cs-shimmer" style="width: {ringSize}px; height: {ringSize}px" aria-hidden="true"></span>
  {:else if kind === 'normalized'}
    <div class="cs-skel-norm" aria-hidden="true">
      <span class="cs-shimmer" style="width: 46%;"></span>
      <span class="cs-shimmer" style="width: 32%;"></span>
      <span class="cs-shimmer" style="width: 22%;"></span>
    </div>
  {:else if kind === 'bar' || kind === 'funnel' || kind === 'spark'}
    <div class="cs-skel-bars" aria-hidden="true">
      {#each BARS[kind] as h, i (i)}
        <span class="cs-skel-bar cs-shimmer" style="height: {h}%"></span>
      {/each}
    </div>
  {:else}
    <div class="cs-skel-lines" aria-hidden="true">
      <span class="cs-skel-rule"></span>
      <span class="cs-skel-rule"></span>
      <span class="cs-skel-rule"></span>
      <span class="cs-skel-wave cs-shimmer"></span>
    </div>
  {/if}
</div>

<style>
  .cs-skel {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 100%;
    box-sizing: border-box;
    padding: 12px;
    overflow: hidden;
  }
  .cs-skel-spark {
    padding: 2px;
  }
  .cs-skel-bars {
    display: flex;
    align-items: flex-end;
    gap: 8px;
    width: 100%;
    height: 100%;
    border-bottom: 1px solid var(--cs-grid, #e2e8f0);
  }
  .cs-skel-spark .cs-skel-bars {
    gap: 3px;
    border-bottom: 0;
  }
  .cs-skel-bar {
    flex: 1 1 0;
    border-radius: 3px 3px 0 0;
    background: var(--cs-surface-2, #e5e9ee);
  }
  .cs-skel-ring {
    display: block;
    box-sizing: border-box;
    border-radius: 50%;
    border: 18px solid var(--cs-surface-2, #e5e9ee);
  }
  .cs-skel-norm {
    display: flex;
    gap: 3px;
    width: 100%;
    height: 14px;
    border-radius: 4px;
    overflow: hidden;
  }
  .cs-skel-norm span {
    height: 100%;
    background: var(--cs-surface-2, #e5e9ee);
  }
  .cs-skel-lines {
    position: relative;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    width: 100%;
    height: 100%;
    padding: 8px 0;
    box-sizing: border-box;
  }
  .cs-skel-rule {
    display: block;
    height: 1px;
    background: var(--cs-grid, #e2e8f0);
  }
  .cs-skel-wave {
    position: absolute;
    inset: 34% 0 18% 0;
    border-radius: 6px;
    background: var(--cs-surface-2, #e5e9ee);
    opacity: 0.55;
  }
  .cs-shimmer {
    animation: cs-skel-pulse 1.5s ease-in-out infinite;
  }
  @keyframes cs-skel-pulse {
    0%,
    100% {
      opacity: 0.45;
    }
    50% {
      opacity: 0.9;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .cs-shimmer {
      animation: none;
      opacity: 0.65;
    }
  }
</style>
