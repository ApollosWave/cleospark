<script lang="ts">
  import type { Snippet } from 'svelte';

  import { safeColor } from '../../core/escape.js';
  import { deltaPct, formatDelta, formatValue as fmtPreset } from '../../core/format.js';
  import { SERIES_COLORS } from '../../core/palette.js';
  import { computeSparkBars, computeSparkline, snapX, type SparkBarThreshold } from '../../core/presets/sparkline.js';
  import type { FormatPreset, XDatum } from '../../core/types.js';
  import EmptyState from '../EmptyState.svelte';
  import { placeTooltip, portalTooltip, type PointerPos } from '../tooltip-portal.js';

  export interface SparklineHoverInfo {
    index: number;
    x: XDatum;
    value: number | null;
    comparison: number | null;
    deltaPct: number | null;
  }

  let {
    values,
    x,
    comparison,
    splitIndex,
    kind = 'line',
    targetLine = null,
    barGap = 0.22,
    showTracks = false,
    thresholds,
    compact = false,
    width,
    height,
    stroke = SERIES_COLORS[1],
    comparisonStroke,
    strokeWidth = 1.5,
    baseline,
    min,
    max,
    value,
    previous,
    formatValue,
    deltaDecimals = 0,
    invertDelta = false,
    showDelta,
    loading = false,
    label,
    ariaLabel = 'Sparkline',
    empty,
    portalTarget,
    class: className = '',
    style: styleAttr,
    onHover,
    tooltip
  }: {
    values: ReadonlyArray<number | null | undefined>;
    x?: ReadonlyArray<XDatum>;
    comparison?: ReadonlyArray<number | null | undefined>;
    splitIndex?: number;
    kind?: 'line' | 'bar';
    targetLine?: number | null;
    barGap?: number;
    showTracks?: boolean;
    thresholds?: ReadonlyArray<SparkBarThreshold>;
    compact?: boolean;
    width?: number;
    height?: number;
    stroke?: string;
    comparisonStroke?: string;
    strokeWidth?: number;
    baseline?: number | null;
    min?: number;
    max?: number;
    value?: number | null;
    previous?: number | null;
    formatValue?: FormatPreset | ((value: number) => string);
    deltaDecimals?: number;
    invertDelta?: boolean;
    showDelta?: boolean;
    loading?: boolean;
    label?: string;
    ariaLabel?: string;
    empty?: string | Snippet;
    portalTarget?: HTMLElement;
    class?: string;
    style?: string;
    onHover?: (info: SparklineHoverInfo | null) => void;
    tooltip?: Snippet<[SparklineHoverInfo]>;
  } = $props();

  let rootEl = $state<HTMLDivElement>();
  let wrapEl = $state<HTMLElement | null>(null);
  let measuredWidth = $state(0);
  let hoverIdx = $state<number | null>(null);
  let hoverPointer = $state<PointerPos | null>(null);
  const fin = (v: number | null | undefined): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const resolvedWidth = $derived(width ?? (compact ? 64 : measuredWidth > 0 ? measuredWidth : 240));
  const resolvedHeight = $derived(height ?? (compact ? 20 : 32));
  const displayDelta = $derived(showDelta ?? compact);
  const safeStroke = $derived(safeColor(stroke, SERIES_COLORS[1]));
  const resolvedCompStroke = $derived(comparisonStroke ? safeColor(comparisonStroke, safeStroke) : safeStroke);
  const compOpacity = $derived(comparisonStroke ? 0.5 : 0.34);
  const geo = $derived(
    computeSparkline({
      values,
      x,
      comparison,
      splitIndex,
      width: resolvedWidth,
      height: resolvedHeight,
      stroke: safeStroke,
      comparisonStroke: resolvedCompStroke,
      strokeWidth,
      baseline,
      min,
      max,
      compact
    })
  );
  const barGeo = $derived(
    kind === 'bar'
      ? computeSparkBars({
          values,
          width: resolvedWidth,
          height: resolvedHeight,
          min,
          max,
          targetLine,
          gap: barGap,
          thresholds
        })
      : null
  );
  const lastFiniteIdx = $derived.by(() => {
    const end = splitIndex !== undefined ? Math.min(values.length - 1, Math.floor(splitIndex)) : values.length - 1;
    for (let i = end; i >= 0; i--) if (fin(values[i]) !== null) return i;
    return -1;
  });
  const kpiValue = $derived(value !== undefined ? value : lastFiniteIdx >= 0 ? (values[lastFiniteIdx] ?? null) : null);
  const kpiPrev = $derived(
    previous !== undefined ? previous : lastFiniteIdx >= 0 ? (comparison?.[lastFiniteIdx] ?? null) : null
  );
  const kpiDelta = $derived(deltaPct(kpiValue, kpiPrev));
  const fmtPoint = (v: number | null): string => {
    const n = fin(v);
    return n === null
      ? '—'
      : typeof formatValue === 'function'
        ? formatValue(n)
        : fmtPreset(n, formatValue ?? { kind: 'number' });
  };
  const formattedValue = $derived(fmtPoint(kpiValue));
  const formattedDelta = $derived(formatDelta(kpiDelta, deltaDecimals));
  const deltaClass = $derived(
    kpiDelta == null || kpiDelta === 0 ? 'cs-delta-flat' : kpiDelta > 0 ? 'cs-delta-up' : 'cs-delta-down'
  );
  const toHoverInfo = (idx: number): SparklineHoverInfo => {
    const v = fin(values[idx]);
    const c = fin(comparison?.[idx]);
    return { index: idx, x: x && idx < x.length ? x[idx] : idx, value: v, comparison: c, deltaPct: deltaPct(v, c) };
  };
  const activeHoverIdx = $derived(hoverIdx !== null && hoverIdx >= 0 && hoverIdx < values.length ? hoverIdx : null);
  const hoverInfo = $derived(activeHoverIdx !== null ? toHoverInfo(activeHoverIdx) : null);
  const hoverLeftPct = $derived(
    activeHoverIdx !== null && activeHoverIdx < geo.xPx.length && geo.w > 0
      ? (geo.xPx[activeHoverIdx] / geo.w) * 100
      : null
  );
  const hoverTopPct = $derived(
    activeHoverIdx !== null && activeHoverIdx < geo.yPx.length && geo.h > 0 && geo.yPx[activeHoverIdx] !== null
      ? (geo.yPx[activeHoverIdx]! / geo.h) * 100
      : null
  );
  const dashedPaths = $derived(
    (
      [
        ['comparison', geo.c],
        ['remaining', geo.r]
      ] as const
    ).filter(([, d]) => d)
  );

  function handlePointerMove(event: PointerEvent): void {
    const n = values.length;
    if (!wrapEl || n === 0 || (kind !== 'bar' && geo.xPx.length === 0)) return;
    const rect = wrapEl.getBoundingClientRect();
    const w = rect.width || resolvedWidth || geo.w;
    const h = rect.height || resolvedHeight || geo.h;
    const t = Math.max(0, Math.min(1, (event.clientX - rect.left) / w));
    const idx =
      kind === 'bar'
        ? Math.min(n - 1, Math.floor(t * n))
        : snapX(geo.xs, geo.xs[0] + t * (geo.xs[geo.xs.length - 1] - geo.xs[0]));
    if (idx < 0) return;
    hoverIdx = idx;
    hoverPointer =
      kind === 'bar'
        ? { x: rect.left + ((idx + 0.5) / n) * w, y: rect.top }
        : { x: rect.left + (geo.xPx[idx] / geo.w) * w, y: rect.top + ((geo.yPx[idx] ?? geo.h / 2) / geo.h) * h };
    onHover?.(toHoverInfo(idx));
  }

  function handlePointerLeave(): void {
    hoverIdx = null;
    hoverPointer = null;
    onHover?.(null);
  }

  $effect(() => {
    if (compact || !wrapEl || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([e]) => {
      if (e?.contentRect.width > 0) measuredWidth = e.contentRect.width;
    });
    ro.observe(wrapEl);
    return () => ro.disconnect();
  });
