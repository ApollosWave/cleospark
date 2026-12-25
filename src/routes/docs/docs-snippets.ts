import benchmarksData from '../benchmarks-data.json';

export type RefRow = readonly [key: string, detail: string];
export type TokenRow = readonly [name: string, light: string, dark: string, role: string, swatch: boolean];
export type TabId = 'svelte' | 'vanilla' | 'ssr' | 'primitives';

export interface QuickStartTab {
  id: TabId;
  label: string;
  subpath: string;
  summary: string;
  code: string;
}

export interface SubpathRow {
  subpath: string;
  purpose: string;
  jsText: string;
  totalText: string;
  capText: string;
}

export const fmtBytes = (n: number): string => `${n.toLocaleString('en-US')} B`;

const sizeBySubpath = new Map<string, (typeof benchmarksData.sizes)[number]>();
for (const row of benchmarksData.sizes) if (!sizeBySubpath.has(row.subpath)) sizeBySubpath.set(row.subpath, row);
const primBytes = sizeBySubpath.get('cleospark/svelte/primitives')?.totalBytes ?? 0;

export const BENCHMARKS_META = {
  generatedAt: benchmarksData.generatedAt,
  environment: benchmarksData.environment,
  themeCssBytes: benchmarksData.themeCssBytes,
  primBytes
};

export const TOC_ITEMS: ReadonlyArray<readonly [id: string, label: string]> = [
  ['install', 'Install and quick start'],
  ['subpaths', 'Subpaths and live sizes'],
  ['grid', 'Unified grid API'],
  ['combo', 'Combo alignment and gaps'],
  ['thresholds', 'Thresholds and annotations'],
  ['tooltips', 'Tooltips, sync, and zoom'],
  ['charts', 'Charts reference'],
  ['tokens', 'Theme tokens'],
  ['accessibility', 'Accessibility and UTC']
];

const RELEASE_TGZ = 'https://github.com/ApollosWave/cleospark/releases/download/v0.2.0/cleospark-0.2.0.tgz';
export const INSTALL_CMD = `npm install ${RELEASE_TGZ}`;

export const QUICK_START_TABS: readonly QuickStartTab[] = [
  {
    id: 'svelte',
    label: 'Svelte 5',
    subpath: 'cleospark/svelte/line',
    summary: 'Import theme.css once at your app root and pass columnar data to any Svelte 5 chart.',
    code: `<script lang="ts">
  import 'cleospark/theme.css';
  import LineChart from 'cleospark/svelte/line';
  const data = { x: [1, 2, 3, 4, 5], series: [{ id: 'visits', label: 'Visits', y: [120, 150, 140, 190, 210] }] };
</script>
<LineChart {data} height={260} ariaLabel="Weekly visits" />`
  },
  {
    id: 'vanilla',
    label: 'Vanilla JS',
    subpath: 'cleospark/vanilla',
    summary: 'Works in plain HTML or any framework wrapper (React, Vue, Stimulus) via an imperative handle.',
    code: `import 'cleospark/theme.css';
import { createSyncGroup, mountChart, mountRangeSlider } from 'cleospark/vanilla';

const data = { x: [1, 2, 3, 4, 5], series: [{ id: 'visits', label: 'Visits', y: [120, 150, 140, 190, 210] }] };
const sync = createSyncGroup({ syncTooltips: true, syncZoom: true });
const chart = mountChart(document.getElementById('chart')!, {
  kind: 'line', height: 260, showPoints: 'auto', sync, data
});
const slider = mountRangeSlider(document.getElementById('slider')!, { data, sync });
// chart.update(nextSpec); slider.reset(); chart.destroy(); slider.destroy();`
  },
  {
    id: 'ssr',
    label: 'Zero-JS SSR',
    subpath: 'cleospark/ssr',
    summary: 'Returns escaped HTML or SVG strings on the server with 0 B of browser JavaScript.',
    code: `import { renderToHTML, renderToSVG } from 'cleospark/ssr';

const spec = {
  kind: 'line' as const, ariaLabel: 'Weekly visits',
  data: { x: [1, 2, 3, 4], series: [{ id: 'visits', label: 'Visits', y: [40, 55, 48, 72] }] }
};
const html = renderToHTML(spec);
const svg = renderToSVG(spec);`
  },
  {
    id: 'primitives',
    label: 'Composable primitives',
    subpath: 'cleospark/svelte/primitives',
    summary: `Compose custom charts from headless primitives (${fmtBytes(primBytes)} gzip total with Tooltip).`,
    code: `<script lang="ts">
  import 'cleospark/theme.css';
  import { AxisX, AxisY, Chart, Crosshair, Grid, Line, ScaledSvg } from 'cleospark/svelte/primitives';
  import Tooltip from 'cleospark/svelte/tooltip';
  const data = { x: [1, 2, 3, 4, 5], series: [{ id: 'visits', label: 'Visits', y: [120, 150, 140, 190, 210] }] };
</script>
<div class="cs-root">
  <Chart {data} height={240} ariaLabel="Weekly visits">
    <Grid horizontal /><AxisX /><AxisY />
    <ScaledSvg><Line series={data.series[0]} seriesIndex={0} /></ScaledSvg>
    <Crosshair /><Tooltip />
  </Chart>
</div>`
  }
];

