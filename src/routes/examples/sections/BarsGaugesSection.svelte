<script lang="ts">
  import MetricHeader from '$lib/svelte/MetricHeader.svelte';
  import BarChart from '$lib/svelte/charts/BarChart.svelte';
  import DistributionBar from '$lib/svelte/charts/DistributionBar.svelte';
  import DistributionStrip from '$lib/svelte/charts/DistributionStrip.svelte';
  import DonutChart from '$lib/svelte/charts/DonutChart.svelte';
  import Gauge from '$lib/svelte/charts/Gauge.svelte';
  import LineChart from '$lib/svelte/charts/LineChart.svelte';
  import PieChart from '$lib/svelte/charts/PieChart.svelte';
  import RingGauge from '$lib/svelte/charts/RingGauge.svelte';
  import StatusStrip from '$lib/svelte/charts/StatusStrip.svelte';
  import type { GridProp } from '$lib/svelte/grid.js';

  import { channelBarData, comparisonLineData, donutItems, statusBlocks } from '../data-more.js';
  import { columnKpiData, denseRows, gaugeConfigs } from '../data.js';
  import { emptyData, fmtDay, fmtUsd, fmtUsdRound, fmtUsdSI } from '../formatters.js';
  import AuditTablesSection from './AuditTablesSection.svelte';
  import BenchmarkBarsSection from './BenchmarkBarsSection.svelte';

  interface Props {
    slug: 'bar-charts' | 'gauges-status' | 'distribution-strips' | 'pie-donut-linked';
  }

  let { slug }: Props = $props();

  type GridMode = 'solid' | 'dashed' | 'both' | 'off';
  const GRID_MODES: ReadonlyArray<{ id: GridMode; label: string }> = [
    { id: 'solid', label: 'Solid' },
    { id: 'dashed', label: 'Dashed' },
    { id: 'both', label: 'Both' },
    { id: 'off', label: 'Off' }
  ];

  let gridMode = $state<GridMode>('solid');
  let barRadius = $state(4);
  let useCumulative = $state(false);
  let showEmpty = $state(false);
  let gaugeSpike = $state(false);
  let ringIncident = $state(false);
  let hideZeroRows = $state(false);
  let donutActive = $state<number | null>(null);

  const gridProp = $derived<GridProp>(
    gridMode === 'off'
      ? false
      : gridMode === 'both'
        ? true
        : gridMode === 'dashed'
          ? { horizontal: true, vertical: false, dashed: true }
          : { horizontal: true, vertical: false, dashed: false }
  );

  const activeSliceCount = donutItems.filter((item) => item.value > 0).length;
  const zeroSliceCount = donutItems.length - activeSliceCount;
</script>

