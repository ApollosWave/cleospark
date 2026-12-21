<script lang="ts">
  import { createSyncGroup } from '$lib/core/sync.js';
  import type { ColumnarData, ZoomRange } from '$lib/core/types.js';
  import MetricHeader from '$lib/svelte/MetricHeader.svelte';
  import RangeSlider from '$lib/svelte/RangeSlider.svelte';
  import BarChart from '$lib/svelte/charts/BarChart.svelte';
  import DonutChart from '$lib/svelte/charts/DonutChart.svelte';
  import LineChart from '$lib/svelte/charts/LineChart.svelte';
  import Sparkline from '$lib/svelte/charts/Sparkline.svelte';
  import StackedAreaChart from '$lib/svelte/charts/StackedAreaChart.svelte';
  import SparkExtras from './SparkExtras.svelte';

  import {
    comparisonLineData,
    divergingData,
    donutItems,
    fxAnnotations,
    fxQuoteData,
    kpiSparks,
    mixedAnnotations,
    pairedBarData,
    syncStackSeries,
    trackData,
    trackThresholds,
    waterfallData
  } from '../data-more.js';
  import { areaThreshold, stackedAreaData } from '../data.js';
  import { fmtDay, fmtFx, fmtUsd, fmtUsdCents, fmtUsdRound, fmtUsdSI } from '../formatters.js';

  interface Props {
    slug: 'stacked-spline-area' | 'tooltips-live' | 'sparklines-sync';
  }

  let { slug }: Props = $props();

  const syncGroup = createSyncGroup({ syncTooltips: true, syncZoom: true });
  let followLive = $state(false);
  let liveZoom = $state<ZoomRange | null>(null);
  let liveData = $state<ColumnarData>({
    x: Array.from({ length: 12 }, (_, i) => i + 1),
    series: [
      {
        id: 'cents',
        label: 'Settlement (USD)',
        color: '#13acf0',
        curve: 'monotone',
        y: [1999, 2450, 2180, 2795, 3120, 2890, 3340, 3015, 3490, 3625, 3290, 3810]
      }
    ]
  });

  function toggleFollowLive(checked: boolean): void {
    followLive = checked;
    if (checked && liveZoom === null && liveData.x.length > 8) {
      const last = Number(liveData.x[liveData.x.length - 1]);
      liveZoom = [last - 7, last];
    }
  }

  function appendLivePoint(): void {
    const nextX = Number(liveData.x[liveData.x.length - 1] ?? 0) + 1;
    const prevY = Number(liveData.series[0].y[liveData.series[0].y.length - 1] ?? 3000);
    const step = ((nextX * 173) % 420) - 180;
    const nextY = Math.max(1200, prevY + step);
    liveData = {
      x: [...liveData.x, nextX],
      series: [{ ...liveData.series[0], y: [...liveData.series[0].y, nextY] }]
    };
  }
</script>