function sub(subpath: string, purpose: string): SubpathRow {
  const row = sizeBySubpath.get(subpath);
  if (!row) return { subpath, purpose, jsText: 'Not gated', totalText: 'Not gated', capText: 'Not gated' };
  const srv = row.serverBytes ? ` (${fmtBytes(row.serverBytes)} server)` : '';
  return {
    subpath,
    purpose,
    jsText: fmtBytes(row.jsBytes),
    totalText: `${fmtBytes(row.totalBytes)}${srv}`,
    capText: row.limitBytes > 0 ? fmtBytes(row.limitBytes) : '0 B browser'
  };
}

export const SUBPATH_GROUPS: ReadonlyArray<{ title: string; rows: readonly SubpathRow[] }> = [
  {
    title: 'Core math and tokens',
    rows: [
      sub('cleospark/core/*', 'Pure TS math: scales, paths, quadtree, sync, thresholds, format'),
      sub('cleospark/theme.css', 'Optional light and dark CSS variables')
    ]
  },
  {
    title: 'Zero-JS SSR',
    rows: [sub('cleospark/ssr', 'renderToHTML and renderToSVG with 0 DOM globals')]
  },
  {
    title: 'Vanilla and micro-subpaths',
    rows: [
      sub('cleospark/vanilla', 'mountChart (8 chart kinds), mountRangeSlider, mountScatter, and createSyncGroup'),
      sub('cleospark/distribution-bar', 'HTML/CSS distribution strip and status strip renderers'),
      sub('cleospark/cohort', 'HTML/CSS cohort retention grid renderer'),
      sub('cleospark/map', 'Pre-projected SVG world map renderer (geometry separate)'),
      sub('cleospark/map/world-110m.json', 'Optional 174-country pre-projected world geometry'),
      sub('cleospark/sankey', 'Isolated DAG Sankey layout and SVG renderer'),
      sub('cleospark/treemap', 'Squarified treemap layout and SVG renderer'),
      sub('cleospark/sparkline', 'Standalone sparkline DOM helper and renderer'),
      sub('cleospark/lineage', 'Staged pipeline lineage DAG layout and SVG renderer'),
      sub('cleospark/trace', 'HTML/CSS request trace waterfall renderer'),
      sub('cleospark/scatter', 'Pareto math, log scatter layout, renderScatterSVG, and mountScatter'),
      sub('cleospark/radar', 'Polar radar polygon math and standalone SVG renderer'),
      sub(
        'cleospark/flame',
        'renderFlameGraph + parseFoldedStacks + layoutFlame (<= 4.5 KB SSR; mountFlameGraph <= 10 KB)'
      )
    ]
  },
  {
    title: 'Svelte 5 charts and primitives',
    rows: [
      sub('cleospark/svelte/primitives', 'Chart, AxisX/Y, Grid, ScaledSvg, Line, Crosshair + Tooltip'),
      sub('cleospark/svelte/metric-header', 'MetricHeader KPI heading with delta, invertDelta, and hover formula'),
      sub('cleospark/svelte/trend-indicator', 'TrendIndicator standalone delta pill with invert option'),
      sub('cleospark/svelte/skeleton', 'ChartSkeleton zero-SVG loading placeholders (6 shapes)'),
      sub('cleospark/svelte/sparkline', 'Sparkline inline line or bar sparkline (kind="bar") with hover readout'),
      sub('cleospark/svelte/spark-bar', 'SparkBar inline column sparkline with tracks, thresholds, and targetLine'),
      sub('cleospark/svelte/spark-funnel', 'SparkFunnel inline miniature conversion funnel for KPI cards'),
      sub('cleospark/svelte/bullet-needle', 'BulletNeedle tabular value + needle marker over dashed threshold rails'),
      sub('cleospark/svelte/phase-bar', 'PhaseBreakdown proportional phase bar with before-to-after savings delta'),
      sub('cleospark/svelte/distribution-bar', 'DistributionBar segmented bar with floating pin and sibling dimming'),
      sub('cleospark/svelte/distribution-strip', 'DistributionStrip compact micro strip with optional right value'),
      sub('cleospark/svelte/status-strip', 'StatusStrip uptime status cells with keyboard focus and tooltips'),
      sub('cleospark/svelte/range-slider', 'RangeSlider mini overview sparkline with drag handles for bind:zoomRange'),
      sub('cleospark/svelte/funnel', 'FunnelChart conversion steps with scale ("auto" | "linear" | "log")'),
      sub('cleospark/svelte/donut', 'DonutChart ring segments with keyboard focus and linked hover'),
      sub('cleospark/svelte/pie', 'PieChart solid pie wrapper over DonutChart'),
      sub('cleospark/svelte/gauge', 'Gauge semi-circular dial with animated progress arc'),
      sub('cleospark/svelte/ring-gauge', 'RingGauge compact circular progress indicator'),
      sub('cleospark/svelte/cohort', 'CohortGrid retention heatmap table with weighted summary row'),
      sub('cleospark/svelte/sankey', 'SankeyChart interactive flow diagram with node/link highlighting'),
      sub('cleospark/svelte/trace', 'TraceWaterfall collapsible request span waterfall'),
      sub('cleospark/svelte/map', 'WorldMap interactive choropleth map (geometry imported separately)'),
      sub('cleospark/svelte/treemap', 'TreemapChart headered click-to-zoom hierarchy with optional hatching'),
      sub('cleospark/svelte/lineage', 'LineageGraph staged pipeline cards with upstream/downstream tracing'),
      sub('cleospark/svelte/combo', 'ComboChart dual-Y bars, lines, zones, thresholds'),
      sub('cleospark/svelte/line', 'LineChart multi-series, comparison, spaghetti, stats'),
      sub('cleospark/svelte/area', 'StackedAreaChart (stacked, percent, diverging modes)'),
      sub('cleospark/svelte/bar', 'BarChart with 9 modes, per-bar color/pattern, shade stacks, oblique ticks'),
      sub('cleospark/svelte/scatter', 'ScatterChart with log scales, Pareto frontier, quadrant, family lines'),
      sub('cleospark/svelte/radar', 'RadarChart spider chart with concentric rings and dense-series highlight'),
      sub('cleospark/svelte/flame', 'FlameGraph icicle, flame, table, and sandwich profiling views'),
      sub('cleospark/svelte/cohort-pyramid', 'CohortPyramid spring-animated cohort scrubber with pinning'),
      sub('cleospark/svelte/tooltip', 'Portaled Tooltip component (context or standalone anchor)'),
      sub('cleospark/svelte/legend', 'Legend series toggle with click to hide and Shift+click to solo'),
      sub('cleospark/svelte/readout', 'ReadoutBar live accessible readout strip for active chart values'),
      sub('cleospark/svelte/a11y', 'A11yTable sr-only or native collapsible details table'),
      sub('cleospark/svelte/theme', 'ThemeProvider scoped light or dark token wrapper')
    ]
  }
];

