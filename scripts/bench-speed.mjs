import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';

import { buildLinePath } from '../dist/core/path.js';
import { buildPlotLayout } from '../dist/core/plot-model.js';
import { createQuadtree } from '../dist/core/quadtree.js';
import { renderWorldMapSVG } from '../dist/map/index.js';
import { layoutSankey } from '../dist/sankey/index.js';
import { renderToHTML, renderToSVG } from '../dist/ssr/index.js';
import { layoutTrace } from '../dist/trace/index.js';
import { layoutTreemap } from '../dist/treemap/index.js';
import { mergeBenchmarkData, parseWritePath } from './check-size.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const WORLD_PATH = join(ROOT, 'dist', 'map', 'world-110m.json');

const round2 = (n) => Math.round(n * 100) / 100;

function percentile(sorted, p) {
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil(p * sorted.length) - 1));
  return sorted[idx];
}

function measure(task, runs, fn, formatOutput) {
  const t0 = performance.now();
  const first = fn();
  const coldMs = performance.now() - t0;

  const samples = [];
  let last = first;
  for (let i = 0; i < runs; i++) {
    const s0 = performance.now();
    last = fn();
    samples.push(performance.now() - s0);
  }
  samples.sort((a, b) => a - b);

  const row = {
    task,
    runs,
    coldMs: round2(coldMs),
    p50Ms: round2(percentile(samples, 0.5)),
    p95Ms: round2(percentile(samples, 0.95)),
    output: formatOutput(last)
  };
  console.log(
    `${row.task}: cold=${row.coldMs.toFixed(2)} ms p50=${row.p50Ms.toFixed(2)} ms ` +
      `p95=${row.p95Ms.toFixed(2)} ms (${row.runs} warm, ${row.output})`
  );
  return row;
}

function makeSeriesData(seriesCount, pointCount, baseStep = 3600_000) {
  const start = Date.UTC(2026, 0, 1);
  const x = Array.from({ length: pointCount }, (_, i) => start + i * baseStep);
  const series = Array.from({ length: seriesCount }, (_, s) => ({
    id: `s${s}`,
    label: `Series ${s + 1}`,
    y: Array.from({ length: pointCount }, (_, i) => 40 + s * 12 + Math.sin(i * 0.17 + s) * 18 + (i % 7) * 1.5)
  }));
  return { x, series };
}

function makeQuadPoints(seriesCount, pointCount) {
  const pts = [];
  for (let s = 0; s < seriesCount; s++) {
    for (let i = 0; i < pointCount; i++) {
      pts.push({
        x: (i / (pointCount - 1)) * 100,
        y: 10 + ((s * 37 + i * 13) % 80) + Math.sin(i * 0.3 + s) * 4,
        seriesIndex: s,
        pointIndex: i
      });
    }
  }
  return pts;
}

function makeSankeyData() {
  return {
    nodes: [
      { id: 'search', label: 'Search' },
      { id: 'direct', label: 'Direct' },
      { id: 'social', label: 'Social' },
      { id: 'docs', label: 'Docs' },
      { id: 'pricing', label: 'Pricing' },
      { id: 'signup', label: 'Signup' },
      { id: 'active', label: 'Active' },
      { id: 'paid', label: 'Paid' }
    ],
    links: [
      { source: 'search', target: 'docs', value: 420 },
      { source: 'search', target: 'pricing', value: 180 },
      { source: 'direct', target: 'docs', value: 260 },
      { source: 'direct', target: 'pricing', value: 210 },
      { source: 'social', target: 'docs', value: 140 },
      { source: 'docs', target: 'signup', value: 380 },
      { source: 'pricing', target: 'signup', value: 290 },
      { source: 'docs', target: 'pricing', value: 190 },
      { source: 'signup', target: 'active', value: 490 },
      { source: 'active', target: 'paid', value: 210 },
      { source: 'pricing', target: 'paid', value: 95 }
    ]
  };
}

function makeTreemapData() {
  const groups = ['Core', 'Storage', 'Network', 'UI'];
  return {
    id: 'root',
    label: 'Workspace',
    children: groups.map((g, gi) => ({
      id: g.toLowerCase(),
      label: g,
      children: Array.from({ length: 6 }, (_, li) => ({
        id: `${g.toLowerCase()}-${li}`,
        label: `${g} ${li + 1}`,
        value: 120 + gi * 45 + (li + 1) * 35
      }))
    }))
  };
}

