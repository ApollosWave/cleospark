<script lang="ts">
  import * as C from './docs-charts.js';
  import * as D from './docs-snippets.js';

  let activeTab = $state<D.TabId>('svelte');
  let copiedId = $state<string | null>(null);
  let copyTimer: ReturnType<typeof setTimeout> | null = null;
  const currentTab = $derived(D.QUICK_START_TABS.find((tab) => tab.id === activeTab) ?? D.QUICK_START_TABS[0]);

  $effect(() => () => {
    if (copyTimer) clearTimeout(copyTimer);
  });

  async function copyText(id: string, text: string): Promise<void> {
    try {
      await navigator.clipboard?.writeText(text);
      copiedId = id;
      if (copyTimer) clearTimeout(copyTimer);
      copyTimer = setTimeout(() => (copiedId = copyTimer = null), 1800);
    } catch {
      copiedId = null;
    }
  }
</script>

<svelte:head><title>cleospark docs</title></svelte:head>

{#snippet codeBlock(id: string, label: string, code: string)}
  <div class="box code-card">
    <div class="code-head">
      <span class="mono">{label}</span>
      <button type="button" class="btn" data-copy-id={id} onclick={() => copyText(id, code)}>
        {copiedId === id ? 'Copied' : 'Copy'}
      </button>
    </div>
    <pre><code>{code}</code></pre>
  </div>
{/snippet}

{#snippet refTable(rows: readonly D.RefRow[])}
  <div class="box">
    <table>
      <thead>
        <tr>
          <th scope="col">Option</th>
          <th scope="col">Behavior</th>
        </tr>
      </thead>
      <tbody>
        {#each rows as [key, detail] (key)}
          <tr>
            <td class="mono">{key}</td>
            <td>{detail}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
{/snippet}

<section class="hero">
  <p class="eyebrow">DOCUMENTATION</p>
  <h1>cleospark docs</h1>
  <p class="lead">
    Zero-dependency charts for Svelte 5 and vanilla JavaScript, plus zero-JS server HTML. Import only the subpath you
    need, with light and dark tokens built in.
  </p>
  <p class="meta">For AI coding tools: <a href="/llms.txt">llms.txt</a> · <a href="/llms-full.txt">llms-full.txt</a></p>
</section>
<div class="layout">
  <nav class="toc" aria-label="On this page">
    <p class="toc-title">On this page</p>
    <div class="toc-links">
      {#each D.TOC_ITEMS as [id, label] (id)}
        <a href="#{id}">{label}</a>
      {/each}
    </div>
  </nav>

  <div class="content">
    <section id="install" class="sec">
      <h2>Install and quick start</h2>
      <p>Install the package and import <code>cleospark/theme.css</code> once at your app root.</p>
      {@render codeBlock('install', 'Shell', D.INSTALL_CMD)}
      <div class="tabs" role="tablist" aria-label="Quick start layers">
        {#each D.QUICK_START_TABS as tab (tab.id)}
          <button
            type="button"
            role="tab"
            id="tab-{tab.id}"
            aria-selected={activeTab === tab.id}
            aria-controls="panel-{tab.id}"
            class={['btn tab-btn', activeTab === tab.id && 'is-active']}
            onclick={() => (activeTab = tab.id)}
          >
            {tab.label}
          </button>
        {/each}
      </div>
      <div role="tabpanel" id="panel-{currentTab.id}" aria-labelledby="tab-{currentTab.id}">
        <p>{currentTab.summary}</p>
        {@render codeBlock(`qs-${currentTab.id}`, currentTab.subpath, currentTab.code)}
      </div>
    </section>

    <section id="subpaths" class="sec">
      <h2>Subpaths and live sizes</h2>
      <p>
        Sizes below are read from <code>benchmarks-data.json</code> (gzip level 9, <code>es2022</code>,
        <code>svelte</code> externalized, <code>theme.css</code> is
        <code>{D.fmtBytes(D.BENCHMARKS_META.themeCssBytes)}</code>).
      </p>
      {#each D.SUBPATH_GROUPS as group (group.title)}
        <h3>{group.title}</h3>
        <div class="box">
          <table>
            <thead>
              <tr>
                <th scope="col">Subpath</th>
                <th scope="col" class="num">JS</th>
                <th scope="col" class="num">Total</th>
                <th scope="col" class="num">CI Cap</th>
                <th scope="col">What it ships</th>
              </tr>
            </thead>
            <tbody>
              {#each group.rows as row (row.subpath)}
                <tr>
                  <td class="mono">{row.subpath}</td>
                  <td class="num">{row.jsText}</td>
                  <td class="num">{row.totalText}</td>
                  <td class="num muted">{row.capText}</td>
                  <td class="muted">{row.purpose}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {/each}
      <p class="meta">
        Generated {D.BENCHMARKS_META.generatedAt} on {D.BENCHMARKS_META.environment.cpu} (<code
          >{D.BENCHMARKS_META.environment.runtime}</code
        >). Run <code>bun run size:write</code> to refresh.
      </p>
    </section>

    <section id="grid" class="sec">
      <h2>Unified grid API</h2>
      <p>
        <code>LineChart</code>, <code>ComboChart</code>, <code>StackedAreaChart</code>, and <code>BarChart</code> share
        one <code>grid</code> prop. Server and Vanilla specs use <code>xAxis.grid</code> and <code>yAxis.grid</code>.
      </p>
      {@render refTable(D.REF_TABLES.grid)}
      {@render codeBlock('grid', 'Unified grid prop and AxisConfig', D.SNIPPETS.grid)}
    </section>

    <section id="combo" class="sec">
      <h2>Combo bar alignment and gaps</h2>
      <p>
        <code>ComboChart</code> defaults to flush end-to-end <code>barAlignment="edge"</code> (with <code>center</code>,
        <code>after</code>, and <code>before</code> available). Control spacing with <code>--cs-bar-gap</code> or
        <code>barGap</code> / <code>gap</code>, and round bar corners with <code>barRadius</code> or
        <code>--cs-bar-radius</code>.
      </p>
      {@render refTable(D.REF_TABLES.barAlignment)}
      {@render codeBlock('combo', 'ComboChart dual-Y, alignment, and --cs-bar-gap', D.SNIPPETS.combo)}
    </section>

    <section id="thresholds" class="sec">
      <h2>Thresholds and annotations</h2>
      <p>
        Set <code>colorMode: 'threshold'</code> on a series to color lines or bars by Y or X <code>thresholds</code>, or
        pass <code>classifyBand(value, prev, series)</code>. Use <code>zones</code> for shaded bands and
        <code>annotations</code> for events or targets.
      </p>
      {@render refTable(D.REF_TABLES.annotations)}
      {@render codeBlock('thresholds', 'Thresholds, zones, and annotations', D.SNIPPETS.thresholds)}
    </section>

    <section id="tooltips" class="sec">
      <h2>Tooltips, sync, zoom, and snippets</h2>
      <p>
        Tooltips portal into <code>document.body</code> so parent overflow never clips them. Each portal flips at chart
        and viewport edges automatically and mirrors <code>data-theme</code> plus <code>--cs-*</code> variables from its
        host chart.
      </p>
      <p>
        Share one <code>createSyncGroup()</code> instance to link hover cursors and zoom windows. Enable drag zoom with
        <code>zoomable</code> and <code>bind:zoomRange</code>, pair with <code>RangeSlider</code> for visible drag
        handles, set <code>followLive</code> for streaming updates, or mount <code>MetricHeader</code> above any chart.
      </p>
      {@render refTable(C.TOOLTIP_ROWS)}
      {@render codeBlock('sync', 'Sync, zoom, snippets, and MetricHeader', D.SNIPPETS.syncZoom)}
    </section>

    <section id="charts" class="sec">
      <h2>Charts reference</h2>
      <p>
        <code>BarChart</code> covers 9 SVG and HTML modes with unified <code>grid</code>, <code>showTracks</code>,
        <code>barRadius</code>, <code>xTick</code>, and <code>--cs-bar-gap</code>. Pair with <code>ScatterChart</code>,
        <code>RadarChart</code>, <code>FunnelChart</code> (<code>scale="auto" | "linear" | "log"</code>),
        <code>DistributionStrip</code> (<code>value</code>), <code>TreemapChart</code>, and <code>CohortPyramid</code>.
      </p>
      {@render codeBlock(
        'bar-modes',
        'BarChart modes, per-bar color/pattern, shade stacks, and --cs-bar-gap',
        C.CHART_SNIPPETS.bar
      )}
      {@render codeBlock(
        'scatter-radar',
        'ScatterChart (log + Pareto + quadrant) and RadarChart',
        C.CHART_SNIPPETS.scatterRadar
      )}
      {@render codeBlock(
        'forecast-bands',
        'LineChart forecast, confidence band, and hatched gaps',
        C.CHART_SNIPPETS.forecast
      )}
      {@render codeBlock(
        'sparks-skel',
        'SparkBar, SparkFunnel, TrendIndicator, and ChartSkeleton',
        C.CHART_SNIPPETS.sparks
      )}
      {@render refTable(C.TREEMAP_ROWS)}
      {@render codeBlock('treemap-api', 'TreemapChart nested depth and hatching', C.CHART_SNIPPETS.treemap)}
      {@render refTable(C.FLAME_ROWS)}
      {@render codeBlock('flame-api', 'FlameGraph SSR and interactive profiling', C.CHART_SNIPPETS.flame)}
      {@render codeBlock('pyramid-api', 'CohortPyramid stacked and pinned cohort', C.CHART_SNIPPETS.pyramid)}
    </section>

    <section id="tokens" class="sec">
      <h2>Theme tokens</h2>
      <p>
        Every swatch reads its live CSS variable from <code>cleospark/theme.css</code>. Toggle the header
        <code>Dark theme</code> button to inspect dark values in place.
      </p>
      <div class="box">
        <table>
          <thead>
            <tr>
              <th scope="col">Token</th>
              <th scope="col">Live</th>
              <th scope="col">Light</th>
              <th scope="col">Dark</th>
              <th scope="col">Role</th>
            </tr>
          </thead>
          <tbody>
            {#each D.THEME_TOKENS as [name, light, dark, role, swatch] (name)}
              <tr>
                <td class="mono">{name}</td>
                <td>
                  {#if swatch}
                    <span class="swatch" style="background: var({name})" aria-hidden="true"></span>
                  {:else}
                    <span class="muted">value</span>
                  {/if}
                </td>
                <td class="mono muted">{light}</td>
                <td class="mono muted">{dark}</td>
                <td>{role}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
      {@render codeBlock('tokens', 'Override light and dark tokens', D.SNIPPETS.themeOverride)}
    </section>

    <section id="accessibility" class="sec">
      <h2>Accessibility and UTC parity</h2>
      <p>
        <code>A11yTable</code> renders an <code>sr-only</code> semantic table by default. Pass <code>collapsible</code>
        on <code>A11yTable</code> (or <code>collapsibleTable</code> on <code>WorldMap</code>) to render a native
        <code>&lt;details&gt;</code> data table.
      </p>
      <p>
        Time scales default to <code>timeZone="UTC"</code> and <code>locale="en-US"</code> so server HTML matches
        browser hydration across every timezone. CSS transitions and Svelte springs pause automatically under
        <code>prefers-reduced-motion: reduce</code>.
      </p>
      {@render refTable(D.REF_TABLES.a11yKeys)}
      {@render codeBlock('a11y', 'A11yTable and UTC defaults', D.SNIPPETS.a11y)}
    </section>
  </div>
</div>

<style>
  .hero {
    margin-bottom: 24px;
    padding-bottom: 16px;
  }
  :is(.hero, .sec h2) {
    border-bottom: 1px solid var(--cs-grid);
  }
  :is(.eyebrow, .toc-title, .meta, .btn) {
    font-size: 12px;
  }
  :is(.eyebrow, .toc-title, .tab-btn.is-active, th) {
    font-weight: 600;
  }
  :is(.eyebrow, .toc-title) {
    margin: 0 0 8px;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--cs-series-1);
  }
  h1 {
    margin: 0 0 8px;
    font-size: clamp(26px, 4vw, 38px);
    line-height: 1.15;
    letter-spacing: -0.02em;
  }
  :is(.muted, .lead, .sec p, .toc-title, .toc-links a, .code-head, th) {
    color: var(--cs-text-muted);
  }
  :is(.lead, .sec p) {
    margin: 0 0 12px;
    max-width: 72ch;
    font-size: 14px;
  }
  :is(.lead, pre) {
    margin: 0;
  }
  .lead {
    font-size: 15px;
  }
  .layout {
    display: grid;
    grid-template-columns: 210px minmax(0, 1fr);
    gap: 32px;
    align-items: start;
  }
  .toc {
    position: sticky;
    top: 20px;
  }
  :is(.toc-links, .tabs, .code-head) {
    display: flex;
  }
  .toc-links {
    flex-direction: column;
    border-left: 1px solid var(--cs-grid);
  }
  .toc-links a {
    padding: 6px 0 6px 12px;
    margin-left: -1px;
    text-decoration: none;
    border-left: 2px solid transparent;
  }
  .toc-links a:is(:hover, :focus-visible) {
    color: var(--cs-text);
    border-color: var(--cs-series-1);
    outline: none;
  }
  .sec {
    margin-bottom: 34px;
    scroll-margin-top: 20px;
  }
  .sec h2 {
    margin: 0 0 10px;
    padding-bottom: 6px;
    font-size: 20px;
  }
  .sec h3 {
    margin: 16px 0 8px;
    font-size: 14px;
  }
  .tabs {
    flex-wrap: wrap;
    gap: 6px;
    margin: 16px 0 10px;
  }
  .btn {
    border: 1px solid var(--cs-grid);
    background: var(--cs-bg);
    color: var(--cs-text);
    border-radius: 4px;
    padding: 2px 8px;
    font-family: inherit;
    cursor: pointer;
  }
  :is(.tab-btn, .toc-links a) {
    font-size: 13px;
  }
  .tab-btn {
    padding: 5px 11px;
    color: var(--cs-text-muted);
  }
  .tab-btn.is-active {
    background: var(--cs-surface);
    color: var(--cs-text);
    border-color: var(--cs-series-1);
  }
  .btn:focus-visible {
    outline: 2px solid var(--cs-selection);
    outline-offset: 1px;
    border-color: var(--cs-series-1);
  }
  .box {
    border: 1px solid var(--cs-grid);
    background: var(--cs-surface);
    border-radius: 6px;
    margin: 10px 0 14px;
    overflow-x: auto;
  }
  .code-card {
    padding: 10px 14px;
  }
  .code-head {
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    margin-bottom: 8px;
  }
  :is(pre, table) {
    font-size: 12.5px;
  }
  :is(code, .mono) {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 0.92em;
  }
  :is(th, .mono, .num, .toc-links a) {
    white-space: nowrap;
  }
  table {
    width: 100%;
    border-collapse: collapse;
  }
  :is(th, td) {
    padding: 6px 10px;
    border-bottom: 1px solid var(--cs-grid);
    text-align: left;
  }
  tbody tr:last-child td {
    border-bottom: 0;
  }
  .num {
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
  .swatch {
    display: block;
    width: 24px;
    height: 14px;
    border-radius: 3px;
    border: 1px solid var(--cs-axis);
  }
  @media (max-width: 959px) {
    .layout {
      grid-template-columns: minmax(0, 1fr);
      gap: 18px;
    }
    .toc {
      position: static;
      border-bottom: 1px solid var(--cs-grid);
      padding-bottom: 10px;
    }
    .toc-title {
      display: none;
    }
    .toc-links {
      flex-direction: row;
      overflow-x: auto;
      gap: 6px;
      border: 0;
    }
    .toc-links a {
      flex: 0 0 auto;
      padding: 4px 10px;
      margin: 0;
      border: 1px solid var(--cs-grid);
      border-radius: 4px;
      background: var(--cs-surface);
    }
  }
</style>
