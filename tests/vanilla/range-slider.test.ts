// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { ColumnarData, ZoomRange } from '../../src/lib/core/types.js';
import { createSyncGroup, mountChart, mountRangeSlider } from '../../src/lib/vanilla/index.js';

const DATA: ColumnarData = {
  x: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  series: [
    { id: 'hidden', y: [100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100], visible: false },
    { id: 'cpu', label: 'CPU', y: [10, 22, 18, 35, 29, 44, 38, 50, 42, 31, 25], color: '#13acf0' }
  ]
};

function mockRect(el: Element, width = 200, left = 100): void {
  vi.spyOn(el, 'getBoundingClientRect').mockReturnValue({
    x: left,
    y: 0,
    left,
    top: 0,
    right: left + width,
    bottom: 44,
    width,
    height: 44,
    toJSON: () => ({})
  });
}

function firePointer(target: EventTarget, type: string, clientX: number): void {
  target.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, button: 0, clientX, pointerId: 1 }));
}

afterEach(() => {
  document.body.innerHTML = '';
  document.head.querySelector('#cs-rs-css')?.remove();
  vi.restoreAllMocks();
});

describe('vanilla mountRangeSlider and createSyncGroup', () => {
  // Failure mode: missing self-injected styles, hidden series selected for overview, or XSS in hint/ariaLabel/color.
  it('renders mini overview from first visible series, injects CSS once, and escapes untrusted inputs', () => {
    const host = document.body.appendChild(document.createElement('div'));
    const h = mountRangeSlider(host, {
      data: DATA,
      theme: 'dark',
      height: 52,
      color: 'javascript:alert(1)',
      hint: '<img src=x onerror=alert(1)>',
      ariaLabel: '"><script>alert(1)</script>'
    });
    try {
      expect(document.head.querySelectorAll('#cs-rs-css')).toHaveLength(1);
      const root = host.querySelector<HTMLElement>('.cs-rs')!;
      expect(root.getAttribute('data-theme')).toBe('dark');
      expect(root.getAttribute('aria-label')).toBe('"><script>alert(1)</script>');
      expect(host.querySelector('img,script')).toBeNull();
      expect(host.querySelector('.cs-rs-meta')?.textContent).toBe('<img src=x onerror=alert(1)>');
      expect(host.querySelector('.cs-rs-bounds')?.textContent).toBe('0 to 10');

      const paths = host.querySelectorAll<SVGPathElement>('.cs-rs-svg path');
      expect(paths).toHaveLength(2);
      expect(paths[0].getAttribute('d')).toContain('Z');
      expect(paths[1].getAttribute('d')).toContain('C ');
      expect(paths[1].getAttribute('stroke')).toContain('var(--cs-series-1');
    } finally {
      h.destroy();
    }
  });

  // Failure mode: dragging start/end/pan/brush handles miscalculates domain bounds or leaks window listeners on destroy.
  it('handles start, end, pan, and brush pointer drags and removes window listeners on destroy', () => {
    const host = document.body.appendChild(document.createElement('div'));
    const calls: Array<ZoomRange | null> = [];
    const h = mountRangeSlider(host, {
      data: DATA,
      onZoomChange: (r) => calls.push(r)
    });
    const track = host.querySelector<HTMLElement>('.cs-rs-track')!;
    const hStart = host.querySelector<HTMLButtonElement>('.cs-rs-h-start')!;
    const hEnd = host.querySelector<HTMLButtonElement>('.cs-rs-h-end')!;
    const win = host.querySelector<HTMLElement>('.cs-rs-win')!;
    mockRect(track, 200, 100);

    // Drag start handle right by 40px (20% of 200px = +2 domain units)
    firePointer(hStart, 'pointerdown', 100);
    firePointer(window, 'pointermove', 140);
    firePointer(window, 'pointerup', 140);
    expect(calls[calls.length - 1]).toEqual([2, 10]);
    expect(host.querySelector('.cs-rs-reset')).not.toBeNull();

    // Drag end handle left by 60px (-3 domain units -> [2, 7])
    firePointer(hEnd, 'pointerdown', 300);
    firePointer(window, 'pointermove', 240);
    firePointer(window, 'pointerup', 240);
    expect(calls[calls.length - 1]).toEqual([2, 7]);

    // Pan window right by 20px (+1 domain unit -> [3, 8])
    firePointer(win, 'pointerdown', 180);
    firePointer(window, 'pointermove', 200);
    firePointer(window, 'pointerup', 200);
    expect(calls[calls.length - 1]).toEqual([3, 8]);

    // Reset via button
    host.querySelector<HTMLButtonElement>('.cs-rs-reset')!.click();
    expect(calls[calls.length - 1]).toBeNull();

    // Brush drag on unzoomed track from x=120 (1) to x=220 (6)
    firePointer(track, 'pointerdown', 120);
    firePointer(window, 'pointermove', 220);
    firePointer(window, 'pointerup', 220);
    expect(calls[calls.length - 1]).toEqual([1, 6]);

    // Destroy mid-drag must detach window pointermove so no stale callback fires
    const beforeDestroy = calls.length;
    firePointer(hStart, 'pointerdown', 120);
    h.destroy();
    firePointer(window, 'pointermove', 180);
    firePointer(window, 'pointerup', 180);
    expect(calls.length).toBe(beforeDestroy);
    expect(host.innerHTML).toBe('');
  });

  // Failure mode: keyboard navigation ignores step snapping, shift multiplier, Home/End, or Escape reset.
  it('supports keyboard navigation with step snapping and showReset=false', () => {
    const host = document.body.appendChild(document.createElement('div'));
    const calls: Array<ZoomRange | null> = [];
    const h = mountRangeSlider(host, {
      data: DATA,
      step: 1,
      showReset: false,
      hint: 'Use arrows',
      onZoomChange: (r) => calls.push(r)
    });
    try {
      const hStart = host.querySelector<HTMLButtonElement>('.cs-rs-h-start')!;
      const hEnd = host.querySelector<HTMLButtonElement>('.cs-rs-h-end')!;

      hStart.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
      expect(calls[calls.length - 1]).toEqual([1, 10]);
      expect(host.querySelector('.cs-rs-reset')).toBeNull();
      expect(host.querySelector('.cs-rs-meta')?.textContent).toBe('Use arrows');

      hEnd.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', shiftKey: true, bubbles: true }));
      expect(calls[calls.length - 1]).toEqual([1, 8]);

      hStart.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
      expect(calls[calls.length - 1]).toEqual([7, 8]);

      hStart.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
      expect(calls[calls.length - 1]).toEqual([0, 8]);

      hEnd.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      expect(calls[calls.length - 1]).toBeNull();
    } finally {
      h.destroy();
    }
  });

  // Failure mode: 2-way SyncGroup fails to propagate zoom between mountRangeSlider and mountChart,
  // causes infinite echo loops, or ignores syncZoom=false.
  it('synchronizes zoom two-way with mountChart via createSyncGroup and respects syncZoom=false', () => {
    const chartHost = document.body.appendChild(document.createElement('div'));
    const sliderHost = document.body.appendChild(document.createElement('div'));
    const sync = createSyncGroup({ syncZoom: true, syncTooltips: true });
    const chartZooms: Array<ZoomRange | null> = [];
    const sliderZooms: Array<ZoomRange | null> = [];

    const chart = mountChart(chartHost, {
      kind: 'line',
      data: DATA,
      sync,
      onZoomChange: (r) => chartZooms.push(r)
    });
    const slider = mountRangeSlider(sliderHost, {
      data: DATA,
      sync,
      onZoomChange: (r) => sliderZooms.push(r)
    });

    try {
      // Slider -> Chart
      slider.setZoom([2, 6]);
      expect(chartZooms).toEqual([[2, 6]]);
      expect(sliderZooms).toEqual([[2, 6]]);
      expect(sliderHost.querySelector('.cs-rs-bounds')?.textContent).toBe('2 to 6');

      // Chart -> Slider (resetZoom on chart resets slider without firing slider onZoomChange loop)
      chart.resetZoom();
      expect(chartZooms).toEqual([[2, 6], null]);
      expect(sliderZooms).toEqual([[2, 6]]);
      expect(sliderHost.querySelector('.cs-rs-bounds')?.textContent).toBe('0 to 10');

      // External sync.setZoom -> updates both
      sync.setZoom([4, 9], 'external');
      expect(chartZooms).toEqual([[2, 6], null, [4, 9]]);
      expect(sliderHost.querySelector('.cs-rs-bounds')?.textContent).toBe('4 to 9');

      // update() switches to a sync group with syncZoom: false -> must not emit zoom
      const noZoomSync = createSyncGroup({ syncZoom: false, syncTooltips: true });
      const spy = vi.spyOn(noZoomSync, 'setZoom');
      slider.update({ data: DATA, sync: noZoomSync, zoomRange: [1, 5] });
      expect(sliderHost.querySelector('.cs-rs-bounds')?.textContent).toBe('1 to 5');
      slider.reset();
      expect(spy).not.toHaveBeenCalled();
    } finally {
      chart.destroy();
      slider.destroy();
    }
  });
});
