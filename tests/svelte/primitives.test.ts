// @vitest-environment happy-dom
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import type { Snippet } from 'svelte';
import { createServer, type ViteDevServer } from 'vite';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { createSyncGroup } from '../../src/lib/core/sync.js';
import type { AnnotationSpec, ColumnarData, SeriesSpec, ZoomRange } from '../../src/lib/core/types.js';
import Legend from '../../src/lib/svelte/Legend.svelte';
import Tooltip from '../../src/lib/svelte/Tooltip.svelte';
import type { ChartContext } from '../../src/lib/svelte/context.svelte.js';
import * as P from '../../src/lib/svelte/primitives/index.js';

type RawComponent = (target: unknown, props: Record<string, unknown>) => void;
const invoke = (comp: unknown, target: unknown, props: Record<string, unknown> = {}): void =>
  (comp as RawComponent)(target, props);

let ssrServer: ViteDevServer;
let ssrRender: (comp: unknown, opts?: Record<string, unknown>) => { body: string };
const loadSsr = (path: string) => ssrServer.ssrLoadModule(path);

beforeAll(async () => {
  ssrServer = await createServer({
    configFile: false,
    logLevel: 'silent',
    appType: 'custom',
    plugins: [svelte({ hot: false, emitCss: false })],
    resolve: { conditions: ['node', 'svelte'] }
  });
  ssrRender = (await ssrServer.ssrLoadModule('svelte/server')).render;
});

afterAll(() => ssrServer.close());

function mountChart(
  props: Record<string, unknown>,
  render: (a: unknown, ctx: ChartContext) => void
): { host: HTMLDivElement; ctx: ChartContext; done: () => void } {
  const host = document.body.appendChild(document.createElement('div'));
  let ctx!: ChartContext;
  const children = ((a: unknown, getCtx: () => ChartContext) => {
    ctx = getCtx();
    render(a, ctx);
  }) as unknown as Snippet<[ChartContext]>;
  const handle = mount(P.Chart, { target: host, props: { width: 400, height: 200, ...props, children } as never });
  flushSync();
  return { host, ctx, done: () => unmount(handle) };
}

const sampleData: ColumnarData = {
  x: [0, 10, 20, 30, 40],
  series: [
    { id: 'rev', label: 'Revenue', y: [10, 25, 18, 42, 36] },
    { id: 'cost', label: 'Cost', y: [6, 12, 14, 20, 19] }
  ]
};

