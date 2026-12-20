<script lang="ts">
  import RadarChart from '$lib/svelte/charts/RadarChart.svelte';
  import ScatterChart from '$lib/svelte/charts/ScatterChart.svelte';

  import { RADAR_AXES, RADAR_MODELS, SCATTER_BENCHMARK_POINTS } from '../data-benchmarks.js';

  let activeFamily = $state<string | null>(null);
  let activeRadar = $state<string | null>('sol-4');

  const fmtUsdTick = (v: number): string => (v < 1 ? `$${v}` : `$${Number(v.toFixed(2))}`);
</script>

<section class="sub-card" data-demo="pareto-scatter">
  <h2 class="sub-title">Log-Scale Scatter with Pareto Frontier and Family Trajectory</h2>
  <p class="sub-desc">
    Cost per task on a logarithmic X axis versus quality index. Hover or click any point or legend item to highlight a
    provider or model family trajectory across the dotted Pareto envelope.
  </p>
  <ScatterChart
    points={SCATTER_BENCHMARK_POINTS}
    xScale="log"
    xMin={0.04}
    xMax={35}
    yMin={0}
    yMax={70}
    yTickCount={8}
    xLabel="Cost per Task (USD, Log Scale)"
    yLabel="Quality Index"
    formatX={fmtUsdTick}
    pareto={{ xGoal: 'min', yGoal: 'max', label: 'Pareto line' }}
    quadrant={{ xMin: 0.04, xMax: 1.35, yMin: 35, yMax: 70, label: 'Most attractive quadrant' }}
    grid={{ horizontal: true, vertical: false, dashed: true }}
    bind:activeFamily
    height={380}
    ariaLabel="Log-scale cost versus quality Pareto frontier"
  />
</section>

<section class="sub-card" data-demo="dense-radar">
  <h2 class="sub-title">Multi-Series Radar Profile (Hover or Click to Highlight)</h2>
  <p class="sub-desc">
    14 models layered across 8 capability axes. Background polygons dim automatically while the hovered or clicked
    legend series rises to the top layer with vertex markers.
  </p>
  <RadarChart
    axes={RADAR_AXES}
    series={RADAR_MODELS}
    min={0}
    max={100}
    levels={4}
    size={420}
    bind:activeId={activeRadar}
    ariaLabel="Multi-model capability radar chart"
  />
</section>
