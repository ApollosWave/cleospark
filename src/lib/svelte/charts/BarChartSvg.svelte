<script module lang="ts">
  import type { Snippet } from 'svelte';

  import type { BarSvgMode } from '../../core/presets/bar.js';
  import type { BarColorResolver, BarPattern, BarPatternResolver } from '../../core/presets/bar-decor.js';
  import type {
    AnnotationSpec,
    AxisConfig,
    ChartPadding,
    ColorMode,
    ColumnarData,
    HistogramBin,
    HoverMode,
    SeriesSpec,
    ThresholdSpec,
    TooltipContext,
    XDatum,
    ZoneSpec,
    ZoomRange
  } from '../../core/types.js';
  import type { BarGapValue } from '../bar-gap.js';
  import type { ChartContext } from '../context.svelte.js';
  import type { GridProp } from '../grid.js';
  import type { XTickContext } from '../primitives/AxisX.svelte';

  export interface BarChartSvgProps {
    data: ColumnarData;
    mode: BarSvgMode;
    visibleSeries: ReadonlyArray<SeriesSpec>;
    resolvedBins: ReadonlyArray<HistogramBin>;
    safeBase: string;
    fmtY: (value: number) => string;
    stackMode?: 'normal' | 'percent';
    thresholds?: ReadonlyArray<ThresholdSpec>;
    zones?: ReadonlyArray<ZoneSpec>;
    annotations?: ReadonlyArray<AnnotationSpec>;
    zoomRange?: ZoomRange | null;
    colorMode?: ColorMode;
    waterfallTotals?: ReadonlyArray<number>;
    showLegend?: boolean;
    showTooltip?: boolean;
    grid?: GridProp;
    showGrid?: boolean;
    width?: number;
    height?: number;
    padding?: Partial<ChartPadding>;
    xAxis?: AxisConfig;
    yAxis?: AxisConfig;
    hoverMode?: HoverMode;
    sync?: ChartContext['sync'];
    timeZone?: string;
    locale?: string;
    formatX?: (value: XDatum) => string;
    formatTooltipValue?: (value: number, series: SeriesSpec) => string;
    ariaLabel?: string;
    class?: string;
    style?: string;
    gap?: BarGapValue;
    barRadius?: number;
    opacity?: number;
    barColor?: BarColorResolver;
    barPattern?: BarPatternResolver;
    stackShade?: boolean | ReadonlyArray<number>;
    showValues?: boolean;
    showTotals?: boolean;
    showTracks?: boolean;
    formatBarValue?: (value: number, index: number) => string;
    tickAngle?: number;
    showAllTicks?: boolean;
    xTick?: Snippet<[XTickContext]>;
    onHover?: (ctx: TooltipContext | null) => void;
    onZoomChange?: (range: ZoomRange | null) => void;
    children?: Snippet<[ChartContext]>;
    tooltip?: Snippet<[TooltipContext | null]>;
    legend?: Snippet;
  }
  export type { BarColorResolver, BarPattern, BarPatternResolver, XTickContext };
</script>

