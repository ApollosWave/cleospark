// @vitest-environment happy-dom
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';

import { waterfallBarColor } from '../../src/lib/core/presets/bar.js';
import { waterfallLayout } from '../../src/lib/core/stack.js';
import type { ColumnarData, ZoomRange } from '../../src/lib/core/types.js';
import RangeSlider from '../../src/lib/svelte/RangeSlider.svelte';
import BarChart from '../../src/lib/svelte/charts/BarChart.svelte';
import ComboChart from '../../src/lib/svelte/charts/ComboChart.svelte';
import LineChart from '../../src/lib/svelte/charts/LineChart.svelte';
import MetricCardsSection from '../../src/routes/examples/sections/MetricCardsSection.svelte';

const cleanups: Array<() => void> = [];

afterEach(() => {
  while (cleanups.length) cleanups.pop()?.();
  document.body.innerHTML = '';
});

function mountComp(comp: unknown, props: Record<string, unknown> = {}): HTMLDivElement {
  const host = document.body.appendChild(document.createElement('div'));
  const handle = mount(comp as Parameters<typeof mount>[0], { target: host, props });
  flushSync();
  cleanups.push(() => unmount(handle));
  return host;
}

describe('Customizable cartesian APIs, barRadius, waterfall fix, and RangeSlider', () => {
  // Failure mode: right Y-axis fails to move ticks right, drops colored tick marks, or breaks X tick marks.
  it('renders right colored Y ticks, front knockout grid, tracks, silent thresholds, and cat annotations', () => {
    const data: ColumnarData = {
      x: ['Mar', 'Apr', 'May', 'Jun'],
      series: [{ id: 'rtt', label: 'RTT', color: '#10b981', y: [50, 120, 290, 60] }]
    };
    const host = mountComp(BarChart, {
      data,
      mode: 'column',
      width: 400,
      height: 200,
      colorMode: 'threshold',
      showTracks: true,
      grid: { horizontal: true, layer: 'front', color: 'var(--cs-bg)' },
      thresholds: [
        { value: 75, color: '#f59e0b', style: 'none' },
        { value: 275, color: '#c93b3b', style: 'none' }
      ],
      annotations: [{ kind: 'vertical', x: 'May', label: 'Deploy 1' }],
      xAxis: {
        ticks: [
          { value: 0, label: 'Mar' },
          { value: 2, label: 'May' }
        ],
        tickMarks: true
      },
      yAxis: {
        position: 'right',
        min: 0,
        max: 275,
        tickMarks: true,
        ticks: [
          { value: 0, label: '0ms' },
          { value: 75, label: '75ms', color: '#f59e0b' },
          { value: 275, label: '275ms', color: '#c93b3b' }
        ]
      }
    });

    expect(host.querySelector('.cs-axis-y-left')).toBeNull();
    const rTicks = [...host.querySelectorAll<HTMLElement>('.cs-axis-y-right .cs-tick-y.cs-tm')];
    expect(rTicks.map((e) => e.textContent)).toEqual(['0ms', '75ms', '275ms']);
    expect(rTicks[1].style.getPropertyValue('--m').trim()).toBe('#f59e0b');
    expect(rTicks[2].style.getPropertyValue('--m').trim()).toBe('#c93b3b');

    const xTicks = [...host.querySelectorAll('.cs-axis-x .cs-tick-x.cs-xm')];
    expect(xTicks.map((e) => e.textContent)).toEqual(['Mar', 'May']);

    // Knockout front grid sits after SVG and skips 0%/100% outer bounds (only 75ms interior line).
    const svg = host.querySelector('svg.cs-bar-svg-el')!;
    const hGrids = [...host.querySelectorAll<HTMLElement>('.cs-grid-h')];
    expect(hGrids.length).toBe(1);
    expect(Boolean(svg.compareDocumentPosition(hGrids[0]) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true);
    expect(hGrids[0].style.borderColor).toBe('var(--cs-bg)');

    // Silent thresholds color bars without emitting dashed reference lines.
    expect(host.querySelectorAll('.cs-threshold').length).toBe(0);
    const barFills = [...host.querySelectorAll('rect.cs-bar')].map((r) => r.getAttribute('fill'));
    expect(barFills).toEqual(['#10b981', '#f59e0b', '#c93b3b', '#10b981']);
    expect(host.querySelectorAll('rect.cs-bar-track').length).toBe(4);
    expect(host.querySelectorAll('.cs-annotation-v').length).toBe(1);
  });

  // Failure mode: barRadius stretches corners in viewBox or ignores --cs-bar-radius; ComboChart drops edge default.
  it('applies unstretched barRadius via prop or CSS var and defaults ComboChart barAlignment to edge', () => {
    const data: ColumnarData = { x: ['A', 'B', 'C'], series: [{ id: 's', y: [10, 20, 15] }] };
    const svgHost = mountComp(BarChart, { data, mode: 'column', width: 400, height: 200, barRadius: 6 });
    const firstRect = svgHost.querySelector('rect.cs-bar')!;
    const rx = Number(firstRect.getAttribute('rx'));
    const ry = Number(firstRect.getAttribute('ry'));
    expect(rx).toBeGreaterThan(0);
    expect(ry).toBeGreaterThan(rx);

    const cssHost = mountComp(BarChart, {
      data,
      mode: 'column',
      width: 400,
      height: 200,
      style: '--cs-bar-radius: 5px'
    });
    expect(Number(cssHost.querySelector('rect.cs-bar')?.getAttribute('rx'))).toBeGreaterThan(0);

    const trackHost = mountComp(BarChart, { data, mode: 'track', barRadius: 5 });
    expect(trackHost.querySelector<HTMLElement>('.cs-bar-html')?.style.getPropertyValue('--cs-bar-radius').trim()).toBe(
      '5px'
    );

    const comboData: ColumnarData = {
      x: [1, 2, 3, 4],
      series: [
        { id: 'b', kind: 'bar', y: [10, 20, 15, 25] },
        { id: 'l', kind: 'line', y: [1, 2, 3, 4] }
      ]
    };
    const comboHost = mountComp(ComboChart, { data: comboData, width: 400, height: 200, barRadius: 4 });
    const bars = [...comboHost.querySelectorAll('rect.cs-bar')];
    const x0 = Number(bars[0].getAttribute('x'));
    const last = bars[bars.length - 1];
    const xEnd = Number(last.getAttribute('x')) + Number(last.getAttribute('width'));
    expect(x0).toBeCloseTo(0, 3);
    expect(xEnd).toBeCloseTo(100, 3);
    expect(Number(bars[0].getAttribute('rx'))).toBeGreaterThan(0);
  });

  // Failure mode: waterfallLayout drops opening total, stacked null emits 0-height rect, or hover skips is-active.
  it('preserves waterfall open total, uses sky blue positive, omits stacked nulls, and highlights hover', () => {
    const wf = waterfallLayout([12000, 4800, -950, -620, 0], [0, 4]);
    expect(wf.map((b) => [b.start, b.end, Boolean(b.isTotal)])).toEqual([
      [0, 12000, true],
      [12000, 16800, false],
      [16800, 15850, false],
      [15850, 15230, false],
      [0, 15230, true]
    ]);
    expect(waterfallBarColor(wf[1])).toBe('var(--cs-series-1, #13acf0)');

    const stackedHost = mountComp(BarChart, {
      data: {
        x: ['W1', 'W2', 'W3'],
        series: [
          { id: 'a', y: [80, null, 70] },
          { id: 'b', y: [20, null, 30] }
        ]
      },
      mode: 'stacked',
      stackMode: 'percent',
      width: 300,
      height: 160
    });
    expect(stackedHost.querySelectorAll('rect.cs-bar').length).toBe(4);

    const plot = stackedHost.querySelector<HTMLElement>('.cs-plot')!;
    plot.getBoundingClientRect = () => new DOMRect(0, 0, 240, 120);
    plot.dispatchEvent(new PointerEvent('pointermove', { clientX: 12, clientY: 60, bubbles: true }));
    flushSync();
    expect(stackedHost.querySelectorAll('rect.cs-bar.is-active').length).toBe(2);
  });

  // Failure mode: RangeSlider fails keyboard/pan zoom or fails to reset back to null.
  it('updates and resets zoomRange via RangeSlider keyboard controls, pan drag, and reset button', () => {
    const changes: Array<ZoomRange | null> = [];
    const data: ColumnarData = {
      x: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
      series: [{ id: 's', y: [10, 14, 12, 18, 22, 19, 25, 21, 28, 30] }]
    };
    const host = mountComp(RangeSlider, {
      data,
      onZoomChange: (r: ZoomRange | null) => changes.push(r)
    });
    const track = host.querySelector<HTMLElement>('.cs-rs-track')!;
    track.getBoundingClientRect = () => new DOMRect(0, 0, 200, 44);

    const startHandle = host.querySelector<HTMLButtonElement>('[data-handle="start"]')!;
    startHandle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', shiftKey: true, bubbles: true }));
    flushSync();
    const afterStart = changes[changes.length - 1];
    expect(afterStart).not.toBeNull();
    expect(afterStart![0]).toBeGreaterThan(1);
    expect(afterStart![1]).toBe(10);

    const endHandle = host.querySelector<HTMLButtonElement>('[data-handle="end"]')!;
    endHandle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', shiftKey: true, bubbles: true }));
    flushSync();
    const afterEnd = changes[changes.length - 1]!;
    expect(afterEnd[1]).toBeLessThan(10);

    const spanBeforePan = afterEnd[1] - afterEnd[0];
    const pan = host.querySelector<HTMLElement>('[data-handle="pan"]')!;
    pan.dispatchEvent(new PointerEvent('pointerdown', { button: 0, clientX: 80, bubbles: true }));
    window.dispatchEvent(new PointerEvent('pointermove', { clientX: 100, bubbles: true }));
    window.dispatchEvent(new PointerEvent('pointerup', { clientX: 100, bubbles: true }));
    flushSync();
    const afterPan = changes[changes.length - 1]!;
    expect(afterPan[0]).toBeGreaterThan(afterEnd[0]);
    expect(afterPan[1] - afterPan[0]).toBeCloseTo(spanBeforePan, 4);

    host.querySelector<HTMLButtonElement>('.cs-rs-reset')!.click();
    flushSync();
    expect(changes[changes.length - 1]).toBeNull();
  });

  // Failure mode: Weekly Metric Cards customization controls fail to switch Y-axis side, thresholds, or overlays.
  it('customizes Weekly Metric Cards live across Y-axis side, threshold lines, annotations, and subparts caps', () => {
    const host = mountComp(MetricCardsSection);
    expect(host.querySelectorAll('.mc-card').length).toBe(9);
    expect(host.querySelectorAll('.cs-axis-y-right').length).toBe(9);
    expect(host.querySelectorAll('.cs-threshold').length).toBe(0);
    const caps = [...host.querySelectorAll('svg.mc-caps line')];
    expect(caps.length).toBe(38);
    expect(caps.every((l) => Number(l.getAttribute('x1')) >= -5 && Number(l.getAttribute('x2')) <= 105)).toBe(true);
    const firstCardTicks = [...host.querySelectorAll<HTMLElement>('[data-metric="lcp"] .cs-tick-x.cs-xm')];
    expect(firstCardTicks.map((t) => t.textContent)).toEqual([
      'Mar',
      'Apr',
      'May',
      'Jun',
      'Jul',
      'Aug',
      'Sep',
      'Oct',
      'Nov'
    ]);
    expect(firstCardTicks.every((t) => parseFloat(t.style.left) >= 0 && parseFloat(t.style.left) <= 100)).toBe(true);
    const subPlot = host.querySelector('[data-metric="lcp-subparts"] .cs-plot')!;
    const subLegend = host.querySelector('[data-metric="lcp-subparts"] .cs-legend')!;
    expect(subPlot.contains(subLegend)).toBe(false);

    const zHost = mountComp(LineChart, {
      data: { x: [1, 2, 3, 4, 5, 6, 7, 8], series: [{ id: 's', y: [10, 20, 15, 25, 30, 28, 35, 40] }] },
      zoomRange: [4.3, 8],
      width: 400,
      height: 200
    });
    const dotXs = [...zHost.querySelectorAll('svg.cs-pts circle')].map((c) => Number(c.getAttribute('cx')));
    expect(dotXs.length).toBe(4);
    expect(dotXs.every((cx) => cx >= 0)).toBe(true);

    const clickBtn = (label: string) => {
      const btn = [...host.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.trim() === label);
      expect(btn).toBeDefined();
      btn!.click();
      flushSync();
    };
    clickBtn('Left');
    expect(host.querySelectorAll('.cs-axis-y-left').length).toBe(9);
    clickBtn('Dashed lines');
    expect(host.querySelectorAll('.cs-threshold').length).toBeGreaterThan(0);

    const cbs = [...host.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')];
    cbs[1].click();
    flushSync();
    expect(host.querySelectorAll('.cs-annotation-v').length).toBeGreaterThan(0);
  });

  // Failure mode: narrow integer zoom emits fractional 4.5 ticks, clips left-neighbor curve below Y min, or RangeSlider ignores step snap.
  it('keeps integer X ticks on narrow zoom, scales Y for visible edge neighbors, and snaps RangeSlider step', () => {
    const data: ColumnarData = {
      x: [1, 2, 3, 4, 5, 6],
      series: [{ id: 's', y: [20, 22, 10, 28, 32, 30] }]
    };
    const host = mountComp(LineChart, { data, zoomRange: [3.8, 5.4], width: 480, height: 210 });
    const xTicks = [...host.querySelectorAll('.cs-tick-x')].map((el) => el.textContent?.trim());
    expect(xTicks).toEqual(['4', '5']);
    const yTicks = [...host.querySelectorAll('.cs-tick-y')].map((el) => Number(el.textContent?.trim()));
    expect(Math.min(...yTicks)).toBeLessThanOrEqual(15);

    const changes: Array<ZoomRange | null> = [];
    const rsHost = mountComp(RangeSlider, {
      data,
      step: 1,
      showReset: false,
      onZoomChange: (r: ZoomRange | null) => changes.push(r)
    });
    const track = rsHost.querySelector<HTMLElement>('.cs-rs-track')!;
    track.getBoundingClientRect = () => new DOMRect(0, 0, 200, 44);
    const startHandle = rsHost.querySelector<HTMLButtonElement>('[data-handle="start"]')!;
    startHandle.dispatchEvent(new PointerEvent('pointerdown', { button: 0, clientX: 0, bubbles: true }));
    window.dispatchEvent(new PointerEvent('pointermove', { clientX: 74, bubbles: true }));
    window.dispatchEvent(new PointerEvent('pointerup', { clientX: 74, bubbles: true }));
    flushSync();
    const last = changes[changes.length - 1];
    expect(last).toEqual([3, 6]);
    expect(rsHost.querySelector('.cs-rs-reset')).toBeNull();
  });
});