{#if slug === 'bar-charts'}
  <div class="section-stack">
    <section class="sub-card" data-demo="column-kpi">
      <h2 class="sub-title">Column Bar with KPI Header</h2>
      <p class="sub-desc">Single-series column chart with a metric header and unified grid controls.</p>
      <MetricHeader
        title="7-day at-risk total"
        value="$11,310"
        subtitle="Synthetic daily estimates"
        description="Estimated revenue exposed to slow page loads across the past 7 days."
        formula="slow_sessions * conversion_gap * aov"
      />
      <div class="controls">
        <div class="controls-group" role="group" aria-label="Grid mode">
          <span class="controls-label">Grid:</span>
          {#each GRID_MODES as mode (mode.id)}
            <button type="button" class={{ active: gridMode === mode.id }} onclick={() => (gridMode = mode.id)}>
              {mode.label}
            </button>
          {/each}
        </div>
        <span class="controls-sep" aria-hidden="true"></span>
        <div class="controls-group" role="group" aria-label="Bar corner radius">
          <span class="controls-label">Radius:</span>
          {#each [0, 4, 8] as rad (rad)}
            <button type="button" class={{ active: barRadius === rad }} onclick={() => (barRadius = rad)}>
              {rad}px
            </button>
          {/each}
        </div>
      </div>
      <BarChart
        data={columnKpiData}
        mode="column"
        grid={gridProp}
        {barRadius}
        height={280}
        formatY={fmtUsdSI}
        ariaLabel="Daily at-risk value columns"
      />
    </section>

    <section class="sub-card" data-demo="horizontal-stacked">
      <h2 class="sub-title">Horizontal Stacked and Cumulative</h2>
      <p class="sub-desc">Stacked channel bars paired with a cumulative running total toggle and empty state.</p>
      <div class="controls">
        <label class="toggle">
          <input type="checkbox" bind:checked={useCumulative}>
          Cumulative running total
        </label>
        <label class="toggle">
          <input type="checkbox" bind:checked={showEmpty}>
          Preview empty range
        </label>
      </div>
      <div class="stack-gap">
        <BarChart
          data={showEmpty ? emptyData : channelBarData}
          mode="horizontal"
          showTotals={true}
          showLegend={true}
          emptyText="No data for this date range"
          ariaLabel="Horizontal stacked channel bars"
        />
        <LineChart
          data={showEmpty ? emptyData : comparisonLineData}
          cumulative={useCumulative}
          curve="monotone"
          showPoints="never"
          height={220}
          formatX={fmtDay}
          formatY={fmtUsdSI}
          formatValue={fmtUsdRound}
          emptyText="No data for this date range"
          ariaLabel="Cumulative revenue line"
        />
      </div>
    </section>

    <BenchmarkBarsSection />
  </div>
{:else if slug === 'gauges-status'}
  <div class="section-stack">
    <section class="sub-card" data-demo="arc-gauges">
      <h2 class="sub-title">Semi-Circular Arc Gauges</h2>
      <p class="sub-desc">Spring-animated arc meters with threshold coloring and segmented bucket counts.</p>
      <div class="controls">
        <button type="button" class={{ active: gaugeSpike }} onclick={() => (gaugeSpike = !gaugeSpike)}>
          {gaugeSpike ? 'Reset baseline' : 'Simulate load spike'}
        </button>
      </div>
      <div class="gauge-row">
        {#each gaugeConfigs as g (g.label)}
          <div class="gauge-card">
            <Gauge
              value={gaugeSpike ? g.spikeValue : g.value}
              min={g.min}
              max={g.max}
              label={g.label}
              unit={g.unit}
              thresholds={g.thresholds}
              segments={g.segments}
              markerPct={g.markerPct}
              markerLabel={gaugeSpike ? g.spikeMarkerLabel : g.markerLabel}
              showCounts={true}
            />
          </div>
        {/each}
      </div>
    </section>

    <section class="sub-card" data-demo="status-ring">
      <h2 class="sub-title">Status Strip and Ring Gauges</h2>
      <p class="sub-desc">30-day segmented uptime strip paired with compact radial ring meters.</p>
      <div class="controls">
        <button type="button" class={{ active: ringIncident }} onclick={() => (ringIncident = !ringIncident)}>
          {ringIncident ? 'Reset healthy' : 'Simulate incident'}
        </button>
      </div>
      <div class="stack-gap">
        <div>
          <div class="strip-head">
            <h3>30-day uptime strip</h3>
            <div class="strip-key">
              <span><i class="sk-dot sk-good"></i> Up</span>
              <span><i class="sk-dot sk-warn"></i> Slow</span>
              <span><i class="sk-dot sk-poor"></i> Outage</span>
            </div>
          </div>
          <StatusStrip
            blocks={statusBlocks}
            height={22}
            gap={3}
            startLabel="30 days ago"
            endLabel="Today"
            ariaLabel="30-day service status strip"
          />
        </div>
        <div class="ring-row">
          <RingGauge
            value={ringIncident ? 93.4 : 99.2}
            label="Uptime"
            thresholds={{ warn: 98, poor: 95, direction: 'below' }}
          />
          <RingGauge value={ringIncident ? 92 : 74} label="Capacity" thresholds={{ warn: 70, poor: 90 }} />
          <RingGauge value={ringIncident ? 64 : 100} label="Synced" color="#10b981" />
        </div>
      </div>
    </section>
  </div>
{:else if slug === 'distribution-strips'}
  <div class="section-stack">
    <section class="sub-card" data-demo="distribution-pin">
      <h2 class="sub-title">Distribution Bar with Pin</h2>
      <p class="sub-desc">HTML/CSS segmented bar with a floating p75 marker and inline percentile stats.</p>
      <div class="card-pad">
        <DistributionBar
          segments={gaugeConfigs[0].segments}
          marker={75}
          markerLabel="p75 2.1s"
          height={14}
          showCounts={true}
          stats={[
            { label: 'avg', value: '1.9s' },
            { label: 'p50', value: '1.7s' },
            { label: 'p95', value: '3.6s' }
          ]}
          ariaLabel="Load time bucket distribution with p75 pin"
        />
      </div>
    </section>

    <AuditTablesSection />

    <section class="sub-card" data-demo="dense-table-strips">
      <h2 class="sub-title">100 x 6 Dense Table Strips</h2>
      <p class="hint">100 rows x 6 HTML/CSS micro strips (600 strips total, zero canvas contexts).</p>
      <div class="dense-wrap">
        <table class="dense-table">
          <thead>
            <tr>
              <th>Route</th>
              <th>M1</th>
              <th>M2</th>
              <th>M3</th>
              <th>M4</th>
              <th>M5</th>
              <th>M6</th>
            </tr>
          </thead>
          <tbody>
            {#each denseRows as row (row.path)}
              <tr>
                <td class="route-cell">
                  <div class="vol-track"><span style="width: {row.volume}%"></span></div>
                  <span>{row.path}</span>
                </td>
                {#each row.metrics as segs, mIdx (`${row.path}-${mIdx}`)}
                  <td><DistributionStrip segments={segs} height={6} ariaLabel="{row.path} metric {mIdx + 1}" /></td>
                {/each}
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    </section>
  </div>
{:else if slug === 'pie-donut-linked'}
  <div class="controls">
    <label class="toggle">
      <input type="checkbox" bind:checked={hideZeroRows}>
      Hide zero-value rows
    </label>
  </div>
  <div class="dual-pie">
    <div class="sub-card pie-card">
      <h2 class="sub-title">Donut with linked breakdown</h2>
      <DonutChart
        class="pie-full"
        data={donutItems}
        {hideZeroRows}
        showLegend={false}
        showTable={true}
        bind:activeIndex={donutActive}
        formatValue={fmtUsd}
      >
        {#snippet center(ctx)}
          <div class="center-kpi">
            <strong>${(ctx.total / 1000).toFixed(2)}k</strong>
            <span>Total</span>
          </div>
        {/snippet}
      </DonutChart>
    </div>
    <div class="sub-card pie-card pie-side">
      <h2 class="sub-title">Linked solid pie</h2>
      <PieChart
        data={donutItems}
        {hideZeroRows}
        showLegend={false}
        showTable={false}
        bind:activeIndex={donutActive}
        formatValue={fmtUsd}
      />
      <div class="pie-meta">
        {#if donutActive !== null && donutItems[donutActive]}
          <strong>{donutItems[donutActive].label}</strong>
          <span>{fmtUsd(donutItems[donutActive].value)}</span>
        {:else}
          <span>
            {activeSliceCount} active slices, {zeroSliceCount} zero-value services. Hover either chart or any row to
            sync.
          </span>
        {/if}
      </div>
    </div>
  </div>
{/if}

<style>
  .card-pad {
    padding: 8px 4px;
  }

  .gauge-row {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
    gap: 16px;
  }

  .gauge-card {
    border: 1px solid var(--cs-grid);
    background: var(--cs-surface);
    border-radius: 6px;
    padding: 14px;
    display: flex;
    justify-content: center;
  }

  .strip-head {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: 6px 14px;
    margin-bottom: 8px;
  }

  .strip-head h3 {
    margin: 0;
    font-size: 14px;
  }

  .strip-key {
    display: flex;
    gap: 12px;
    font-size: 12px;
    color: var(--cs-text-muted);
  }

  .strip-key span {
    display: inline-flex;
    align-items: center;
    gap: 5px;
  }

  .sk-dot {
    display: inline-block;
    width: 8px;
    height: 8px;
    border-radius: 2px;
  }

  .sk-good {
    background: var(--cs-good);
  }

  .sk-warn {
    background: var(--cs-warn);
  }

  .sk-poor {
    background: var(--cs-poor);
  }

  .ring-row {
    display: flex;
    flex-wrap: wrap;
    gap: 20px;
    align-items: center;
  }

  .dense-wrap {
    max-height: 440px;
    overflow: auto;
    border: 1px solid var(--cs-grid);
    background: var(--cs-bg);
  }

  .dense-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 12px;
  }

  .dense-table thead th {
    position: sticky;
    top: 0;
    z-index: 1;
    background: var(--cs-surface);
  }

  .dense-table th:first-child {
    text-align: left;
  }

  .dense-table th,
  .dense-table td {
    padding: 6px 8px;
    border-bottom: 1px solid var(--cs-grid);
    min-width: 74px;
  }

  .route-cell {
    min-width: 160px;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 11px;
  }

  .vol-track {
    height: 3px;
    background: var(--cs-grid);
    margin-bottom: 3px;
  }

  .vol-track span {
    display: block;
    height: 100%;
    background: var(--cs-series-2);
  }

  .dual-pie {
    display: grid;
    grid-template-columns: minmax(320px, 1.35fr) minmax(240px, 0.85fr);
    gap: 18px;
    align-items: start;
  }

  @media (max-width: 720px) {
    .dual-pie {
      grid-template-columns: 1fr;
    }
  }

  .pie-card {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .pie-card :global(.pie-full) {
    display: flex;
    width: 100%;
  }

  .pie-card :global(.cs-donut-body) {
    justify-content: center;
  }

  .pie-side {
    align-items: center;
    text-align: center;
  }

  .pie-side .sub-title {
    align-self: flex-start;
  }

  .pie-meta {
    margin-top: 8px;
    min-height: 36px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 2px;
    font-size: 12px;
    color: var(--cs-text-muted);
    font-variant-numeric: tabular-nums;
  }

  .pie-meta strong {
    font-size: 13px;
    color: var(--cs-text);
  }
</style>
