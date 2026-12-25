import pkg from '../../package.json';
import * as C from './docs/docs-charts.js';
import * as D from './docs/docs-snippets.js';
import { EXAMPLE_GROUPS } from './examples/catalog.js';

const SITE = 'https://cleospark.pages.dev';
const REPO = 'https://github.com/ApollosWave/cleospark';
const RELEASE_URL = `${REPO}/releases/download/v${pkg.version}/cleospark-${pkg.version}.tgz`;

const EXTRA_SNIPPETS = `\`\`\`svelte
<script lang="ts">
  import 'cleospark/theme.css';
  import A11yTable from 'cleospark/svelte/a11y';
  import StackedAreaChart from 'cleospark/svelte/area';
  import CohortGrid from 'cleospark/svelte/cohort';
  import DistributionBar from 'cleospark/svelte/distribution-bar';
  import DonutChart from 'cleospark/svelte/donut';
  import Gauge from 'cleospark/svelte/gauge';
  import LineageGraph from 'cleospark/svelte/lineage';
  import WorldMap from 'cleospark/svelte/map';
  import world110m from 'cleospark/map/world-110m.json';
  import PieChart from 'cleospark/svelte/pie';
  import RingGauge from 'cleospark/svelte/ring-gauge';
  import SankeyChart from 'cleospark/svelte/sankey';
  import Sparkline from 'cleospark/svelte/sparkline';
  import StatusStrip from 'cleospark/svelte/status-strip';
  import ThemeProvider from 'cleospark/svelte/theme';
  import TraceWaterfall from 'cleospark/svelte/trace';
</script>

<ThemeProvider theme="dark">
  <StackedAreaChart {data} mode="normal" height={240} />
  <DonutChart data={slices} innerRadius={0.62} />
  <PieChart data={slices} />
  <Gauge value={72} min={0} max={100} label="CPU" />
  <RingGauge value={84} max={100} label="SLO" />
  <Sparkline values={[12, 18, 15, 24, 29]} comparison={[10, 14, 14, 19, 22]} />
  <DistributionBar segments={buckets} marker={75} markerLabel="p75 2.1s" />
  <StatusStrip blocks={uptimeBlocks} />
  <CohortGrid rows={cohortRows} periodLabels={['W0', 'W1', 'W2', 'W3']} />
  <SankeyChart data={flowData} height={280} />
  <TraceWaterfall spans={requestSpans} />
  <WorldMap paths={world110m} data={countryMetrics} />
  <LineageGraph data={pipelineDag} />
  <A11yTable {data} caption="Series breakdown" collapsible />
</ThemeProvider>
\`\`\``;

const CORE_TYPES = `\`\`\`ts
type XDatum = number | Date | string;
type ScaleType = 'linear' | 'log' | 'time' | 'band';
type CurveType = 'linear' | 'monotone' | 'step-before' | 'step-after';

interface ColumnarData {
  x: ReadonlyArray<XDatum>;
  series: ReadonlyArray<SeriesSpec>;
}

interface SeriesSpec {
  id: string;
  label?: string;
  y: ReadonlyArray<number | null | undefined>;
  yAxisId?: string;
  color?: string;
  kind?: 'line' | 'area' | 'bar';
  curve?: CurveType;
  connectNulls?: boolean;
  colorMode?: 'series' | 'threshold';
  showPoints?: 'auto' | 'always' | 'never';
  visible?: boolean;
  dashed?: boolean;
  strokeWidth?: number;
  fillOpacity?: number;
  comparison?: ReadonlyArray<number | null | undefined>;
  comparisonLabel?: string;
  forecastFrom?: number;
  bandLower?: ReadonlyArray<number | null | undefined>;
  bandUpper?: ReadonlyArray<number | null | undefined>;
  bandOpacity?: number;
  bandLabel?: string;
}

type FormatPreset =
  | { kind: 'number'; decimals?: number; locale?: string }
  | { kind: 'compact'; decimals?: number; locale?: string }
  | { kind: 'currency'; currency: string; minorUnits?: boolean; decimals?: number; locale?: string }
  | { kind: 'percent'; decimals?: number; locale?: string }
  | { kind: 'fx'; decimals?: number; locale?: string }
  | { kind: 'duration-s'; decimals?: number }
  | { kind: 'duration-ms'; decimals?: number };
\`\`\``;

const SIZE_NOTE =
  `Measured gzip level 9 (${D.BENCHMARKS_META.generatedAt}, \`es2022\`, ` +
  `\`svelte\` externalized, \`theme.css\` = ${D.fmtBytes(D.BENCHMARKS_META.themeCssBytes)}).`;

