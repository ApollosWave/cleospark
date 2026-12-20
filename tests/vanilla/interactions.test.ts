// @vitest-environment happy-dom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createSyncGroup } from '../../src/lib/core/sync.js';
import type { TooltipContext, ZoomRange } from '../../src/lib/core/types.js';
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

describe('vanilla interactions regressions (BLOCKER #4/#6, MAJOR #12)', () => {
  let host: HTMLDivElement;

  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });

  afterEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  // Failure mode (BLOCKER #4): portaled .cs-tip loses .cs-root theme vars/data-theme and drops default swatch.
  it('mirrors --cs-tooltip-bg/data-theme onto portal tooltip and draws default swatch when color is omitted', () => {
    const handle = mountChart(host, {
      theme: 'dark',
      data: {
        x: [1, 2, 3],
        series: [{ id: 'cpu', label: 'CPU', y: [10, 20, 30] }]
      }
    });
    const root = host.querySelector('.cs-root') as HTMLElement;
    root.style.setProperty('--cs-tooltip-bg', '#122334');
    stubPlotRect(host);

    host.dispatchEvent(makePointer('pointermove', 220, 100));
    const tip = document.body.querySelector('.cs-tip') as HTMLDivElement;
    expect(tip.hidden).toBe(false);
    expect(tip.getAttribute('data-theme')).toBe('dark');
    expect(tip.style.getPropertyValue('--cs-tooltip-bg').trim()).toBe('#122334');

    const swatch = tip.querySelector('span[style*="border-radius"]') as HTMLSpanElement | null;
    expect(swatch).not.toBeNull();
    expect(swatch?.getAttribute('style')).toMatch(/background-color:\s*var\(--cs-series-1,\s*#[0-9a-f]{6}\)/i);
    handle.destroy();
  });

  // Failure mode (BLOCKER #6): nested band-scale drag-zoom resets indices to [0..zoomedLen] instead of mapping via xIndices.
  it('maps nested band-scale drag-zoom indices through m.xIndices', () => {
    const onZoom = vi.fn<(r: ZoomRange | null) => void>();
    const handle = mountChart(host, {
      kind: 'bar',
      data: {
        x: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug'],
        series: [{ id: 's', y: [1, 2, 3, 4, 5, 6, 7, 8] }]
      },
      onZoomChange: onZoom
    });
    stubPlotRect(host, 400, 200);

    // First zoom: 25%..75% of 8 bands (indices 0..7) -> [floor(0.25*7)=1, ceil(0.75*7)=6] -> Feb..Jul.
    host.dispatchEvent(makePointer('pointerdown', 120));
    host.dispatchEvent(makePointer('pointerup', 320));
    expect(onZoom).toHaveBeenLastCalledWith([1, 6]);
    stubPlotRect(host, 400, 200);

    // Nested zoom: 20%..80% of visible [1..6] (5 intervals) -> local [1, 4] -> original [2, 5] (Mar..Jun).
    host.dispatchEvent(makePointer('pointerdown', 100));
    host.dispatchEvent(makePointer('pointerup', 340));
    expect(onZoom).toHaveBeenLastCalledWith([2, 5]);
    handle.destroy();
  });

  // Failure mode (MAJOR #12): peer sync.setZoom() spuriously triggers onHover right before applyZoom clears it.
  it('does not fire spurious onHover when peer calls sync.setZoom()', () => {
    const sync = createSyncGroup({ syncZoom: true, syncTooltips: true });
    const hostB = document.createElement('div');
    document.body.appendChild(hostB);
    const onHoverB = vi.fn<(ctx: TooltipContext | null) => void>();
    const onZoomB = vi.fn<(r: ZoomRange | null) => void>();

    const data = { x: [0, 10, 20, 30], series: [{ id: 's', y: [1, 2, 3, 4] }] };
    const a = mountChart(host, { id: 'a', data, sync });
    const b = mountChart(hostB, { id: 'b', data, sync, onHover: onHoverB, onZoomChange: onZoomB });
    stubPlotRect(host);
    stubPlotRect(hostB);

    sync.setCursor(20, 'a');
    expect(onHoverB).toHaveBeenCalledTimes(1);
    onHoverB.mockClear();

    // Zoom from peer should NOT fire onHover on chart B again.
    sync.setZoom([10, 30], 'a');
    expect(onZoomB).toHaveBeenCalledWith([10, 30]);
    expect(onHoverB).not.toHaveBeenCalled();

    a.destroy();
    b.destroy();
  });

  // Failure mode (MAJOR #12): keyboard navigation (ArrowRight/ArrowLeft/Home/End) does not move hover index.
  it('navigates hover indices via ArrowRight, ArrowLeft, Home, and End keys', () => {
    const onHover = vi.fn<(ctx: TooltipContext | null) => void>();
    const handle = mountChart(host, {
      data: {
        x: [10, 20, 30, 40],
        series: [{ id: 's', label: 'Series', y: [1, 2, 3, 4] }]
      },
      onHover
    });
    stubPlotRect(host);

    const key = (k: string): void => {
      host.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
    };

    key('ArrowRight');
    expect(onHover).toHaveBeenLastCalledWith(expect.objectContaining({ x: 10, pointIndex: 0 }));

    key('ArrowRight');
    expect(onHover).toHaveBeenLastCalledWith(expect.objectContaining({ x: 20, pointIndex: 1 }));

    key('End');
    expect(onHover).toHaveBeenLastCalledWith(expect.objectContaining({ x: 40, pointIndex: 3 }));

    key('ArrowLeft');
    expect(onHover).toHaveBeenLastCalledWith(expect.objectContaining({ x: 30, pointIndex: 2 }));

    key('Home');
    expect(onHover).toHaveBeenLastCalledWith(expect.objectContaining({ x: 10, pointIndex: 0 }));

    handle.destroy();
  });
});
