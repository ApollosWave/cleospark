// @vitest-environment happy-dom
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import type { Snippet } from 'svelte';
import { SvelteMap } from 'svelte/reactivity';
import { createServer } from 'vite';
import type { ViteDevServer } from 'vite';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { buildSliceContext } from '../../src/lib/core/tooltip-context.js';
import type { ColumnarData, ZoomRange } from '../../src/lib/core/types.js';
import type { ChartContext } from '../../src/lib/svelte/context.svelte.js';
import ComboChart from '../../src/lib/svelte/charts/ComboChart.svelte';
import LineChart from '../../src/lib/svelte/charts/LineChart.svelte';
import StackedAreaChart from '../../src/lib/svelte/charts/StackedAreaChart.svelte';

let ssrServer: ViteDevServer;
let renderSsr: (comp: unknown, opts?: Record<string, unknown>) => { body: string };
let LineSSR: unknown, ComboSSR: unknown, AreaSSR: unknown;

beforeAll(async () => {
  const base = { configFile: false as const, logLevel: 'silent' as const, appType: 'custom' as const };
  ssrServer = await createServer({
    ...base,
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
function renderNoDom(comp: unknown, props: Record<string, unknown>): string {
  for (const k of ['document', 'window', 'ResizeObserver']) vi.stubGlobal(k, undefined);
  try {
    return renderSsr(comp, { props }).body;
  } finally {
    vi.unstubAllGlobals();
  }
}
function reactiveProps<T extends Record<string, unknown>>(init: T) {
  const store = new SvelteMap<string, unknown>(Object.entries(init));
  const props = {} as T;
  for (const k of Object.keys(init)) {
    const d = { enumerable: true, configurable: true, get: () => store.get(k), set: (v: unknown) => store.set(k, v) };
    Object.defineProperty(props, k, d);
  }
  return { props, set: <K extends keyof T>(key: K, value: T[K]) => store.set(String(key), value) };
}

const zeroPad = { top: 0, right: 0, bottom: 0, left: 0 };
const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));
const hostEl = () => document.body.appendChild(document.createElement('div'));
const ticksOf = (root: Element, sel: string) => [...root.querySelectorAll(sel)].map((el) => el.textContent?.trim());
const tipText = () => document.body.querySelector('[role="tooltip"]')?.textContent ?? '';
const hoverAt = (host: Element, clientX: number, clientY = 100, w = 500, h = 200) => {
  const pl = host.querySelector('.cs-plot') as HTMLElement;
  const r = { left: 0, top: 0, right: w, bottom: h, width: w, height: h, x: 0, y: 0, toJSON: () => ({}) };
  vi.spyOn(pl, 'getBoundingClientRect').mockReturnValue(r);
  pl.dispatchEvent(new PointerEvent('pointermove', { clientX, clientY, bubbles: true }));
  flushSync();
  return pl;
};
const withHost = (comp: unknown, props: Record<string, unknown>) => {
  const host = hostEl();
  const handle = mount(comp as typeof LineChart, { target: host, props: props as never });
  flushSync();
  return [host, () => unmount(handle)] as const;
};

describe('Time-series chart presets', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  // Failure mode: 200-series spaghetti attaches per-line listeners or drops hover midway between X vertices.
  it('renders 200 spaghetti lines with zero per-line listeners and promotes between vertices', async () => {
    const pathEvents: string[] = [];
    const origAdd = EventTarget.prototype.addEventListener;
    vi.spyOn(EventTarget.prototype, 'addEventListener').mockImplementation(function (this: EventTarget, ...args) {
      if (this instanceof Element && this.tagName.toLowerCase() === 'path' && /^(pointer|mouse)/.test(args[0])) {
        pathEvents.push(args[0]);
      }
      return origAdd.apply(this, args);
    });

    const x = [0, 10, 20, 30, 40];
    const mkY = (i: number) => x.map((_, j) => (i === 150 ? 90 : (i % 20) + j * 0.5));
    const series = Array.from({ length: 200 }, (_, i) => ({ id: `s${i}`, label: `Series ${i}`, y: mkY(i) }));
    const p = { data: { x, series }, spaghetti: true, inlineHover: true, width: 500, height: 200, padding: zeroPad };
    const [host, done] = withHost(LineChart, p);

    const paths = host.querySelectorAll('path');
    expect(paths.length).toBeGreaterThanOrEqual(200);
    expect(pathEvents).toHaveLength(0);
    for (const pt of paths) {
      expect([pt.getAttribute('onpointermove'), pt.getAttribute('pointer-events')]).toEqual([null, 'none']);
    }

    const plot = hoverAt(host, 250, 10);
    await nextFrame();
    flushSync();
    expect(host.querySelectorAll('path.cs-spaghetti-highlight')).toHaveLength(1);
    expect(host.querySelectorAll('svg.cs-highlight circle')).toHaveLength(1);
    expect(tipText()).toContain('Series 150');
    expect(host.querySelector('.cs-il')?.textContent).toContain('Series 150');

    // Center-hover midway between x=10 (125px) and x=20 (250px): 62.5px > old 32px dead-zone cutoff.
    plot.dispatchEvent(new PointerEvent('pointermove', { clientX: 187, clientY: 10, bubbles: true }));
    await nextFrame();
    flushSync();
    expect(host.querySelectorAll('path.cs-spaghetti-highlight')).toHaveLength(1);
    expect(tipText()).toContain('Series 150');
    done();
  });

  // Failure mode: followLive=false shifts zoomRange on append, cumulative fails, empty emits NaN, missing hides gap.
  it('holds zoomRange with followLive=false, runs cumulative, guards empty, and labels missing slice', () => {
    const s0 = [
      { id: 'a', label: 'Primary', y: [10, 20, 30, 40] },
      { id: 'b', label: 'Backup', y: [5, null, 15, 25] }
    ];
    const zooms: Array<ZoomRange | null> = [];
    const box = reactiveProps<{ data: ColumnarData; zoomRange: ZoomRange | null }>({
      data: { x: [0, 10, 20, 30], series: s0 },
      zoomRange: [10, 20]
    });
    const host = hostEl();
    const extra = { followLive: false, zoomable: true, width: 500, height: 200, padding: zeroPad };
    const onZoomChange = (r: ZoomRange | null) => zooms.push(r);
    const live = mount(LineChart, { target: host, props: Object.assign(box.props, extra, { onZoomChange }) });
    flushSync();

    const s1 = [
      { ...s0[0], y: [...s0[0].y, 50] },
      { ...s0[1], y: [...s0[1].y, 35] }
    ];
    box.set('data', { x: [0, 10, 20, 30, 40], series: s1 });
    flushSync();
    expect([box.props.zoomRange, zooms.length]).toEqual([[10, 20], 0]);

    hoverAt(host, 0, 100);
    expect([tipText().includes('Backup'), tipText().includes('no measured value')]).toEqual([true, true]);
    unmount(live);

    const cumData: ColumnarData = { x: [0, 10, 20], series: [{ id: 'c', label: 'Sales', y: [10, 20, 30] }] };
    const [rawH, doneR] = withHost(LineChart, { data: cumData, width: 400, height: 200 });
    const [cumH, doneC] = withHost(LineChart, { data: cumData, cumulative: true, showStats: true, width: 400 });
    const dOf = (el: Element) => el.querySelector('path.cs-line')?.getAttribute('d');
    expect([dOf(cumH) !== dOf(rawH), cumH.textContent?.includes('60')]).toEqual([true, true]);
    doneR();
    doneC();

    const mkSnip = (html: string) => createRawSnippet(() => ({ render: () => html }));
    const empty = mkSnip('<div data-testid="custom-empty">No telemetry yet</div>');
    const [eHost, doneE] = withHost(LineChart, { data: { x: [], series: [] }, empty });
    expect(eHost.querySelector('[data-testid="custom-empty"]')?.textContent).toBe('No telemetry yet');
    expect([eHost.querySelectorAll('path').length, eHost.innerHTML.includes('NaN')]).toEqual([0, false]);
    doneE();

    const ch = mkSnip('<span data-testid="user-child">Custom overlay</span>') as unknown as Snippet<[ChartContext]>;
    const [sHost, doneS] = withHost(LineChart, { data: cumData, children: ch });
    expect(sHost.querySelector('[data-testid="user-child"]')?.textContent).toBe('Custom overlay');
    doneS();
  });

  // Failure mode: AnnotationLine pixel/percent mismatch collapses vertical annotations near left edge and overlaps.
  it('places vertical annotations at true x percent and stacks colliding labels across lanes', () => {
    const anns = [
      { kind: 'vertical' as const, x: 50, label: 'Deploy A' },
      { kind: 'vertical' as const, x: 52, label: 'Deploy B' }
    ];
    const d = { x: [0, 50, 100], series: [{ id: 'a', y: [10, 20, 30] }] };
    const [host, done] = withHost(LineChart, { data: d, annotations: anns, width: 500, height: 200, padding: zeroPad });
    const pins = [...host.querySelectorAll('.cs-annotation-v')] as HTMLElement[];
    expect(pins).toHaveLength(2);
    expect(parseFloat(pins[0].style.left)).toBeCloseTo(50, 1);
    const lbls = [...host.querySelectorAll('.cs-annotation-label')] as HTMLElement[];
    expect(parseFloat(lbls[0].style.top)).not.toBe(parseFloat(lbls[1].style.top));
    done();
  });

  // Failure mode: right-axis threshold shifts left Y scale/ticks or fails to bind to right scale independently.
  it('binds ComboChart right threshold independently from left Y scale and supports narrow 380px drawer', () => {
    const data: ColumnarData = {
      x: [0, 1, 2, 3, 4],
      series: [
        { id: 'hits', label: 'Hits', kind: 'bar', yAxisId: 'left', colorMode: 'threshold', y: [20, 50, 80, 40, 60] },
        { id: 'cvr', label: 'CVR', kind: 'line', yAxisId: 'right', y: [2, 4, 6, 8, 10] }
      ]
    };
    const mkThresh = (rv: number) => [
      { value: 50, yAxisId: 'left', label: 'Left SLA', color: '#d9822b' },
      { value: rv, yAxisId: 'right', label: 'Right Goal', color: '#1e8e5a' },
      { value: 1.5, axis: 'x' as const, color: '#1e8e5a', direction: 'below' as const },
      { value: 3, axis: 'x' as const, color: '#c93b3b', direction: 'above' as const }
    ];
    const box = reactiveProps({ thresholds: mkThresh(5) });
    const host = hostEl();
    const yAxes = {
      left: { id: 'left', position: 'left' as const, min: 0, max: 100 },
      right: { id: 'right', position: 'right' as const, min: 0, max: 20 }
    };
    const zones = [{ from: 0, to: 40, yAxisId: 'left', label: 'FAST ZONE', color: '#1e8e5a' }];
    const p = Object.assign(box.props, { data, width: 380, height: 220, yAxes, zones });
    const handle = mount(ComboChart, { target: host, props: p });
    flushSync();

    const readLeft = () => ticksOf(host, '.cs-axis-y-left .cs-tick-y');
    const thrTop = (lbl: string) => {
      const n = [...host.querySelectorAll('.cs-threshold')].find((el) => el.textContent?.includes(lbl));
      return parseFloat((n as HTMLElement).style.top);
    };
    const leftBefore = readLeft();
    const slaBefore = thrTop('Left SLA');
    expect(thrTop('Right Goal')).toBeCloseTo(75, 1);

    const fills = new Set([...host.querySelectorAll('rect.cs-combo-bar')].map((r) => r.getAttribute('fill')));
    expect([fills.has('#1e8e5a'), fills.has('#c93b3b')]).toEqual([true, true]);
    expect(host.querySelectorAll('.cs-axis-x .cs-tick-x').length).toBeLessThanOrEqual(4);

    box.set('thresholds', mkThresh(16));
    flushSync();
    expect(readLeft()).toEqual(leftBefore);
    expect(thrTop('Left SLA')).toBeCloseTo(slaBefore, 1);
    expect(thrTop('Right Goal')).toBeCloseTo(20, 1);
    unmount(handle);
  });

  // Failure mode: diverging area merges +/- or leaves Bezier sliver gap between monotone stroke and area fill.
  it('splits StackedAreaChart diverging mode at exact zero crossing with matching monotone stroke seam', () => {
    const data = { x: [0, 10, 20], series: [{ id: 'delta', label: 'Net', y: [-10, 10, -10] }] };
    const [host, done] = withHost(StackedAreaChart, { data, diverging: true, curve: 'linear', width: 400 });
    const posD = host.querySelector('path.cs-diverging-pos')?.getAttribute('d') ?? '';
    const negD = host.querySelector('path.cs-diverging-neg')?.getAttribute('d') ?? '';
    const ok = [posD.includes('M 25 50'), posD.includes('L 75 50'), negD.includes('L 25 50'), negD.includes('M 75 50')];
    expect(ok).toEqual([true, true, true, true]);
    expect(host.innerHTML).not.toContain('NaN');
    done();

    const mono = { x: [0, 1, 2, 3, 4], series: [{ id: 'net', y: [12, 18, 6, -8, -15] }] };
    const [mH, doneM] = withHost(StackedAreaChart, { data: mono, diverging: true, curve: 'monotone', width: 400 });
    const mPos = mH.querySelector('path.cs-diverging-pos')?.getAttribute('d') ?? '';
    const mNeg = mH.querySelector('path.cs-diverging-neg')?.getAttribute('d') ?? '';
    const mLine = mH.querySelector('path.cs-line')?.getAttribute('d') ?? '';
    const posTop = mPos.split(' L ')[0];
    const negTop = mNeg.split(' L ')[0].replace(/^M /, '');
    expect([mLine.startsWith(posTop), mLine.includes(negTop.slice(negTop.indexOf('C ')))]).toEqual([true, true]);
    doneM();
  });

  // Failure mode: Cartesian emits empty .cs-plot on svelte/server render() or touches browser globals during SSR.
  it('renders Line, Combo, and StackedArea SVG/axes/annotations via svelte/server without browser globals', () => {
    const chk = (c: unknown, p: Record<string, unknown>, t: string) => {
      const html = renderNoDom(c, p);
      for (const tok of t.split('|')) expect(html).toContain(tok);
      expect(html).not.toContain('NaN');
    };
    const lD = { x: [0, 50, 100], series: [{ id: 'a', label: 'RPS', y: [10, 40, 20] }] };
    const lA = [{ kind: 'vertical', x: 50, label: 'Deploy' }];
    const lP = { data: lD, showStats: true, thresholds: [{ value: 30, label: 'SLA' }], annotations: lA };
    const lTok = '<svg|<path class="cs-line"|pointer-events="none"|cs-axis-x|cs-axis-y-left|cs-threshold|cs-stats';
    chk(LineSSR, lP, `${lTok}|cs-annotation-v`);
    const sp = { data: { x: [0, 10, 20], series: [{ id: 's0', y: [1, 2, 3] }] }, spaghetti: true };
    chk(LineSSR, sp, '<path class="cs-spaghetti-line"|pointer-events="none"');
    const cS = [
      { id: 'hits', kind: 'bar', yAxisId: 'left', colorMode: 'threshold', y: [20, 50, 80] },
      { id: 'cvr', kind: 'line', yAxisId: 'right', y: [2, 5, 9] }
    ];
    const lAx = { id: 'left', position: 'left', min: 0, max: 100 };
    const rAx = { id: 'right', position: 'right', min: 0, max: 10 };
    const cT = [{ value: 5, yAxisId: 'right', label: 'Goal' }];
    const cP = { data: { x: [0, 1, 2], series: cS }, yAxes: { left: lAx, right: rAx }, thresholds: cT };
    chk(ComboSSR, cP, '<svg|<rect class="cs-combo-bar"|<path class="cs-line"|cs-axis-y-right|Goal');
    const aS = [
      { id: 'a', y: [10, 20, 30] },
      { id: 'b', y: [5, 10, 15] }
    ];
    chk(AreaSSR, { data: { x: [0, 10, 20], series: aS } }, '<svg|<path class="cs-stacked-area"');
    const dP = { data: { x: [0, 10, 20], series: [{ id: 'd', y: [-10, 10, -10] }] }, diverging: true, curve: 'linear' };
    chk(AreaSSR, dP, '<svg|<path class="cs-diverging-pos"|<path class="cs-diverging-neg"|<path class="cs-line"');
  });

  // Failure mode: dual-Y LineChart ignores yAxes.left/right format, mixes scales, drops labels, or floats .cs-below.
  it('formats dual-Y LineChart axes independently, renders axis labels, and flows .cs-below after .cs-chart', () => {
    const s = [
      { id: 'rev', label: 'Revenue', yAxisId: 'left', y: [10, 20, 30] },
      { id: 'rate', label: 'Rate', yAxisId: 'right', y: [1000, 2000, 3000] }
    ];
    const left = { id: 'left', label: 'USD', min: 0, max: 50, format: (v: unknown) => `$${v}` };
    const right = { id: 'right', label: 'BPS', min: 0, max: 5000, format: (v: unknown) => `${v}bp` };
    const opts = { data: { x: [0, 10, 20], series: s }, width: 380, xAxis: { label: 'Day' }, yAxes: { left, right } };
    const [host, done] = withHost(LineChart, opts);
    const lT = ticksOf(host, '.cs-axis-y-left .cs-tick-y');
    const rT = ticksOf(host, '.cs-axis-y-right .cs-tick-y');
    const txt = (q: string) => host.querySelector(q)?.textContent;
    expect(lT.length > 0 && lT.every((t) => t?.startsWith('$') && Number(t.slice(1)) <= 50)).toBe(true);
    expect(rT.length > 0 && rT.every((t) => t?.endsWith('bp'))).toBe(true);
    const lbls = ['.cs-axis-label-x', '.cs-axis-y-left .cs-axis-label-y', '.cs-axis-y-right .cs-axis-label-y'];
    expect(lbls.map(txt)).toEqual(['Day', 'USD', 'BPS']);
    const chart = host.querySelector('.cs-chart');
    const below = host.querySelector('.cs-below');
    const flow = Boolean(chart && below && !chart.contains(below) && !below.classList.contains('cs-p'));
    expect([flow, chart?.nextElementSibling === below]).toEqual([true, true]);
    done();
  });

  // Failure mode: StackedAreaChart hardcodes monotone curve and clobbers per-series s.curve overrides.
  it('preserves per-series curve on StackedAreaChart when chart-level curve is omitted', () => {
    const s = [
      { id: 'lin', label: 'Linear', curve: 'linear' as const, y: [10, 40, 15, 30] },
      { id: 'stp', label: 'Step', curve: 'step-after' as const, y: [5, 10, 5, 10] },
      { id: 'def', label: 'Default', y: [5, 8, 6, 9] }
    ];
    const [host, done] = withHost(StackedAreaChart, { data: { x: [0, 10, 20, 30], series: s }, width: 400 });
    const ds = [...host.querySelectorAll('path.cs-stacked-area')].map((el) => el.getAttribute('d') ?? '');
    const lCnt = (str: string) => (str.match(/L /g) ?? []).length;
    const got = [ds.length, ds[0].includes('C '), lCnt(ds[0]), ds[1].includes('C '), lCnt(ds[1]), ds[2].includes('C ')];
    expect(got).toEqual([3, false, 7, false, 13, true]);
    done();
  });

  // Failure mode: buildSlice only filters NaN, letting Infinity and -Infinity leak into tooltip items.
  it('routes Infinity and -Infinity into missing slice entries instead of items', () => {
    const s = [
      { id: 'ok', label: 'OK', y: [42] },
      { id: 'pos', label: 'PosInf', y: [Infinity] },
      { id: 'neg', label: 'NegInf', y: [-Infinity] },
      { id: 'nan', label: 'NaNVal', y: [Number.NaN] }
    ];
    const sl = buildSliceContext([1], s, 0);
    const got = sl?.mode === 'slice' ? [sl.items.map((it) => it.series.id), sl.missing] : [];
    expect(got).toEqual([['ok'], ['PosInf', 'NegInf', 'NaNVal']]);
  });

  // Failure mode: hover mounts .cs-ro (CLS), clips edge bars, floats bar axis above 0, misformats right Y, emits .5 X ticks.
  it('keeps .cs-ro mounted before hover, pads bar X/zero-Y, formats right axis, and drops .5 X ticks', () => {
    const s = [
      { id: 'vol', label: 'Samples', kind: 'bar' as const, yAxisId: 'right', y: [390, 480, 510, 550] },
      { id: 'avg', label: 'Avg', kind: 'line' as const, yAxisId: 'left', y: [2.0, 2.3, 2.1, 2.5] }
    ];
    const yAxes = {
      left: { label: 'Seconds', format: (v: unknown) => `${Number(v).toFixed(1)}s` },
      right: { label: 'Samples', position: 'right' as const, format: (v: unknown) => `${Math.round(Number(v))}` }
    };
    const data: ColumnarData = { x: [2020, 2021, 2022, 2023], series: s };
    const cfg = { data, yAxes, barAlignment: 'center' as const, showReadout: true, width: 520, height: 260 };
    const [host, done] = withHost(ComboChart, cfg);
    const ro = host.querySelector('.cs-ro')?.textContent ?? '';
    expect([ro.includes('Samples: 550'), ro.includes('550.0s'), ro.includes('Avg: 2.5s')]).toEqual([true, false, true]);
    const bs = [...host.querySelectorAll('rect.cs-bar')].map((r) =>
      ['x', 'y', 'width'].map((k) => +r.getAttribute(k)!)
    );
    const rTicks = ticksOf(host, '.cs-axis-y-right .cs-tick-y');
    const okPad = [bs[0][0] > 0, bs[3][0] + bs[3][2] < 100, Math.min(...bs.map((b) => b[1])) > 0, rTicks.includes('0')];
    expect(okPad).toEqual([true, true, true, true]);

    const pl = hoverAt(host, 20, 100, 420, 200);
    const ro2 = host.querySelector('.cs-ro')?.textContent ?? '';
    const t2 = tipText();
    expect([ro2.includes('Samples: 390'), t2.includes('390'), t2.includes('390.0s')]).toEqual([true, true, false]);
    pl.dispatchEvent(new PointerEvent('pointerleave', { bubbles: true }));
    flushSync();
    expect(host.querySelector('.cs-ro')).not.toBeNull();
    done();

    const yrs = Array.from({ length: 12 }, (_, i) => 2014 + i);
    const [yH, doneY] = withHost(LineChart, { data: { x: yrs, series: [{ id: 'a', y: yrs }] }, width: 640 });
    expect(ticksOf(yH, '.cs-axis-x .cs-tick-x').every((t) => !t?.includes('.5'))).toBe(true);
    doneY();
  });

  // Failure mode: Legend omits dashed prior key or tooltip omits Shopify comparison delta/prior block.
  it('renders comparison legend key, unclipped prior Y range, and structured comparison tooltip', () => {
    const s = [{ id: 'rev', label: 'Revenue', y: [140, 180], comparison: [100, 160], comparisonLabel: 'Prior week' }];
    const p = { data: { x: [1, 2], series: s }, width: 420, height: 220, padding: zeroPad };
    const [host, done] = withHost(LineChart, p);
    const lTicks = ticksOf(host, '.cs-axis-y-left .cs-tick-y');
    const cmpTxt = host.querySelector('[data-comparison-of="rev"]')?.textContent ?? '';
    expect([cmpTxt.includes('Prior week'), lTicks.some((t) => Number(t) <= 100)]).toEqual([true, true]);

    hoverAt(host, 5, 50, 420, 220);
    const hasUp = document.body.querySelector('[role="tooltip"] .cs-td-u') !== null;
    expect([tipText().includes('vs prior'), tipText().includes('Prior week'), hasUp]).toEqual([true, true, true]);
    done();
  });
});
