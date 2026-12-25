<p>
  <picture>
    <source
      media="(prefers-color-scheme: dark)"
      srcset="https://raw.githubusercontent.com/ApollosWave/cleospark/main/static/logo-dark.svg"
    >
    <source
      media="(prefers-color-scheme: light)"
      srcset="https://raw.githubusercontent.com/ApollosWave/cleospark/main/static/logo-light.svg"
    >
    <img
      alt="cleospark"
      src="https://raw.githubusercontent.com/ApollosWave/cleospark/main/static/logo-light.svg"
      width="320"
    >
  </picture>
</p>

Zero-dependency charting library for vanilla JS and Svelte 5, with zero-JS SSR strings.

Live demo and API docs: [cleospark.pages.dev](https://cleospark.pages.dev/) (LLM docs: [llms.txt](https://cleospark.pages.dev/llms.txt) · [llms-full.txt](https://cleospark.pages.dev/llms-full.txt))

## What It Gives You

- Pure TypeScript math in `cleospark/core/*` with zero DOM code.
- Escaped HTML and SVG strings in `cleospark/ssr` with 0 B of browser JavaScript.
- Imperative DOM mounting in `cleospark/vanilla` for plain HTML or Stimulus controllers.
- Optional Svelte 5 chart wrappers under `cleospark/svelte/*` (`svelte >= 5.29.0` peer dependency).
- Default UTC time ticks with `en-US` formatting so server output matches browser hydration.
- Light and dark theme tokens in `cleospark/theme.css`.

## Install

Install the prebuilt tarball directly from GitHub Releases (works with `bun`, `npm`, `pnpm`, and `yarn` with no build step):

```bash
bun add https://github.com/ApollosWave/cleospark/releases/download/v0.2.0/cleospark-0.2.0.tgz
```

```bash
npm install https://github.com/ApollosWave/cleospark/releases/download/v0.2.0/cleospark-0.2.0.tgz
```

Import the stylesheet once at your app root:

```js
import 'cleospark/theme.css';
```

## Quick Start

### Vanilla JS

```js
import 'cleospark/theme.css';
import { mountChart } from 'cleospark/vanilla';

const handle = mountChart(document.getElementById('chart'), {
  kind: 'line',
  height: 260,
  data: {
    x: [1, 2, 3, 4, 5],
    series: [{ id: 'visits', label: 'Visits', y: [120, 150, 140, 190, 210] }]
  }
});

// Later:
// handle.update(nextSpec);
// handle.resetZoom();
// handle.destroy();
```

### Zero-JS SSR

```js
import { renderToHTML, renderToSVG } from 'cleospark/ssr';

const html = renderToHTML({
  kind: 'line',
  ariaLabel: 'Weekly visits',
  data: {
    x: [1, 2, 3, 4],
    series: [{ id: 'visits', label: 'Visits', y: [40, 55, 48, 72] }]
  }
});
```

### Svelte 5

```svelte
<script lang="ts">
  import 'cleospark/theme.css';
  import LineChart from 'cleospark/svelte/line';

  const data = {
    x: [1, 2, 3, 4],
    series: [{ id: 'visits', label: 'Visits', y: [40, 55, 48, 72] }]
  };
</script>

<LineChart {data} height={260} ariaLabel="Weekly visits" />
```

### Gridlines

Cartesian Svelte charts (`LineChart`, `ComboChart`, `StackedAreaChart`, `BarChart`) accept a unified `grid` prop:

```svelte
<!-- Turn all gridlines off -->
<LineChart {data} grid={false} />

<!-- Turn on both horizontal and vertical dashed gridlines -->
<LineChart {data} grid={{ horizontal: true, vertical: true, dashed: true }} />

<!-- Knockout horizontal lines sliced over bars with right-side colored threshold ticks -->
<BarChart
  {data}
  mode="column"
  showTracks
  grid={{ horizontal: true, layer: 'front', color: 'var(--cs-bg)' }}
  yAxis={{
    position: 'right',
    tickMarks: true,
    ticks: [
      { value: 0, label: '0ms' },
      { value: 275, label: '275ms', color: 'var(--cs-poor)' }
    ]
  }}
/>
```

Passing `grid={true}` turns on solid horizontal and vertical lines. When omitted, horizontal gridlines default to on and vertical gridlines default to off.

### Bar Alignment, `--cs-bar-gap`, and `barRadius`

`ComboChart` defaults to `barAlignment="edge"` (also supports `"center"`, `"after"`, and `"before"`). Control bar spacing using CSS variable `--cs-bar-gap` (`px`, `%`, or `0..0.9` ratio), `barGap` on `ComboChart`, or `gap` on `BarChart`, and round bar corners with `barRadius` or `--cs-bar-radius`:

```svelte
<ComboChart {data} barRadius={4} style="--cs-bar-gap: 8px" />
<BarChart {data} mode="column" barRadius={6} style="--cs-bar-gap: 10px" />
```

### Nested Treemap

`TreemapChart` renders headered nested groups with `maxDepth`, `showLegend`, `--cs-treemap-gap`, click-to-zoom, and optional `hatched: true` striping on reclaimable or flagged nodes. See `/docs` for the full reference covering thresholds, annotations, tooltips, sync, zoom, and theme tokens.

## Subpath Exports

Exact subpaths come from `package.json`. CI caps below are enforced by `bun run size:strict` (`gzip level 9`, `es2022`, `svelte` externalized). Run `bun run size` for live byte counts or `bun run size:write` to refresh the benchmark snapshot.

| Subpath                               | Purpose                                                                | CI Budget Status                                                                           |
| :------------------------------------ | :--------------------------------------------------------------------- | :----------------------------------------------------------------------------------------- |
| `cleospark/core/*`                    | Pure TS math modules (scales, paths, quadtree, formatting)             | Not gated standalone (measured inside consumer bundles)                                    |
| `cleospark/ssr`                       | `renderToHTML` and `renderToSVG` (server only)                         | CI-enforced: `0 B` browser JS, clean bundle, zero `window`/`document` refs                 |
| `cleospark/vanilla`                   | `mountChart`, `mountRangeSlider`, `mountScatter`, `createSyncGroup`    | CI-enforced: `<= 14 KB` (`mountChart`), `<= 7 KB` (`mountRangeSlider`) with `theme.css`    |
| `cleospark/sparkline`                 | Standalone sparkline helper and renderer                               | CI-enforced: `<= 2.5 KB` (`2,560 B`)                                                       |
| `cleospark/distribution-bar`          | HTML/CSS distribution bar and status strip renderers                   | CI-enforced: `<= 0.9 KB` (`922 B`)                                                         |
| `cleospark/cohort`                    | HTML/CSS cohort retention grid renderer                                | CI-enforced: `<= 1.0 KB` (`1,024 B`)                                                       |
| `cleospark/sankey`                    | Isolated DAG Sankey layout and SVG renderer                            | CI-enforced: `<= 2.2 KB` (`2,253 B`)                                                       |
| `cleospark/trace`                     | Isolated HTML/CSS request trace waterfall renderer                     | CI-enforced: `<= 3.5 KB` (`3,584 B`)                                                       |
| `cleospark/map`                       | Pre-projected SVG world map renderer (no geometry bundled)             | CI-enforced: `<= 1.6 KB` (`1,638 B`)                                                       |
| `cleospark/map/world-110m.json`       | Optional pre-projected 174-country world geometry                      | CI-enforced: `<= 26 KB` (`26,624 B`)                                                       |
| `cleospark/treemap`                   | Isolated squarified treemap layout and SVG renderer                    | CI-enforced: `<= 2.25 KB` (`2,304 B`)                                                      |
| `cleospark/lineage`                   | Staged lineage DAG layout and SVG renderer                             | CI-enforced: `<= 3.2 KB` (`3,277 B`)                                                       |
| `cleospark/scatter`                   | Pareto frontier math, log scatter layout, and standalone SVG renderer  | CI-enforced: `<= 4.0 KB` (`4,096 B`)                                                       |
| `cleospark/radar`                     | Polar radar math and standalone SVG renderer                           | CI-enforced: `<= 2.0 KB` (`2,048 B`)                                                       |
| `cleospark/flame`                     | Folded-stack parser, SSR icicle/flame renderer, and `mountFlameGraph`  | CI-enforced: `<= 4.5 KB` SSR/parser/layout (`<= 10 KB` with `mountFlameGraph`)             |
| `cleospark/svelte/primitives`         | Headless Svelte 5 composition primitives                               | CI-enforced: `<= 12 KB` (`12,288 B`) minimal composable line chart + Tooltip + `theme.css` |
| `cleospark/svelte/line`               | `LineChart` (multi-series, comparison, spaghetti, stats)               | CI-enforced: `<= 19 KB` (`19,456 B`) with Tooltip + Legend + `theme.css`                   |
| `cleospark/svelte/combo`              | `ComboChart` (dual-Y, zones, thresholds, annotations)                  | CI-enforced: `<= 18 KB` (`18,432 B`) with Tooltip + Legend + `theme.css`                   |
| `cleospark/svelte/area`               | `StackedAreaChart` (stacked, percent, diverging)                       | CI-enforced: `<= 18 KB` (`18,432 B`) with CSS + `theme.css`                                |
| `cleospark/svelte/bar`                | `BarChart` (9 bar modes: column, stacked, histogram, waterfall, etc.)  | CI-enforced: `<= 22 KB` (`22,528 B`) with CSS + `theme.css`                                |
| `cleospark/svelte/sparkline`          | Svelte 5 `Sparkline` (line or bar via `kind="bar"`)                    | Not gated standalone                                                                       |
| `cleospark/svelte/spark-bar`          | Svelte 5 `SparkBar` inline bar sparkline with dashed `targetLine`      | Not gated standalone                                                                       |
| `cleospark/svelte/spark-funnel`       | Svelte 5 `SparkFunnel` inline miniature conversion funnel              | Not gated standalone                                                                       |
| `cleospark/svelte/donut`              | `DonutChart`                                                           | CI-enforced: `<= 8 KB` (`8,192 B`) with CSS + `theme.css`                                  |
| `cleospark/svelte/pie`                | `PieChart`                                                             | Not gated standalone (wrapper over `DonutChart`)                                           |
| `cleospark/svelte/funnel`             | `FunnelChart` (adaptive log scale + Reached/Dropped tooltip)           | CI-enforced: `<= 7.5 KB` (`7,680 B`) with CSS + `theme.css`                                |
| `cleospark/svelte/gauge`              | `Gauge` (semi-circular)                                                | Not gated standalone                                                                       |
| `cleospark/svelte/ring-gauge`         | `RingGauge`                                                            | Not gated standalone                                                                       |
| `cleospark/svelte/distribution-bar`   | `DistributionBar` (segmented bar with haloed pin and sibling dimming)  | Not gated standalone                                                                       |
| `cleospark/svelte/distribution-strip` | `DistributionStrip` (micro strip with optional right tabular value)    | Not gated standalone                                                                       |
| `cleospark/svelte/bullet-needle`      | `BulletNeedle` (tabular readout + stem/square over threshold rails)    | Not gated standalone                                                                       |
| `cleospark/svelte/phase-bar`          | `PhaseBreakdown` (stacked phase bar + before-to-after savings delta)   | Not gated standalone                                                                       |
| `cleospark/svelte/status-strip`       | `StatusStrip`                                                          | Not gated standalone                                                                       |
| `cleospark/svelte/cohort`             | `CohortGrid`                                                           | Not gated standalone                                                                       |
| `cleospark/svelte/sankey`             | `SankeyChart`                                                          | CI-enforced: `<= 7.5 KB` (`7,680 B`) with CSS + `theme.css`                                |
| `cleospark/svelte/trace`              | `TraceWaterfall`                                                       | Not gated standalone                                                                       |
| `cleospark/svelte/map`                | `WorldMap`                                                             | CI-enforced: `<= 6.0 KB` (`6,144 B`) with CSS + `theme.css`                                |
| `cleospark/svelte/cohort-pyramid`     | `CohortPyramid` (`Spring`-animated cohort scrubber)                    | Not gated standalone                                                                       |
| `cleospark/svelte/treemap`            | `TreemapChart` (`Tween`-animated click-to-zoom hierarchy)              | CI-enforced: `<= 10 KB` (`10,240 B`) with CSS + `theme.css`                                |
| `cleospark/svelte/lineage`            | `LineageGraph` (staged pipeline cards with ancestry tracing)           | CI-enforced: `<= 9.0 KB` (`9,216 B`) with CSS + `theme.css`                                |
| `cleospark/svelte/scatter`            | `ScatterChart` (log scales, Pareto frontier, quadrant, family paths)   | Not gated standalone                                                                       |
| `cleospark/svelte/radar`              | `RadarChart` (concentric rings, radial spokes, dense-series highlight) | Not gated standalone                                                                       |
| `cleospark/svelte/flame`              | `FlameGraph` (icicle, flame, self/total table, sandwich, regex search) | CI-enforced: `<= 11 KB` (`11,264 B`) with CSS + `theme.css`                                |
| `cleospark/svelte/tooltip`            | `Tooltip` (context or standalone portal)                               | Not gated standalone (measured inside `svelte/line` and `svelte/combo`)                    |
| `cleospark/svelte/legend`             | `Legend`                                                               | Not gated standalone (measured inside `svelte/line` and `svelte/combo`)                    |
| `cleospark/svelte/readout`            | `ReadoutBar`                                                           | Not gated standalone                                                                       |
| `cleospark/svelte/range-slider`       | `RangeSlider` (mini overview sparkline + drag handles for `zoomRange`) | Not gated standalone                                                                       |
| `cleospark/svelte/metric-header`      | `MetricHeader` (KPI title, value, delta, `invertDelta`, hover formula) | CI-enforced: `<= 4 KB` (`4,096 B`) with CSS + `theme.css`                                  |
| `cleospark/svelte/trend-indicator`    | `TrendIndicator` standalone delta pill with `invert` option            | Not gated standalone                                                                       |
| `cleospark/svelte/skeleton`           | `ChartSkeleton` zero-SVG loading placeholders (6 chart shapes)         | Not gated standalone                                                                       |
| `cleospark/svelte/a11y`               | `A11yTable`                                                            | Not gated standalone                                                                       |
| `cleospark/svelte/theme`              | `ThemeProvider`                                                        | Not gated standalone                                                                       |
| `cleospark/theme.css`                 | Light and dark CSS custom properties                                   | CI-enforced: `<= 819 B` gzip                                                               |

## Examples

- Interactive showcase (16 multi-demo pages with 30+ interactive charts, light by default with a header dark toggle) and full API docs at `/docs`: run `bun run dev` and open `/`.
- Vanilla JS demo page (run `bun run package` first so `dist/` exists): see [examples/vanilla/index.html](examples/vanilla/index.html).
- Datastar SSE live-streaming demo: see [examples/datastar-sse/README.md](examples/datastar-sse/README.md).
- Rails ERB and Stimulus guide: see [examples/rails-erb/README.md](examples/rails-erb/README.md).

## Checks

```bash
dictator lint .
bun run verify
```

Individual commands:

```bash
bun run check
bun run lint
bun run test
bun run package
bunx --no-install publint
bun run size
bun run size:strict
bun run size:write
bun run bench
```

## License and Attribution

Copyright (c) 2026 ApollosWave LLC. Licensed under **BSD-3-Clause**. See [LICENSE](LICENSE).

Design ideas and bundled map geometry build on open-source work from `Rich-Harris/pancake` (MIT), `d3/d3-array` (ISC), `seuros/kaunta` (MIT), and `topojson/world-atlas` (ISC). Full notices live in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