{#snippet shapeMarker(idx: number, color: string)}
  <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
    {#if idx === 0}
      <rect x="1" y="1" width="8" height="8" fill={color} />
    {:else if idx === 1}
      <polygon points="5,1 9,9 1,9" fill={color} />
    {:else}
      <circle cx="5" cy="5" r="4" fill={color} />
    {/if}
  </svg>
{/snippet}

{#if slug === 'stacked-spline-area'}
  <div class="section-stack">
    <section class="sub-card" data-demo="stacked-area">
      <h2 class="sub-title">Stacked Spline Area</h2>
      <p class="sub-desc">Solid top strokes over translucent fills with a dashed 0.4s budget line.</p>
      <StackedAreaChart
        data={stackedAreaData}
        curve="monotone"
        thresholds={areaThreshold}
        yAxis={{ min: 0, max: 0.5, tickCount: 6 }}
        height={320}
        showReadout={false}
        formatX={fmtDay}
        formatY={(v) => `${v.toFixed(2)}s`}
        ariaLabel="Stacked load delay breakdown"
      />
      <p class="hint" style="margin-top: 10px;">
        Tip: use multi-line or synced small multiples (Sparklines, KPI Strips and Sync Stack) to compare middle layers.
      </p>
    </section>

    <section class="sub-card" data-demo="annotations-diverging">
      <h2 class="sub-title">Annotations and Diverging Area</h2>
      <p class="sub-desc">Horizontal, band, vertical, and sloped lines layered over a positive/negative area.</p>
      <StackedAreaChart
        data={divergingData}
        diverging={true}
        annotations={mixedAnnotations}
        height={250}
        formatX={fmtDay}
        ariaLabel="Diverging area with mixed annotation lines"
      />
    </section>

    <section class="sub-card" data-demo="waterfall-track">
      <h2 class="sub-title">Waterfall Breakdown and Budget Track Bars</h2>
      <p class="sub-desc">
        Slate totals with sky-blue positive bridges, crimson deductions, and threshold utilization tracks.
      </p>
      <div class="stack-gap">
        <BarChart
          data={waterfallData}
          mode="waterfall"
          waterfallTotals={[0, 4]}
          gap="36%"
          barRadius={3}
          height={230}
          formatY={fmtUsdSI}
          ariaLabel="Cash flow waterfall"
        />
        <div class="track-split">
          <h3 class="sub-title">Budget and quota utilization</h3>
          <BarChart
            data={trackData}
            mode="track"
            colorMode="threshold"
            thresholds={trackThresholds}
            barRadius={4}
            formatY={(v) => `${Math.round(v)}%`}
            ariaLabel="Utilization track bars"
          />
        </div>
      </div>
    </section>
  </div>
{:else if slug === 'tooltips-live'}
  <div class="section-stack">
    <section class="sub-card" data-demo="tooltips-pair">
      <h2 class="sub-title">Simple and Rich Edge-Flip Tooltips</h2>
      <p class="sub-desc">
        Minimal dark comparison tooltip paired with a thumbnail metric-table tooltip and shape legend.
      </p>
      <div class="stack-gap">
        <div class="sub-card">
          <MetricHeader
            title="Gross sales over time"
            value="$111,500"
            description="Total product price times quantity before discounts, returns, shipping, and taxes."
            formula="sum(unit_price * quantity)"
          />
          <LineChart
            data={comparisonLineData}
            curve="monotone"
            showPoints="never"
            height={260}
            formatX={fmtDay}
            formatY={fmtUsdSI}
            formatValue={fmtUsdRound}
            ariaLabel="Revenue line with dark comparison tooltip"
          />
        </div>
        <div class="sub-card">
          <h3 class="sub-title">Rich thumbnail tooltip and shape legend</h3>
          <LineChart
            data={stackedAreaData}
            height={280}
            formatX={fmtDay}
            formatY={(v) => `${v.toFixed(2)}s`}
            ariaLabel="Line chart with rich thumbnail tooltip and viewport edge flip"
          >
            {#snippet tooltip(ctx)}
              {#if ctx?.mode === 'slice'}
                <div class="rich-tip">
                  <svg width="72" height="54" viewBox="0 0 72 54" aria-hidden="true">
                    <rect width="72" height="54" rx="4" fill="#1e293b" />
                    <rect x="8" y="8" width="56" height="8" rx="2" fill="#475569" />
                    <rect x="8" y="22" width="32" height="24" rx="2" fill="#13acf0" />
                    <rect x="44" y="22" width="20" height="24" rx="2" fill="#10b981" />
                  </svg>
                  <table>
                    <tbody>
                      <tr>
                        <td colspan="2" class="rt-head">{fmtDay(ctx.x)}</td>
                      </tr>
                      {#each ctx.items as item, sIdx (item.series.id)}
                        <tr>
                          <td>
                            {@render shapeMarker(sIdx, item.series.color ?? '#13acf0')}
                            {item.series.label}
                          </td>
                          <td class="rt-val">{item.y.toFixed(2)}s</td>
                        </tr>
                      {/each}
                    </tbody>
                  </table>
                </div>
              {/if}
            {/snippet}
            {#snippet legend(ctx)}
              <div class="shape-legend">
                {#each ctx.data.series as s, sIdx (s.id)}
                  <button
                    type="button"
                    class={{ 'sl-btn': true, off: !ctx.isSeriesVisible(s.id) }}
                    aria-pressed={ctx.isSeriesVisible(s.id)}
                    onclick={() => ctx.toggleSeries(s.id)}
                  >
                    {@render shapeMarker(sIdx, s.color ?? '#13acf0')}
                    <span>{s.label ?? s.id}</span>
                  </button>
                {/each}
              </div>
            {/snippet}
          </LineChart>
        </div>
      </div>
    </section>

    <section class="sub-card" data-demo="period-comparison">
      <h2 class="sub-title">Period-over-Period Comparison</h2>
      <p class="sub-desc">Dotted prior-week overlay paired with horizontal comparison bars and a donut delta.</p>
      <div class="stack-gap">
        <div class="sub-card">
          <MetricHeader
            title="Gross sales vs prior week"
            value="$111,500"
            delta={4.4}
            description="Current 7-day gross sales ($111,500) compared against the prior 7-day period ($106,800)."
            formula="(current_7d - prior_7d) / prior_7d"
          />
          <LineChart
            data={comparisonLineData}
            curve="monotone"
            showPoints="never"
            height={230}
            formatX={fmtDay}
            formatY={fmtUsdSI}
            formatValue={fmtUsdRound}
            ariaLabel="Current versus prior week revenue"
          />
        </div>
        <div class="split-row">
          <div class="sub-card">
            <h3 class="sub-title">Channel comparison</h3>
            <BarChart data={pairedBarData} mode="paired-comparison" ariaLabel="Paired channel comparison bars" />
          </div>
          <div class="sub-card">
            <h3 class="sub-title">Share by channel</h3>
            <DonutChart data={donutItems.slice(0, 2)} size={170} showTable={false} formatValue={fmtUsd}>
              {#snippet center()}
                <div class="center-kpi">
                  <strong>$9.85k</strong>
                  <span class="delta-down">15% down</span>
                </div>
              {/snippet}
            </DonutChart>
          </div>
        </div>
      </div>
    </section>

    <section class="sub-card" data-demo="fx-cents-live">
      <h2 class="sub-title">Cents, FX Precision and Live Append</h2>
      <p class="sub-desc">Integer minor-unit USD cents, 4-decimal FX quotes, cap track, and followLive streaming.</p>
      <div class="controls">
        <button type="button" onclick={appendLivePoint}>Append settlement</button>
        <label class="toggle">
          <input type="checkbox" checked={followLive} onchange={(e) => toggleFollowLive(e.currentTarget.checked)}>
          Follow live edge
        </label>
        <span class="hint-inline">
          {liveZoom
            ? `Window: ${Math.round(liveZoom[0])} to ${Math.round(liveZoom[1])}`
            : 'Full range (toggle Follow live edge for an 8-point window)'}
        </span>
      </div>
      <div class="stack-gap">
        <div class="sub-card">
          <h3 class="sub-title">Settlement stream (USD cents)</h3>
          <LineChart
            data={liveData}
            {followLive}
            zoomable={true}
            bind:zoomRange={liveZoom}
            height={210}
            formatY={fmtUsdCents}
            formatValue={fmtUsdCents}
            ariaLabel="Live integer-cent settlement stream"
          />
          <RangeSlider
            data={liveData}
            bind:zoomRange={liveZoom}
            step={1}
            showReset={false}
            formatX={(v) => `Batch ${Math.round(Number(v))}`}
            ariaLabel="Settlement stream zoom range slider"
          />
        </div>
        <div class="sub-card">
          <h3 class="sub-title">EUR/USD reference quote</h3>
          <LineChart
            data={fxQuoteData}
            annotations={fxAnnotations}
            height={210}
            yAxis={{ softMin: 1.08, softMax: 1.089 }}
            formatX={fmtDay}
            formatY={fmtFx}
            formatValue={fmtFx}
            ariaLabel="EUR/USD 4-decimal FX rate history"
          />
        </div>
        <div class="sub-card">
          <h3 class="sub-title">Outflow limit</h3>
          <BarChart
            data={{ x: ['24h outflow cap'], series: [{ id: 'cap', label: 'Used (%)', y: [68], color: '#2a6f97' }] }}
            mode="track"
            formatY={(v) => `${Math.round(v)}%`}
            ariaLabel="24-hour outflow cap utilization"
          />
        </div>
      </div>
    </section>
  </div>
{:else if slug === 'sparklines-sync'}
  <div class="section-stack">
    <section class="sub-card" data-demo="kpi-sparklines">
      <h2 class="sub-title">KPI Strip Sparklines</h2>
      <p class="sub-desc">Compact partial-period sparklines with null gaps, comparison lines, and delta readouts.</p>
      <div class="kpi-strip">
        {#each kpiSparks as item (item.label)}
          <div class="kpi-tile">
            <Sparkline
              values={item.values}
              comparison={item.comparison}
              splitIndex={item.splitIndex}
              compact={true}
              width={92}
              height={26}
              stroke="var(--cs-series-1, #13acf0)"
              strokeWidth={1.6}
              label={item.label}
              value={item.value}
              previous={item.previous}
              showDelta={true}
              formatValue={item.fmt === 'currency'
                ? { kind: 'currency', currency: 'USD', decimals: 0 }
                : item.fmt === 'duration-s'
                  ? { kind: 'duration-s', decimals: 0 }
                  : { kind: 'number' }}
            />
          </div>
        {/each}
      </div>
    </section>

    <SparkExtras />

    <section class="sub-card" data-demo="row-sparkline-sync">
      <h2 class="sub-title">Inline Row Sparkline and Synced Line Stack</h2>
      <p class="sub-desc">Portaled row sparkline escaping overflow clipping above synchronized line panels.</p>
      <div class="overflow-row">
        <span>Clipped row container (overflow: hidden)</span>
        <Sparkline
          values={syncStackSeries[2].data.series[0].y}
          x={syncStackSeries[2].data.x}
          height={36}
          stroke="#13acf0"
          ariaLabel="Full-width inline row sparkline"
        >
          {#snippet tooltip(info)}
            <div class="dark-tip">
              {fmtDay(info.x)}: {info.value === null ? 'no value' : `${info.value.toFixed(1)}s`}
            </div>
          {/snippet}
        </Sparkline>
      </div>
      <div class="sync-stack">
        {#each syncStackSeries as panel (panel.title)}
          <div class="sync-card">
            <h3>{panel.title}</h3>
            <LineChart
              data={panel.data}
              sync={syncGroup}
              height={160}
              showLegend={false}
              formatX={fmtDay}
              formatY={(v) => `${v}${panel.unit === 's' ? 's' : ''}`}
              ariaLabel={panel.title}
            />
          </div>
        {/each}
      </div>
    </section>
  </div>
{/if}

<style>
  .shape-legend {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 14px;
    font-size: 12px;
  }

  .sl-btn {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 2px 4px;
    border: 0;
    background: transparent;
    color: var(--cs-text);
    font: inherit;
    cursor: pointer;
  }

  .sl-btn.off {
    opacity: 0.4;
    text-decoration: line-through;
  }

  .rich-tip {
    display: flex;
    gap: 10px;
    align-items: flex-start;
    font-size: 12px;
  }

  .rich-tip table {
    border-collapse: collapse;
  }

  .rt-head {
    font-weight: 600;
    padding-bottom: 4px;
  }

  .rt-val {
    text-align: right;
    padding-left: 10px;
    font-variant-numeric: tabular-nums;
  }

  .kpi-strip,
  .overflow-row,
  .sync-card {
    border: 1px solid var(--cs-grid);
    border-radius: 6px;
  }
  .overflow-row,
  .sync-card {
    background: var(--cs-surface);
  }
  .kpi-strip {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
    background: var(--cs-bg);
    overflow: hidden;
  }
  .kpi-tile {
    padding: 12px 16px;
    border-right: 1px solid var(--cs-grid);
  }
  .kpi-tile:last-child {
    border-right: 0;
  }
  .overflow-row {
    overflow: hidden;
    padding: 12px;
    margin-bottom: 16px;
    font-size: 13px;
  }
  .sync-stack {
    display: grid;
    gap: 12px;
  }
  .sync-card {
    padding: 10px 12px;
  }
  .sync-card h3 {
    margin: 0 0 6px;
    font-size: 13px;
  }
  .track-split {
    border-top: 1px solid var(--cs-grid);
    padding-top: 14px;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
</style>
