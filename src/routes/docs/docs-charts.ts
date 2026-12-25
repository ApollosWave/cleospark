import type { RefRow } from './docs-snippets.js';

export const TOOLTIP_ROWS: readonly RefRow[] = [
  ["hoverMode ('slice' | 'point')", 'Slice groups all visible series at X; point targets the nearest series point.'],
  ['showTooltip / showCrosshair', 'Toggle the portaled tooltip or crosshair guide lines independently.'],
  ['formatTooltipValue(v, series)', 'Formats values inside the tooltip without changing axis tick labels.'],
  ['TooltipContext (slice)', 'Exposes mode, x, pointIndex, items (series, y, comparison, deltaPct), and missing.'],
  ['TooltipContext (point)', 'Exposes mode, x, y, pointIndex, series, comparison, and deltaPct.']
];

export const TREEMAP_ROWS: readonly RefRow[] = [
  ['maxDepth (default 3)', 'Controls how many nested headered levels render inside each group at root zoom.'],
  ['hatched (on node)', 'Draws subtle diagonal hatching on reclaimable, cached, or flagged nodes.'],
  ['showLegend / hatchLabel', 'Renders top-level branch color swatches plus a custom label for hatched nodes.'],
  ['--cs-treemap-gap (4px)', 'Sets the outer spacing between treemap tiles via CSS variable or inline style.'],
  ['onSelect / tooltip', 'Fires on click/zoom and lets you override the portaled tooltip with a snippet.']
];

export const FLAME_ROWS: readonly RefRow[] = [
  [
    "view ('icicle' | 'flame' | 'table' | 'sandwich')",
    'Top-down icicle default, inverted flame, sortable table, or callers/callees sandwich.'
  ],
  [
    "colorMode ('monochrome' | 'module' | 'self-heat' | 'diff')",
    'Calm monochrome slate default with optional module, self-time heat, or diff shading.'
  ],
  ['parseFoldedStacks(text)', 'Parses Brendan Gregg folded stacks (vernier, stackprof, samply, perf, inferno).'],
  ['minWidthPct (default 0.15)', 'Prunes sub-pixel frames so 20k+ frame profiles lay out in under 10 ms.'],
  ['--cs-flame-root / --cs-flame-bar', 'Light and dark monochrome flame tokens (zero gradients, zero drop shadows).']
];

