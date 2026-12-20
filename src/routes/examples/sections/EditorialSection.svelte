<script lang="ts">
  import type { ColumnarData } from '$lib/core/types.js';
  import A11yTable from '$lib/svelte/A11yTable.svelte';
  import LineChart from '$lib/svelte/charts/LineChart.svelte';
  import CohortPyramid, { type PyramidMode } from '$lib/svelte/charts/CohortPyramid.svelte';
  import TreemapChart from '$lib/svelte/charts/TreemapChart.svelte';

  import { ecommerceBuyerRecords, saasVintageRecords } from '../data-cohorts.js';
  import { editorialCharts } from '../data-editorial.js';
  import { diskTreemapData, populationRecords, treemapData } from '../data-extra.js';
  import { spaghettiData } from '../data.js';
  import { fmtMonthX, fmtUsd } from '../formatters.js';
  import ParetoRadarSection from './ParetoRadarSection.svelte';

  interface Props {
    slug: 'seasonal-editorial' | 'cohort-pyramid' | 'spaghetti-highlight' | 'zoomable-treemap';
  }

  let { slug }: Props = $props();
  let spaghettiQuery = $state('');
  let pyramidMode = $state<PyramidMode>('overlay');
  let ecomPinned = $state<number | null>(2021);
  let treemapDepth = $state(3);
  let treemapGap = $state(4);

  const filteredSpaghetti = $derived.by<ColumnarData>(() => {
    const q = spaghettiQuery.trim().toLowerCase();
    if (!q) return spaghettiData;
    return {
      x: spaghettiData.x,
      series: spaghettiData.series.filter((s) => (s.label ?? s.id).toLowerCase().includes(q))
    };
  });
</script>

