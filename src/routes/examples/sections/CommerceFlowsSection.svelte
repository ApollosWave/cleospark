<script lang="ts">
  import CohortGrid from '$lib/svelte/charts/CohortGrid.svelte';
  import FunnelChart, { type FunnelScale } from '$lib/svelte/charts/FunnelChart.svelte';
  import LineageGraph from '$lib/svelte/charts/LineageGraph.svelte';
  import SankeyChart from '$lib/svelte/charts/SankeyChart.svelte';

  import { lineageData } from '../data-extra.js';
  import { cohortRows, funnelStages } from '../data-more.js';
  import { sankeyData, steepFunnelStages } from '../data-telemetry.js';

  interface Props {
    slug: 'cohort-retention' | 'vertical-funnel' | 'flows-lineage';
  }

  let { slug }: Props = $props();

  let cohortHover = $state('Hover a cell to inspect cohort percentage.');
  let funnelOrient = $state<'vertical' | 'horizontal'>('vertical');
  let funnelScale = $state<FunnelScale>('auto');
</script>

{#if slug === 'cohort-retention'}
  <p class="hint">{cohortHover}</p>
  <CohortGrid
    rows={cohortRows}
    summaryLabel="All cohorts"
    autoScale={true}
    decimals={2}
    onCellHover={(info) => {
      if (!info) cohortHover = 'Hover a cell to inspect cohort percentage.';
      else {
        const rowName = info.isSummary ? 'All cohorts' : (info.row?.label ?? 'Cohort');
        cohortHover = `${rowName}, Month ${info.periodIndex}: ${info.value.toFixed(2)}%`;
      }
    }}
  />
{:else if slug === 'vertical-funnel'}
  <div class="section-stack">
    <section class="sub-card" data-demo="standard-funnel">
      <h2 class="sub-title">Checkout Conversion Funnel</h2>
      <p class="sub-desc">Stepped vertical columns or horizontal stage bars with Reached and Dropped tooltips.</p>
      <div class="controls">
        <button
          type="button"
          class={{ active: funnelOrient === 'vertical' }}
          onclick={() => (funnelOrient = 'vertical')}
        >
          Vertical stepped
        </button>
        <button
          type="button"
          class={{ active: funnelOrient === 'horizontal' }}
          onclick={() => (funnelOrient = 'horizontal')}
        >
          Horizontal bars
        </button>
      </div>
      <FunnelChart
        data={funnelStages}
        orientation={funnelOrient}
        height={240}
        formatValue={(v) => v.toLocaleString('en-US')}
      />
    </section>

    <section class="sub-card" data-demo="steep-log-funnel">
      <h2 class="sub-title">Steep Drop-Off (Adaptive Log Scale)</h2>
      <p class="sub-desc">
        When conversion drops past 20:1 (120,000 to 185), auto log scaling keeps the final stages legible instead of 1px
        slivers.
      </p>
      <div class="controls">
        <button type="button" class={{ active: funnelScale === 'auto' }} onclick={() => (funnelScale = 'auto')}>
          Auto (Log)
        </button>
        <button type="button" class={{ active: funnelScale === 'linear' }} onclick={() => (funnelScale = 'linear')}>
          Linear
        </button>
      </div>
      <FunnelChart
        data={steepFunnelStages}
        orientation={funnelOrient}
        scale={funnelScale}
        height={220}
        formatValue={(v) => v.toLocaleString('en-US')}
      />
    </section>
  </div>
{:else if slug === 'flows-lineage'}
  <div class="section-stack">
    <section class="sub-card" data-demo="sankey-flow">
      <h2 class="sub-title">Sankey Flow Diagram</h2>
      <p class="sub-desc">Multi-column acyclic flow layout with upstream and downstream path highlighting.</p>
      <SankeyChart data={sankeyData} formatValue={(v) => v.toLocaleString('en-US')}>
        {#snippet tooltip(ctx)}
          <div class="dark-tip">
            <strong>{ctx.source.label} to {ctx.target.label}</strong>
            <div>{ctx.value.toLocaleString('en-US')} visits</div>
            <div>{ctx.pctOfSource.toFixed(1)}% of source</div>
            <div>{ctx.pctOfTotal.toFixed(1)}% of total</div>
          </div>
        {/snippet}
      </SankeyChart>
    </section>

    <section class="sub-card" data-demo="lineage-dag">
      <h2 class="sub-title">Staged Lineage DAG</h2>
      <p class="sub-desc">Columnar release pipeline cards with Bezier status wires and full ancestry tracing.</p>
      <LineageGraph data={lineageData} colWidth={180} colGap={34} ariaLabel="Release pipeline lineage DAG" />
    </section>
  </div>
{/if}
