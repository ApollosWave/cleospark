<script lang="ts">
  import type { FlameColorMode, FlameView } from '$lib/core/presets/flame.js';
  import worldPaths from '$lib/map/world-110m.json';
  import FlameGraph from '$lib/svelte/charts/FlameGraph.svelte';
  import TraceWaterfall from '$lib/svelte/charts/TraceWaterfall.svelte';
  import WorldMap from '$lib/svelte/charts/WorldMap.svelte';

  import { rubyFlameTree, rustFlameTree } from '../data-flame.js';
  import { traceSpans, worldMapData } from '../data-telemetry.js';

  let profileKind = $state<'ruby' | 'rust'>('ruby');
  let colorMode = $state<FlameColorMode>('monochrome');
  let flameView = $state<FlameView>('icicle');
  let focusId = $state<string | null>(null);
  let query = $state('');

  const activeTree = $derived(profileKind === 'ruby' ? rubyFlameTree : rustFlameTree);

  function switchProfile(kind: 'ruby' | 'rust'): void {
    profileKind = kind;
    focusId = null;
    query = '';
  }
</script>

<div class="section-stack">
  <section class="sub-card" data-demo="flame-graph">
    <h2 class="sub-title">Profiling Flame Graph</h2>
    <p class="sub-desc">
      Click any frame to zoom, filter stacks by text or regex, or switch between icicle, flame, table, and sandwich
      views.
    </p>
    <div class="fl-controls">
      <div class="fl-group" role="group" aria-label="Sample profile">
        <button
          type="button"
          class={['fl-btn', profileKind === 'ruby' && 'is-on']}
          onclick={() => switchProfile('ruby')}
        >
          Ruby (vernier)
        </button>
        <button
          type="button"
          class={['fl-btn', profileKind === 'rust' && 'is-on']}
          onclick={() => switchProfile('rust')}
        >
          Rust (samply)
        </button>
      </div>
      <div class="fl-group" role="group" aria-label="Color mode">
        {#each ['monochrome', 'module', 'self-heat', 'diff'] as mode (mode)}
          <button
            type="button"
            class={['fl-btn', colorMode === mode && 'is-on']}
            onclick={() => (colorMode = mode as FlameColorMode)}
          >
            {mode === 'self-heat' ? 'Self heat' : mode[0].toUpperCase() + mode.slice(1)}
          </button>
        {/each}
      </div>
    </div>
    <FlameGraph
      data={activeTree}
      bind:view={flameView}
      bind:focusId
      bind:query
      {colorMode}
      unit="ms"
      ariaLabel={profileKind === 'ruby' ? 'Ruby request CPU profile' : 'Rust worker CPU profile'}
    />
  </section>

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

<style>
  .fl-controls {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px 12px;
    margin-bottom: 10px;
  }

  .fl-group {
    display: inline-flex;
    border: 1px solid var(--cs-grid);
    border-radius: 4px;
    overflow: hidden;
    background: var(--cs-surface);
  }

  .fl-btn {
    border: 0;
    border-right: 1px solid var(--cs-grid);
    background: none;
    color: var(--cs-text-muted);
    padding: 4px 9px;
    font: inherit;
    font-size: 12px;
    cursor: pointer;
  }

  .fl-btn:last-child {
    border-right: 0;
  }

  .fl-btn.is-on {
    background: var(--cs-bg);
    color: var(--cs-text);
    font-weight: 600;
  }
</style>