function makeTraceSpans() {
  const kinds = ['http', 'db', 'view', 'queue', 'internal'];
  const spans = [{ id: 'root', label: 'GET /dashboard', kind: 'http', startMs: 0, durationMs: 148, status: 200 }];
  for (let i = 1; i <= 15; i++) {
    const parentId = i <= 4 ? 'root' : `s-${((i - 1) % 4) + 1}`;
    spans.push({
      id: `s-${i}`,
      parentId,
      label: `span.${kinds[i % kinds.length]}.${i}`,
      kind: kinds[i % kinds.length],
      startMs: i * 7.5,
      durationMs: 12 + (i % 5) * 9,
      status: i === 12 ? 500 : 200
    });
  }
  return spans;
}

function makeMapData() {
  const codes = [
    '840',
    '276',
    '826',
    '250',
    '392',
    '124',
    '036',
    '076',
    '356',
    '528',
    '752',
    '756',
    '724',
    '380',
    '410',
    '702',
    '616',
    '578',
    '208',
    '372'
  ];
  return codes.map((code, i) => ({ code, value: 450 + i * 185 }));
}

function main() {
  const writePath = parseWritePath(ROOT);
  if (!existsSync(WORLD_PATH)) {
    throw new Error(`Missing ${WORLD_PATH}. Run "bun run package" first.`);
  }

  const lineSpec = { kind: 'line', ariaLabel: 'Weekly visits', data: makeSeriesData(6, 100) };
  const areaSpec = { kind: 'stacked-area', ariaLabel: 'Traffic mix', data: makeSeriesData(4, 120) };
  const line10kSpec = { kind: 'line', data: makeSeriesData(1, 10_000, 60_000) };
  const quadPoints = makeQuadPoints(180, 50);
  const quadQueries = Array.from({ length: 100 }, (_, i) => [((i * 19) % 100) + 0.3, ((i * 29) % 80) + 10]);
  const sankeyData = makeSankeyData();
  const treemapData = makeTreemapData();
  const traceSpans = makeTraceSpans();
  const worldPaths = JSON.parse(readFileSync(WORLD_PATH, 'utf8'));
  const mapData = makeMapData();

  const speeds = [
    measure(
      'SSR renderToHTML (6 series x 100 pts)',
      30,
      () => renderToHTML(lineSpec),
      (html) => `${Buffer.byteLength(html).toLocaleString('en-US')} B`
    ),
    measure(
      'SSR renderToSVG stacked area (4 x 120 pts)',
      30,
      () => renderToSVG(areaSpec),
      (svg) => `${Buffer.byteLength(svg).toLocaleString('en-US')} B`
    ),
    measure(
      'Plot layout + line path (10,000 pts)',
      30,
      () => {
        const layout = buildPlotLayout(line10kSpec, 960);
        const s0 = layout.sd[0];
        const yS = layout.yAt(s0.s.yAxisId);
        return buildLinePath(
          layout.xc,
          s0.ys.map((v) => (v == null ? null : yS(v)))
        );
      },
      (d) => `${Buffer.byteLength(d).toLocaleString('en-US')} B path`
    ),
    measure(
      'Quadtree build (180 x 50 = 9,000 pts)',
      20,
      () => createQuadtree(quadPoints),
      () => '9,000 pts'
    ),
    (() => {
      const qt = createQuadtree(quadPoints);
      return measure(
        'Quadtree nearest (100 queries)',
        30,
        () => {
          let hits = 0;
          for (const [qx, qy] of quadQueries) {
            if (qt.findNearest(qx, qy, 640, 240, 24)) hits++;
          }
          return hits;
        },
        (hits) => `${hits}/100 hits`
      );
    })(),
    measure(
      'Sankey layout (8 nodes, 11 links)',
      30,
      () => layoutSankey(sankeyData, 640, 320),
      (l) => `${l.nodes.length} nodes, ${l.links.length} links`
    ),
    measure(
      'Treemap layout (24 leaf nodes)',
      30,
      () => layoutTreemap(treemapData, 640, 400),
      (l) => `${l.nodes.filter((n) => !n.hasChildren).length} leaves`
    ),
    measure(
      'Trace waterfall layout (16 spans)',
      30,
      () => layoutTrace(traceSpans),
      (l) => `${l.rows.length} rows`
    ),
    measure(
      'World map SSR (174 countries)',
      30,
      () => renderWorldMapSVG(worldPaths, mapData),
      (svg) => `${Buffer.byteLength(svg).toLocaleString('en-US')} B`
    )
  ];

  if (writePath) mergeBenchmarkData(writePath, { speeds });
}

main();
