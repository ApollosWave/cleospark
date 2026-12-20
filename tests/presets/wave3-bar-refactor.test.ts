// @vitest-environment happy-dom
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { createRawSnippet, flushSync, mount, unmount, type Snippet } from 'svelte';
import { createServer, type ViteDevServer } from 'vite';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import {
  WATERFALL_NEUTRAL_COLOR,
  buildWaterfallTipRows,
  computeBarRects,
  computeBarSlots,
  computeHtmlBarRows,
  computePyramidItems,
  waterfallBarColor
} from '../../src/lib/core/presets/bar.js';
import type { ColumnarData } from '../../src/lib/core/types.js';
import BarChart from '../../src/lib/svelte/charts/BarChart.svelte';

let ssrServer: ViteDevServer;
let renderFn: (comp: unknown, opts?: Record<string, unknown>) => { body: string };
let ssrRawSnippet: typeof createRawSnippet;
let BarChartSSR: unknown;
let BarsSSR: unknown;
let ssrChartCtxKey: symbol;

beforeAll(async () => {
  ssrServer = await createServer({
    configFile: false,
    logLevel: 'silent',
    appType: 'custom',
    plugins: [svelte({ hot: false, emitCss: false })],
    resolve: { conditions: ['node', 'svelte'] }
  });
  const svelteServer = await ssrServer.ssrLoadModule('svelte/server');
  const svelteSsrMod = await ssrServer.ssrLoadModule('svelte');
  renderFn = svelteServer.render;
  ssrRawSnippet = svelteSsrMod.createRawSnippet;
  BarChartSSR = (await ssrServer.ssrLoadModule('/src/lib/svelte/charts/BarChart.svelte')).default;
  const prims = await ssrServer.ssrLoadModule('/src/lib/svelte/primitives/index.ts');
  BarsSSR = prims.Bars;
  ssrChartCtxKey = prims.CHART_CONTEXT_KEY;
});

afterAll(() => ssrServer.close());

