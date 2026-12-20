<script lang="ts">
  import { computeRingGauge, gaugeColor, type GaugeThresholds } from '../../core/presets/gauge.js';
  import { createSpringValue } from '../motion.svelte.js';

  interface Props {
    value: number;
    max?: number;
    size?: number;
    strokeWidth?: number;
    label?: string;
    formatValue?: (value: number, ratio: number) => string;
    thresholds?: GaugeThresholds;
    color?: string;
    ariaLabel?: string;
    class?: string;
  }

  let {
    value,
    max = 100,
    size = 88,
    strokeWidth = 8,
    label,
    formatValue = (_v: number, ratio: number) => `${Math.round(ratio * 100)}%`,
    thresholds,
    color,
    ariaLabel,
    class: className = ''
  }: Props = $props();

  let hasAnimated = $state(false);
  let initialized = false;
  const springVal = createSpringValue(0);

  const isFiniteVal = $derived(Number.isFinite(value));
  const safeVal = $derived(isFiniteVal ? value : 0);

  $effect(() => {
    const next = safeVal;
    const instant = !initialized;
    initialized = true;
    springVal.set(next, instant);
    hasAnimated = true;
  });

  $effect(() => () => springVal.set(0, true));

  const renderVal = $derived(isFiniteVal ? (hasAnimated ? springVal.current : safeVal) : Number.NaN);
  const geo = $derived(computeRingGauge(renderVal, { max, size, strokeWidth }));
  const stroke = $derived(gaugeColor(value, thresholds, color));
</script>

<div
  class="cs-root cs-ring {className}"
  role="meter"
  aria-valuemin={0}
  aria-valuemax={max}
  aria-valuenow={safeVal}
  aria-label={ariaLabel ?? label}
  style="width: {geo.width}px; height: {geo.height}px"
>
  <svg viewBox="0 0 {geo.width} {geo.height}" width={geo.width} height={geo.height} aria-hidden="true">
    <path class="cs-ring-track" d={geo.track} fill="none" stroke="var(--cs-grid, #e2e8f0)" stroke-width={strokeWidth} />
    {#if geo.fill}
      <path
        class="cs-ring-fill"
        d={geo.fill}
        fill="none"
        {stroke}
        stroke-width={strokeWidth}
        stroke-linecap={geo.ratio >= 1 ? 'butt' : 'round'}
      />
    {/if}
  </svg>
  <div class="cs-ring-center">
    <span class="cs-ring-value">{formatValue(value, geo.ratio)}</span>
    {#if label}
      <span class="cs-ring-label">{label}</span>
    {/if}
  </div>
</div>

<style>
  .cs-ring {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-variant-numeric: tabular-nums;
  }
  .cs-ring-fill {
    transform-box: fill-box;
    transform-origin: center;
    opacity: 1;
    transform: scale(1);
    transition:
      stroke var(--cs-motion-duration, 320ms) var(--cs-motion-ease, cubic-bezier(0.22, 1, 0.36, 1)),
      opacity var(--cs-motion-duration, 320ms) var(--cs-motion-ease, cubic-bezier(0.22, 1, 0.36, 1)),
      transform var(--cs-motion-duration, 320ms) var(--cs-motion-ease, cubic-bezier(0.22, 1, 0.36, 1));
  }
  @starting-style {
    .cs-ring-fill {
      opacity: 0;
      transform: scale(0.96);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .cs-ring-fill {
      transition: none;
    }
  }
  .cs-ring-center {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 1px;
    line-height: 1.1;
  }
  .cs-ring-value {
    font-size: 16px;
    font-weight: 700;
    color: var(--cs-text, #0f172a);
  }
  .cs-ring-label {
    font-size: 10px;
    color: var(--cs-text-muted, #64748b);
  }
</style>
