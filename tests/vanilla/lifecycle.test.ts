// @vitest-environment happy-dom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createSyncGroup } from '../../src/lib/core/sync.js';
import type { ChartSpec, TooltipContext, ZoomRange } from '../../src/lib/core/types.js';
import { mountChart } from '../../src/lib/vanilla/index.js';

function stubPlotRect(container: HTMLElement, width = 400, height = 200): void {
  const rect = {
    left: 20,
    top: 10,
    width,
    height,
    right: 20 + width,
    bottom: 10 + height,
    x: 20,
    y: 10,
    toJSON: () => ({})
  };
  vi.spyOn(container, 'getBoundingClientRect').mockReturnValue(rect as DOMRect);
  const plot = container.querySelector('.cs-plot');
  if (plot) vi.spyOn(plot, 'getBoundingClientRect').mockReturnValue(rect as DOMRect);
}

function makePointer(type: string, clientX: number, clientY = 100): PointerEvent {
  return new PointerEvent(type, {
    bubbles: true,
    cancelable: true,
    button: 0,
    pointerId: 1,
    clientX,
    clientY
  });
}

describe('vanilla mountChart lifecycle (guards leaks, stuck brush, sync echo, XSS)', () => {
  let host: HTMLDivElement;

  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });

  afterEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('handles mount, update, hover tooltip, drag zoom, pointercancel, resetZoom, and destroy', () => {
    const onZoom = vi.fn<(r: ZoomRange | null) => void>();
    const onHover = vi.fn<(ctx: TooltipContext | null) => void>();
    const spec: ChartSpec = {
      kind: 'line',
      data: {
        x: [0, 10, 20, 30, 40],
        series: [{ id: 'cpu', label: 'CPU', y: [10, 20, 30, 40, 50] }]
      },
      onZoomChange: onZoom,
      onHover
    };

    const handle = mountChart(host, spec);
    stubPlotRect(host);
    expect(document.body.querySelectorAll('.cs-tip').length).toBe(1);

    handle.update({
      ...spec,
      data: {
        x: [0, 10, 20, 30, 40],
        series: [{ id: 'cpu', label: 'CPU %', y: [12, 24, 36, 48, 60] }]
      }
    });
    stubPlotRect(host);

    // Hover opens portaled tooltip with expected text.
    host.dispatchEvent(makePointer('pointermove', 220, 100));
    const tip = document.body.querySelector('.cs-tip') as HTMLDivElement;
    expect(tip.hidden).toBe(false);
    expect(tip.textContent).toContain('CPU %');
    expect(tip.textContent).toContain('36');

    // Tiny drag (< 4px) is ignored.
    host.dispatchEvent(makePointer('pointerdown', 120));
    host.dispatchEvent(makePointer('pointerup', 122));
    expect(onZoom).not.toHaveBeenCalled();

    // Real drag zooms in.
    host.dispatchEvent(makePointer('pointerdown', 120));
    host.dispatchEvent(makePointer('pointermove', 320));
    const brushDuring = host.querySelector('.cs-brush') as HTMLDivElement;
    expect(brushDuring.hidden).toBe(false);
    host.dispatchEvent(makePointer('pointerup', 320));
    stubPlotRect(host);
    expect(onZoom).toHaveBeenCalledTimes(1);
    const zoomed = onZoom.mock.calls[0][0];
    expect(zoomed).toEqual([10, 30]);

    // pointercancel clears brush without mutating zoom.
    host.dispatchEvent(makePointer('pointerdown', 120));
    host.dispatchEvent(makePointer('pointermove', 260));
    expect((host.querySelector('.cs-brush') as HTMLDivElement).hidden).toBe(false);
    host.dispatchEvent(makePointer('pointercancel', 260));
    expect((host.querySelector('.cs-brush') as HTMLDivElement).hidden).toBe(true);
    expect(onZoom).toHaveBeenCalledTimes(1);

    // resetZoom restores full range.
    handle.resetZoom();
    stubPlotRect(host);
    expect(onZoom).toHaveBeenLastCalledWith(null);

    // destroy removes portal tooltip and ignores all subsequent calls/events.
    handle.destroy();
    expect(document.body.querySelectorAll('.cs-tip').length).toBe(0);
    onHover.mockClear();
    onZoom.mockClear();
    host.dispatchEvent(makePointer('pointermove', 220, 100));
    handle.update(spec);
    handle.setHover(20);
    handle.resetZoom();
    expect(onHover).not.toHaveBeenCalled();
    expect(onZoom).not.toHaveBeenCalled();
    expect(document.body.querySelectorAll('.cs-tip').length).toBe(0);
  });

  it('syncs cursor and zoom across charts and ignores pushes after destroy', () => {
    const sync = createSyncGroup({ syncZoom: true, syncTooltips: true });
    const hostB = document.createElement('div');
    document.body.appendChild(hostB);
    const onHoverB = vi.fn<(ctx: TooltipContext | null) => void>();
    const onZoomB = vi.fn<(r: ZoomRange | null) => void>();

    const baseData = {
      x: [0, 10, 20, 30],
      series: [{ id: 's', y: [1, 2, 3, 4] }]
    };
    const a = mountChart(host, { id: 'a', data: baseData, sync });
    const b = mountChart(hostB, { id: 'b', data: baseData, sync, onHover: onHoverB, onZoomChange: onZoomB });
    stubPlotRect(host);
    stubPlotRect(hostB);

    sync.setCursor(20, 'a');
    expect(onHoverB).toHaveBeenCalledTimes(1);
    expect(onHoverB.mock.calls[0][0]?.x).toBe(20);

    sync.setZoom([10, 30], 'a');
    expect(onZoomB).toHaveBeenCalledWith([10, 30]);

    b.destroy();
    onHoverB.mockClear();
    onZoomB.mockClear();
    sync.setCursor(10, 'a');
    sync.setZoom(null, 'a');
    expect(onHoverB).not.toHaveBeenCalled();
    expect(onZoomB).not.toHaveBeenCalled();
    a.destroy();
  });

  it('never executes or injects HTML from malicious labels or string tooltips', () => {
    const xss = `<img src=x onerror="window.__cs_xss=1">`;
    const handle = mountChart(host, {
      title: xss,
      data: {
        x: [1, 2, 3],
        series: [{ id: 's', label: xss, y: [10, 20, 30] }]
      },
      annotations: [{ kind: 'vertical', x: 2, label: xss }],
      tooltip: () => xss
    });
    stubPlotRect(host);
    host.dispatchEvent(makePointer('pointermove', 220, 100));

    expect(host.querySelector('img')).toBeNull();
    expect(document.body.querySelector('img')).toBeNull();
    expect(document.body.querySelector('.cs-tip')?.textContent).toBe(xss);
    expect((window as unknown as { __cs_xss?: number }).__cs_xss).toBeUndefined();
    handle.destroy();
  });

  it('drops malicious series swatch colors in the default portal tooltip (guards CSS injection)', () => {
    const handle = mountChart(host, {
      data: {
        x: [1, 2, 3],
        series: [
          {
            id: 'bad',
            label: 'Bad',
            color: 'red;position:fixed;background-image:url(https://evil.example/x)',
            y: [10, 20, 30]
          },
          { id: 'good', label: 'Good', color: '#2563eb', y: [5, 15, 25] }
        ]
      }
    });
    stubPlotRect(host);
    host.dispatchEvent(makePointer('pointermove', 220, 100));

    const tip = document.body.querySelector('.cs-tip') as HTMLDivElement;
    expect(tip.hidden).toBe(false);
    expect(tip.textContent).toContain('Bad');
    expect(tip.textContent).toContain('Good');

    const rows = Array.from(tip.children) as HTMLElement[];
    const badRow = rows.find((el) => el.textContent?.includes('Bad'));
    const goodRow = rows.find((el) => el.textContent?.includes('Good'));
    expect(badRow).toBeDefined();
    expect(goodRow).toBeDefined();
    expect(badRow?.querySelector('span[style*="border-radius"]')).toBeNull();
    expect(goodRow?.querySelector('span[style*="border-radius"]')).not.toBeNull();

    const styleAttrs = Array.from(tip.querySelectorAll('[style]')).map((el) => el.getAttribute('style') ?? '');
    expect(styleAttrs.some((s) => /url\(|position\s*:|background-image/i.test(s))).toBe(false);
    handle.destroy();
  });

  it('slides zoom window when followLive is true on append', () => {
    const onZoom = vi.fn<(r: ZoomRange | null) => void>();
    const handle = mountChart(host, {
      followLive: true,
      data: { x: [0, 10, 20, 30, 40], series: [{ id: 's', y: [1, 2, 3, 4, 5] }] },
      onZoomChange: onZoom
    });
    stubPlotRect(host);
    host.dispatchEvent(makePointer('pointerdown', 120));
    host.dispatchEvent(makePointer('pointerup', 320));
    expect(onZoom).toHaveBeenLastCalledWith([10, 30]);

    handle.update({
      followLive: true,
      data: { x: [0, 10, 20, 30, 40, 50], series: [{ id: 's', y: [1, 2, 3, 4, 5, 6] }] },
      onZoomChange: onZoom
    });
    stubPlotRect(host);
    host.dispatchEvent(makePointer('pointermove', 420, 100));
    const tip = document.body.querySelector('.cs-tip') as HTMLDivElement;
    expect(tip.textContent).toContain('40');
    handle.destroy();
  });

  it('supports point hover via quadtree and disconnects ResizeObserver on destroy', () => {
    const disconnect = vi.fn();
    const observe = vi.fn();
    const origRO = globalThis.ResizeObserver;
    globalThis.ResizeObserver = class {
      observe = observe;
      unobserve = vi.fn();
      disconnect = disconnect;
    } as unknown as typeof ResizeObserver;
    try {
      const onHover = vi.fn<(ctx: TooltipContext | null) => void>();
      const handle = mountChart(host, {
        kind: 'scatter',
        hoverMode: 'point',
        data: {
          x: [0, 50, 100],
          series: [
            { id: 'a', y: [0, 50, 100] },
            { id: 'b', y: [100, 50, 0] }
          ]
        },
        onHover
      });
      expect(observe).toHaveBeenCalledWith(host);
      stubPlotRect(host, 400, 200);
      // Near top-right (x=100, y=100) belongs to series 'a', not 'b'.
      host.dispatchEvent(makePointer('pointermove', 416, 14));
      expect(onHover).toHaveBeenCalledTimes(1);
      const ctx = onHover.mock.calls[0][0];
      expect(ctx?.mode).toBe('point');
      if (ctx?.mode === 'point') expect(ctx.series.id).toBe('a');

      handle.destroy();
      expect(disconnect).toHaveBeenCalledTimes(1);
    } finally {
      globalThis.ResizeObserver = origRO;
    }
  });

  // Failure mode: vanilla mount misses keyboard focus/group role, uses unstacked ys for stacked-area quadtree, or leaves stale tooltip on resize.
  it('sets tabIndex/group role, hits stacked-area upper y1 in point mode, and hides tooltip on resize', () => {
    const roRef: { cb: ResizeObserverCallback | null } = { cb: null };
    const origRO = globalThis.ResizeObserver;
    globalThis.ResizeObserver = class {
      constructor(cb: ResizeObserverCallback) {
        roRef.cb = cb;
      }
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    } as unknown as typeof ResizeObserver;
    try {
      const onHover = vi.fn<(ctx: TooltipContext | null) => void>();
      const handle = mountChart(host, {
        kind: 'stacked-area',
        hoverMode: 'point',
        data: {
          x: [0, 50, 100],
          series: [
            { id: 'base', y: [40, 40, 40] },
            { id: 'top', y: [40, 40, 40] }
          ]
        },
        onHover
      });
      expect(host.tabIndex).toBe(0);
      expect(host.firstElementChild?.getAttribute('role')).toBe('group');
      stubPlotRect(host, 400, 200);
      // Domain is [0, 80]: base y1=40 -> 50% (clientY=110), top y1=80 -> 0% (clientY=10).
      // Pointer near y=12 must hit stacked 'top' (y1=80), not unstacked ys=40.
      host.dispatchEvent(makePointer('pointermove', 220, 12));
      const ctx = onHover.mock.calls.at(-1)?.[0];
      expect(ctx?.mode).toBe('point');
      if (ctx?.mode === 'point') expect(ctx.series.id).toBe('top');

      const tip = document.body.querySelector('.cs-tip') as HTMLDivElement;
      expect(tip.hidden).toBe(false);
      roRef.cb?.([{ contentRect: { width: 520 } } as ResizeObserverEntry], {} as ResizeObserver);
      expect(tip.hidden).toBe(true);
      handle.destroy();
    } finally {
      globalThis.ResizeObserver = origRO;
    }
  });
});