afterEach(() => {
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

const barSsr = (props: Record<string, unknown>) => renderFn(BarChartSSR, { props }).body;
const mkHost = () => document.body.appendChild(document.createElement('div'));
const mockRect = (w: number, h: number): DOMRect =>
  ({ left: 0, top: 0, right: w, bottom: h, width: w, height: h, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;

describe('Wave 3A BarChart & Bars regressions', () => {
  // Failure mode: waterfall total and zero-delta bars use red --cs-series-7 instead of slate --cs-series-8.
  it('renders waterfall neutral and total bars with slate --cs-series-8, never --cs-series-7', () => {
    const data: ColumnarData = {
      x: ['Open', 'Sales', 'Flat', 'Close'],
      series: [{ id: 'cf', label: 'Cash', y: [100, 50, 0, 0] }]
    };
    const body = barSsr({ mode: 'waterfall', data, waterfallTotals: [3] });
    expect(body).toContain('fill="var(--cs-series-8, #475569)"');
    expect(body).not.toContain('--cs-series-7');

    const totalRows = buildWaterfallTipRows(
      { index: 3, start: 0, end: 150, value: 150, isTotal: true },
      data.series[0],
      (v) => String(v)
    );
    const flatRows = buildWaterfallTipRows({ index: 2, start: 150, end: 150, value: 0 }, data.series[0], (v) =>
      String(v)
    );
    expect(totalRows[0].color).toBe('var(--cs-series-8, #475569)');
    expect(flatRows[0].color).toBe('var(--cs-series-8, #475569)');

    const host = mkHost();
    const handle = mount(BarChart, {
      target: host,
      props: { data, mode: 'waterfall', waterfallTotals: [3], width: 400, height: 220 }
    });
    flushSync();
    const totalRect = host.querySelector('rect.cs-bar[data-total="true"]');
    expect(totalRect?.getAttribute('fill')).toBe('var(--cs-series-8, #475569)');
    const plot = host.querySelector('.cs-plot') as HTMLElement;
    vi.spyOn(plot, 'getBoundingClientRect').mockReturnValue(mockRect(336, 176));
    plot.dispatchEvent(new PointerEvent('pointermove', { clientX: 310, bubbles: true }));
    flushSync();
    const tipText = document.body.querySelector('[role="tooltip"]')?.textContent ?? '';
    expect(tipText).toContain('Close');
    expect(tipText).toContain('Total');
    expect(tipText).toContain('150');
    unmount(handle);
  });

  // Failure mode: BarChart hardcodes horizontal solid grid and ignores grid/showGrid props.
  it('honors grid={false}, showGrid={false}, and grid={{ horizontal, vertical, dashed }} on BarChart', () => {
    const data: ColumnarData = { x: ['A', 'B', 'C'], series: [{ id: 's', y: [10, 20, 30] }] };

    const defaultHtml = barSsr({ mode: 'column', data });
    expect(defaultHtml).toContain('cs-grid-h');
    expect(defaultHtml).not.toContain('cs-grid-v');
    expect(defaultHtml).not.toContain('cs-grid-d');

    const gridFalse = barSsr({ mode: 'column', data, grid: false });
    expect(gridFalse).not.toContain('cs-grid-h');
    expect(gridFalse).not.toContain('cs-grid-v');

    const showGridFalse = barSsr({ mode: 'column', data, showGrid: false });
    expect(showGridFalse).not.toContain('cs-grid-h');

    const gridFull = barSsr({
      mode: 'column',
      data,
      grid: { horizontal: true, vertical: true, dashed: true }
    });
    expect(gridFull).toContain('cs-grid-h cs-grid-d');
    expect(gridFull).toContain('cs-grid-v');
  });

  // Failure mode: untrusted color strings inject CSS/URLs into BarChart or Bars, or pyramid drifts to --cs-series-2.
  it('sanitizes malicious colors across BarChart and Bars and uses --cs-series-5 fallback for pyramid', () => {
    const badSeries: ColumnarData = {
      x: ['A', 'B'],
      series: [{ id: 's', y: [12, 24], color: 'javascript:alert(1)' }]
    };
    const pyramidHtml = barSsr({ mode: 'pyramid', data: badSeries });
    expect(pyramidHtml).toContain('var(--cs-series-5, #2a6f97)');
    expect(pyramidHtml).not.toContain('--cs-series-2');
    expect(pyramidHtml).not.toContain('javascript:');

    const multiPyr: ColumnarData = {
      x: ['Q1'],
      series: [
        { id: 'a', y: [10], color: 'red;position:fixed' },
        { id: 'b', y: [20], color: 'javascript:alert(1)' }
      ]
    };
    const multiPyrHtml = barSsr({ mode: 'pyramid', data: multiPyr });
    expect(multiPyrHtml).not.toMatch(/javascript:|position:fixed/);
    expect(multiPyrHtml).toContain('var(--cs-series-1, #13acf0)');
    expect(multiPyrHtml).toContain('var(--cs-series-6, #d94e28)');

    const trackHtml = barSsr({ mode: 'track', data: badSeries });
    const horizHtml = barSsr({ mode: 'horizontal', data: badSeries });
    const pairedHtml = barSsr({ mode: 'paired-comparison', data: badSeries });
    const colHtml = barSsr({ mode: 'column', data: badSeries, baseColor: 'red;position:fixed' });
    const histHtml = barSsr({
      mode: 'histogram',
      values: [1, 2, 5, 9],
      binCount: 2,
      baseColor: 'red;position:fixed',
      colorMode: 'threshold',
      thresholds: [{ value: 1, direction: 'above', color: 'red;position:fixed' }]
    });
    expect(trackHtml + horizHtml + pairedHtml + colHtml + histHtml).not.toMatch(/javascript:|position:fixed/);

    const ctx = {
      isSeriesVisible: () => true,
      getYScale: () => (v: number) => 100 - v,
      xScale: (v: number) => v * 50,
      data: { x: [0, 1], series: badSeries.series }
    };
    for (const badColor of ['javascript:alert(1)', 'red;position:fixed']) {
      const barsHtml = renderFn(BarsSSR, {
        props: { series: badSeries.series[0], color: badColor },
        context: new Map([[ssrChartCtxKey, ctx]])
      }).body;
      expect(barsHtml).toContain('<rect');
      expect(barsHtml).not.toMatch(/javascript:|position:fixed/);
      expect(barsHtml).toContain('fill="var(--cs-series-1, #13acf0)"');
    }
  });

  // Failure mode: BarChart empty prop rejects string values or breaks Snippet rendering in SSR and client DOM.
  it('supports empty prop as both string and Snippet while preserving emptyText fallback', () => {
    const emptyData: ColumnarData = { x: [], series: [] };
    const strHtml = barSsr({ mode: 'column', data: emptyData, empty: 'No matching rows' });
    expect(strHtml).toContain('cs-bar-empty');
    expect(strHtml).toContain('No matching rows');

    const ssrSnippet = ssrRawSnippet(() => ({ render: () => '<em class="custom-empty">Zero SSR</em>' }));
    const snipSsr = barSsr({ mode: 'column', data: emptyData, empty: ssrSnippet });
    expect(snipSsr).toContain('cs-bar-empty');
    expect(snipSsr).toContain('<em class="custom-empty">Zero SSR</em>');

    const host = mkHost();
    const clientSnippet = createRawSnippet(() => ({ render: () => '<em class="custom-empty">Zero DOM</em>' }));
    const handle = mount(BarChart, {
      target: host,
      props: { mode: 'column', data: emptyData, empty: clientSnippet as unknown as Snippet }
    });
    flushSync();
    expect(host.querySelector('.cs-bar-empty .custom-empty')?.textContent).toBe('Zero DOM');
    unmount(handle);

    const fallbackHtml = barSsr({ mode: 'column', data: emptyData, emptyText: 'Legacy fallback' });
    expect(fallbackHtml).toContain('Legacy fallback');
  });
});

describe('core/presets/bar pure layout math', () => {
  // Failure mode: computeBarSlots emits Infinity/NaN width on duplicate/single X or misaligns grouped bar offsets.
  it('computes finite slot widths on single/duplicate X and exact grouped offsets', () => {
    const id = (v: number) => v;
    const single = computeBarSlots([50], id, 0.2);
    expect(single).toEqual({ xs: [50], barW: 80, offset: -40 });

    const dup = computeBarSlots([10, 10], id, 0.2);
    expect(dup.barW).toBeCloseTo(40, 6);
    expect(Number.isFinite(dup.offset)).toBe(true);

    const g0 = computeBarSlots([0, 20, 100], id, 0.2, 2, 0);
    const g1 = computeBarSlots([0, 20, 100], id, 0.2, 2, 1);
    expect(g0.barW).toBeCloseTo(8, 6);
    expect(g1.offset - g0.offset).toBeCloseTo(8, 6);
  });

  // Failure mode: non-finite values propagate NaN% into HTML rows/pyramid or waterfall zero-bar falls out of [0,100].
  it('normalizes non-finite inputs at boundary and clamps zero-height waterfall markers', () => {
    const data: ColumnarData = {
      x: ['A', 'B'],
      series: [
        { id: 'cur', y: [Number.NaN, 50], comparison: [Number.POSITIVE_INFINITY, 25] },
        { id: 'alt', y: [25, 50] }
      ]
    };
    const rows = computeHtmlBarRows({
      mode: 'horizontal',
      data,
      visibleSeries: data.series,
      stackMode: 'percent',
      colorMode: 'series',
      thresholds: [],
      safeBase: 'var(--cs-series-1, #13acf0)',
      deltaDecimals: 0,
      rowLabel: (i) => String(data.x[i])
    });
    expect(rows[0].val).toBe(0);
    expect(rows[0].rowSum).toBe(25);
    expect(rows[0].barPct).toBeCloseTo(100, 6);
    expect(rows[1].segs.map((s) => s.pct)).toEqual([50, 50]);

    const pyr = computePyramidItems(data, [data.series[0]]);
    expect(pyr.map((p) => p.heightPct)).toEqual([0, 100]);

    const wfRects = computeBarRects({
      mode: 'waterfall',
      data: { x: [0, 1], series: [{ id: 'w', y: [0, 10] }] },
      visibleSeries: [{ id: 'w', y: [0, 10] }],
      xScale: (v) => v * 50 + 25,
      yScale: (v) => 100 - v * 10,
      plotHeight: 200,
      gap: 0.2,
      stackMode: 'normal',
      colorMode: 'series',
      thresholds: [],
      safeBase: 'var(--cs-series-1, #13acf0)',
      bins: [],
      waterfallBars: [
        { index: 0, start: 0, end: 0, value: 0, isTotal: true },
        { index: 1, start: 0, end: 10, value: 10 }
      ]
    });
    expect(wfRects[0].dataZero).toBe('true');
    expect(wfRects[0].y).toBeGreaterThanOrEqual(0);
    expect(wfRects[0].y + wfRects[0].height).toBeLessThanOrEqual(100);
    expect(wfRects[0].fill).toBe(WATERFALL_NEUTRAL_COLOR);
    expect(waterfallBarColor({ index: 0, start: 0, end: -5, value: -5 })).toBe('var(--cs-poor, #c93b3b)');
  });
});
