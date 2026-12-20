# Datastar and SSE Integration

cleospark works cleanly with HTML-over-the-wire SSE backends (Rust, Go, Ruby, Python) that use Datastar. You do not need Chart.js, a frontend bundler, or a client framework.

## 1. Zero-JS SVG Fragments Over SSE

Render escaped SVG strings on the server with `cleospark/ssr`, `cleospark/sparkline`, `cleospark/distribution-bar`, `cleospark/trace`, or `cleospark/map`. Push the HTML fragment into a container ID with Datastar's `patch-elements` event.

```js
// Server-side helper (Node worker or background renderer)
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

import { renderWorldMapSVG } from 'cleospark/map';
import { renderSparklineSVG } from 'cleospark/sparkline';
import { renderToHTML } from 'cleospark/ssr';

const req = createRequire(import.meta.url);
const worldPaths = JSON.parse(readFileSync(req.resolve('cleospark/map/world-110m.json'), 'utf8'));

export function renderDashboardFragments(spec, sparkValues, mapRows) {
  return {
    chartHtml: renderToHTML(spec),
    sparkHtml: renderSparklineSVG({ values: sparkValues, width: 120, height: 28, ariaLabel: 'Trend' }),
    mapHtml: renderWorldMapSVG(worldPaths, mapRows, { ariaLabel: 'Visitors by country' })
  };
}
```

Pair the chart with a native `<details>` element so visitors can inspect exact numbers without JavaScript:

```html
<div id="pageviews-chart"><!-- server-rendered SVG from cleospark/ssr --></div>
<details>
  <summary>View chart data</summary>
  <table>
    <thead>
      <tr>
        <th scope="col">Date</th>
        <th scope="col">Views</th>
      </tr>
    </thead>
    <tbody id="timeseries-rows"></tbody>
  </table>
</details>
```

## 2. Optional Client Hydration for Hover Tooltips

If you want pointer crosshair tooltips on live Datastar signals, call `mountSparkline` or `mountChart` inside a `data-effect` hook and return the cleanup function on teardown:

```html
<link rel="stylesheet" href="/assets/cleospark/theme.css" />
<div id="kpi-spark"></div>
<script type="module">
  import { mountSparkline } from '/assets/cleospark/sparkline/index.js';

  const handle = mountSparkline(document.getElementById('kpi-spark'), {
    values: [14, 18, 16, 22, 28, 25],
    width: 140,
    height: 32,
    crosshair: true
  });

  window.updateKpiSpark = (values) => handle.update({ values, width: 140, height: 32, crosshair: true });
</script>
```

In `cleospark/map`, `cleospark/map/world-110m.json` stays optional (`25,438 B` gzip on its own). If you only need a single region or a sparkline, never import `world-110m.json` and your page payload stays under `3 KB` gzip.