export const REF_TABLES: Record<'grid' | 'barAlignment' | 'annotations' | 'a11yKeys', readonly RefRow[]> = {
  grid: [
    ['omitted', 'Horizontal solid lines on, vertical lines off (behind data).'],
    ['grid={false}', 'Turns all horizontal and vertical gridlines off.'],
    ['grid={true}', 'Turns both horizontal and vertical solid lines on.'],
    ['grid={{ horizontal, vertical, dashed }}', 'Fine-grained toggle on Line, Combo, Area, Bar.'],
    ["grid={{ layer: 'front', color }}", 'Draws knockout gridlines above bars/areas (skips outer 0/100% edges).'],
    ['yAxis.position / ticks / tickMarks', "Place Y axis on 'right' or 'left' with explicit colored threshold ticks."],
    ['xAxis.grid / yAxis.grid', 'SSR and Vanilla flags (yAxis.grid !== false, xAxis.grid === true).']
  ],
  barAlignment: [
    ['edge (default)', 'Packs bars and line flush end-to-end (0% to 100%) with uniform bar gaps.'],
    ['center', 'Centers each bar slot on the X tick coordinate.'],
    ['after', 'Starts bars on the tick leading edge and pads X max by 1 step.'],
    ['before', 'Ends bars on the tick trailing edge and pads X min by 1 step.'],
    ['barRadius / --cs-bar-radius', 'Rounds bar corners in pixels (unstretched SVG rx/ry and HTML CSS radius).']
  ],
  annotations: [
    ["kind: 'vertical'", 'Marks an X position (numeric, Date, or categorical string) in stacked lanes.'],
    ["kind: 'horizontal'", 'Draws a Y reference line on the default or named yAxisId.'],
    ["kind: 'band'", 'Shades a horizontal Y interval between from and to.'],
    ["kind: 'sloped'", 'Draws a line connecting (x1, y1) and (x2, y2).'],
    ["ThresholdSpec.style: 'none'", 'Colors series/bars by threshold band without drawing dashed overlay lines.']
  ],
  a11yKeys: [
    ['ArrowLeft / ArrowRight', 'Moves focus 1 point left or right across visible X indices.'],
    ['Shift + Arrow', 'Jumps roughly 10% of the visible X range per press.'],
    ['Home / End', 'Jumps to the first or last visible data point.'],
    ['Escape', 'Clears the active hover slice and closes open tooltips.']
  ]
};

