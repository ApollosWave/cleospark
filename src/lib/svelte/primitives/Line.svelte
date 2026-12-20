<script lang="ts">
  import { safeColor } from '../../core/escape.js';
  import { buildLinePath } from '../../core/path.js';
  import { toEpochMs } from '../../core/scales.js';
  import type { CurveType, SeriesSpec, XDatum } from '../../core/types.js';
  import { getChartContext, resolveSeriesIndex, seriesColor } from '../context.svelte.js';

  interface Props {
    series: SeriesSpec;
    seriesIndex?: number;
    x?: ReadonlyArray<XDatum>;
    curve?: CurveType;
    connectNulls?: boolean;
    dashed?: boolean;
    strokeWidth?: number;
    strokeOpacity?: number;
    color?: string;
    gradientId?: string;
    yAxisId?: string;
    useComparison?: boolean;
    class?: string;
  }

  const GRAD_ID_RE = /^[a-zA-Z_][\w-]*$/;

  let {
    series,
    seriesIndex,
    x,
    curve,
    connectNulls,
    dashed,
    strokeWidth,
    strokeOpacity,
    color,
    gradientId,
    yAxisId,
    useComparison = false,
    class: className = ''
  }: Props = $props();

  const ctx = getChartContext();
  const visible = $derived(ctx.isSeriesVisible(series.id));
  const yScale = $derived(ctx.getYScale(yAxisId ?? series.yAxisId));
  const ySource = $derived(useComparison ? (series.comparison ?? []) : series.y);
  const fallbackStroke = $derived(seriesColor(series, seriesIndex ?? resolveSeriesIndex(ctx, series)));
  const stroke = $derived(
    gradientId && GRAD_ID_RE.test(gradientId) ? `url(#${gradientId})` : safeColor(color, fallbackStroke)
  );
  const isDashed = $derived(dashed ?? (useComparison ? true : undefined) ?? series.dashed ?? false);
  const d = $derived.by(() => {
    if (!visible) return '';
    const xRaw = x ? x.map(toEpochMs) : ctx.xNums;
    const xs = xRaw.map((v) => ctx.xScale(v));
    const ys = ySource.map((v) => (v == null ? null : yScale(v)));
    return buildLinePath(xs, ys, {
      curve: curve ?? series.curve,
      connectNulls: connectNulls ?? series.connectNulls
    });
  });
</script>

{#if d}
  <path
    class="cs-line {className}"
    {d}
    fill="none"
    {stroke}
    stroke-width={strokeWidth ?? series.strokeWidth ?? 2}
    stroke-opacity={strokeOpacity}
    stroke-dasharray={isDashed ? '4 4' : undefined}
    stroke-linejoin="round"
    stroke-linecap="round"
  />
{/if}
