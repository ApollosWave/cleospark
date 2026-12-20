<script lang="ts">
  import type { Snippet } from 'svelte';

  import type { DistributionStatsItem, NormalizedSegment } from '../../core/presets/distribution.js';
  import { computeSemiGauge, gaugeColor, type GaugeThresholds } from '../../core/presets/gauge.js';
  import type { DistributionSegment } from '../../core/types.js';
  import { createSpringValue } from '../motion.svelte.js';
  import DistributionBar from './DistributionBar.svelte';

  interface Props {
    value: number;
    min?: number;
    max?: number;
    size?: number;
    strokeWidth?: number;
    label?: string;
    unit?: string;
    formatValue?: (value: number) => string;
    thresholds?: GaugeThresholds;
    color?: string;
    segments?: ReadonlyArray<DistributionSegment>;
    marker?: number;
    markerPct?: number;
    markerLabel?: string;
    stats?: ReadonlyArray<DistributionStatsItem>;
    showCounts?: boolean;
    tooltip?: Snippet<[NormalizedSegment]>;
    ariaLabel?: string;
    class?: string;
  }

  let {
    value,
    min = 0,
    max = 100,
    size = 160,
    strokeWidth = 14,
    label,
    unit = '',
    formatValue = (v: number) => String(v),
    thresholds,
    color,
    segments,
    marker,
    markerPct,
    markerLabel,
    stats,
    showCounts = false,
    tooltip,
    ariaLabel,
    class: className = ''
  }: Props = $props();

  let hasAnimated = $state(false);
  let initialized = false;
  const springVal = createSpringValue(0);

  const isFiniteVal = $derived(Number.isFinite(value));
  const safeVal = $derived(isFiniteVal ? value : min);

  $effect(() => {
    const next = safeVal;
    const instant = !initialized;
    initialized = true;
    springVal.set(next, instant);
    hasAnimated = true;
  });

  $effect(() => () => springVal.set(0, true));

  const renderVal = $derived(isFiniteVal ? (hasAnimated ? springVal.current : safeVal) : Number.NaN);
  const geo = $derived(computeSemiGauge(renderVal, { min, max, size, strokeWidth }));
  const stroke = $derived(gaugeColor(value, thresholds, color));
  const displayValue = $derived(isFiniteVal ? `${formatValue(value)}${unit}` : '—');
</script>

<div class="cs-root cs-gauge {className}">
  <div
    class="cs-gauge-meter"
    style="width: {geo.width}px; max-width: 100%"
    role="meter"
    aria-valuemin={min}
    aria-valuemax={max}
    aria-valuenow={safeVal}
    aria-label={ariaLabel ?? label}
  >
    <svg viewBox="0 0 {geo.width} {geo.height}" width={geo.width} height={geo.height} aria-hidden="true">
      <path
        class="cs-gauge-track"
        d={geo.track}
        fill="none"
        stroke="var(--cs-grid, #e2e8f0)"
        stroke-width={strokeWidth}
        stroke-linecap="round"
      />
      {#if geo.fill}
        <path
          class="cs-gauge-fill"
          d={geo.fill}
          fill="none"
          {stroke}
          stroke-width={strokeWidth}
          stroke-linecap="round"
        />
      {/if}
    </svg>
    <div class="cs-gauge-center">
      <span class="cs-gauge-value">{displayValue}</span>
      {#if label}
        <span class="cs-gauge-label">{label}</span>
      {/if}
    </div>
  </div>
  {#if segments && segments.length > 0}
    {#if markerPct !== undefined}
      <DistributionBar {segments} marker={markerPct} {markerLabel} {stats} {showCounts} {tooltip} />
    {:else}
      <DistributionBar {segments} {marker} {markerLabel} {min} {max} {stats} {showCounts} {tooltip} />
    {/if}
  {/if}
</div>

<style>
  .cs-gauge {
    display: flex;
    flex-direction: column;
    width: 100%;
    gap: 10px;
    font-variant-numeric: tabular-nums;
  }
  .cs-gauge-meter {
    position: relative;
    display: block;
    margin-inline: auto;
    line-height: 0;
  }
  .cs-gauge-fill {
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
    .cs-gauge-fill {
      opacity: 0;
      transform: scale(0.96);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .cs-gauge-fill {
      transition: none;
    }
  }
  .cs-gauge-center {
    position: absolute;
    inset-inline: 0;
    bottom: 8px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    line-height: 1.1;
  }
  .cs-gauge-value {
    font-size: 20px;
    font-weight: 700;
    color: var(--cs-text, #0f172a);
  }
  .cs-gauge-label {
    font-size: 11px;
    color: var(--cs-text-muted, #64748b);
  }
</style>
