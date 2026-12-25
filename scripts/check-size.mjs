import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { cpus, tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

import { svelte } from '@sveltejs/vite-plugin-svelte';
import { transformSync } from 'esbuild';
import { build } from 'vite';

const ROOT = resolve(import.meta.dirname, '..');
const STRICT = process.argv.includes('--strict');
const THEME_PATH = join(ROOT, 'dist', 'theme.css');
const THEME_LIMIT = 819;
const DOM_REF_RE = /\b(?:window|document)\b/g;

export function parseWritePath(rootDir = ROOT) {
  const idx = process.argv.indexOf('--write');
  if (idx === -1) return null;
  const target = process.argv[idx + 1];
  if (!target || target.startsWith('-')) {
    throw new Error('Missing file path after --write');
  }
  return resolve(rootDir, target);
}

const entry = (subpath, names) =>
  `import { ${names} } from ${JSON.stringify(join(ROOT, 'dist', subpath))}; export { ${names} };`;

const svelteEntry = (relPath, name) =>
  `import ${name} from ${JSON.stringify(join(ROOT, 'dist', relPath))}; export { ${name} };`;

const svelteCombo = (relPath, name) =>
  [
    `import ${name} from ${JSON.stringify(join(ROOT, 'dist', relPath))};`,
    `import Tooltip from ${JSON.stringify(join(ROOT, 'dist/svelte/Tooltip.svelte'))};`,
    `import Legend from ${JSON.stringify(join(ROOT, 'dist/svelte/Legend.svelte'))};`,
    `export { ${name}, Tooltip, Legend };`
  ].join('\n');

const STANDALONE_SPECS = [
  ['distribution-bar-standalone', 'distribution-bar', 922, 'renderDistributionStrip'],
  ['cohort-standalone', 'cohort', 1024, 'renderCohortGrid'],
  ['map-standalone', 'map', 1638, 'renderWorldMapSVG', 'renderWorldMapSVG (no geometry)'],
  ['radar-standalone', 'radar', 2048, 'renderRadarSVG'],
  ['sankey-standalone', 'sankey', 2253, 'layoutSankey'],
  ['treemap-standalone', 'treemap', 2304, 'renderTreemapSVG'],
  ['sparkline-standalone', 'sparkline', 2560, 'mountSparkline'],
  ['lineage-standalone', 'lineage', 3277, 'renderLineageSVG'],
  ['trace-standalone', 'trace', 3584, 'renderTraceWaterfall'],
  ['scatter-standalone', 'scatter', 4096, 'renderScatterSVG'],
  [
    'flame-standalone',
    'flame',
    4608,
    'renderFlameGraph, parseFoldedStacks, layoutFlame',
    'renderFlameGraph + parseFoldedStacks + layoutFlame (SSR, 0 DOM refs)',
    true
  ],
  [
    'flame-interactive',
    'flame',
    10240,
    'mountFlameGraph, parseFoldedStacks',
    'mountFlameGraph (icicle/flame/table/sandwich + zoom + search + tooltip)'
  ]
];

const SVELTE_SPECS = [
  ['svelte-metric-header', 'metric-header', 4096, 'svelte/MetricHeader.svelte', 'MetricHeader'],
  ['svelte-map', 'map', 6144, 'svelte/charts/WorldMap.svelte', 'WorldMap'],
  ['svelte-sankey', 'sankey', 7680, 'svelte/charts/SankeyChart.svelte', 'SankeyChart'],
  ['svelte-funnel', 'funnel', 7680, 'svelte/charts/FunnelChart.svelte', 'FunnelChart'],
  ['svelte-donut', 'donut', 8192, 'svelte/charts/DonutChart.svelte', 'DonutChart'],
  ['svelte-lineage', 'lineage', 9216, 'svelte/charts/LineageGraph.svelte', 'LineageGraph'],
  ['svelte-treemap', 'treemap', 10240, 'svelte/charts/TreemapChart.svelte', 'TreemapChart'],
  ['svelte-flame', 'flame', 11264, 'svelte/charts/FlameGraph.svelte', 'FlameGraph'],
  ['svelte-area', 'area', 18432, 'svelte/charts/StackedAreaChart.svelte', 'StackedAreaChart'],
  ['svelte-bar', 'bar', 22528, 'svelte/charts/BarChart.svelte', 'BarChart', 'BarChart (9 modes) + CSS + theme.css']
];

const TARGETS = [
  {
    name: 'ssr-server-only',
    subpath: 'cleospark/ssr',
    limitJs: 0,
    serverOnly: true,
    includeTheme: false,
    checkFile: 'ssr/index.js',
    note: 'Server-only HTML/SVG (0 DOM refs)',
    code: entry('ssr/index.js', 'renderToHTML, renderToSVG')
  },
  ...STANDALONE_SPECS.map(([name, slug, limitJs, sym, note, noDomRefs]) => ({
    name,
    subpath: `cleospark/${slug}`,
    limitJs,
    includeTheme: false,
    noDomRefs: Boolean(noDomRefs),
    note: note ?? sym,
    code: entry(`${slug}/index.js`, sym)
  })),
  {
    name: 'map-world-110m',
    subpath: 'cleospark/map/world-110m.json',
    limitJs: 26624,
    assetPath: 'map/world-110m.json',
    includeTheme: false,
    note: 'Optional 174-country JSON'
  },
  {
    name: 'vanilla-single',
    subpath: 'cleospark/vanilla',
    limitJs: 14 * 1024,
    includeTheme: true,
    note: 'mountChart + theme.css (8 chart kinds)',
    code: entry('vanilla/index.js', 'mountChart')
  },
  {
    name: 'vanilla-range-slider',
    subpath: 'cleospark/vanilla',
    limitJs: 7 * 1024,
    includeTheme: true,
    note: 'mountRangeSlider + createSyncGroup + theme.css',
    code: entry('vanilla/index.js', 'mountRangeSlider, createSyncGroup')
  },
  ...SVELTE_SPECS.map(([name, slug, limitJs, rel, sym, note]) => ({
    name,
    subpath: `cleospark/svelte/${slug}`,
    limitJs,
    includeTheme: true,
    note: note ?? `${sym} + CSS + theme.css`,
    code: svelteEntry(rel, sym)
  })),
  {
    name: 'svelte-primitives-minimal',
    subpath: 'cleospark/svelte/primitives',
    limitJs: 12 * 1024,
    includeTheme: true,
    note: 'Chart + AxisX/Y + Grid + ScaledSvg + Line + Crosshair + Tooltip + CSS + theme.css',
    code: [
      `import { Chart, AxisX, AxisY, Grid, ScaledSvg, Line, Crosshair } from ${JSON.stringify(
        join(ROOT, 'dist/svelte/primitives/index.js')
      )};`,
      `import Tooltip from ${JSON.stringify(join(ROOT, 'dist/svelte/Tooltip.svelte'))};`,
      'export { Chart, AxisX, AxisY, Grid, ScaledSvg, Line, Crosshair, Tooltip };'
    ].join('\n')
  },
  {
    name: 'svelte-combo-bundle',
    subpath: 'cleospark/svelte/combo',
    limitJs: 18 * 1024,
    includeTheme: true,
    note: 'ComboChart + Tooltip + Legend + CSS + theme.css',
    code: svelteCombo('svelte/charts/ComboChart.svelte', 'ComboChart')
  },
  {
    name: 'svelte-line-combo',
    subpath: 'cleospark/svelte/line',
    limitJs: 19 * 1024,
    includeTheme: true,
    note: 'LineChart + Tooltip + Legend + CSS + theme.css',
    code: svelteCombo('svelte/charts/LineChart.svelte', 'LineChart')
  }
];

const gzipLen = (buf) => gzipSync(buf, { level: 9 }).length;

const makeRow = (name, subpath, opts) => ({
  name,
  subpath,
  jsBytes: opts.jsBytes ?? 0,
  cssBytes: opts.cssBytes ?? 0,
  themeBytes: opts.themeBytes ?? 0,
  assetBytes: opts.assetBytes ?? 0,
  ...(opts.serverBytes !== undefined ? { serverBytes: opts.serverBytes } : {}),
  totalBytes: opts.totalBytes,
  limitBytes: opts.limitBytes,
  over: opts.over,
  note: opts.note
});

async function bundleTarget(work, target) {
  const entryFile = join(work, `${target.name}.js`);
  const outDir = join(work, `out-${target.name}`);
  mkdirSync(outDir, { recursive: true });
  writeFileSync(entryFile, target.code);

  const result = await build({
    configFile: false,
    root: work,
    logLevel: 'silent',
    plugins: [svelte({ compilerOptions: { css: 'external' } })],
    build: {
      target: 'es2022',
      outDir,
      emptyOutDir: true,
      minify: 'esbuild',
      lib: {
        entry: entryFile,
        formats: ['es'],
        fileName: () => `${target.name}.js`,
        cssFileName: target.name
      },
      rollupOptions: {
        external: (id) => id === 'svelte' || id.startsWith('svelte/')
      }
    }
  });

  const outputs = Array.isArray(result) ? result : [result];
  let jsGz = 0;
  let cssGz = 0;
  let domRefs = [];

  for (const out of outputs) {
    if (!('output' in out)) continue;
    for (const chunk of out.output) {
      if (chunk.type === 'chunk') {
        const matches = chunk.code.match(DOM_REF_RE);
        if (matches) domRefs = domRefs.concat(matches);
        const min = transformSync(chunk.code, { minify: true, loader: 'js', target: 'es2022' }).code;
        jsGz += gzipLen(Buffer.from(min));
      }
      if (chunk.type === 'asset' && chunk.fileName.endsWith('.css')) {
        const src = typeof chunk.source === 'string' ? chunk.source : Buffer.from(chunk.source).toString('utf8');
        const min = transformSync(src, { minify: true, loader: 'css' }).code;
        cssGz += gzipLen(Buffer.from(min));
      }
    }
  }

  return { jsGz, cssGz, domRefs: [...new Set(domRefs)] };
}

export function detectRuntime(versions = process.versions, nodeVersion = process.version) {
  return versions.bun ? `Bun ${versions.bun}` : `Node ${nodeVersion}`;
}

export function mergeBenchmarkData(writePath, patch) {
  const existing = existsSync(writePath) ? JSON.parse(readFileSync(writePath, 'utf8')) : {};
  const cpuModel = cpus()[0]?.model?.trim() ?? 'unknown';
  const payload = {
    generatedAt: new Date().toISOString().slice(0, 10),
    environment: {
      cpu: cpuModel,
      platform: `${process.platform}-${process.arch}`,
      runtime: detectRuntime()
    },
    themeCssBytes: patch.themeCssBytes ?? (typeof existing.themeCssBytes === 'number' ? existing.themeCssBytes : 0),
    sizes: patch.sizes ?? (Array.isArray(existing.sizes) ? existing.sizes : []),
    speeds: patch.speeds ?? (Array.isArray(existing.speeds) ? existing.speeds : [])
  };

  mkdirSync(dirname(writePath), { recursive: true });
  writeFileSync(writePath, `${JSON.stringify(payload, null, 2)}\n`);
  console.log(`Wrote benchmark snapshot to ${writePath}`);
}

async function main() {
  const writePath = parseWritePath();
  if (!existsSync(THEME_PATH)) {
    throw new Error(`Missing ${THEME_PATH}. Run "bun run package" first.`);
  }

  const work = mkdtempSync(join(tmpdir(), 'cleospark-size-'));
  let failed = false;
  const themeBytes = gzipLen(readFileSync(THEME_PATH));
  const themeOver = themeBytes > THEME_LIMIT;
  console.log(`theme.css: ${themeBytes} B gzip (limit ${THEME_LIMIT} B) [${themeOver ? 'OVER' : 'OK'}]`);
  if (STRICT && themeOver) failed = true;

  const rows = [
    makeRow('theme-css', 'cleospark/theme.css', {
      cssBytes: themeBytes,
      totalBytes: themeBytes,
      limitBytes: THEME_LIMIT,
      over: themeOver,
      note: 'Optional light and dark tokens'
    })
  ];

  try {
    for (const target of TARGETS) {
      if (target.assetPath) {
        const assetFile = join(ROOT, 'dist', target.assetPath);
        if (!existsSync(assetFile)) {
          console.error(`${target.name}: MISSING ${assetFile}`);
          failed = true;
          continue;
        }
        const bytes = gzipLen(readFileSync(assetFile));
        const over = bytes > target.limitJs;
        console.log(`${target.name}: asset=${bytes} B total=${bytes}/${target.limitJs} B [${over ? 'OVER' : 'OK'}]`);
        if (STRICT && over) failed = true;
        rows.push(
          makeRow(target.name, target.subpath, {
            assetBytes: bytes,
            totalBytes: bytes,
            limitBytes: target.limitJs,
            over,
            note: target.note
          })
        );
        continue;
      }

      if (target.serverOnly) {
        const checkPath = join(ROOT, 'dist', target.checkFile);
        if (!existsSync(checkPath)) {
          console.error(`${target.name}: MISSING ${checkPath}`);
          failed = true;
          continue;
        }
        const ssr = await bundleTarget(work, target);
        if (ssr.domRefs.length > 0) {
          console.error(`${target.name}: FAIL (DOM refs found: ${ssr.domRefs.join(', ')})`);
          failed = true;
          continue;
        }
        console.log(`${target.name}: 0 B browser JS (server bundle ${ssr.jsGz} B gzip, 0 DOM refs) [OK]`);
        rows.unshift(
          makeRow(target.name, target.subpath, {
            serverBytes: ssr.jsGz,
            totalBytes: 0,
            limitBytes: 0,
            over: false,
            note: `${target.note}; ${ssr.jsGz.toLocaleString('en-US')} B server`
          })
        );
        continue;
      }

      const built = await bundleTarget(work, target);
      if (target.noDomRefs && built.domRefs.length > 0) {
        console.error(`${target.name}: FAIL (DOM refs found: ${built.domRefs.join(', ')})`);
        failed = true;
        continue;
      }
      const themeGz = target.includeTheme ? themeBytes : 0;
      const total = built.jsGz + built.cssGz + themeGz;
      const over = total > target.limitJs;
      const domNote = target.noDomRefs ? ' (0 DOM refs)' : '';
      console.log(
        `${target.name}: js=${built.jsGz} B css=${built.cssGz} B theme=${themeGz} B ` +
          `total=${total}/${target.limitJs} B${domNote} [${over ? 'OVER' : 'OK'}]`
      );
      if (STRICT && over) failed = true;
      rows.push(
        makeRow(target.name, target.subpath, {
          jsBytes: built.jsGz,
          cssBytes: built.cssGz,
          themeBytes: themeGz,
          totalBytes: total,
          limitBytes: target.limitJs,
          over,
          note: target.note
        })
      );
    }
  } finally {
    rmSync(work, { recursive: true, force: true });
  }

  if (writePath && !failed) mergeBenchmarkData(writePath, { themeCssBytes: themeBytes, sizes: rows });
  if (failed) process.exit(1);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
