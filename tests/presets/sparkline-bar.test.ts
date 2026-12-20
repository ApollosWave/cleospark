// @vitest-environment happy-dom
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { createRawSnippet, flushSync, mount, unmount, type Snippet } from 'svelte';
import { createServer, type ViteDevServer } from 'vite';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import type { ColumnarData } from '../../src/lib/core/types.js';
import { mountSparkline, renderSparklineSVG, type SparklineHoverPoint } from '../../src/lib/sparkline/index.js';
import BarChart from '../../src/lib/svelte/charts/BarChart.svelte';
import Sparkline, { type SparklineHoverInfo } from '../../src/lib/svelte/charts/Sparkline.svelte';

let ssrServer: ViteDevServer;
let renderFn: (comp: unknown, opts?: Record<string, unknown>) => { body: string };
let SparklineSSR: unknown;
let BarChartSSR: unknown;

beforeAll(async () => {
  ssrServer = await createServer({
    configFile: false,
    logLevel: 'silent',
    appType: 'custom',
    plugins: [svelte({ hot: false, emitCss: false })],
    resolve: { conditions: ['node', 'svelte'] }
  });
  const svelteServer = await ssrServer.ssrLoadModule('svelte/server');
  renderFn = svelteServer.render;
  SparklineSSR = (await ssrServer.ssrLoadModule('/src/lib/svelte/charts/Sparkline.svelte')).default;
  BarChartSSR = (await ssrServer.ssrLoadModule('/src/lib/svelte/charts/BarChart.svelte')).default;
});

afterAll(() => ssrServer.close());

