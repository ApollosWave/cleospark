<script lang="ts">
  import type { TooltipContext } from '$lib/core/types.js';
  import MetricHeader from '$lib/svelte/MetricHeader.svelte';
  import BarChart from '$lib/svelte/charts/BarChart.svelte';
  import type { GridProp } from '$lib/svelte/grid.js';

  import {
    DEPLOY_ANNOTATIONS,
    MIX_CARDS,
    MONTH_TICKS,
    PCT_TICKS,
    SUBPARTS_DATA,
    SUBPARTS_OVERALL_LCP_S,
    WEEKLY_METRICS,
    WEEK_WINDOWS,
    metricThresholds,
    type MetricCardSpec
  } from '../data-metric-cards.js';

  type GridStyle = 'knockout' | 'back' | 'dashed' | 'both' | 'off';

  let gridStyle = $state<GridStyle>('knockout');
  let ySide = $state<'right' | 'left'>('right');
  let showThLines = $state(false);
  let showAnns = $state(false);
  let showTracks = $state(true);
  let barRadius = $state(0);

  const gridProp = $derived<GridProp>(
    gridStyle === 'off'
      ? false
      : gridStyle === 'knockout'
        ? { horizontal: true, layer: 'front', color: 'var(--cs-bg)' }
        : gridStyle === 'dashed'
          ? { horizontal: true, dashed: true }
          : gridStyle === 'both'
            ? { horizontal: true, vertical: true }
            : { horizontal: true, layer: 'back' }
  );

  const cardPad = $derived(
    ySide === 'right'
      ? { top: showAnns ? 18 : 8, right: 44, bottom: 22, left: 4 }
      : { top: showAnns ? 18 : 8, right: 6, bottom: 22, left: 44 }
  );
  const anns = $derived(showAnns ? DEPLOY_ANNOTATIONS : []);

  const bandOf = (m: MetricCardSpec, val: number): 'good' | 'warn' | 'poor' =>
    val < m.goodMax ? 'good' : val < m.poorMin ? 'warn' : 'poor';
</script>