const GOTCHAS: readonly string[] = [
  'Import `cleospark/theme.css` once at your app root; ' +
    'all Svelte and vanilla charts read `--cs-*` tokens from `.cs-root`.',
  'Dark theme is opt-in: wrap charts in `<ThemeProvider theme="dark">` ' +
    'or set `data-theme="dark"` on `.cs-root` or an ancestor.',
  'Bar spacing prop name differs by component: `barGap` on `ComboChart`, ' +
    '`gap` on `BarChart`, or CSS `--cs-bar-gap` on both.',
  '`FunnelChart` takes `data={stages}` (not `stages={stages}`); ' +
    '`scale` defaults to `"auto"` (switches to log when top/bottom >= 20:1).',
  '`WorldMap` keeps geometry separate so bundles stay small: ' +
    'import `cleospark/map/world-110m.json` and pass `paths={world110m}`.',
  '`RangeSlider` supports optional `step` snapping (e.g. `step={1}` for integer batches) ' +
    'and `showReset={false}` when paired with a zoomable chart.',
  'Time scales default to `timeZone="UTC"` and `locale="en-US"` so SSR matches hydration. ' +
    'Pass `timeZone` (e.g. `"America/New_York"`) for local calendar ticks.',
  'Zero-JS SSR (`cleospark/ssr`) returns escaped HTML/SVG strings with zero browser globals; ' +
    'interactive wrappers use `role="group"`.',
  'User colors pass through `safeColor()` (`#hex`, `rgb/hsl/oklch`, `var(--token, #hex)`, ' +
    'named colors) to block CSS injection.'
];

function mdTable(headers: readonly string[], rows: ReadonlyArray<readonly string[]>): string {
  const esc = (cell: string) => cell.replaceAll('|', '\\|');
  const head = `| ${headers.join(' | ')} |`;
  const sep = `| ${headers.map(() => '---').join(' | ')} |`;
  const body = rows.map((r) => `| ${r.map(esc).join(' | ')} |`).join('\n');
  return `${head}\n${sep}\n${body}`;
}

function subpathSections(): string {
  return D.SUBPATH_GROUPS.map((group) => {
    const table = mdTable(
      ['Subpath', 'JS (gzip)', 'Total (gzip)', 'CI Cap', 'Purpose'],
      group.rows.map((r) => [`\`${r.subpath}\``, r.jsText, r.totalText, r.capText, r.purpose])
    );
    return `### ${group.title}\n\n${table}`;
  }).join('\n\n');
}

function exampleSections(): string {
  return EXAMPLE_GROUPS.map((bucket) => {
    const lines = bucket.items.map(
      (item) => `- [${item.title}](${SITE}/examples/${item.slug}): ${item.summary} (\`${item.subpath}\`)`
    );
    return `### ${bucket.name}\n\n${lines.join('\n')}`;
  }).join('\n\n');
}

export function buildLlmsIndex(): string {
  const totalExports = Object.keys(pkg.exports).filter((k) => k !== './package.json').length;
  return [
    `# ${pkg.name}`,
    '',
    `> ${pkg.description} Version ${pkg.version}, ${pkg.license} license. Zero runtime dependencies.`,
    '',
    `- Full LLM reference (single Markdown file): ${SITE}/llms-full.txt`,
    `- Interactive docs and live gzip table: ${SITE}/docs`,
    `- Live showcase (16 pages, 30+ charts): ${SITE}/`,
    `- Source repository: ${REPO}`,
    `- Install (Bun): \`bun add ${RELEASE_URL}\``,
    `- Install (npm): \`npm install ${RELEASE_URL}\``,
    '',
    '## Docs and Guides',
    '',
    `- [Full LLM Reference](${SITE}/llms-full.txt): ` +
      'Complete API, data shapes, chart recipes, theme tokens, and gotchas.',
    `- [API Docs](${SITE}/docs): ` +
      'Quick start tabs, subpath byte table, grid/combo/threshold/tooltip guides, and theme tokens.',
    `- [README](${REPO}/blob/main/README.md): Overview, install, subpath matrix, and verification commands.`,
    `- [Rails ERB and Stimulus Guide](${REPO}/blob/main/examples/rails-erb/README.md): ` +
      'Using cleospark/vanilla and cleospark/ssr in Rails without Svelte.',
    `- [Datastar SSE Streaming Example](${REPO}/blob/main/examples/datastar-sse/README.md): ` +
      'Server-rendered HTML updates over SSE.',
    `- [Vanilla HTML Example](${REPO}/blob/main/examples/vanilla/index.html): Plain HTML mountChart usage.`,
    '',
    `## Subpath Exports (${totalExports})`,
    '',
    SIZE_NOTE,
    '',
    subpathSections(),
    '',
    '## Live Showcase Examples',
    '',
    exampleSections(),
    ''
  ].join('\n');
}

