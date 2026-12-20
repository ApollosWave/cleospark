<script lang="ts">
  import worldPaths from '$lib/map/world-110m.json';
  import TraceWaterfall from '$lib/svelte/charts/TraceWaterfall.svelte';
  import WorldMap from '$lib/svelte/charts/WorldMap.svelte';

  import { traceSpans, worldMapData } from '../data-telemetry.js';
</script>

<div class="section-stack">
  <section class="sub-card" data-demo="trace-waterfall">
    <h2 class="sub-title">Trace Span Waterfall</h2>
    <p class="sub-desc">Collapsible parent-child request spans with duration bars and expandable metadata.</p>
    <TraceWaterfall spans={traceSpans} showDetails={true} collapsible={true} ariaLabel="Request span waterfall" />
  </section>

  <section class="sub-card" data-demo="world-choropleth">
    <h2 class="sub-title">World Choropleth Map</h2>
    <p class="sub-desc">Pre-projected SVG world map with zero runtime geo math and a collapsible data table.</p>
    <WorldMap
      paths={worldPaths}
      data={worldMapData}
      collapsibleTable={true}
      ariaLabel="Visits by country (synthetic)"
    />
  </section>
</div>
