<script lang="ts">
  import ChartSkeleton, { type SkeletonKind } from '$lib/svelte/ChartSkeleton.svelte';
  import MetricHeader from '$lib/svelte/MetricHeader.svelte';
  import TrendIndicator from '$lib/svelte/TrendIndicator.svelte';
  import SparkBar from '$lib/svelte/charts/SparkBar.svelte';
  import SparkFunnel from '$lib/svelte/charts/SparkFunnel.svelte';

  import { steepFunnelStages } from '../data-telemetry.js';

  let skelKind = $state<SkeletonKind>('line');
  const SKEL_KINDS: readonly SkeletonKind[] = ['line', 'bar', 'donut', 'funnel', 'spark', 'normalized'];
</script>

<section class="sub-card" data-demo="spark-bar-funnel">
  <h2 class="sub-title">SparkBar, SparkFunnel and Inverted Delta</h2>
  <p class="sub-desc">
    Inline column sparkbars with target lines, miniature log-scaled funnels, and lower-is-better trend indicators.
  </p>
  <div class="extras-grid">
    <div class="extras-card">
      <SparkBar
        values={[42, 58, 51, 74, 66, 82, 79, 91, 88, 95]}
        targetLine={75}
        compact={true}
        width={110}
        height={32}
        stroke="var(--cs-series-1, #13acf0)"
        label="Daily orders (target 75)"
        value={95}
        previous={82}
        showDelta={true}
      />
    </div>
    <div class="extras-card">
      <SparkBar
        values={[340, 310, 295, 280, 260, 245, 232, 220, 214, 198]}
        targetLine={250}
        compact={true}
        invertDelta={true}
        width={110}
        height={32}
        stroke="var(--cs-series-3, #0d9488)"
        label="API p95 latency (lower is better)"
        value={198}
        previous={245}
        showDelta={true}
        formatValue={{ kind: 'duration-ms', decimals: 0 }}
      />
    </div>
    <div class="extras-card sf-card">
      <div class="sf-head">
        <span class="sf-lbl">Checkout funnel (120k to 185)</span>
        <TrendIndicator value={9.2} label="vs prior" />
      </div>
      <div class="sf-row">
        <strong class="sf-val">0.15%</strong>
        <SparkFunnel data={steepFunnelStages} width={116} height={34} formatValue={(v) => v.toLocaleString('en-US')} />
      </div>
    </div>
  </div>
  <div class="trend-strip">
    <MetricHeader
      title="Error rate"
      value="0.42%"
      delta={-18.4}
      invertDelta={true}
      subtitle="invertDelta={true} colors negative drops green"
      description="Share of 5xx responses over total requests."
      formula="errors_5xx / requests * 100"
    />
    <div class="trend-pills">
      <TrendIndicator value={14.2} label="Revenue" />
      <TrendIndicator value={-22.5} invert={true} label="Latency (inverted)" />
      <TrendIndicator value={6.8} invert={true} label="Bounce rate (inverted)" />
      <TrendIndicator value={0} label="Flat" />
    </div>
  </div>
</section>

<section class="sub-card" data-demo="chart-skeletons">
  <h2 class="sub-title">ChartSkeleton Loading Placeholders</h2>
  <p class="sub-desc">Standalone zero-SVG loading skeletons that pause automatically under prefers-reduced-motion.</p>
  <div class="controls">
    <div class="controls-group" role="group" aria-label="Skeleton shape">
      {#each SKEL_KINDS as k (k)}
        <button type="button" class={{ active: skelKind === k }} onclick={() => (skelKind = k)}>
          {k}
        </button>
      {/each}
    </div>
  </div>
  <div class="skel-stage">
    <ChartSkeleton kind={skelKind} height={skelKind === 'spark' ? 40 : skelKind === 'normalized' ? 48 : 160} />
  </div>
</section>

<style>
  .extras-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(230px, 1fr));
    gap: 12px;
    margin-bottom: 16px;
  }
  .extras-card {
    border: 1px solid var(--cs-grid);
    border-radius: 6px;
    padding: 12px;
    background: var(--cs-surface);
  }
  .sf-card {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .sf-head,
  .sf-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  .sf-lbl {
    font-size: 12px;
    color: var(--cs-text-muted);
  }
  .sf-val {
    font-size: 15px;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }
  .trend-strip {
    border-top: 1px solid var(--cs-grid);
    padding-top: 14px;
  }
  .trend-pills {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 18px;
  }
  .skel-stage {
    border: 1px solid var(--cs-grid);
    border-radius: 6px;
    padding: 12px;
    background: var(--cs-surface);
  }
</style>