export function buildLlmsFull(): string {
  const totalExports = Object.keys(pkg.exports).filter((k) => k !== './package.json').length;
  const quickStarts = D.QUICK_START_TABS.map((tab) => {
    const lang = tab.id === 'svelte' || tab.id === 'primitives' ? 'svelte' : 'ts';
    return `### ${tab.label} (\`${tab.subpath}\`)\n\n${tab.summary}\n\n\`\`\`${lang}\n${tab.code}\n\`\`\``;
  }).join('\n\n');

  const tokenTable = mdTable(
    ['Token', 'Light', 'Dark', 'Role'],
    D.THEME_TOKENS.map(([name, light, dark, role]) => [`\`${name}\``, `\`${light}\``, `\`${dark}\``, role])
  );

  return [
    `# ${pkg.name} Full Reference (v${pkg.version})`,
    '',
    `> ${pkg.description} ${pkg.license} license. Zero runtime dependencies. ` +
      'Optional peer dependency: `svelte >= 5.29.0` (only for `cleospark/svelte/*`).',
    '',
    `- Website: ${SITE}/`,
    `- Docs: ${SITE}/docs`,
    `- Compact index: ${SITE}/llms.txt`,
    `- Repository: ${REPO}`,
    '',
    '## Install',
    '',
    '```bash',
    `bun add ${RELEASE_URL}`,
    `# or: npm install ${RELEASE_URL}`,
    '```',
    '',
    'Import the stylesheet once at your app root:',
    '',
    '```js',
    "import 'cleospark/theme.css';",
    '```',
    '',
    '## Quick Start (All 4 Layers)',
    '',
    quickStarts,
    '',
    '## Core Data Types (`cleospark/core/types`)',
    '',
    CORE_TYPES,
    '',
    `## All ${totalExports} Subpath Exports and Live Sizes`,
    '',
    SIZE_NOTE,
    '',
    subpathSections(),
    '',
    '## Unified Grid API',
    '',
    mdTable(
      ['Option', 'Behavior'],
      D.REF_TABLES.grid.map(([k, v]) => [`\`${k}\``, v])
    ),
    '',
    '```svelte',
    D.SNIPPETS.grid,
    '```',
    '',
    '## Combo Alignment, Bar Gaps, and Rounded Corners',
    '',
    mdTable(
      ['Option', 'Behavior'],
      D.REF_TABLES.barAlignment.map(([k, v]) => [`\`${k}\``, v])
    ),
    '',
    '```svelte',
    D.SNIPPETS.combo,
    '```',
    '',
    '## Thresholds, Zones, and Annotations',
    '',
    mdTable(
      ['Option', 'Behavior'],
      D.REF_TABLES.annotations.map(([k, v]) => [`\`${k}\``, v])
    ),
    '',
    '```svelte',
    D.SNIPPETS.thresholds,
    '```',
    '',
    '## Tooltips, Sync Groups, and Zoom (`RangeSlider`)',
    '',
    mdTable(
      ['Option', 'Behavior'],
      C.TOOLTIP_ROWS.map(([k, v]) => [`\`${k}\``, v])
    ),
    '',
    '```svelte',
    D.SNIPPETS.syncZoom,
    '```',
    '',
    '## Chart Recipes',
    '',
    '### LineChart (Forecast Split, Confidence Bands, Hatched Missing Gaps)',
    '',
    '```svelte',
    C.CHART_SNIPPETS.forecast,
    '```',
    '',
    '### BarChart (9 Modes, Tracks, Patterns, Threshold Ticks)',
    '',
    '```svelte',
    C.CHART_SNIPPETS.bar,
    '```',
    '',
    '### ScatterChart (Pareto + Log Scales) and RadarChart',
    '',
    '```svelte',
    C.CHART_SNIPPETS.scatterRadar,
    '```',
    '',
    '### TreemapChart (Nested Groups, Click-to-Zoom, Hatching)',
    '',
    mdTable(
      ['Option', 'Behavior'],
      C.TREEMAP_ROWS.map(([k, v]) => [`\`${k}\``, v])
    ),
    '',
    '```svelte',
    C.CHART_SNIPPETS.treemap,
    '```',
    '',
    '### FlameGraph (Profiling Icicle, Flame, Table, Sandwich)',
    '',
    mdTable(
      ['Option', 'Behavior'],
      C.FLAME_ROWS.map(([k, v]) => [`\`${k}\``, v])
    ),
    '',
    '```ts',
    C.CHART_SNIPPETS.flame,
    '```',
    '',
    '### CohortPyramid (Spring-Animated Scrubber)',
    '',
    '```svelte',
    C.CHART_SNIPPETS.pyramid,
    '```',
    '',
    '### Inline Metrics, SparkBars, BulletNeedles, PhaseBreakdown, Funnels, Skeletons',
    '',
    '```svelte',
    C.CHART_SNIPPETS.sparks,
    '```',
    '',
    '### Area, Donut, Pie, Gauges, Status, Cohort, Sankey, Trace, WorldMap, Lineage, Theme, A11y',
    '',
    EXTRA_SNIPPETS,
    '',
    '## Theme Tokens (`cleospark/theme.css`)',
    '',
    tokenTable,
    '',
    '```css',
    D.SNIPPETS.themeOverride,
    '```',
    '',
    '## Accessibility and UTC Defaults',
    '',
    mdTable(
      ['Keys', 'Action'],
      D.REF_TABLES.a11yKeys.map(([k, v]) => [`\`${k}\``, v])
    ),
    '',
    '```svelte',
    D.SNIPPETS.a11y,
    '```',
    '',
    '## Implementation Notes and Gotchas',
    '',
    GOTCHAS.map((g) => `- ${g}`).join('\n'),
    '',
    '## Live Showcase URLs',
    '',
    exampleSections(),
    ''
  ].join('\n');
}
