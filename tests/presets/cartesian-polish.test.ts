// @vitest-environment happy-dom
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';

import type { ColumnarData } from '../../src/lib/core/types.js';
import ComboChart from '../../src/lib/svelte/charts/ComboChart.svelte';
import LineChart from '../../src/lib/svelte/charts/LineChart.svelte';

const cleanups: Array<() => void> = [];

afterEach(() => {
  while (cleanups.length) cleanups.pop()?.();
  document.body.innerHTML = '';
});

function mountChart(Comp: typeof LineChart | typeof ComboChart, props: Record<string, unknown>): HTMLDivElement {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const handle = mount(Comp, { target: host, props: props as never });
  flushSync();
  cleanups.push(() => unmount(handle));
  return host;
}

describe('Cartesian tickCount, dashed gridlines, and hover polish', () => {
  // Failure mode: cartesian-render ignores yAxis/yAxes tickCount and xAxis/yAxis grid flags.
  it('honors yAxis.tickCount and emits vertical/dashed gridlines when grid flags are enabled', () => {
    const data: ColumnarData = {
      x: [1960, 1980, 2000, 2020],
      series: [{ id: 'solar', label: 'Solar', y: [317, 338, 370, 415] }]
    };
    const host = mountChart(LineChart, {
      data,
      width: 720,
      height: 360,
      xAxis: { tickCount: 7, grid: true },
      yAxis: { min: 310, max: 432, tickCount: 8, grid: true }
    });
    const yTicks = [...host.querySelectorAll('.cs-axis-y-left .cs-tick-y')].map((el) => el.textContent);
    expect(yTicks).toEqual(['320', '340', '360', '380', '400', '420']);
    expect(host.querySelectorAll('.cs-grid-v').length).toBeGreaterThanOrEqual(4);
    expect(host.querySelectorAll('.cs-grid-h.cs-grid-d').length).toBe(6);
  });

  // Failure mode: ComboChart omits line highlight ring on hover or highlights bar series as dots.
  it('renders ComboChart hover highlight dots strictly for line series and honors right-axis tickCount', () => {
    const data: ColumnarData = {
      x: [1, 2, 3, 4],
      series: [
        { id: 'bars', label: 'Sessions', kind: 'bar', yAxisId: 'left', y: [400, 1200, 2100, 900] },
        { id: 'line', label: 'Conv', kind: 'line', yAxisId: 'right', y: [4.2, 3.5, 2.2, 1.4] }
      ]
    };
    const host = mountChart(ComboChart, {
      data,
      width: 640,
      height: 320,
      yAxes: {
        left: { label: 'Sessions', tickCount: 5 },
        right: { label: 'Conv %', position: 'right', min: 0, max: 5, tickCount: 6 }
      }
    });
    const rTicks = [...host.querySelectorAll('.cs-axis-y-right .cs-tick-y')].map((el) => el.textContent);
    expect(rTicks).toEqual(['0', '1', '2', '3', '4', '5']);

    const plot = host.querySelector('.cs-plot') as HTMLElement;
    plot.getBoundingClientRect = () =>
      ({
        left: 0,
        top: 0,
        width: 520,
        height: 240,
        right: 520,
        bottom: 240,
        x: 0,
        y: 0,
        toJSON: () => ({})
      }) as DOMRect;
    plot.dispatchEvent(new PointerEvent('pointermove', { clientX: 200, clientY: 100, bubbles: true }));
    flushSync();

    const hoverDots = host.querySelectorAll('.cs-highlight circle');
    expect(hoverDots.length).toBe(1);
  });

  // Failure mode: showStats reads ctx.active in buildLayers, rebuilding .cs-base SVG on every hover frame.
  it('keeps .cs-base SVG identity intact across hover moves when showStats is enabled', () => {
    const data: ColumnarData = {
      x: [1, 2, 3, 4],
      series: [{ id: 'loss', label: 'Loss', y: [2.4, 1.8, 1.2, 0.9] }]
    };
    const host = mountChart(LineChart, { data, width: 560, height: 260, showStats: true });
    expect(host.querySelector('.cs-stats')?.textContent).toContain('latest');

    const baseSvgBefore = host.querySelector('.cs-base svg.cs-svg');
    const plot = host.querySelector('.cs-plot') as HTMLElement;
    plot.getBoundingClientRect = () =>
      ({
        left: 0,
        top: 0,
        width: 480,
        height: 200,
        right: 480,
        bottom: 200,
        x: 0,
        y: 0,
        toJSON: () => ({})
      }) as DOMRect;
    plot.dispatchEvent(new PointerEvent('pointermove', { clientX: 240, clientY: 90, bubbles: true }));
    flushSync();

    expect(host.querySelector('.cs-base svg.cs-svg')).toBe(baseSvgBefore);
  });

  // Failure mode: hiding the bar series on Dual-Y Combo snaps X-axis sideways and collapses left Y-axis to [0..1].
  it('preserves X-axis padding and left Y-axis domain (dimmed) when toggling ComboChart bars off', () => {
    const data: ColumnarData = {
      x: [0.5, 1, 1.5, 2, 2.5, 3],
      series: [
        { id: 'sessions', label: 'Sessions', kind: 'bar', yAxisId: 'left', y: [420, 1250, 2180, 2640, 2120, 1650] },
        { id: 'conv', label: 'Conversion (%)', kind: 'line', yAxisId: 'right', y: [4.2, 4.0, 3.8, 3.5, 3.1, 2.6] }
      ]
    };
    const host = mountChart(ComboChart, {
      data,
      width: 640,
      height: 320,
      yAxes: {
        left: { label: 'Sessions', tickCount: 5 },
        right: { label: 'Conv %', position: 'right', min: 0, max: 5, tickCount: 6 }
      }
    });
    const leftTicksBefore = [...host.querySelectorAll('.cs-axis-y-left .cs-tick-y')].map((e) => e.textContent);
    const lineBefore = host.querySelector('path.cs-line')?.getAttribute('d');

    const sessionsBtn = [...host.querySelectorAll<HTMLButtonElement>('.cs-legend-item')].find((b) =>
      b.textContent?.includes('Sessions')
    )!;
    sessionsBtn.click();
    flushSync();

    const leftTicksAfter = [...host.querySelectorAll('.cs-axis-y-left .cs-tick-y')].map((e) => e.textContent);
    expect(host.querySelectorAll('rect.cs-bar')).toHaveLength(0);
    expect(leftTicksAfter).toEqual(leftTicksBefore);
    expect(host.querySelector('.cs-axis-y-left')?.classList.contains('cs-axis-dim')).toBe(true);
    expect(host.querySelector('path.cs-line')?.getAttribute('d')).toBe(lineBefore);
  });
});