export const SNIPPETS = {
  grid: `<!-- Svelte 5: LineChart, ComboChart, StackedAreaChart, BarChart -->
<LineChart {data} grid={false} />
<LineChart {data} grid={{ horizontal: true, vertical: true, dashed: true }} />
<BarChart
  {data}
  grid={{ horizontal: true, layer: 'front', color: 'var(--cs-bg)' }}
  yAxis={{
    position: 'right',
    tickMarks: true,
    ticks: [{ value: 0, label: '0ms' }, { value: 275, label: '275ms', color: 'var(--cs-poor)' }]
  }}
/>

<!-- SSR and Vanilla use AxisConfig.grid -->
renderToHTML({ kind: 'line', data, xAxis: { grid: true }, yAxis: { grid: false } });`,
  combo: `<ComboChart
  {data} barAlignment="edge" barRadius={4} style="--cs-bar-gap: 8px"
  yAxes={{
    left: { position: 'left', label: 'Requests' },
    right: { position: 'right', label: 'Error %', format: (v) => \`\${v}%\` }
  }}
  formatRightY={(v) => \`\${v.toFixed(1)}%\`}
  zones={[{ from: 0, to: 1, yAxisId: 'right', color: 'var(--cs-good)', label: 'SLO' }]}
/>`,
  thresholds: `<LineChart
  data={{ x, series: [{ id: 'p95', y, colorMode: 'threshold' }] }}
  thresholds={[
    { value: 250, axis: 'y', direction: 'above', color: 'var(--cs-poor)', label: 'P95 cap' },
    { value: 120, axis: 'y', classifyBand: (v) => (v > 250 ? 'var(--cs-poor)' : 'var(--cs-good)') },
    { value: 6, axis: 'x', direction: 'above', color: 'var(--cs-series-4)', label: 'Cutover' }
  ]}
  zones={[{ from: 100, to: 200, color: 'var(--cs-warn)', opacity: 0.1, label: 'Watch band' }]}
  annotations={[
    { kind: 'vertical', x: 4, label: 'Deploy 2.1', color: 'var(--cs-series-5)' },
    { kind: 'horizontal', value: 180, label: 'Target', style: 'dashed' },
    { kind: 'band', from: 80, to: 110, label: 'Baseline' },
    { kind: 'sloped', x1: 1, y1: 110, x2: 10, y2: 190, label: 'Trend' }
  ]}
/>`,
  syncZoom: `<script lang="ts">
  import { createSyncGroup } from 'cleospark/core/sync';
  import type { ZoomRange } from 'cleospark/core/types';
  import LineChart from 'cleospark/svelte/line';
  import MetricHeader from 'cleospark/svelte/metric-header';
  import RangeSlider from 'cleospark/svelte/range-slider';
  const sync = createSyncGroup({ syncTooltips: true, syncZoom: true });
  let zoomRange = $state<ZoomRange | null>(null);
</script>
<MetricHeader title="Checkout conversion" value="4.8%" delta={0.6} formula="orders / sessions" />
<LineChart {data} {sync} zoomable bind:zoomRange followLive>
  {#snippet tooltip(ctx)}{#if ctx?.mode === 'slice'}<strong>{ctx.x}</strong> ({ctx.items.length}){/if}{/snippet}
  {#snippet legend(ctx)}<span>{ctx.visibleSeries.length} visible</span>{/snippet}
  {#snippet empty()}<p>No readings in this window.</p>{/snippet}
</LineChart>
<RangeSlider {data} {sync} bind:zoomRange />`,
  themeOverride: `.cs-root {
  --cs-series-1: #0ea5e9;
  --cs-grid: #dbe3ec;
  --cs-bar-gap: 8px;
  --cs-bar-radius: 4px;
  --cs-treemap-gap: 4px;
  --cs-motion-duration: 200ms;
}
[data-theme='dark'] .cs-root { --cs-bg: #0f172a; --cs-surface: #162032; --cs-series-1: #38bdf8; }`,
  a11y: `<script lang="ts">
  import A11yTable from 'cleospark/svelte/a11y';
  import LineChart from 'cleospark/svelte/line';
</script>
<LineChart {data} timeZone="UTC" locale="en-US" ariaLabel="Daily orders" />
<A11yTable {data} caption="Daily orders" collapsible summary="Show data table" />`
} as const;

