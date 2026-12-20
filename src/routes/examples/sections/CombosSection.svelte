<script lang="ts">
  import { formatSI } from '$lib/core/format.js';
  import ComboChart from '$lib/svelte/charts/ComboChart.svelte';
  import LineChart from '$lib/svelte/charts/LineChart.svelte';

  import {
    forecastLineData,
    relationalGapData,
    telemetryAnnotations,
    telemetryData,
    telemetryThresholds
  } from '../data-telemetry.js';
  import { dualYComboSegments, percentileData, speedZones, thresholdHistData, xThresholds } from '../data.js';
  import { fmtDay, fmtSec1 } from '../formatters.js';

  let comboSegment = $state<'all' | 'mobile' | 'desktop'>('all');
  let narrowDrawer = $state(false);
  let barAlignment = $state<'center' | 'after' | 'before' | 'edge'>('edge');
  let barGapCss = $state('10px');
</script>

<div class="section-stack">
  <section class="sub-card" data-demo="dual-y-zones">
    <h2 class="sub-title">Dual-Y Combo and Zones</h2>
    <p class="sub-desc">
      Left-axis session bars with a right-axis conversion curve, shaded target bands, and a 380px drawer preview.
    </p>
    <div class="controls">
      <div class="controls-group" role="group" aria-label="Traffic segment">
        <button type="button" class={{ active: comboSegment === 'all' }} onclick={() => (comboSegment = 'all')}>
          All traffic
        </button>
        <button type="button" class={{ active: comboSegment === 'mobile' }} onclick={() => (comboSegment = 'mobile')}>
          Mobile
        </button>
        <button type="button" class={{ active: comboSegment === 'desktop' }} onclick={() => (comboSegment = 'desktop')}>
          Desktop
        </button>
      </div>
      <span class="controls-sep" aria-hidden="true"></span>
      <div class="controls-group" role="group" aria-label="Container width">
        <button type="button" class={{ active: !narrowDrawer }} onclick={() => (narrowDrawer = false)}>
          Full width
        </button>
        <button type="button" class={{ active: narrowDrawer }} onclick={() => (narrowDrawer = true)}>
          380px drawer
        </button>
      </div>
      <span class="controls-sep" aria-hidden="true"></span>
      <div class="controls-group" role="group" aria-label="Bar alignment">
        <button type="button" class={{ active: barAlignment === 'center' }} onclick={() => (barAlignment = 'center')}>
          Center
        </button>
        <button type="button" class={{ active: barAlignment === 'after' }} onclick={() => (barAlignment = 'after')}>
          After
        </button>
        <button type="button" class={{ active: barAlignment === 'before' }} onclick={() => (barAlignment = 'before')}>
          Before
        </button>
        <button type="button" class={{ active: barAlignment === 'edge' }} onclick={() => (barAlignment = 'edge')}>
          Edge
        </button>
      </div>
      <span class="controls-sep" aria-hidden="true"></span>
      <div class="controls-group" role="group" aria-label="Bar gap">
        <span class="controls-label">Gap</span>
        {#each ['0px', '4px', '10px', '20px'] as g (g)}
          <button
            type="button"
            class={{ active: barGapCss === g }}
            aria-pressed={barGapCss === g}
            onclick={() => (barGapCss = g)}
          >
            {g}
          </button>
        {/each}
      </div>
    </div>
    <div class={{ 'drawer-box': narrowDrawer }}>
      <ComboChart
        data={dualYComboSegments[comboSegment]}
        zones={speedZones}
        {barAlignment}
        style="--cs-bar-gap: {barGapCss}"
        width={narrowDrawer ? 358 : undefined}
        xAxis={{ tickCount: narrowDrawer ? 4 : 7 }}
        yAxes={{
          left: { label: 'Sessions', tickCount: 5, format: (v) => formatSI(Number(v), narrowDrawer ? 0 : 1) },
          right: {
            label: narrowDrawer ? 'Conv %' : 'Conversion %',
            position: 'right',
            min: 0,
            max: 5.0,
            tickCount: 6,
            format: (v) => `${Number(v).toFixed(1)}%`
          }
        }}
        height={narrowDrawer ? 260 : 348}
        padding={narrowDrawer
          ? { top: 34, right: 44, bottom: 36, left: 38 }
          : { top: 34, right: 54, bottom: 34, left: 48 }}
        showReadout={false}
        formatX={fmtSec1}
        formatTooltipValue={(v, s) => (s.id === 'conv' ? `${v.toFixed(1)}%` : formatSI(v, 1))}
        ariaLabel="Speed histogram versus conversion rate"
      />
    </div>
  </section>

  <section class="sub-card" data-demo="percentile-history">
    <h2 class="sub-title">Multi-Percentile History</h2>
    <p class="sub-desc">Sample volume bars paired with average, p50, p75, and p95 latency trend lines.</p>
    <ComboChart
      data={percentileData}
      thresholds={[{ value: 2.5, yAxisId: 'left', color: '#c93b3b', label: 'Target limit 2.5s', style: 'dashed' }]}
      yAxes={{
        left: { label: 'Seconds', format: fmtSec1 },
        right: { label: 'Samples', position: 'right', format: (v) => String(Math.round(Number(v))) }
      }}
      height={320}
      showReadout={true}
      formatX={fmtDay}
      ariaLabel="Multi-percentile latency history"
    />
  </section>

  <section class="sub-card" data-demo="threshold-histogram">
    <h2 class="sub-title">Threshold Histogram Combo</h2>
    <p class="sub-desc">Histogram bars colored by X threshold band with a conversion curve and target zones.</p>
    <ComboChart
      data={thresholdHistData}
      thresholds={xThresholds}
      zones={speedZones}
      padding={{ top: 34, right: 54, bottom: 34, left: 48 }}
      yAxes={{
        left: { label: 'Visits', format: (v) => formatSI(Number(v), 1) },
        right: { label: 'Conversion %', position: 'right', softMax: 5.2, format: (v) => `${Number(v).toFixed(1)}%` }
      }}
      height={320}
      showReadout={true}
      formatX={fmtSec1}
      ariaLabel="Threshold-colored histogram with conversion curve"
    />
  </section>

  <section class="sub-card" data-demo="telemetry-monitor">
    <h2 class="sub-title">Telemetry Run Monitor</h2>
    <p class="sub-desc">
      Stacked vertical annotations, summary stats, custom classifyBand colors, and null checkpoint rows.
    </p>
    <LineChart
      data={telemetryData}
      annotations={telemetryAnnotations}
      thresholds={telemetryThresholds}
      zoomable={true}
      showStats={true}
      height={340}
      padding={{ top: 38, right: 18, bottom: 28, left: 56 }}
      formatX={(v) => `${formatSI(Number(v), 1)} steps`}
      formatY={(v) => v.toFixed(4)}
      ariaLabel="Synthetic training loss telemetry"
    />
    <div class="tel-table-wrap">
      <table class="tel-table">
        <thead>
          <tr>
            <th>Step</th>
            <th>Validation loss</th>
            <th>Baseline</th>
          </tr>
        </thead>
        <tbody>
          {#each telemetryData.x as step, rIdx (step)}
            <tr>
              <td>{Number(step).toLocaleString('en-US')}</td>
              <td class={{ missing: telemetryData.series[0].y[rIdx] === null }}>
                {telemetryData.series[0].y[rIdx]?.toFixed(4) ?? 'no measured value'}
              </td>
              <td>{telemetryData.series[1].y[rIdx]?.toFixed(4) ?? 'no measured value'}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  </section>

  <section class="sub-card" data-demo="forecast-relational">
    <h2 class="sub-title">Forecast Confidence Band and Hatched Missing Gaps</h2>
    <p class="sub-desc">
      Solid history transitioning into a dashed forecast with a 90% confidence band, paired with a p25-to-p75 range band
      and hatched missing-data intervals.
    </p>
    <div class="split-row">
      <div class="sub-card">
        <h3 class="sub-title">Revenue forecast (90% band)</h3>
        <LineChart
          data={forecastLineData}
          height={230}
          showPoints="never"
          formatX={(v) => `Day ${v}`}
          formatY={(v) => `$${v}k`}
          ariaLabel="Daily revenue with dashed forecast and 90 percent range band"
        />
      </div>
      <div class="sub-card">
        <h3 class="sub-title">Latency p25-p75 band + hatched outages</h3>
        <LineChart
          data={relationalGapData}
          hatchMissing={true}
          height={230}
          showPoints="auto"
          formatX={(v) => `Day ${v}`}
          formatY={(v) => `${Math.round(v)}ms`}
          ariaLabel="Median latency with p25 to p75 range band and hatched missing intervals"
        />
      </div>
    </div>
  </section>
</div>

<style>
  .drawer-box {
    box-sizing: border-box;
    width: 100%;
    max-width: 380px;
    margin-inline: auto;
    border: 1px solid var(--cs-grid);
    background: var(--cs-surface);
    border-radius: 6px;
    padding: 10px;
    overflow: hidden;
  }

  .tel-table-wrap {
    margin-top: 16px;
    max-height: 220px;
    overflow: auto;
    border-top: 1px solid var(--cs-grid);
  }

  .tel-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 12px;
    font-variant-numeric: tabular-nums;
  }

  .tel-table th,
  .tel-table td {
    text-align: left;
    padding: 5px 8px;
    border-bottom: 1px solid var(--cs-grid);
  }

  .tel-table td.missing {
    color: var(--cs-text-muted);
    font-style: italic;
  }
</style>
