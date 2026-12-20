<script module lang="ts">
  export type { BarMode } from '../../core/presets/bar.js';
  export type { BarColorResolver, BarPattern, BarPatternResolver } from '../../core/presets/bar-decor.js';
  export type { XTickContext } from '../primitives/AxisX.svelte';
</script>

<script lang="ts">
  import type { Snippet } from 'svelte';

  import { binValues } from '../../core/bin.js';
  import { safeColor } from '../../core/escape.js';
  import { formatValue } from '../../core/format.js';
  import { SERIES_COLORS } from '../../core/palette.js';
  import { hasNumericBarSeries, isHtmlBarMode } from '../../core/presets/bar.js';
  import type { BarMode } from '../../core/presets/bar.js';
  import type { ColumnarData, HistogramBin } from '../../core/types.js';
  import EmptyState from '../EmptyState.svelte';
  import BarChartHtml from './BarChartHtml.svelte';
  import BarChartSvg, { type BarChartSvgProps } from './BarChartSvg.svelte';

  interface Props extends Omit<
    BarChartSvgProps,
    'data' | 'mode' | 'visibleSeries' | 'resolvedBins' | 'safeBase' | 'fmtY'
  > {
    data?: ColumnarData;
    mode?: BarMode;
    bins?: ReadonlyArray<HistogramBin>;
    values?: ReadonlyArray<number>;
    binCount?: number;
    binMin?: number;
    binMax?: number;
    binThresholds?: ReadonlyArray<number>;
    baseColor?: string;
    showTotals?: boolean;
    deltaDecimals?: number;
    invertDelta?: boolean;
    loading?: boolean;
    emptyText?: string;
    formatY?: (value: number) => string;
    empty?: string | Snippet;
  }

  const EMPTY_DATA: ColumnarData = { x: [], series: [] };

  let {
    data = EMPTY_DATA,
    mode = 'column',
    bins,
    values,
    binCount,
    binMin,
    binMax,
    binThresholds,
    baseColor,
    showTotals,
    deltaDecimals,
    invertDelta,
    loading = false,
    emptyText = 'No data',
    empty,
    formatY,
    height = 240,
    locale = 'en-US',
    class: className = '',
    ...svgProps
  }: Props = $props();

  const safeBase = $derived(safeColor(baseColor, SERIES_COLORS[0]));
  const fmtY = $derived(formatY ?? ((v: number) => formatValue(v, { kind: 'number', locale })));
  const visibleSeries = $derived(data.series.filter((s) => s.visible !== false));

  const resolvedBins = $derived.by<ReadonlyArray<HistogramBin>>(() => {
    if (mode !== 'histogram') return [];
    if (bins) return bins;
    return values ? binValues(values, { count: binCount, min: binMin, max: binMax, thresholds: binThresholds }) : [];
  });

  const isEmpty = $derived(
    mode === 'histogram' ? resolvedBins.length === 0 : data.x.length === 0 || !hasNumericBarSeries(visibleSeries)
  );
</script>

{#if loading}
  <div class="cs-root cs-bar-state cs-bar-loading {className}" style="height: {height}px" aria-busy="true">
    <span class="cs-bar-skel" style="height: 45%"></span>
    <span class="cs-bar-skel" style="height: 75%"></span>
    <span class="cs-bar-skel" style="height: 55%"></span>
  </div>
{:else if isEmpty}
  <div class="cs-root cs-bar-state cs-bar-empty {className}" style="height: {height}px" role="status">
    <EmptyState {empty} fallback={emptyText} />
  </div>
{:else if isHtmlBarMode(mode)}
  <BarChartHtml
    {...svgProps}
    {data}
    {mode}
    {visibleSeries}
    {safeBase}
    {fmtY}
    {showTotals}
    {deltaDecimals}
    {invertDelta}
    {height}
    class={className}
  />
{:else}
  <BarChartSvg
    {...svgProps}
    {data}
    {mode}
    {visibleSeries}
    {resolvedBins}
    {safeBase}
    {fmtY}
    {showTotals}
    {height}
    {locale}
    class={className}
  />
{/if}

<style>
  .cs-bar-state {
    display: flex;
    align-items: flex-end;
    justify-content: center;
    gap: 10px;
    padding: 16px;
    color: var(--cs-text-muted, #64748b);
    font-size: 13px;
  }
  .cs-bar-empty {
    align-items: center;
  }
  .cs-bar-skel {
    width: 24px;
    border-radius: 3px 3px 0 0;
    background: var(--cs-grid, #e2e8f0);
  }
</style>