{#if slug === 'seasonal-editorial'}
  <div class="ed-stack">
    {#each editorialCharts as ch (ch.id)}
      <div class="sub-card ed-card">
        <LineChart
          data={ch.data}
          height={320}
          padding={{ top: 28, right: 18, bottom: 30, left: 68 }}
          showReadout={false}
          showLegend={false}
          xAxis={{ tickCount: 7, grid: true, format: (v) => String(Math.floor(Number(v))) }}
          yAxis={{ min: ch.yMin, max: ch.yMax, tickCount: ch.yTickCount, grid: true }}
          formatX={fmtMonthX}
          formatY={ch.formatTick}
          ariaLabel="{ch.title} synthetic monthly trend"
        >
          <div class="ed-head">
            <h2>{ch.title}</h2>
            <div class="ed-key">
              <span><i class="ed-dot"></i> {ch.rawLabel}</span>
              <span><i class="ed-dash" style="background: {ch.color}"></i> {ch.trendLabel}</span>
            </div>
          </div>
          <div class="ed-latest">{ch.latestText} &rarr;</div>
          {#if ch.ssrNote}
            <div class="ed-ssr">{ch.ssrNote}</div>
          {/if}
          {#snippet tooltip(ctx)}
            {#if ctx?.mode === 'slice' && ctx.items.length > 0}
              <div class="ed-tip">
                <strong class="ed-tip-val">{ch.formatTip(ctx.items[0].y)}</strong>
                <span class="ed-tip-sub">{fmtMonthX(ctx.x)}</span>
                {#if ctx.items[1]}
                  <span class="ed-tip-trend">{ch.trendLabel}: {ch.formatTip(ctx.items[1].y)}</span>
                {/if}
              </div>
            {/if}
          {/snippet}
        </LineChart>
        <A11yTable
          data={ch.data}
          caption="{ch.title} synthetic monthly trend"
          formatX={fmtMonthX}
          formatY={ch.formatTip}
          collapsible={true}
        />
      </div>
    {/each}
  </div>
{:else if slug === 'cohort-pyramid'}
  <div class="section-stack">
    <section class="sub-card" data-demo="demographics-pyramid">
      <h2 class="sub-title">National Demographics (1950 to 2040)</h2>
      <p class="sub-desc">
        Age cohorts sliding across nine decades. Click any bar to track a birth cohort or switch between overlay and
        stacked totals.
      </p>
      <div class="controls">
        <div class="controls-group" role="group" aria-label="Bar display mode">
          <button
            type="button"
            class={{ active: pyramidMode === 'overlay' }}
            aria-pressed={pyramidMode === 'overlay'}
            onclick={() => (pyramidMode = 'overlay')}
          >
            Overlay
          </button>
          <button
            type="button"
            class={{ active: pyramidMode === 'stacked' }}
            aria-pressed={pyramidMode === 'stacked'}
            onclick={() => (pyramidMode = 'stacked')}
          >
            Stacked
          </button>
        </div>
      </div>
      <CohortPyramid
        records={populationRecords}
        groupALabel="Cohort A"
        groupBLabel="Cohort B"
        initialYear={2030}
        mode={pyramidMode}
        height={340}
        ariaLabel="Spring-animated cohort pyramid"
      />
    </section>

    <section class="sub-card" data-demo="saas-vintages">
      <h2 class="sub-title">SaaS Revenue Vintages by Tenure (2020 to 2028)</h2>
      <p class="sub-desc">
        Annual recurring revenue by signup vintage as Self-Serve churns and Enterprise expands with tenure.
      </p>
      <CohortPyramid
        records={saasVintageRecords}
        groupALabel="Self-Serve"
        groupBLabel="Enterprise"
        groupAColor="var(--cs-series-1, #13acf0)"
        groupBColor="var(--cs-series-3, #0d9488)"
        ageStep={1}
        initialYear={2026}
        mode="stacked"
        height={300}
        formatAge={(a, z) => (z ? 'New' : `${a} yr`)}
        formatY={(v) => `$${(v / 1000).toFixed(0)}k`}
        formatTooltipValue={(v) => `$${v.toLocaleString('en-US')}`}
        ariaLabel="SaaS revenue vintages by tenure"
      />
    </section>

    <section class="sub-card" data-demo="ecommerce-buyers">
      <h2 class="sub-title">E-Commerce Repeat Buyers by Acquisition Year (2018 to 2027)</h2>
      <p class="sub-desc">
        Active repeat buyers split by channel. The 2021 acquisition cohort starts pinned so you can watch it slide
        across years.
      </p>
      <CohortPyramid
        records={ecommerceBuyerRecords}
        groupALabel="Mobile"
        groupBLabel="Desktop"
        groupAColor="var(--cs-series-4, #f59e0b)"
        groupBColor="var(--cs-series-5, #2a6f97)"
        ageStep={1}
        initialYear={2025}
        bind:pinnedBirth={ecomPinned}
        height={300}
        formatAge={(a, z) => (z ? 'New' : `Yr ${a}`)}
        formatY={(v) => `${(v / 1000).toFixed(0)}k`}
        formatTooltipValue={(v) => `${v.toLocaleString('en-US')} buyers`}
        ariaLabel="E-commerce repeat buyers by acquisition year"
      />
    </section>
  </div>
{:else if slug === 'spaghetti-highlight'}
  <div class="section-stack">
    <section class="sub-card" data-demo="spaghetti-180">
      <h2 class="sub-title">180-Line Spaghetti Highlight</h2>
      <p class="sub-desc">Passive multi-series trajectories with quadtree nearest-line hover promotion.</p>
      <div class="controls">
        <input
          class="sp-filter"
          type="search"
          bind:value={spaghettiQuery}
          placeholder="Type to filter"
          aria-label="Filter trajectories by name"
        />
        <span class="hint-inline">{filteredSpaghetti.series.length} of {spaghettiData.series.length} trajectories</span>
      </div>
      <LineChart
        data={filteredSpaghetti}
        spaghetti={true}
        height={360}
        yAxis={{ softMin: 20, softMax: 85 }}
        formatX={(v) => String(v)}
        formatY={(v) => v.toFixed(0)}
        ariaLabel="180 synthetic life-expectancy trajectories"
      >
        {#snippet tooltip(ctx)}
          {#if ctx?.mode === 'point'}
            <div class="ed-tip">
              <strong class="ed-tip-val">{ctx.series.label ?? ctx.series.id}</strong>
              <span class="ed-tip-sub">{ctx.x}: {ctx.y.toFixed(2)} years</span>
            </div>
          {/if}
        {/snippet}
      </LineChart>
    </section>

    <ParetoRadarSection />
  </div>
{:else if slug === 'zoomable-treemap'}
  <div class="section-stack">
    <section class="sub-card" data-demo="disk-treemap">
      <h2 class="sub-title">Workspace Disk Usage (3-Level Nested)</h2>
      <p class="sub-desc">
        Headered nested groups with hatched reclaimable caches, depth control, and click-to-zoom. Press Escape or use
        the breadcrumbs to step back out.
      </p>
      <div class="controls">
        <div class="controls-group" role="group" aria-label="Visible depth">
          <span class="controls-label">Depth</span>
          {#each [1, 2, 3] as d (d)}
            <button
              type="button"
              class={{ active: treemapDepth === d }}
              aria-pressed={treemapDepth === d}
              onclick={() => (treemapDepth = d)}
            >
              {d}
            </button>
          {/each}
        </div>
        <span class="controls-sep" aria-hidden="true"></span>
        <div class="controls-group" role="group" aria-label="Tile gap">
          <span class="controls-label">Gap</span>
          {#each [2, 4, 8] as g (g)}
            <button
              type="button"
              class={{ active: treemapGap === g }}
              aria-pressed={treemapGap === g}
              onclick={() => (treemapGap = g)}
            >
              {g}px
            </button>
          {/each}
        </div>
      </div>
      <TreemapChart
        data={diskTreemapData}
        maxDepth={treemapDepth}
        showLegend={true}
        hatchLabel="Reclaimable"
        height={420}
        style="--cs-treemap-gap: {treemapGap}px"
        formatValue={(v) => `${v.toFixed(0)} GiB`}
        ariaLabel="Workspace disk usage zoomable treemap"
      />
    </section>

    <section class="sub-card" data-demo="catalog-treemap">
      <h2 class="sub-title">Catalog Revenue Breakdown</h2>
      <p class="sub-desc">
        Two-level revenue hierarchy showing both category totals and leaf shares right at root level.
      </p>
      <TreemapChart
        data={treemapData}
        maxDepth={2}
        showLegend={true}
        height={360}
        formatValue={fmtUsd}
        ariaLabel="Catalog revenue zoomable treemap"
      />
    </section>
  </div>
{/if}

<style>
  .ed-stack {
    display: grid;
    gap: 20px;
  }

  .ed-card {
    padding: 18px 20px 14px;
  }

  .ed-head {
    position: absolute;
    left: 3%;
    top: 6%;
    pointer-events: none;
  }

  .ed-head h2 {
    margin: 0 0 4px;
    font-size: clamp(17px, 2.2vw, 22px);
    font-weight: 400;
    letter-spacing: -0.015em;
    color: var(--cs-text);
    line-height: 1.15;
  }

  .ed-key {
    display: flex;
    align-items: center;
    gap: 14px;
    font-size: 12px;
    color: var(--cs-text-muted);
  }

  .ed-key span {
    display: inline-flex;
    align-items: center;
    gap: 5px;
  }

  .ed-dot {
    display: inline-block;
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: #94a3b8;
  }

  .ed-dash {
    display: inline-block;
    width: 12px;
    height: 2px;
    background: var(--cs-series-1);
    border-radius: 1px;
  }

  .ed-latest {
    position: absolute;
    right: 1%;
    top: -16px;
    font-size: 12px;
    color: var(--cs-text-muted);
    font-variant-numeric: tabular-nums;
    pointer-events: none;
  }

  .ed-ssr {
    position: absolute;
    right: 3%;
    bottom: 8%;
    max-width: 24ch;
    text-align: right;
    font-size: 12px;
    font-style: italic;
    color: var(--cs-text-muted);
    opacity: 0.78;
    pointer-events: none;
  }

  .ed-tip {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 120px;
  }

  .ed-tip-val {
    font-size: 15px;
    font-weight: 700;
    line-height: 1.2;
  }

  .ed-tip-sub {
    font-size: 12px;
    opacity: 0.85;
  }

  .ed-tip-trend {
    font-size: 11px;
    opacity: 0.72;
    margin-top: 2px;
  }

  .sp-filter {
    padding: 6px 10px;
    min-width: 240px;
    border: 1px solid var(--cs-grid);
    border-radius: 6px;
    background: var(--cs-bg);
    color: var(--cs-text);
    font: inherit;
    font-size: 13px;
  }

  .sp-filter:focus {
    outline: 2px solid var(--cs-series-1);
    outline-offset: 1px;
  }
</style>