<script lang="ts">
  import { computeWaterfallBars } from '../../core/presets/bar.js';
  import Legend from '../Legend.svelte';
  import Tooltip from '../Tooltip.svelte';
  import { resolveGrid } from '../grid.js';
  import Chart from '../primitives/Chart.svelte';
  import {
    barRowLabel,
    barTipHeader,
    buildBarChartConfig,
    buildBarSvgView,
    buildBarTipRows,
    type BarSvgViewInput
  } from './bar-svg-view.js';
  import type { OverlayDiv } from './cartesian-frame.js';

  let p: BarChartSvgProps = $props();

  const stackMode = $derived(p.stackMode ?? 'normal');
  const opacity = $derived(p.opacity ?? 0.9);
  const resolvedGrid = $derived(resolveGrid(p.grid, p.xAxis?.grid, p.yAxis?.grid, p.showGrid));
  const waterfallBars = $derived(computeWaterfallBars(p.mode, p.data.x.length, p.visibleSeries[0], p.waterfallTotals));
  const cfg = $derived(
    buildBarChartConfig(p.mode, p.data, p.visibleSeries, p.resolvedBins, waterfallBars, p.safeBase, p.xAxis, p.yAxis)
  );
  const showAllCatTicks = $derived(
    p.mode !== 'histogram' &&
      (cfg.isCat || p.mode === 'waterfall') &&
      p.data.x.length > 0 &&
      (p.showAllTicks || p.xAxis?.showAllTicks || Boolean(p.xTick) || Boolean(p.tickAngle) || p.data.x.length <= 12) &&
      p.xAxis?.tickCount === undefined &&
      !p.xAxis?.ticks?.length
  );
  const angle = $derived(p.tickAngle ?? p.xAxis?.tickAngle ?? 0);
  const viewInput = $derived<BarSvgViewInput>({
    ...p,
    waterfallBars,
    xAxis: cfg.resolvedXAxis,
    userXAxis: p.xAxis,
    yAxis: cfg.resolvedYAxis,
    zones: p.zones ?? [],
    thresholds: p.thresholds ?? [],
    annotations: p.annotations ?? [],
    grid: resolvedGrid,
    stackMode,
    colorMode: p.colorMode ?? 'series',
    opacity,
    showAllCatTicks
  });

  const fmtXOut = (v: XDatum): string =>
    p.formatX
      ? p.formatX(v)
      : p.mode === 'waterfall' || cfg.isCat
        ? String(p.data.x[Math.round(Number(v))] ?? '')
        : String(v);
  const tipVal = (val: number, s: SeriesSpec): string =>
    p.formatTooltipValue ? p.formatTooltipValue(val, s) : p.fmtY(val);
  const tipHead = (a: TooltipContext): string =>
    barTipHeader(a, p.mode, cfg.isCat, p.data, p.resolvedBins, fmtXOut, (i) =>
      barRowLabel(p.data, i, p.formatX, p.xAxis)
    );
</script>