export const THEME_TOKENS: readonly TokenRow[] = [
  ['--cs-bg', '#fff', '#0b0f14', 'Page and chart canvas', true],
  ['--cs-surface', '#f8fafc', '#111827', 'Card and panel surface', true],
  ['--cs-surface-2', '#e5e9ee', '#1e293b', 'Secondary tracks and fills', true],
  ['--cs-grid', '#e2e8f0', '#1e293b', 'Gridlines and borders', true],
  ['--cs-axis', '#94a3b8', '#475569', 'Axis baselines and rules', true],
  ['--cs-text', '#0f172a', '#f1f5f9', 'Primary text and values', true],
  ['--cs-text-muted', '#64748b', '#94a3b8', 'Ticks and captions', true],
  ['--cs-series-1', '#13acf0', '#38bdf8', 'Series 1 (sky blue)', true],
  ['--cs-series-2', '#10b981', '#34d399', 'Series 2 (emerald)', true],
  ['--cs-series-3', '#0d9488', '#2dd4bf', 'Series 3 (teal)', true],
  ['--cs-series-4', '#f59e0b', '#fbbf24', 'Series 4 (amber)', true],
  ['--cs-series-5', '#2a6f97', '#529ec9', 'Series 5 (steel blue)', true],
  ['--cs-series-6', '#d94e28', '#ef6f48', 'Series 6 (terracotta)', true],
  ['--cs-series-7', '#c93b3b', '#e66060', 'Series 7 (crimson)', true],
  ['--cs-series-8', '#475569', '#94a3b8', 'Series 8 (slate)', true],
  ['--cs-good', '#078d4e', 'var(--cs-series-2)', 'Positive status or SLO pass', true],
  ['--cs-warn', 'var(--cs-series-4)', 'var(--cs-series-4)', 'Warning threshold band', true],
  ['--cs-poor', 'var(--cs-series-7)', 'var(--cs-series-7)', 'Breach or negative delta', true],
  ['--cs-tooltip-bg', '#1b1b1b', '#1b1b1b', 'Portaled tooltip background', true],
  ['--cs-tooltip-fg', '#f8fafc', '#f8fafc', 'Portaled tooltip text', true],
  ['--cs-tooltip-border', '#333', '#333', 'Portaled tooltip border', true],
  ['--cs-crosshair', '#ccc', '#64748b', 'Active cursor crosshair', true],
  ['--cs-selection', '#13acf026', '#38bdf833', 'Zoom brush and focus ring', true],
  ['--cs-zone-opacity', '0.1', '0.1', 'Default shaded zone opacity', false],
  ['--cs-motion-duration', '300ms', '300ms', 'CSS transition timing', false],
  ['--cs-motion-ease', 'cubic-bezier(0.22, 1, 0.36, 1)', 'same', 'Motion easing curve', false],
  ['--cs-bar-gap', '0.2 / 8px', 'same', 'Bar gap in px, %, or 0..0.9 ratio', false],
  ['--cs-bar-radius', '0px', 'same', 'Bar corner radius in pixels (BarChart and ComboChart)', false],
  ['--cs-treemap-gap', '4px', '4px', 'Outer gap between treemap tiles', false]
];
