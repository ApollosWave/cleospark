// @vitest-environment happy-dom
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { flushSync, mount, unmount } from 'svelte';
import { createServer, type ViteDevServer } from 'vite';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import type { ColumnarData, ZoomRange } from '../../src/lib/core/types.js';
import ComboChart from '../../src/lib/svelte/charts/ComboChart.svelte';
import LineChart from '../../src/lib/svelte/charts/LineChart.svelte';
import Sparkline from '../../src/lib/svelte/charts/Sparkline.svelte';
import StackedAreaChart from '../../src/lib/svelte/charts/StackedAreaChart.svelte';

let ssrServer: ViteDevServer;
let renderSsr: (comp: unknown, opts?: Record<string, unknown>) => { body: string };
let LineSSR: unknown;
let ComboSSR: unknown;
let AreaSSR: unknown;

const cleanups: Array<() => void> = [];

beforeAll(async () => {
  ssrServer = await createServer({
    configFile: false,
    logLevel: 'silent',
    appType: 'custom',
    plugins: [svelte({ hot: false, emitCss: false })],
    resolve: { conditions: ['node', 'svelte'] }
  });
  const [s, l, c, a] = await Promise.all(
    [
      'svelte/server',
      '/src/lib/svelte/charts/LineChart.svelte',
      '/src/lib/svelte/charts/ComboChart.svelte',
      '/src/lib/svelte/charts/StackedAreaChart.svelte'
    ].map((m) => ssrServer.ssrLoadModule(m))
  );
  [renderSsr, LineSSR, ComboSSR, AreaSSR] = [s.render, l.default, c.default, a.default];
});

afterAll(() => ssrServer.close());