describe('Svelte 5 headless primitives', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  // Failure mode: SSR accesses browser globals (ResizeObserver/window/document) or emits NaN geometry.
  it('renders Chart composition via svelte/server render() without browser globals or NaN', async () => {
    const savedRO = globalThis.ResizeObserver;
    Reflect.deleteProperty(globalThis, 'ResizeObserver');
    try {
      const [prims, a11yMod] = await Promise.all([
        loadSsr('/src/lib/svelte/primitives/index.ts'),
        loadSsr('/src/lib/svelte/A11yTable.svelte')
      ]);
      const children = ((r: unknown) => {
        invoke(prims.Grid, r, { horizontal: true, vertical: true });
        invoke(prims.ZoneBand, r, { from: 15, to: 35, label: 'Target' });
        invoke(prims.ThresholdLine, r, { value: 30, label: 'SLA' });
        invoke(prims.ScaledSvg, r, {
          children: (s: unknown) => invoke(prims.Line, s, { series: sampleData.series[0], seriesIndex: 0 })
        });
        invoke(prims.AnnotationLine, r, { x: 20, label: 'Deploy' });
        invoke(a11yMod.default, r, { caption: 'Revenue table' });
      }) as unknown as Snippet<[ChartContext]>;
      const { body } = ssrRender(prims.Chart, {
        props: { data: sampleData, width: 600, height: 240, ariaLabel: 'Revenue chart', children }
      });
      expect(body).not.toContain('NaN');
      for (const tok of [
        'viewBox="0 0 100 100"',
        'preserveAspectRatio="none"',
        '<path',
        'cs-grid-h',
        'Target',
        'SLA',
        'Deploy',
        '<caption>Revenue table</caption>'
      ]) {
        expect(body).toContain(tok);
      }
    } finally {
      if (savedRO !== undefined) globalThis.ResizeObserver = savedRO;
    }
  });

  // Failure mode: Tooltip requires Chart context, leaks orphan portal DOM on unmount, or clips at x=0.
  it('mounts standalone Tooltip via portal, clamps/flips at x=0, and cleans up on unmount', () => {
    const host = document.body.appendChild(document.createElement('div'));
    const tipChildren = createRawSnippet(() => ({ render: () => '<span>Edge tip</span>' }));
    const closed = mount(Tooltip, {
      target: host,
      props: { open: false, anchor: { left: 0, top: 20, width: 10, height: 10 }, children: tipChildren }
    });
    expect(document.body.querySelector('[role="tooltip"]')).toBeNull();
    unmount(closed);

    const handle = mount(Tooltip, {
      target: host,
      props: { open: true, anchor: { left: 0, top: 4, width: 12, height: 12 }, pad: 8, children: tipChildren }
    });
    flushSync();
    const tip = document.body.querySelector('[role="tooltip"]') as HTMLElement | null;
    expect(tip).not.toBeNull();
    expect(tip?.parentElement).toBe(document.body);
    expect(tip?.textContent).toContain('Edge tip');
    expect(Number.parseFloat(tip?.style.left ?? 'NaN')).toBeGreaterThanOrEqual(8);
    expect(Number.parseFloat(tip?.style.top ?? 'NaN')).toBeGreaterThanOrEqual(8);
    unmount(handle);
    expect(document.body.querySelector('[role="tooltip"]')).toBeNull();
  });

  // Failure mode: pointercancel leaves brush overlay stuck or mutates zoomRange; reversed/micro drags misbehave.
  it('cancels Brush drag cleanly on pointercancel and normalizes valid drags', () => {
    const zooms: Array<ZoomRange | null> = [];
    const { host, done } = mountChart(
      {
        data: sampleData,
        width: 500,
        padding: { top: 10, right: 0, bottom: 10, left: 0 },
        onZoomChange: (range: ZoomRange | null) => zooms.push(range)
      },
      (a) => invoke(P.Brush, a, { minPx: 4 })
    );
    const brush = host.querySelector('.cs-brush-layer') as HTMLElement;
    expect(brush).not.toBeNull();
    const rect = { left: 0, top: 0, right: 500, bottom: 180, width: 500, height: 180, x: 0, y: 0, toJSON: () => ({}) };
    vi.spyOn(brush, 'getBoundingClientRect').mockReturnValue(rect);

    brush.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 1, button: 0, clientX: 50, bubbles: true }));
    brush.dispatchEvent(new PointerEvent('pointermove', { pointerId: 1, clientX: 250, bubbles: true }));
    flushSync();
    expect(host.querySelector('.cs-brush-selection')).not.toBeNull();

    brush.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 1, bubbles: true }));
    flushSync();
    expect(host.querySelector('.cs-brush-selection')).toBeNull();
    expect(zooms).toEqual([]);

    // Reversed valid drag (300 -> 100) must normalize [min, max].
    brush.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 2, button: 0, clientX: 300, bubbles: true }));
    brush.dispatchEvent(new PointerEvent('pointerup', { pointerId: 2, clientX: 100, bubbles: true }));
    flushSync();
    expect(zooms).toEqual([[8, 24]]);

    // Micro drag (< 4px) is ignored.
    brush.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 3, button: 0, clientX: 100, bubbles: true }));
    brush.dispatchEvent(new PointerEvent('pointerup', { pointerId: 3, clientX: 102, bubbles: true }));
    flushSync();
    expect(zooms).toHaveLength(1);

    // Double-click resets zoom to null.
    brush.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    flushSync();
    expect(zooms[1]).toBeNull();
    done();
  });

  // Failure mode: Legend toggle mutates caller series array or fails to hide/restore line path.
  it('toggles series via Legend without mutating caller array', () => {
    const frozenSeries: ReadonlyArray<SeriesSpec> = Object.freeze([
      Object.freeze({ id: 'rev', label: 'Revenue', y: Object.freeze([10, 25, 18, 42, 36]) }),
      Object.freeze({ id: 'cost', label: 'Cost', y: Object.freeze([6, 12, 14, 20, 19]) })
    ]);
    const data: ColumnarData = { x: [0, 10, 20, 30, 40], series: frozenSeries };
    const { host, done } = mountChart({ data }, (a) => {
      invoke(P.ScaledSvg, a, {
        children: (s: unknown) => {
          invoke(P.Line, s, { series: frozenSeries[0], seriesIndex: 0 });
          invoke(P.Line, s, { series: frozenSeries[1], seriesIndex: 1 });
        }
      });
      invoke(Legend, a, {});
    });
    expect(host.querySelectorAll('path.cs-line')).toHaveLength(2);
    const revBtn = host.querySelector('button[data-series-id="rev"]') as HTMLButtonElement;
    expect(revBtn.getAttribute('aria-pressed')).toBe('true');

    revBtn.click();
    flushSync();
    expect(revBtn.getAttribute('aria-pressed')).toBe('false');
    expect(host.querySelectorAll('path.cs-line')).toHaveLength(1);
    expect(frozenSeries[0].visible).toBeUndefined();

    revBtn.click();
    flushSync();
    expect(revBtn.getAttribute('aria-pressed')).toBe('true');
    expect(host.querySelectorAll('path.cs-line')).toHaveLength(2);
    done();
  });

  // Failure mode: collapsible A11yTable hides rows behind cs-sr-only or drops native <details>/<summary>.
  it('renders A11yTable inside native <details> when collapsible=true and keeps sr-only by default', async () => {
    const a11yMod = await loadSsr('/src/lib/svelte/A11yTable.svelte');
    const defaultBody = ssrRender(a11yMod.default, { props: { data: sampleData, caption: 'Sales' } }).body;
    expect(defaultBody).not.toContain('<details');
    expect(defaultBody).toContain('class="cs-sr-only');
    const detBody = ssrRender(a11yMod.default, {
      props: { data: sampleData, caption: 'Sales', collapsible: true, summary: 'Show raw values' }
    }).body;
    expect(detBody).not.toContain('cs-sr-only');
    for (const tok of [
      '<details class="cs-a11y-details',
      '<summary class="svelte-',
      'Show raw values',
      'class="cs-a11y-table'
    ]) {
      expect(detBody).toContain(tok);
    }
  });

  // Failure mode: Line ignores series.dashed=true (dead nullish chain), drops strokeOpacity, or rejects gradientId.
  it('renders series.dashed, strokeOpacity, and safe gradientId on Line', () => {
    const data: ColumnarData = {
      x: [0, 10, 20],
      series: [
        { id: 'd', y: [10, 20, 30], dashed: true },
        { id: 'g', y: [5, 15, 25] }
      ]
    };
    const { host, done } = mountChart({ data }, (a) =>
      invoke(P.ScaledSvg, a, {
        children: (s: unknown) => {
          invoke(P.Line, s, { series: data.series[0], strokeOpacity: 0.5 });
          invoke(P.Line, s, { series: data.series[1], gradientId: 'cs-lg-1' });
        }
      })
    );
    const p = host.querySelectorAll('path.cs-line');
    expect([
      p[0].getAttribute('stroke-dasharray'),
      p[0].getAttribute('stroke-opacity'),
      p[1].getAttribute('stroke')
    ]).toEqual(['4 4', '0.5', 'url(#cs-lg-1)']);
    done();
  });

  // Failure mode: zoomRange=null locks zoom, padXForBars shifts X on hide, hidden Y collapses, Infinity leaks, or sync zoom fires hover.
  it('handles zoomRange=null, padXForBars, hidden Y anchoring, Infinity filtering, and sync zoom isolation', () => {
    const sync = createSyncGroup({ syncZoom: true, syncTooltips: true });
    let hoverCount = 0;
    const data: ColumnarData = {
      x: [1, 2, 3, 4],
      series: [
        { id: 'bars', label: 'Bars', kind: 'bar', yAxisId: 'left', y: [100, 200, Infinity, 400] },
        { id: 'rate', label: 'Rate', kind: 'line', yAxisId: 'right', y: [2, 3, -Infinity, 5] }
      ]
    };
    const yAxes = { left: { label: 'Bars' }, right: { position: 'right' as const, label: 'Rate' } };
    const onHover = () => hoverCount++;
    const { host, ctx, done } = mountChart(
      { id: 'c1', data, yAxes, padXForBars: true, zoomRange: null, sync, onHover },
      (a) => {
        invoke(P.AxisY, a, { yAxisId: 'left', label: 'Bars' });
        invoke(P.AxisY, a, { yAxisId: 'right', position: 'right', label: 'Rate' });
      }
    );
    expect([ctx.xDomain, ctx.getYScale('left').domain]).toEqual([
      [0.5, 4.5],
      [0, 400]
    ]);
    ctx.toggleSeries('bars');
    flushSync();
    expect([
      ctx.xDomain,
      ctx.getYScale('left').domain,
      ctx.isAxisDimmed?.('left'),
      ctx.isAxisDimmed?.('right'),
      host.querySelector('.cs-axis-y-left')?.classList.contains('cs-axis-dim')
    ]).toEqual([[0.5, 4.5], [0, 400], true, false, true]);
    ctx.setHover(3);
    flushSync();
    expect(ctx.active?.mode === 'slice' ? [ctx.active.items.length, ctx.active.missing] : []).toEqual([0, ['Rate']]);
    const prev = hoverCount;
    sync.setZoom([1, 3], 'peer');
    flushSync();
    expect([hoverCount, ctx.zoomRange]).toEqual([prev, [1, 3]]);
    ctx.setZoom([2, 4]);
    flushSync();
    expect([ctx.zoomRange, ctx.xDomain]).toEqual([
      [2, 4],
      [2, 4]
    ]);
    done();
  });

  // Failure mode: hiding series 0 shifts series 1 palette color in StackedArea and ReadoutBar.
  it('preserves palette colors in StackedArea (showStroke) and ReadoutBar when series 0 is hidden', async () => {
    const { host, ctx, done } = mountChart({ data: sampleData, stacked: true }, (a) =>
      invoke(P.ScaledSvg, a, { children: (s: unknown) => invoke(P.StackedArea, s, { showStroke: true }) })
    );
    ctx.toggleSeries('rev');
    flushSync();
    expect(host.querySelector('path.cs-stacked-area')?.getAttribute('fill')).toContain('--cs-series-2');
    expect(host.querySelector('path.cs-stacked-line')?.getAttribute('stroke')).toContain('--cs-series-2');
    done();

    const [chartMod, readoutMod] = await Promise.all([
      loadSsr('/src/lib/svelte/primitives/Chart.svelte'),
      loadSsr('/src/lib/svelte/ReadoutBar.svelte')
    ]);
    const hidden: ColumnarData = {
      x: [0, 10],
      series: [
        { id: 'rev', visible: false, y: [10, 20] },
        { id: 'cost', label: 'Cost', y: [6, 12] }
      ]
    };
    const { body } = ssrRender(chartMod.default, {
      props: { data: hidden, children: (r: unknown) => invoke(readoutMod.default, r, {}) }
    });
    expect([body.includes('var(--cs-series-2'), body.includes('var(--cs-series-1')]).toEqual([true, false]);
  });

  // Failure mode: explicit color props on Line/Area/Scatter/Highlight/Crosshair bypass safeColor or AnnotationLine drops kinds.
  it('sanitizes malicious colors across primitives and renders all AnnotationLine kinds', () => {
    const bad = 'red;position:fixed';
    const annotations: AnnotationSpec[] = [
      { kind: 'vertical', x: 20, label: 'V1' },
      { kind: 'vertical', x: 999, label: 'Clipped' },
      { kind: 'horizontal', value: 25, label: 'H1' },
      { kind: 'band', from: 10, to: 20, label: 'B1' },
      { kind: 'sloped', x1: 0, y1: 10, x2: 40, y2: 36, label: 'S1' }
    ];
    const { host, ctx, done } = mountChart({ data: sampleData }, (a) => {
      invoke(P.ScaledSvg, a, {
        children: (s: unknown) => {
          invoke(P.Line, s, { series: sampleData.series[0], color: bad });
          invoke(P.Area, s, { series: sampleData.series[0], color: bad });
          invoke(P.Scatter, s, { series: sampleData.series[0], color: bad });
        }
      });
      invoke(P.Highlight, a, { color: bad });
      invoke(P.Crosshair, a, { color: bad });
      invoke(P.AnnotationLine, a, { annotations });
    });
    ctx.setHover(20);
    flushSync();
    expect(host.innerHTML).not.toMatch(/position:\s*fixed|border-left-color:\s*red/);
    const attrs = [
      host.querySelector('path.cs-line')?.getAttribute('stroke'),
      host.querySelector('path.cs-area')?.getAttribute('fill'),
      host.querySelector('path.cs-scatter')?.getAttribute('stroke'),
      host.querySelector('.cs-highlight circle')?.getAttribute('fill')
    ];
    expect(attrs.every((v) => v?.includes('--cs-series-1'))).toBe(true);
    expect([
      host.querySelectorAll('.cs-annotation-v').length,
      host.querySelector('.cs-threshold-y')?.textContent?.includes('H1'),
      host.querySelector('.cs-zone-y')?.textContent?.includes('B1'),
      host.querySelector('.cs-annotation-sloped line') !== null
    ]).toEqual([1, true, true, true]);
    done();
  });
});