{#snippet bucketRows(m: MetricCardSpec, b: MetricCardSpec['buckets'][number], band: 'good' | 'warn' | 'poor')}
  <div class="mc-bkt">
    <div class={[band === 'good' && 'is-act']}>
      <span><i class="mc-dot is-good"></i>{m.goodLabel} {m.goodRule}</span><span>{b.good.toFixed(1)}%</span>
    </div>
    <div class={[band === 'warn' && 'is-act']}>
      <span><i class="mc-dot is-warn"></i>{m.warnLabel}</span><span>{b.warn.toFixed(1)}%</span>
    </div>
    <div class={[band === 'poor' && 'is-act']}>
      <span><i class="mc-dot is-poor"></i>{m.poorLabel} {m.poorRule}</span><span>{b.poor.toFixed(1)}%</span>
    </div>
  </div>
{/snippet}

{#snippet metricTip(m: MetricCardSpec, active: TooltipContext | null)}
  {#if active}
    {const i = $derived(active.pointIndex)}
    {const val = $derived(m.values[i] ?? 0)}
    {const band = $derived(bandOf(m, val))}
    <div class="mc-tip">
      <div class="mc-tip-head">
        <span class="mc-tip-title"><i class="mc-tag is-{band}">{m.tag}</i> {m.title}</span>
        <span class="mc-tip-date">{active.x}</span>
      </div>
      <div class="mc-tip-body">
        <strong class="mc-tip-val">{m.fmt(val)}</strong>
        {@render bucketRows(m, m.buckets[i], band)}
      </div>
      <div class="mc-tip-foot">28-day window: {WEEK_WINDOWS[i]}</div>
    </div>
  {/if}
{/snippet}

<section class="sub-card" data-demo="weekly-metric-cards">
  <h2 class="sub-title">Customizable Weekly Metric and Breakdown Cards</h2>
  <p class="sub-desc">
    Composable BarChart cards with CleoSpark palette tokens, right-or-left colored threshold ticks, front knockout
    gridlines, column tracks, missing-week gaps, and custom dark tooltips.
  </p>

  <div class="controls">
    <div class="controls-group" role="group" aria-label="Grid style">
      <span class="controls-label">Grid</span>
      {#each [
        ['knockout', 'Knockout'],
        ['back', 'Back'],
        ['dashed', 'Dashed'],
        ['both', 'Both'],
        ['off', 'Off']
      ] as [id, lbl] (id)}
        <button type="button" class={{ active: gridStyle === id }} onclick={() => (gridStyle = id as GridStyle)}>
          {lbl}
        </button>
      {/each}
    </div>
    <span class="controls-sep" aria-hidden="true"></span>
    <div class="controls-group" role="group" aria-label="Y axis side">
      <span class="controls-label">Y-Axis</span>
      <button type="button" class={{ active: ySide === 'right' }} onclick={() => (ySide = 'right')}>Right</button>
      <button type="button" class={{ active: ySide === 'left' }} onclick={() => (ySide = 'left')}>Left</button>
    </div>
    <span class="controls-sep" aria-hidden="true"></span>
    <div class="controls-group" role="group" aria-label="Threshold lines">
      <span class="controls-label">Thresholds</span>
      <button type="button" class={{ active: !showThLines }} onclick={() => (showThLines = false)}>Ticks only</button>
      <button type="button" class={{ active: showThLines }} onclick={() => (showThLines = true)}>Dashed lines</button>
    </div>
    <span class="controls-sep" aria-hidden="true"></span>
    <div class="controls-group" role="group" aria-label="Bar radius">
      <span class="controls-label">Radius</span>
      {#each [0, 3] as r (r)}
        <button type="button" class={{ active: barRadius === r }} onclick={() => (barRadius = r)}>{r}px</button>
      {/each}
    </div>
    <span class="controls-sep" aria-hidden="true"></span>
    <label class="toggle">
      <input type="checkbox" bind:checked={showTracks}>
      Tracks
    </label>
    <label class="toggle">
      <input type="checkbox" bind:checked={showAnns}>
      Deploy markers
    </label>
  </div>

  <div class="mc-grid">
    {#each WEEKLY_METRICS as m (m.id)}
      {const last = $derived(m.values[m.values.length - 1])}
      {const bkt = $derived(m.buckets[m.buckets.length - 1])}
      {const band = $derived(bandOf(m, last))}
      <article class="mc-card" data-metric={m.id}>
        <div class="mc-head">
          <span class="mc-tag is-{band}">{m.tag}</span>
          <MetricHeader title={m.title} description={m.desc} formula={m.formula} class="mc-mh" />
        </div>
        <div class="mc-kpi-row">
          <strong class="mc-kpi">{m.fmt(last)}</strong>
          {@render bucketRows(m, bkt, band)}
        </div>
        <BarChart
          data={m.data}
          mode="column"
          colorMode="threshold"
          thresholds={metricThresholds(m, showThLines)}
          annotations={anns}
          grid={gridProp}
          {showTracks}
          {barRadius}
          gap="18%"
          opacity={0.84}
          height={136}
          padding={cardPad}
          showLegend={false}
          xAxis={{ ticks: MONTH_TICKS, tickMarks: true }}
          yAxis={{ position: ySide, min: 0, max: m.yMax, ticks: m.yTicks, tickMarks: true }}
          formatY={m.fmt}
          ariaLabel="{m.title} 38-week history"
        >
          {#snippet tooltip(active)}
            {@render metricTip(m, active)}
          {/snippet}
        </BarChart>
      </article>
    {/each}
  </div>

  <div class="mc-split">
    {#each MIX_CARDS as card (card.id)}
      <article class="mc-card" data-metric={card.id}>
        <MetricHeader title={card.title} description={card.desc} formula={card.formula} class="mc-mh" />
        <div class="mc-mix-list">
          {#each card.rows as row (row.label)}
            <div class="mc-mix-row">
              <span>{row.label}</span>
              <span class="mc-mix-bar" style="width:{row.w}px;background:{row.bg}"></span>
              <strong>{row.pct}</strong>
            </div>
          {/each}
        </div>
        <BarChart
          data={card.data}
          mode="stacked"
          stackMode="percent"
          annotations={anns}
          grid={gridProp}
          {showTracks}
          {barRadius}
          gap="16%"
          opacity={0.86}
          height={152}
          padding={cardPad}
          showLegend={false}
          xAxis={{ ticks: MONTH_TICKS, tickMarks: true }}
          yAxis={{ position: ySide, min: 0, max: 100, ticks: PCT_TICKS, tickMarks: true }}
          formatY={(v) => `${Math.round(v)}%`}
          formatTooltipValue={(v) => `${v.toFixed(1)}%`}
          ariaLabel={card.aria}
        />
      </article>
    {/each}

    <article class="mc-card mc-wide" data-metric="lcp-subparts">
      <MetricHeader
        title="LCP Image Subparts"
        description="Stacked p75 loading stages (TTFB, load delay, load duration, render delay) with overall LCP caps overlaid via children(ctx)."
        formula="ttfb + load_delay + load_duration + render_delay"
        class="mc-mh"
      />
      <BarChart
        data={SUBPARTS_DATA}
        mode="stacked"
        annotations={anns}
        grid={gridProp}
        {showTracks}
        {barRadius}
        gap="16%"
        opacity={0.86}
        height={170}
        padding={cardPad}
        showLegend={true}
        xAxis={{ ticks: MONTH_TICKS, tickMarks: true }}
        yAxis={{
          position: ySide,
          min: 0,
          max: 4.0,
          ticks: [
            { value: 0, label: '0.0s' },
            { value: 2.5, label: '2.5s', color: 'var(--cs-warn, #f59e0b)' },
            { value: 4.0, label: '4.0s', color: 'var(--cs-poor, #c93b3b)' }
          ],
          tickMarks: true
        }}
        formatY={(v) => `${v.toFixed(1)}s`}
        ariaLabel="Weekly LCP image subparts stacked breakdown"
      >
        {#snippet children(ctx)}
          {const step = $derived(
            ctx.xNums.length > 1 ? Math.abs(ctx.xScale(ctx.xNums[1]) - ctx.xScale(ctx.xNums[0])) : 2.5
          )}
          {const capW = $derived(step * 0.82)}
          <svg class="mc-caps" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            {#each SUBPARTS_OVERALL_LCP_S as lcp, idx (idx)}
              {const cx = $derived(ctx.xScale(ctx.xNums[idx]))}
              {const cy = $derived(ctx.yScale(lcp))}
              <line
                x1={cx - capW / 2}
                x2={cx + capW / 2}
                y1={cy}
                y2={cy}
                stroke="var(--cs-series-2, #10b981)"
                stroke-width="2"
                vector-effect="non-scaling-stroke"
              />
            {/each}
          </svg>
        {/snippet}
        {#snippet tooltip(active)}
          {#if active?.mode === 'slice'}
            {const idx = $derived(active.pointIndex)}
            {const maxMs = $derived(Math.max(1, ...active.items.map((it) => it.y * 1000)))}
            <div class="mc-tip mc-tip-sub">
              <div class="mc-tip-head">
                <span class="mc-tip-title">LCP Image Subparts</span>
                <span class="mc-tip-date">{active.x}</span>
              </div>
              <div class="mc-sub-rows">
                {#each active.items as it (it.series.id)}
                  {const ms = $derived(Math.round(it.y * 1000))}
                  <div class="mc-sub-row">
                    <span>{it.series.label}</span>
                    <span class="mc-sub-bar-wrap">
                      <i style="width:{Math.max(4, (ms / maxMs) * 100)}%;background:{it.series.color}"></i>
                    </span>
                    <strong>{ms}ms</strong>
                  </div>
                {/each}
              </div>
              <div class="mc-tip-foot">
                Overall LCP p75: <strong>{Math.round((SUBPARTS_OVERALL_LCP_S[idx] ?? 0) * 1000)}ms</strong> ·
                {WEEK_WINDOWS[idx]}
              </div>
            </div>
          {/if}
        {/snippet}
      </BarChart>
    </article>
  </div>
</section>

<style>
  .mc-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(290px, 1fr));
    gap: 14px;
    margin-bottom: 16px;
  }
  .mc-split {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 14px;
  }
  .mc-wide {
    grid-column: 1 / -1;
  }
  .mc-card {
    border: 1px solid var(--cs-grid);
    border-radius: 6px;
    background: var(--cs-bg);
    padding: 12px 14px 10px;
  }
  .mc-head {
    display: flex;
    align-items: center;
    gap: 7px;
  }
  :global(.cs-mh.mc-mh) {
    margin-bottom: 0;
  }
  .mc-tag {
    display: inline-block;
    padding: 1px 5px;
    border-radius: 3px;
    font:
      700 10px / 1.4 ui-monospace,
      SFMono-Regular,
      Menlo,
      monospace;
    color: #fff;
    font-style: normal;
  }
  .mc-tag.is-good,
  .mc-dot.is-good {
    background: var(--cs-series-2, #10b981);
  }
  .mc-tag.is-warn,
  .mc-dot.is-warn {
    background: var(--cs-warn, #f59e0b);
  }
  .mc-tag.is-poor,
  .mc-dot.is-poor {
    background: var(--cs-poor, #c93b3b);
  }
  .mc-kpi-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    margin: 8px 0 6px;
  }
  .mc-kpi {
    font-size: 26px;
    font-weight: 700;
    letter-spacing: -0.02em;
    font-variant-numeric: tabular-nums;
    color: var(--cs-text);
  }
  .mc-bkt {
    display: flex;
    flex-direction: column;
    gap: 2px;
    font-size: 11px;
    font-variant-numeric: tabular-nums;
    min-width: 126px;
    color: var(--cs-text-muted);
  }
  .mc-bkt > div {
    display: flex;
    justify-content: space-between;
    gap: 10px;
  }
  .mc-bkt > div.is-act {
    font-weight: 600;
    color: var(--cs-text);
  }
  .mc-dot {
    display: inline-block;
    width: 6px;
    height: 6px;
    border-radius: 1px;
    margin-right: 5px;
    vertical-align: 1px;
  }
  .mc-mix-list {
    display: flex;
    flex-direction: column;
    gap: 5px;
    margin: 8px 0 10px;
    font-size: 12px;
    font-variant-numeric: tabular-nums;
  }
  .mc-mix-row {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .mc-mix-row > span:first-child {
    min-width: 58px;
    color: var(--cs-text-muted);
  }
  .mc-mix-bar {
    display: inline-block;
    height: 11px;
    border-radius: 2px;
  }
  .mc-caps {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
  }
  .mc-tip {
    width: 262px;
    display: flex;
    flex-direction: column;
    gap: 8px;
    font-variant-numeric: tabular-nums;
  }
  .mc-tip-sub {
    width: 326px;
  }
  .mc-tip-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    font-size: 11.5px;
  }
  .mc-tip-title {
    font-weight: 600;
  }
  .mc-tip-date {
    opacity: 0.72;
  }
  .mc-tip-body {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }
  .mc-tip-val {
    font-size: 24px;
    font-weight: 700;
    line-height: 1.1;
  }
  .mc-tip .mc-bkt {
    color: rgba(248, 250, 252, 0.72);
  }
  .mc-tip .mc-bkt > div.is-act {
    color: #fff;
  }
  .mc-sub-rows {
    display: flex;
    flex-direction: column;
    gap: 5px;
    font-size: 11.5px;
  }
  .mc-sub-row {
    display: grid;
    grid-template-columns: 146px 1fr 44px;
    align-items: center;
    gap: 8px;
    white-space: nowrap;
  }
  .mc-sub-bar-wrap {
    display: block;
    height: 8px;
    background: rgba(255, 255, 255, 0.1);
    border-radius: 2px;
    overflow: hidden;
  }
  .mc-sub-bar-wrap i {
    display: block;
    height: 100%;
    border-radius: 2px;
  }
  .mc-sub-row strong {
    text-align: right;
  }
  .mc-tip-foot {
    font-size: 11px;
    opacity: 0.74;
    border-top: 1px solid rgba(255, 255, 255, 0.12);
    padding-top: 6px;
  }
  @media (max-width: 780px) {
    .mc-split {
      grid-template-columns: 1fr;
    }
  }
</style>
