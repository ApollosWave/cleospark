<script lang="ts">
  import BarChart, { type XTickContext } from '$lib/svelte/charts/BarChart.svelte';

  import {
    BENCHMARK_MODELS,
    COST_BAR_DATA,
    COST_MODELS,
    INDEX_BAR_DATA,
    LICENSE_COLORS,
    type BenchmarkModel,
    type LicenseTag
  } from '../data-benchmarks.js';

  type ColorTab = 'lab' | 'license';
  let colorTab = $state<ColorTab>('lab');

  const indexColor = (i: number): string => {
    const m = BENCHMARK_MODELS[i];
    if (!m) return '#13acf0';
    return colorTab === 'license' ? LICENSE_COLORS[m.license].color : m.labColor;
  };

  const indexPattern = (i: number) => (BENCHMARK_MODELS[i]?.noPublicApi ? ('checker' as const) : null);
  const costColor = (i: number): string => COST_MODELS[i]?.labColor ?? '#13acf0';
  const fmtUsdCost = (v: number): string => `$${v.toFixed(2)}`;
  const fmtInt = (v: number): string => String(Math.round(v));

  const licenseEntries = Object.entries(LICENSE_COLORS) as Array<[LicenseTag, { label: string; color: string }]>;
  const costShades: ReadonlyArray<{ label: string; op: number }> = [
    { label: 'Answer', op: 1 },
    { label: 'Reasoning', op: 0.83 },
    { label: 'Cache Write', op: 0.66 },
    { label: 'Cache Hit', op: 0.49 },
    { label: 'Input', op: 0.32 }
  ];

  const modelAt = (list: ReadonlyArray<BenchmarkModel>, idx: number): BenchmarkModel | undefined => list[idx];
</script>

{#snippet logoTick(list: ReadonlyArray<BenchmarkModel>, tk: XTickContext)}
  {const m = $derived(modelAt(list, tk.index))}
  <span class="bm-xtick">
    {#if m}
      <span class="bm-badge" style="background:{m.labColor}">{m.badge}</span>
    {/if}
    <span class="bm-rot" style="--ta:{tk.angle}deg">{tk.label}</span>
  </span>
{/snippet}

<section class="sub-card" data-demo="benchmark-index">
  <h2 class="sub-title">Model Benchmark Index (Per-Bar Colors, Patterns, Oblique Logos)</h2>
  <p class="sub-desc">
    Toggle bar colors between provider and license tag. Includes centered inside-bar scores, checkered bars for
    non-public APIs, upright lab emblems, and oblique X labels.
  </p>

  <div class="controls" role="group" aria-label="Color grouping">
    <button type="button" class={{ active: colorTab === 'lab' }} onclick={() => (colorTab = 'lab')}>By Lab</button>
    <button type="button" class={{ active: colorTab === 'license' }} onclick={() => (colorTab = 'license')}>
      Open Weights / Proprietary
    </button>
  </div>

  <div class="bm-legend">
    <span class="bm-leg-item"><span class="bm-checker-sw"></span> No public API</span>
    {#if colorTab === 'license'}
      {#each licenseEntries as [key, item] (key)}
        <span class="bm-leg-item">
          <span class="bm-dot" style="background:{item.color}"></span>
          {item.label}
        </span>
      {/each}
    {/if}
  </div>

  <BarChart
    data={INDEX_BAR_DATA}
    mode="column"
    height={340}
    padding={{ top: 18, right: 16, bottom: 96, left: 38 }}
    barColor={indexColor}
    barPattern={indexPattern}
    showValues={true}
    showAllTicks={true}
    tickAngle={-50}
    formatY={fmtInt}
    formatBarValue={fmtInt}
    grid={{ horizontal: true, vertical: false, dashed: true }}
    style="--cs-bar-gap: 24%"
    ariaLabel="Model quality index comparison"
  >
    {#snippet xTick(tk)}
      {@render logoTick(BENCHMARK_MODELS, tk)}
    {/snippet}
  </BarChart>
</section>

<section class="sub-card" data-demo="cost-breakdown-bars">
  <h2 class="sub-title">Cost per Task Breakdown (Provider-Tinted Stacked Shade Ramp)</h2>
  <p class="sub-desc">
    Each column inherits its provider hue while stacked token buckets step from dark Answer down to light Input, with
    top totals and auto-fit segment labels.
  </p>

  <div class="bm-legend">
    {#each costShades as sh (sh.label)}
      <span class="bm-leg-item">
        <span class="bm-dot" style="background:var(--cs-text);opacity:{sh.op}"></span>
        {sh.label}
      </span>
    {/each}
  </div>

  <BarChart
    data={COST_BAR_DATA}
    mode="stacked"
    height={340}
    padding={{ top: 24, right: 16, bottom: 96, left: 46 }}
    barColor={costColor}
    stackShade={true}
    showTotals={true}
    showValues={true}
    showAllTicks={true}
    tickAngle={-50}
    formatY={fmtUsdCost}
    formatBarValue={fmtUsdCost}
    grid={{ horizontal: true, vertical: false, dashed: true }}
    style="--cs-bar-gap: 24%"
    ariaLabel="Weighted average task cost stacked by token type"
  >
    {#snippet xTick(tk)}
      {@render logoTick(COST_MODELS, tk)}
    {/snippet}
  </BarChart>
</section>

<style>
  .bm-legend {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 14px;
    font-size: 12px;
    color: var(--cs-text-muted);
    margin-bottom: 8px;
  }
  .bm-leg-item {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .bm-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    flex: 0 0 auto;
  }
  .bm-checker-sw {
    width: 11px;
    height: 11px;
    border-radius: 2px;
    background:
      repeating-conic-gradient(rgba(255, 255, 255, 0.45) 0 25%, transparent 0 50%) 0 0 / 5px 5px,
      var(--cs-axis);
  }
  .bm-xtick {
    display: inline-flex;
    flex-direction: column;
    align-items: center;
    position: relative;
  }
  .bm-badge {
    width: 14px;
    height: 14px;
    border-radius: 3px;
    color: #fff;
    font-size: 9px;
    font-weight: 700;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    line-height: 1;
    margin-bottom: 4px;
  }
  .bm-rot {
    position: absolute;
    top: 20px;
    right: 50%;
    transform-origin: 100% 0;
    transform: rotate(var(--ta, -50deg));
    font-size: 10.5px;
    color: var(--cs-text-muted);
    white-space: nowrap;
  }
</style>