afterEach(() => {
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

const mockRect = (w: number, h: number): DOMRect =>
  ({ left: 0, top: 0, right: w, bottom: h, width: w, height: h, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;
const mkHost = () => document.body.appendChild(document.createElement('div'));
const hasAll = (s: string, xs: string[]) => {
  for (const x of xs) expect(s).toContain(x);
};
const barSsr = (props: Record<string, unknown>) => renderFn(BarChartSSR, { props }).body;

describe('standalone /sparkline', () => {
  // Failure mode: partial-period split drops dotted window, bridges null gaps, or emits NaN/XSS.
  it('renders solid elapsed + dotted remaining paths with M gap breaks and zero baseline', () => {
    const svg = renderSparklineSVG({
      values: [-5, null, 10, 20, null, 30],
      splitIndex: 2,
      width: 120,
      height: 28,
      ariaLabel: 'CPU " <tag>'
    });
    expect(svg).not.toContain('NaN');
    hasAll(svg, ['aria-label="CPU &quot; &lt;tag&gt;"', 'class="cs-spark-baseline"']);
    const elapsedMatch = svg.match(/class="cs-spark-elapsed" d="([^"]+)"/);
    expect((elapsedMatch?.[1].match(/M/g) ?? []).length).toBe(2);
    const remMatch = svg.match(/data-role="remaining"[^>]*stroke-dasharray="2 3"[^>]*d="([^"]+)"/);
    expect((remMatch?.[1].match(/M/g) ?? []).length).toBe(2);
  });

  // Failure mode: empty or all-null sparkline emits NaN coordinates or throws.
  it('renders empty SVG without NaN for empty, all-null, and single-point inputs', () => {
    for (const values of [[], [null, Number.NaN, undefined]]) {
      const svg = renderSparklineSVG({ values });
      expect(svg).not.toContain('NaN');
      expect(svg).not.toContain('<path');
    }
    const single = renderSparklineSVG({ values: [42] });
    expect(single).not.toContain('NaN');
    expect(single).toContain('class="cs-spark-dot"');
  });

  // Failure mode: mountSparkline hover fails to snap sorted X, or destroy() leaks listeners.
  it('snaps hover along sorted X and removes listeners cleanly on destroy()', () => {
    const host = mkHost();
    const events: Array<SparklineHoverPoint | null> = [];
    const handle = mountSparkline(host, {
      x: [0, 10, 100],
      values: [5, 15, 25],
      comparison: [4, 10, 20],
      width: 100,
      height: 24,
      onHover: (pt) => events.push(pt)
    });
    vi.spyOn(host.querySelector('svg') as SVGSVGElement, 'getBoundingClientRect').mockReturnValue(mockRect(100, 24));
    host.dispatchEvent(new PointerEvent('pointermove', { clientX: 10, bubbles: true }));
    expect([events[0]?.index, events[0]?.value, events[0]?.comparison]).toEqual([1, 15, 10]);
    const crosshair = host.querySelector('.cs-spark-crosshair') as SVGLineElement;
    expect(crosshair.style.display).toBe('');
    host.dispatchEvent(new PointerEvent('pointerleave'));
    expect(events[1]).toBeNull();
    expect(crosshair.style.display).toBe('none');
    handle.destroy();
    expect(host.innerHTML).toBe('');
    host.dispatchEvent(new PointerEvent('pointermove', { clientX: 50, bubbles: true }));
    host.dispatchEvent(new PointerEvent('pointerleave'));
    expect(events).toHaveLength(2);
  });
});

describe('Sparkline.svelte', () => {
  // Failure mode: compact SSR accesses ResizeObserver, fails partial-period split, or prints NaN% on prev=0.
  it('renders compact partial-period sparkline via SSR with M breaks and dash delta when prev=0', () => {
    const savedRO = globalThis.ResizeObserver;
    Reflect.deleteProperty(globalThis, 'ResizeObserver');
    try {
      const { body } = renderFn(SparklineSSR, {
        props: { values: [10, null, 20, 30, 40], splitIndex: 2, previous: 0, compact: true }
      });
      expect(body).not.toContain('NaN');
      expect(body).not.toContain('Infinity');
      hasAll(body, [
        'cs-sparkline-compact',
        'stroke-dasharray="2 3"',
        '<span class="cs-spark-delta cs-delta-flat',
        '—'
      ]);
      expect((body.match(/class="cs-spark-elapsed"[^>]*d="([^"]+)"/)?.[1].match(/M/g) ?? []).length).toBe(2);
    } finally {
      if (savedRO !== undefined) globalThis.ResizeObserver = savedRO;
    }
  });

  // Failure mode: compact KPI-strip mode spawns ResizeObserver or fails hover scrubbing/portaled tooltip.
  it('scrubs compact hover with crosshair, dot, and portaled tooltip while spawning zero ResizeObservers', () => {
    const created: number[] = [];
    const savedRO = globalThis.ResizeObserver;
    class SpyRO {
      constructor() {
        created.push(1);
      }
      observe() {}
      disconnect() {}
      unobserve() {}
    }
    globalThis.ResizeObserver = SpyRO as unknown as typeof ResizeObserver;
    const host = mkHost();
    try {
      const h1 = mount(Sparkline, {
        target: host,
        props: {
          values: [10, 25, 40],
          comparison: [8, 20, 35],
          width: 90,
          height: 24,
          compact: true,
          formatValue: { kind: 'currency', currency: 'USD', decimals: 0 }
        }
      });
      const h2 = mountSparkline(document.createElement('div'), { values: [1, 2, 3], compact: true });
      flushSync();
      expect(created).toHaveLength(0);
      const stage = host.querySelector('.cs-spark-stage') as HTMLElement;
      vi.spyOn(stage, 'getBoundingClientRect').mockReturnValue(mockRect(90, 24));
      stage.dispatchEvent(new PointerEvent('pointermove', { clientX: 45, bubbles: true }));
      flushSync();
      const tip = document.body.querySelector('[role="tooltip"]');
      expect([tip?.parentElement, created.length]).toEqual([document.body, 0]);
      hasAll(tip?.textContent ?? '', ['$25', 'Prior $20']);
      expect([!!host.querySelector('.cs-spark-crosshair'), !!host.querySelector('.cs-spark-hover-dot')]).toEqual([
        true,
        true
      ]);
      stage.dispatchEvent(new PointerEvent('pointerleave'));
      flushSync();
      expect(document.body.querySelector('[role="tooltip"]')).toBeNull();
      unmount(h1);
      h2.destroy();
    } finally {
      globalThis.ResizeObserver = savedRO;
    }
  });

  // Failure mode: inline row tooltip gets clipped by overflow:hidden instead of portaling to body.
  it('portals rich tooltip snippet out of overflow:hidden ancestor on hover', () => {
    const clip = mkHost();
    clip.style.overflow = 'hidden';
    const tipSnippet = createRawSnippet<[SparklineHoverInfo]>((getCtx) => ({
      render: () => `<span class="rich-tip">val=${getCtx().value ?? 'gap'}</span>`
    }));
    const handle = mount(Sparkline, {
      target: clip,
      props: {
        values: [10, 20, 30],
        width: 100,
        height: 24,
        tooltip: tipSnippet as unknown as Snippet<[SparklineHoverInfo]>
      }
    });
    flushSync();
    expect(document.body.querySelector('[role="tooltip"]')).toBeNull();
    const stage = clip.querySelector('.cs-spark-stage') as HTMLElement;
    vi.spyOn(stage, 'getBoundingClientRect').mockReturnValue(mockRect(100, 24));
    stage.dispatchEvent(new PointerEvent('pointermove', { clientX: 50, bubbles: true }));
    flushSync();
    const tip = document.body.querySelector('[role="tooltip"]');
    expect([tip?.parentElement, tip?.textContent?.includes('val=20')]).toEqual([document.body, true]);
    expect([!!clip.querySelector('.cs-spark-crosshair'), !!clip.querySelector('.cs-spark-hover-dot')]).toEqual([
      true,
      true
    ]);
    stage.dispatchEvent(new PointerEvent('pointerleave'));
    flushSync();
    expect(document.body.querySelector('[role="tooltip"]')).toBeNull();
    unmount(handle);
  });
});

describe('BarChart.svelte SSR', () => {
  // Failure mode: histogram threshold coloring ignores above/below rules or drops raw values binning.
  it('colors histogram bins by threshold rules and bins raw values via binValues', () => {
    const body = barSsr({
      mode: 'histogram',
      colorMode: 'threshold',
      baseColor: '#2a6f97',
      bins: [
        { from: 0, to: 10, count: 2 },
        { from: 10, to: 20, count: 8 },
        { from: 20, to: 30, count: 20 }
      ],
      thresholds: [
        { value: 3, direction: 'below', color: '#1e8e5a' },
        { value: 15, direction: 'above', color: '#c93b3b' }
      ]
    });
    expect(body).not.toContain('NaN');
    expect(body).toMatch(/fill="#1e8e5a"[^>]*data-count="2"/);
    expect(body).toMatch(/fill="#2a6f97"[^>]*data-count="8"/);
    expect(body).toMatch(/fill="#c93b3b"[^>]*data-count="20"/);
    const rawHist = barSsr({ mode: 'histogram', values: [1, 2, 2, 10, 11, 20], binCount: 3 });
    expect(rawHist).not.toContain('NaN');
    expect((rawHist.match(/data-count="/g) ?? []).length).toBe(3);
  });

  // Failure mode: open preset children snippet shadows Chart snippet or fails to render.
  it('renders custom children snippet inside Chart without recursion', () => {
    const spy = vi.fn((() => '') as unknown as Snippet<[unknown]>);
    const data: ColumnarData = { x: ['A', 'B'], series: [{ id: 's', y: [10, 20] }] };
    expect(barSsr({ mode: 'column', data, children: spy })).not.toContain('NaN');
    expect(spy).toHaveBeenCalledTimes(1);
  });

  // Failure mode: waterfall miscomputes negative step baseline or total bar baseline.
  it('renders waterfall negative steps with accurate running start/end baselines', () => {
    const data: ColumnarData = {
      x: ['Start', 'Drop', 'CrossZero', 'Total'],
      series: [{ id: 'cf', y: [100, -40, -90, 0] }]
    };
    const body = barSsr({ mode: 'waterfall', data, waterfallTotals: [3] });
    expect(body).not.toContain('NaN');
    hasAll(body, [
      'data-start="0" data-end="100"',
      'data-start="100" data-end="60"',
      'data-start="60" data-end="-30"',
      'data-start="0" data-end="-30"',
      'data-total="true"'
    ]);
  });

  // Failure mode: paired-comparison emits NaN/Infinity on prev=0 or drops Shopify tip values and semantic deltas.
  it('renders Shopify paired-comparison tip values, semantic delta classes, and em-dash when prev === 0', () => {
    const data: ColumnarData = {
      x: ['API', 'Docs', 'Blog'],
      series: [{ id: 'views', y: [120, 80, 150], comparison: [0, 100, 100] }]
    };
    const body = barSsr({ mode: 'paired-comparison', data });
    expect(body).not.toMatch(/NaN|Infinity/);
    hasAll(body, ['data-delta="none"', '—', '↘ 20%', '↗ 50%', 'cs-paired-label', 'cs-paired-val']);
    hasAll(body, ['cs-paired-prev-val', 'cs-delta-up', 'cs-delta-down']);
  });

  // Failure mode: horizontal stacked omits right-tip totals, track loses rail, pyramid drops cohort labels.
  it('renders horizontal stacked totals, track rails, and pyramid cohort columns', () => {
    const data: ColumnarData = {
      x: ['Q1', 'Q2'],
      series: [
        { id: 'a', label: '2023', y: [30, 50] },
        { id: 'b', label: '2024', y: [20, 10] }
      ]
    };
    hasAll(barSsr({ mode: 'horizontal', data }), ['cs-bar-total', '50', '60']);
    hasAll(barSsr({ mode: 'track', data }), ['cs-track-rail', 'cs-track-fill']);
    hasAll(barSsr({ mode: 'pyramid', data }), ['data-cohort="a"', 'data-cohort="b"', 'cs-pyramid-label']);
  });

  // Failure mode: empty data triggers division-by-zero NaN or missing fallback state.
  it('renders empty and loading fallbacks cleanly without NaN', () => {
    const emptyBody = barSsr({ mode: 'column', data: { x: [], series: [] }, emptyText: 'Nothing here' });
    expect(emptyBody).not.toContain('NaN');
    expect(emptyBody).toContain('Nothing here');
    const histEmpty = barSsr({ mode: 'histogram', values: [] });
    expect(histEmpty).not.toContain('NaN');
    expect(histEmpty).toContain('cs-bar-empty');
    expect(barSsr({ mode: 'column', loading: true })).toContain('aria-busy="true"');
  });

  // Failure mode: stacked BarChart stacks hidden series, inflating bar heights and misaligning visibleSeries colors.
  it('excludes hidden and legend-toggled series from stacked BarChart totals and color mapping', () => {
    const data: ColumnarData = {
      x: ['Q1', 'Q2'],
      series: [
        { id: 'hidden', label: 'Hidden', color: '#111111', visible: false, y: [90, 90] },
        { id: 'a', label: 'Alpha', color: '#2255aa', y: [20, 30] },
        { id: 'b', label: 'Beta', color: '#cc6622', y: [10, 20] }
      ]
    };
    const host = mkHost();
    const handle = mount(BarChart, {
      target: host,
      props: { data, mode: 'stacked', showLegend: true, width: 400, height: 200 }
    });
    flushSync();
    const readBars = () =>
      [...host.querySelectorAll('rect.cs-bar')].map((el) => ({
        fill: el.getAttribute('fill'),
        y: Number(el.getAttribute('y')),
        height: Number(el.getAttribute('height'))
      }));
    const init = readBars();
    expect(init).toHaveLength(4);
    expect(init.map((b) => b.fill)).toEqual(['#2255aa', '#2255aa', '#cc6622', '#cc6622']);
    const alphaBtn = [...host.querySelectorAll('button')].find((b) => b.textContent?.includes('Alpha'));
    expect(alphaBtn).toBeTruthy();
    alphaBtn?.click();
    flushSync();
    const after = readBars();
    expect(after).toHaveLength(2);
    expect(after.every((b) => b.fill === '#cc6622')).toBe(true);
    expect(Math.max(...after.map((b) => b.height))).toBeGreaterThan(50);
    unmount(handle);
  });

  // Failure mode: BarChart omits default tooltip, drops weekday X-ticks, or hides $0 waterfall Open bar.
  it('renders default BarChart tooltips, all <=12 categorical ticks, and visible $0 waterfall baseline marker', () => {
    const week: ColumnarData = {
      x: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
      series: [{ id: 'rev', label: 'Revenue', y: [100, 200, 150, 300, 250, 180, 220], color: '#d94e28' }]
    };
    const host = mkHost();
    const colH = mount(BarChart, { target: host, props: { data: week, mode: 'column', width: 320, height: 220 } });
    flushSync();
    expect([...host.querySelectorAll('.cs-tick-x')].map((el) => el.textContent?.trim())).toEqual([
      'Mon',
      'Tue',
      'Wed',
      'Thu',
      'Fri',
      'Sat',
      'Sun'
    ]);
    const plot = host.querySelector('.cs-plot') as HTMLElement;
    vi.spyOn(plot, 'getBoundingClientRect').mockReturnValue(mockRect(256, 176));
    plot.dispatchEvent(new PointerEvent('pointermove', { clientX: 128, bubbles: true }));
    flushSync();
    const colTip = document.body.querySelector('[role="tooltip"]')?.textContent ?? '';
    hasAll(colTip, ['Thu', 'Revenue', '300']);
    unmount(colH);

    const wf: ColumnarData = {
      x: ['Open', 'Sales', 'Refunds', 'Close'],
      series: [{ id: 'cf', label: 'Cash', y: [0, 500, -120, 0] }]
    };
    const wfH = mount(BarChart, {
      target: host,
      props: { data: wf, mode: 'waterfall', waterfallTotals: [0, 3], width: 400, height: 220 }
    });
    flushSync();
    expect(Number(host.querySelector('rect.cs-bar[data-zero="true"]')?.getAttribute('height'))).toBeGreaterThan(0);
    const wfPlot = host.querySelector('.cs-plot') as HTMLElement;
    vi.spyOn(wfPlot, 'getBoundingClientRect').mockReturnValue(mockRect(336, 176));
    wfPlot.dispatchEvent(new PointerEvent('pointermove', { clientX: 210, bubbles: true }));
    flushSync();
    hasAll(document.body.querySelector('[role="tooltip"]')?.textContent ?? '', ['Refunds', '-120', '380']);
    unmount(wfH);
  });
});