afterEach(() => {
  while (cleanups.length) cleanups.pop()?.();
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

function mountChart(
  Comp: typeof LineChart | typeof ComboChart | typeof StackedAreaChart,
  props: Record<string, unknown>
): HTMLDivElement {
  const host = document.body.appendChild(document.createElement('div'));
  const handle = mount(Comp, { target: host, props: props as never });
  flushSync();
  cleanups.push(() => unmount(handle));
  return host;
}

const twoSeriesData: ColumnarData = {
  x: [0, 10, 20, 30, 40],
  series: [
    { id: 's0', label: 'Alpha', y: [10, 20, 30, 40, 50] },
    { id: 's1', label: 'Beta', y: [5, 15, 25, 35, 45] }
  ]
};

describe('Wave 2B Cartesian Engine A unification regressions', () => {
  // Failure mode: coloring by visibleSeries index shifts series 1 to --cs-series-1 when series 0 is hidden via legend.
  it('preserves original palette colors on LineChart and StackedAreaChart when hiding series 0', () => {
    const lineHost = mountChart(LineChart, { data: twoSeriesData, width: 480, height: 220 });
    lineHost.querySelector<HTMLButtonElement>('.cs-legend-item[data-series-id="s0"]')!.click();
    flushSync();

    const remainingLine = lineHost.querySelector('path.cs-line');
    expect(remainingLine?.getAttribute('stroke')).toContain('--cs-series-2');
    expect(remainingLine?.getAttribute('stroke')).not.toContain('--cs-series-1');

    const areaHost = mountChart(StackedAreaChart, { data: twoSeriesData, width: 480, height: 220 });
    areaHost.querySelector<HTMLButtonElement>('.cs-legend-item[data-series-id="s0"]')!.click();
    flushSync();

    const remainingArea = areaHost.querySelector('path.cs-stacked-area');
    const remainingTop = areaHost.querySelector('path.cs-stacked-line');
    expect(remainingArea?.getAttribute('fill')).toContain('--cs-series-2');
    expect(remainingTop?.getAttribute('stroke')).toContain('--cs-series-2');
  });

  // Failure mode: capture-phase stopImmediatePropagation in spaghetti mode blocks brush drag zoom when zoomable=true.
  it('allows brush drag zoom on LineChart when spaghetti=true and zoomable=true', () => {
    const zooms: Array<ZoomRange | null> = [];
    const host = mountChart(LineChart, {
      data: twoSeriesData,
      spaghetti: true,
      zoomable: true,
      width: 500,
      height: 200,
      padding: { top: 0, right: 0, bottom: 0, left: 0 },
      onZoomChange: (r: ZoomRange | null) => zooms.push(r)
    });
    const plot = host.querySelector('.cs-plot') as HTMLElement;
    const rect = { left: 0, top: 0, right: 500, bottom: 200, width: 500, height: 200, x: 0, y: 0, toJSON: () => ({}) };
    vi.spyOn(plot, 'getBoundingClientRect').mockReturnValue(rect);

    plot.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 1, button: 0, clientX: 100, bubbles: true }));
    plot.dispatchEvent(new PointerEvent('pointermove', { pointerId: 1, buttons: 1, clientX: 300, bubbles: true }));
    flushSync();

    const brushSel = host.querySelector<HTMLElement>('.cs-bs');
    expect(brushSel).not.toBeNull();
    expect(parseFloat(brushSel!.style.width)).toBeCloseTo(40, 1);

    plot.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1, clientX: 300, bubbles: true }));
    flushSync();

    expect(zooms).toHaveLength(1);
    expect(zooms[0]?.[0]).toBeCloseTo(8, 2);
    expect(zooms[0]?.[1]).toBeCloseTo(24, 2);
    expect(host.querySelector('.cs-zr')).not.toBeNull();
  });

  // Failure mode: LineChart, ComboChart, or StackedAreaChart ignore unified grid={false} or grid={{ horizontal, vertical, dashed }}.
  it('honors unified grid prop across LineChart, ComboChart, and StackedAreaChart', () => {
    const comboData: ColumnarData = {
      x: [1, 2, 3, 4],
      series: [
        { id: 'bars', label: 'Bars', kind: 'bar', y: [10, 30, 20, 40] },
        { id: 'line', label: 'Line', kind: 'line', y: [15, 25, 35, 30] }
      ]
    };
    const cases: Array<[typeof LineChart | typeof ComboChart | typeof StackedAreaChart, ColumnarData]> = [
      [LineChart, twoSeriesData],
      [ComboChart, comboData],
      [StackedAreaChart, twoSeriesData]
    ];

    for (const [Comp, data] of cases) {
      const off = mountChart(Comp, { data, width: 480, height: 220, grid: false });
      expect(off.querySelectorAll('.cs-grid-h, .cs-grid-v')).toHaveLength(0);

      const dashedBoth = mountChart(Comp, {
        data,
        width: 480,
        height: 220,
        grid: { horizontal: true, vertical: true, dashed: true }
      });
      expect(dashedBoth.querySelectorAll('.cs-grid-h.cs-grid-d').length).toBeGreaterThan(0);
      expect(dashedBoth.querySelectorAll('.cs-grid-v').length).toBeGreaterThan(0);
    }
  });

  // Failure mode: unified Engine A presets touch browser globals or omit SVG geometry/ticks/zones during zero-JS SSR.
  it('renders valid SVG paths/rects, ticks, zones, and zero NaN via svelte/server without DOM globals', () => {
    for (const k of ['document', 'window', 'ResizeObserver']) vi.stubGlobal(k, undefined);
    try {
      const zones = [{ from: 10, to: 30, label: 'Target band', color: '#1e8e5a' }];
      const lineBody = renderSsr(LineSSR, { props: { data: twoSeriesData, zones, width: 480, height: 220 } }).body;
      const comboBody = renderSsr(ComboSSR, {
        props: {
          data: {
            x: [1, 2, 3],
            series: [
              { id: 'b', kind: 'bar', y: [10, 30, 20] },
              { id: 'l', kind: 'line', y: [15, 25, 35] }
            ]
          },
          zones,
          width: 480,
          height: 220
        }
      }).body;
      const areaBody = renderSsr(AreaSSR, { props: { data: twoSeriesData, zones, width: 480, height: 220 } }).body;

      for (const [html, geomToken] of [
        [lineBody, '<path class="cs-line"'],
        [comboBody, '<rect class="cs-bar"'],
        [areaBody, '<path class="cs-stacked-area"']
      ] as const) {
        expect(html).not.toContain('NaN');
        for (const tok of ['<svg', geomToken, 'cs-tick-x', 'cs-tick-y', 'class="cs-zone ', 'Target band']) {
          expect(html).toContain(tok);
        }
      }
    } finally {
      vi.unstubAllGlobals();
    }
  });

  // Failure mode: Grafana-style barAlignment ('after' / 'before') must align bars to the leading/trailing edge of X points without clipping.
  it('aligns ComboChart bars to center, after (leading edge), and before (trailing edge) without clipping', () => {
    const data = {
      x: [1, 2, 3, 4],
      series: [
        { id: 'b', label: 'Bars', kind: 'bar' as const, y: [10, 30, 20, 40] },
        { id: 'l', label: 'Line', kind: 'line' as const, y: [15, 25, 35, 20] }
      ]
    };
    const parseRects = (host: HTMLElement) =>
      [...host.querySelectorAll('rect.cs-bar')].map((r) => ({
        x: Number(r.getAttribute('x')),
        w: Number(r.getAttribute('width'))
      }));
    const parseLineFirstLastX = (host: HTMLElement): [number, number] => {
      const d = host.querySelector('path.cs-line')?.getAttribute('d') ?? '';
      const nums = d.match(/-?\d+(?:\.\d+)?/g)?.map(Number) ?? [];
      return [nums[0], nums[nums.length - 2]];
    };

    const centerHost = mountChart(ComboChart, { data, barAlignment: 'center', width: 480, height: 220 });
    const cRects = parseRects(centerHost);
    const [cX0, cXn] = parseLineFirstLastX(centerHost);
    expect(cRects[0].x + cRects[0].w / 2).toBeCloseTo(cX0, 1);
    expect(cRects[3].x + cRects[3].w / 2).toBeCloseTo(cXn, 1);

    const afterHost = mountChart(ComboChart, { data, barAlignment: 'after', width: 480, height: 220 });
    const aRects = parseRects(afterHost);
    const [aX0, aXn] = parseLineFirstLastX(afterHost);
    expect(aX0).toBeCloseTo(0, 1);
    expect(aRects[0].x).toBeCloseTo(aX0, 1);
    expect(aRects[3].x).toBeCloseTo(aXn, 1);
    expect(aRects[3].x + aRects[3].w).toBeLessThanOrEqual(100.01);

    const beforeHost = mountChart(ComboChart, { data, barAlignment: 'before', width: 480, height: 220 });
    const bRects = parseRects(beforeHost);
    const [bX0, bXn] = parseLineFirstLastX(beforeHost);
    expect(bXn).toBeCloseTo(100, 1);
    expect(bRects[0].x + bRects[0].w).toBeCloseTo(bX0, 1);
    expect(bRects[3].x + bRects[3].w).toBeCloseTo(bXn, 1);
    expect(bRects[0].x).toBeGreaterThanOrEqual(-0.01);

    const edgeHost = mountChart(ComboChart, { data, width: 480, height: 220 });
    const eRects = parseRects(edgeHost);
    const [eX0, eXn] = parseLineFirstLastX(edgeHost);
    expect(eX0).toBeCloseTo(0, 1);
    expect(eXn).toBeCloseTo(100, 1);
    expect(eRects[0].x).toBeCloseTo(0, 1);
    expect(eRects[3].x + eRects[3].w).toBeCloseTo(100, 1);
    // Uniform gaps between every adjacent pair of bars
    const gap01 = eRects[1].x - (eRects[0].x + eRects[0].w);
    const gap12 = eRects[2].x - (eRects[1].x + eRects[1].w);
    const gap23 = eRects[3].x - (eRects[2].x + eRects[2].w);
    expect(gap01).toBeCloseTo(gap12, 2);
    expect(gap12).toBeCloseTo(gap23, 2);
  });

  // Failure mode: Chart role=img, Reset zoom hijacked by brush, quadtree leaks rAF on leave, or Sparkline leaks CSS.
  it('uses role=group, ignores Reset zoom in brush capture, cancels quadtree rAF, and sanitizes Sparkline', () => {
    const onZoom = vi.fn();
    const host = mountChart(LineChart, {
      data: twoSeriesData,
      width: 480,
      height: 220,
      zoomable: true,
      zoomRange: [1, 2],
      onZoomChange: onZoom
    });
    expect(host.querySelector('.cs-chart')?.getAttribute('role')).toBe('group');
    const resetBtn = host.querySelector<HTMLButtonElement>('.cs-zr')!;
    expect(resetBtn).not.toBeNull();
    const plotEl = host.querySelector<HTMLElement>('.cs-plot')!;
    const setCapture = vi.fn();
    plotEl.setPointerCapture = setCapture;
    resetBtn.dispatchEvent(new PointerEvent('pointerdown', { button: 0, pointerId: 7, bubbles: true }));
    expect(setCapture).not.toHaveBeenCalled();
    resetBtn.click();
    flushSync();
    expect(onZoom).toHaveBeenLastCalledWith(null);

    const pending: Array<FrameRequestCallback> = [];
    const origRaf = globalThis.requestAnimationFrame;
    const origCaf = globalThis.cancelAnimationFrame;
    const caf = vi.fn();
    globalThis.requestAnimationFrame = ((cb: FrameRequestCallback) => {
      pending.push(cb);
      return pending.length;
    }) as typeof requestAnimationFrame;
    globalThis.cancelAnimationFrame = caf as typeof cancelAnimationFrame;
    try {
      const onHover = vi.fn();
      const qHost = mountChart(LineChart, {
        data: twoSeriesData,
        width: 480,
        height: 220,
        hoverMode: 'point',
        onHover
      });
      const qPlot = qHost.querySelector<HTMLElement>('.cs-plot')!;
      qPlot.dispatchEvent(new PointerEvent('pointermove', { clientX: 50, clientY: 50, bubbles: true }));
      expect(pending.length).toBeGreaterThan(0);
      qPlot.dispatchEvent(new PointerEvent('pointerleave', { bubbles: true }));
      expect(caf).toHaveBeenCalled();
    } finally {
      globalThis.requestAnimationFrame = origRaf;
      globalThis.cancelAnimationFrame = origCaf;
    }

    const spHost = document.createElement('div');
    document.body.appendChild(spHost);
    const spHandle = mount(Sparkline, {
      target: spHost,
      props: {
        values: [1, 3, 2],
        comparison: [1, 2, 2],
        stroke: 'red;background:url(evil)',
        comparisonStroke: 'expression(bad())'
      }
    });
    flushSync();
    expect(spHost.innerHTML).not.toContain('url(');
    expect(spHost.innerHTML).not.toContain('expression(');
    unmount(spHandle);
  });
});