</script>

{#snippet sparkSvg()}
  <div
    bind:this={wrapEl}
    class="cs-spark-stage"
    style={compact ? `width: ${resolvedWidth}px; height: ${resolvedHeight}px` : `height: ${resolvedHeight}px`}
    role="img"
    aria-label={ariaLabel}
    onpointermove={handlePointerMove}
    onpointerleave={handlePointerLeave}
  >
    <svg
      class="cs-spark"
      width={compact ? resolvedWidth : undefined}
      height={compact ? resolvedHeight : undefined}
      viewBox="0 0 {geo.w} {geo.h}"
      preserveAspectRatio={compact ? undefined : 'none'}
      aria-hidden="true"
    >
      {#if kind === 'bar' && barGeo}
        {#if showTracks}
          {#each barGeo.tracks as tr (tr.i)}
            <rect
              class="cs-spark-track"
              x={tr.x}
              y="0"
              width={tr.w}
              height={barGeo.h}
              rx="1"
              fill="var(--cs-surface-2, #e5e9ee)"
              fill-opacity="0.55"
            />
          {/each}
        {/if}
        {#each barGeo.bars as b (b.i)}
          <rect
            class={['cs-spark-bar', hoverIdx === b.i && 'is-active']}
            x={b.x}
            y={b.y}
            width={b.w}
            height={b.h}
            rx="1"
            fill={b.color ?? safeStroke}
            fill-opacity={hoverIdx === null ? 0.78 : hoverIdx === b.i ? 1 : 0.42}
          />
        {/each}
        {#if barGeo.targetY !== null}
          <line
            class="cs-spark-target"
            x1="0"
            y1={barGeo.targetY}
            x2={barGeo.w}
            y2={barGeo.targetY}
            stroke="var(--cs-axis, #64748b)"
            stroke-width="1"
            stroke-dasharray="3 2"
          />
        {/if}
      {:else}
        {#if geo.b !== null}
          <line
            class="cs-spark-baseline"
            x1="0"
            y1={geo.b}
            x2={geo.w}
            y2={geo.b}
            stroke={resolvedCompStroke}
            stroke-width="1"
            opacity={compact ? 0.25 : 0.3}
          />
        {/if}
        {#each dashedPaths as [role, d] (role)}
          <path
            class="cs-spark-comparison"
            data-role={role}
            {d}
            fill="none"
            stroke={resolvedCompStroke}
            stroke-width={Math.max(1, strokeWidth - 0.25)}
            stroke-dasharray="2 3"
            opacity={compOpacity}
            stroke-linejoin="round"
            stroke-linecap="round"
          />
        {/each}
        {#if geo.e}
          <path
            class="cs-spark-elapsed"
            d={geo.e}
            fill="none"
            stroke={safeStroke}
            stroke-width={strokeWidth}
            stroke-linejoin="round"
            stroke-linecap="round"
          />
        {/if}
        {#if geo.dot}
          <circle class="cs-spark-dot" cx={geo.dot[0]} cy={geo.dot[1]} r={strokeWidth} fill={safeStroke} />
        {/if}
      {/if}
    </svg>
    {#if kind !== 'bar' && hoverLeftPct !== null}
      <span
        class="cs-spark-crosshair"
        style="left: {hoverLeftPct}%; border-left-color: {resolvedCompStroke}"
        aria-hidden="true"
      ></span>
    {/if}
    {#if kind !== 'bar' && hoverLeftPct !== null && hoverTopPct !== null}
      <span
        class="cs-spark-hover-dot"
        style="left: {hoverLeftPct}%; top: {hoverTopPct}%; background: {safeStroke}"
        aria-hidden="true"
      ></span>
    {/if}
  </div>
{/snippet}

<div
  class="cs-root cs-sparkline {compact ? 'cs-sparkline-compact' : 'cs-sparkline-row'} {className}"
  style={styleAttr}
  bind:this={rootEl}
>
  {#if loading}
    <div class="cs-spark-skel" style="height: {resolvedHeight}px" role="status" aria-busy="true"></div>
  {:else if empty !== undefined && lastFiniteIdx < 0 && !geo.c}
    <EmptyState {empty} class="cs-spark-empty" />
  {:else}
    {#if label}
      <span class="cs-spark-label">{label}</span>
    {/if}
    {#if compact}
      <div class="cs-spark-kpi-row">
        <span class="cs-spark-metrics">
          <span class="cs-spark-value">{formattedValue}</span>
          {#if displayDelta}
            <span class={['cs-spark-delta', deltaClass, invertDelta && 'is-inverted']}>{formattedDelta}</span>
          {/if}
        </span>
        {@render sparkSvg()}
      </div>
    {:else}
      {@render sparkSvg()}
      {#if value !== undefined}
        <span class="cs-spark-value">{formattedValue}</span>
      {/if}
      {#if displayDelta}
        <span class={['cs-spark-delta', deltaClass, invertDelta && 'is-inverted']}>{formattedDelta}</span>
      {/if}
    {/if}
  {/if}

  {#if hoverInfo !== null && (compact || tooltip)}
    <div
      class="cs-tip cs-spark-tooltip"
      role="tooltip"
      {@attach portalTooltip(rootEl, portalTarget)}
      {@attach placeTooltip(hoverPointer, wrapEl, rootEl)}
    >
      {#if tooltip}
        {@render tooltip(hoverInfo)}
      {:else}
        <div class="cs-spark-tip">
          <span class="cs-spark-tip-val">{fmtPoint(hoverInfo.value)}</span>
          {#if hoverInfo.comparison !== null}
            <span class="cs-spark-tip-comp">Prior {fmtPoint(hoverInfo.comparison)}</span>
          {/if}
        </div>
      {/if}
    </div>
  {/if}
</div>

<style>
  .cs-sparkline {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-variant-numeric: tabular-nums;
  }
  .cs-sparkline-row {
    display: flex;
    width: 100%;
  }
  .cs-spark-stage {
    position: relative;
    flex: 1 1 auto;
    min-width: 0;
  }
  .cs-sparkline-compact {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 6px;
    width: 100%;
  }
  .cs-spark-kpi-row {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 10px;
  }
  .cs-spark-metrics {
    display: inline-flex;
    align-items: baseline;
    gap: 6px;
    min-width: 0;
  }
  .cs-sparkline-compact .cs-spark-stage {
    flex: 0 0 auto;
  }
  .cs-spark {
    display: block;
    width: 100%;
    height: 100%;
    transition: opacity var(--cs-motion-duration, 300ms) ease-out;
  }
  .cs-spark-crosshair,
  .cs-spark-hover-dot {
    position: absolute;
    pointer-events: none;
  }
  .cs-spark-crosshair {
    inset-block: 0;
    border-left: 1px dashed var(--cs-crosshair, #64748b);
    transition: left 55ms ease-out;
  }
  .cs-spark-hover-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    transform: translate(-50%, -50%);
    transition:
      left 55ms ease-out,
      top 55ms ease-out;
  }
  @media (prefers-reduced-motion: reduce) {
    .cs-spark,
    .cs-spark-crosshair,
    .cs-spark-hover-dot {
      transition: none;
    }
  }
  .cs-spark-label,
  .cs-spark-value,
  .cs-spark-delta,
  .cs-spark-tip {
    white-space: nowrap;
  }
  .cs-spark-label {
    font-size: 12px;
    color: var(--cs-text-muted, #64748b);
  }
  .cs-spark-value {
    font-size: 13px;
    font-weight: 600;
    color: var(--cs-text, #0f172a);
  }
  .cs-spark-delta {
    font-size: 11px;
  }
  .cs-delta-up,
  .cs-delta-down.is-inverted {
    color: var(--cs-good, #1e8e5a);
  }
  .cs-delta-down,
  .cs-delta-up.is-inverted {
    color: var(--cs-poor, #c93b3b);
  }
  .cs-delta-flat,
  .cs-sparkline :global(.cs-spark-empty) {
    color: var(--cs-text-muted, #64748b);
  }
  .cs-spark-tip {
    display: flex;
    align-items: baseline;
    gap: 8px;
  }
  .cs-spark-tip-val {
    font-weight: 600;
  }
  .cs-spark-tip-comp {
    opacity: 0.78;
    font-size: 11px;
  }
</style>