{#snippet divList(list: OverlayDiv[])}
  {#each list as el, i (i)}
    <div class={el.c} style={el.s} aria-hidden="true">
      {#if el.bg}
        <span class="cs-zone-bg cs-p cs-f" style={el.bg}></span>
      {/if}
      {#if el.t}
        <span class={el.tc} style={el.ts}>{el.t}</span>
      {/if}
    </div>
  {/each}
{/snippet}

<Chart
  {...p}
  data={cfg.chartData}
  xAxis={cfg.resolvedXAxis}
  yAxis={cfg.resolvedYAxis}
  stacked={p.mode === 'stacked'}
  {stackMode}
  width={p.width ?? 640}
  height={p.height ?? 240}
  hoverMode={p.hoverMode ?? 'slice'}
  timeZone={p.timeZone ?? 'UTC'}
  locale={p.locale ?? 'en-US'}
  formatX={fmtXOut}
  formatY={p.fmtY}
  baseColor={p.safeBase}
  ariaLabel={p.ariaLabel ?? 'Bar chart'}
  class="cs-root cs-bar-svg {p.class ?? ''}"
>
  {#snippet children(ctx)}
    {const view = $derived(buildBarSvgView(ctx, viewInput))}
    {@render divList(view.frame.under)}
    <div class="cs-axis-x cs-p cs-x cs-pe" aria-hidden="true">
      {#each view.ticks as tk, i (i)}
        <span
          class={[view.xTickCls, !p.xTick && angle < 0 && 'is-ang-neg', !p.xTick && angle > 0 && 'is-ang-pos']}
          style="{tk.s};{angle ? `--cs-ta:${angle}deg` : ''}"
        >
          {#if p.xTick}
            {@render p.xTick({ value: tk.val, index: i, label: tk.label, angle })}
          {:else}
            {tk.label}
          {/if}
        </span>
      {/each}
      {#if p.xAxis?.label}
        <span class="cs-axis-label-x cs-p cs-tk">{p.xAxis.label}</span>
      {/if}
    </div>
    {#if view.yAxis}
      <div class={view.yAxis.c} aria-hidden="true">
        {#each view.yAxis.ticks as tk, ti (ti)}
          <span class={view.yAxis.tc} style={tk.s}>{tk.v}</span>
        {/each}
        {#if view.yAxis.l}
          <span class={view.yAxis.lc}>{view.yAxis.l}</span>
        {/if}
      </div>
    {/if}
    <svg class="cs-scaled-svg cs-bar-svg-el" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      {#each view.rects as r (r.key)}
        <rect
          class={[r.cls ?? 'cs-bar', r.index !== undefined && ctx.activeIndex === r.index && 'is-active']}
          x={r.x}
          y={r.y}
          width={r.width}
          height={r.height}
          rx={r.rx}
          ry={r.ry}
          fill={r.fill}
          fill-opacity={r.opacity ?? opacity}
          data-start={r.dataStart}
          data-end={r.dataEnd}
          data-value={r.dataValue}
          data-total={r.dataTotal}
          data-zero={r.dataZero}
          data-from={r.dataFrom}
          data-to={r.dataTo}
          data-count={r.dataCount}
        />
        {#if r.connX1 !== undefined && r.connX2 !== undefined && r.connY !== undefined}
          <line
            class="cs-waterfall-conn"
            x1={r.connX1}
            y1={r.connY}
            x2={r.connX2}
            y2={r.connY}
            stroke="var(--cs-axis, #94a3b8)"
            stroke-dasharray="2 2"
            stroke-width="1"
          />
        {/if}
      {/each}
      {#each view.frame.sloped as sl (sl.key)}
        <path
          d={sl.d}
          fill="none"
          stroke={sl.stroke}
          stroke-width={sl.width}
          stroke-dasharray={sl.dash ? '4 3' : undefined}
        />
      {/each}
    </svg>
    {#if view.ov.length > 0}
      <div class="cs-bar-ov" aria-hidden="true">
        {#each view.ov as o (o.k)}
          <span class={o.c} style={o.s}>{o.t}</span>
        {/each}
      </div>
    {/if}
    {@render divList(view.frame.over)}
    {@render divList(view.hover)}
    {@render p.children?.(ctx)}
    {#if p.showTooltip ?? true}
      <Tooltip>
        {#snippet children(active)}
          {#if p.tooltip}
            {@render p.tooltip(active)}
          {:else if active}
            <div class="cs-bar-tip-head">{tipHead(active)}</div>
            {#each buildBarTipRows(ctx, active, viewInput, tipVal) as row (row.k)}
              <div class={['cs-bar-tip-row', row.sub && 'cs-bar-tip-sub']}>
                <span class="cs-bar-tip-name">
                  {#if row.sw}
                    <span class="cs-bar-tip-sw" style={row.sw}></span>
                  {/if}
                  {row.label}
                </span>
                <span class={row.sub ? undefined : 'cs-bar-tip-val'}>{row.val}</span>
              </div>
            {/each}
          {/if}
        {/snippet}
      </Tooltip>
    {/if}
  {/snippet}
  {#snippet below()}
    {#if p.legend}
      {@render p.legend()}
    {:else if p.showLegend}
      <Legend />
    {/if}
  {/snippet}
</Chart>

<style>
  :global(.cs-bar-svg) :global {
    .cs-p {
      position: absolute;
    }
    .cs-pe {
      pointer-events: none;
    }
    .cs-f {
      inset: 0;
      width: 100%;
      height: 100%;
    }
    .cs-x {
      left: 0;
      right: 0;
    }
    .cs-y {
      top: 0;
      bottom: 0;
    }
    .cs-grid-h,
    .cs-thy {
      border-top: 1px solid var(--cs-grid);
    }
    .cs-grid-d {
      border-top-style: dashed;
    }
    .cs-grid-v {
      border-left: 1px dashed var(--cs-grid);
    }
    .cs-cv {
      border-left: 1px solid var(--cs-crosshair);
    }
    .cs-annotation-v,
    .cs-thx {
      border-left: 1px dashed var(--cs-crosshair);
    }
    .cs-axis-x {
      top: 100%;
      border-top: 1px solid var(--cs-axis, #94a3b8);
    }
    .cs-tick-x {
      top: 4px;
      transform: translateX(-50%);
    }
    .cs-tick-x.is-ang-neg {
      transform-origin: 100% 0;
      transform: translateX(-100%) rotate(var(--cs-ta));
      text-align: right;
    }
    .cs-tick-x.is-ang-pos {
      transform-origin: 0 0;
      transform: translateX(0) rotate(var(--cs-ta));
      text-align: left;
    }
    .cs-axis-label-x {
      left: 50%;
      top: 18px;
      transform: translateX(-50%);
    }
    .cs-axis-y-left {
      right: 100%;
    }
    .cs-axis-y-right {
      left: 100%;
    }
    .cs-tk {
      font-size: 11px;
      color: var(--cs-text-muted);
      white-space: nowrap;
    }
    .cs-tick-y {
      transform: translateY(-50%);
    }
    .cs-axis-y-left .cs-tick-y {
      right: 6px;
      text-align: right;
    }
    .cs-axis-y-right .cs-tick-y {
      left: 6px;
      text-align: left;
    }
    .cs-tm {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      &::before {
        content: '';
        width: 9px;
        height: 1.5px;
        background: var(--m, var(--cs-text));
      }
    }
    .cs-axis-y-left .cs-tm {
      flex-direction: row-reverse;
      right: 0;
    }
    .cs-axis-y-right .cs-tm {
      left: 0;
    }
    .cs-xm {
      top: 5px;
      &::before {
        content: '·';
        position: absolute;
        top: -11px;
        left: 50%;
        transform: translateX(-50%);
      }
    }
    .cs-axis-label-y {
      left: 0;
      top: -18px;
    }
    .cs-l {
      font-size: 10px;
      font-weight: 600;
      white-space: nowrap;
    }
    .cs-zl {
      left: 6px;
      top: 3px;
      color: var(--cs-text);
    }
    .cs-tl {
      right: 4px;
      top: -14px;
    }
    .cs-annotation-label {
      left: 4px;
    }
    rect.cs-bar {
      transform-box: fill-box;
      transform-origin: bottom;
      transform: scaleY(1);
      transition:
        y 260ms var(--cs-motion-ease),
        height 260ms var(--cs-motion-ease),
        width 260ms var(--cs-motion-ease),
        x 260ms var(--cs-motion-ease),
        opacity 160ms ease,
        fill-opacity 160ms ease,
        transform var(--cs-motion-duration) var(--cs-motion-ease);
    }
    rect.cs-bar.is-active {
      filter: saturate(1.18) brightness(0.92);
      fill-opacity: 1;
    }
  }
  .cs-bar-svg-el,
  .cs-bar-ov {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }
  .cs-bar-svg-el {
    width: 100%;
    height: 100%;
    overflow: visible;
  }
  .cs-bar-svg-el :global(*) {
    vector-effect: non-scaling-stroke;
  }
  .cs-bar-ov {
    font-variant-numeric: tabular-nums;
  }
  .cs-bar-pat,
  .cs-bar-val,
  .cs-bar-tot {
    position: absolute;
  }
  .cs-bar-pat.is-checker {
    background: repeating-conic-gradient(rgba(255, 255, 255, 0.28) 0 25%, transparent 0 50%) 0 0 / 8px 8px;
  }
  .cs-bar-pat.is-hatch {
    background: repeating-linear-gradient(-45deg, rgba(255, 255, 255, 0.28) 0 3px, transparent 3px 6px);
  }
  .cs-bar-val {
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 10.5px;
    font-weight: 600;
    color: #fff;
    text-shadow: 0 1px 2px rgba(0, 0, 0, 0.35);
    overflow: hidden;
    white-space: nowrap;
  }
  .cs-bar-tot {
    transform: translate(-50%, -100%);
    padding-bottom: 3px;
    font-size: 10.5px;
    font-weight: 600;
    color: var(--cs-text, #0f172a);
    white-space: nowrap;
  }
  .cs-bar-tip-head {
    font-weight: 600;
    margin-bottom: 3px;
  }
  .cs-bar-tip-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    white-space: nowrap;
  }
  .cs-bar-tip-name {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .cs-bar-tip-sw {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    flex: 0 0 auto;
  }
  .cs-bar-tip-val {
    font-weight: 600;
    background: rgba(255, 255, 255, 0.14);
    padding: 1px 6px;
    border-radius: 4px;
  }
  .cs-bar-tip-sub {
    opacity: 0.78;
    font-size: 11px;
  }
  @starting-style {
    :global(.cs-bar-svg) :global(rect.cs-bar) {
      transform: scaleY(0);
    }
  }
</style>