export const CHART_SNIPPETS = {
  forecast: `<LineChart
  data={{
    x: [1, 2, 3, 4, 5, 6],
    series: [{
      id: 'rev', label: 'Revenue', forecastFrom: 3, bandLabel: '90% CI',
      y: [110, 124, null, 142, 156, 168],
      bandLower: [null, null, null, 142, 144, 150],
      bandUpper: [null, null, null, 142, 168, 186]
    }]
  }}
  hatchMissing={true}
/>`,
  sparks: `<SparkBar
  values={[2.8, 2.6, 2.9, 2.4, 2.1]}
  showTracks={true}
  thresholds={[
    { value: 2.5, color: 'var(--cs-good)' },
    { value: 4.0, color: 'var(--cs-warn)' },
    { value: Infinity, color: 'var(--cs-poor)' }
  ]}
/>
<BulletNeedle value={1.5} max={5} thresholds={lcpBands} formatValue={(v) => \`\${v.toFixed(1)}s\`} />
<PhaseBreakdown phases={lcpPhases} markerLabel="LCP" afterValue={1.72} afterLabel="Defer scripts" unit="s" />
<DistributionStrip segments={buckets} value="2.1s" height={6} />
<FunnelChart data={stages} scale="auto" />
<SparkFunnel data={stages} width={110} height={32} />
<TrendIndicator value={-18.4} invert={true} label="Latency" />
<ChartSkeleton kind="donut" height={180} />`,
  bar: `<script lang="ts">
  import BarChart from 'cleospark/svelte/bar';
  const data = {
    x: ['Mon', 'Tue', 'Wed', 'Thu'],
    series: [{ id: 'orders', label: 'Orders', y: [42, 68, 55, 79] }]
  };
</script>
<!-- mode: column | grouped | stacked | histogram | waterfall | horizontal | track | paired-comparison | pyramid -->
<BarChart
  {data}
  mode="column"
  showTracks
  barRadius={4}
  barColor={byTag}
  barPattern={byApi}
  showValues
  tickAngle={-50}
  showAllTicks
>
  {#snippet xTick({ label })}<span>{label}</span>{/snippet}
</BarChart>
<BarChart
  {data}
  mode="stacked"
  stackMode="percent"
  grid={{ horizontal: true, layer: 'front', color: 'var(--cs-bg)' }}
  yAxis={{ position: 'right', ticks: [0, 25, 50, 75, 100], tickMarks: true }}
  gap="18%"
/>`,
  scatterRadar: `<script lang="ts">
  import RadarChart from 'cleospark/svelte/radar';
  import ScatterChart from 'cleospark/svelte/scatter';
</script>
<ScatterChart
  {points}
  xScale="log"
  pareto={{ xGoal: 'min', yGoal: 'max', label: 'Pareto line' }}
  zones={[
    {
      xMin: 0.04, xMax: 1.8, yMin: 35, yMax: 70,
      color: 'var(--cs-good)', borderStyle: 'dashed',
      label: 'Attractive quadrant', labelPosition: 'inside-top-right'
    },
    {
      xMin: 0.03, xMax: 0.25, yMin: 28, yMax: 55,
      color: 'var(--cs-poor)', borderStyle: 'dashed',
      label: 'Target zone', subtitle: '$0.03-$0.25 · Score 28-55',
      labelPosition: 'outside-top'
    }
  ]}
  trajectories={[
    { id: 'release', pointIds: ['v1', 'v2', 'v3'], color: 'var(--cs-series-1)', dashed: true, label: 'Release path' }
  ]}
  bind:activeFamily
/>
<!-- Point options: shape ('circle' | 'diamond' | 'square'), hollow, excludeFromPareto, pinLabel -->
<!-- Vanilla JS: import { mountScatter } from 'cleospark/scatter'; mountScatter(el, { points, zones, onPointClick }) -->
<RadarChart {axes} {series} min={0} max={100} levels={4} bind:activeId />`,
  treemap: `<script lang="ts">
  import TreemapChart from 'cleospark/svelte/treemap';
  const tree = {
    id: 'disk',
    label: '/home/dev',
    children: [
      {
        id: 'src',
        label: 'src',
        color: '#13acf0',
        children: [
          { id: 'app', label: 'app', value: 48 },
          { id: 'target', label: 'target/release', value: 54, hatched: true }
        ]
      },
      {
        id: 'cache',
        label: '.cache',
        color: '#f59e0b',
        children: [{ id: 'crates', label: 'crates', value: 42, hatched: true }]
      }
    ]
  };
</script>
<TreemapChart
  data={tree}
  maxDepth={3}
  showLegend
  hatchLabel="Reclaimable"
  style="--cs-treemap-gap: 4px"
  formatValue={(v) => \`\${v} GiB\`}
/>`,
  pyramid: `<script lang="ts">
  import CohortPyramid from 'cleospark/svelte/cohort-pyramid';
  let pinned = $state<number | null>(2021);
</script>
<CohortPyramid
  {records}
  mode="stacked"
  ageStep={1}
  initialYear={2026}
  showPlay
  showSlider
  bind:pinnedBirth={pinned}
  groupALabel="Self-Serve"
  groupBLabel="Enterprise"
  formatAge={(a, z) => (z ? 'New' : \`\${a} yr\`)}
  formatY={(v) => \`$\${(v / 1000).toFixed(0)}k\`}
/>`,
  flame: `// Vanilla JS & Zero-JS SSR (cleospark/flame)
import { mountFlameGraph, parseFoldedStacks, renderFlameGraph } from 'cleospark/flame';

const root = parseFoldedStacks(\`
  worker_run;handle_request;db_query 42
  worker_run;handle_request;render_json 18
  worker_run;gc_sweep 9
\`);

const html = renderFlameGraph(root, { unit: 'ms', colorMode: 'monochrome' });
const handle = mountFlameGraph(document.getElementById('profile')!, root, { unit: 'ms' });
handle.setQuery('db_query');
handle.setView('sandwich');

// Svelte 5 (cleospark/svelte/flame)
// import FlameGraph from 'cleospark/svelte/flame';
// <FlameGraph data={root} bind:view bind:focusId bind:query colorMode="monochrome" unit="ms" />`
} as const;
