// @vitest-environment happy-dom
import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';

import type { NormalizedSegment, StatusBlock } from '../../src/lib/core/presets/distribution.js';
import DistributionBar from '../../src/lib/svelte/charts/DistributionBar.svelte';
import Gauge from '../../src/lib/svelte/charts/Gauge.svelte';
import LineChart from '../../src/lib/svelte/charts/LineChart.svelte';
import StatusStrip from '../../src/lib/svelte/charts/StatusStrip.svelte';

describe('Widget tooltip snippets & comparison hover rings', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  // Failure mode: custom tooltip snippets on DistributionBar, Gauge, or StatusStrip are ignored in favor of default markup.
  it('renders custom tooltip snippets on DistributionBar, Gauge, and StatusStrip', () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const segTip = createRawSnippet<[NormalizedSegment]>((getSeg) => ({
      render: () => `<span data-custom-seg="1">Custom ${getSeg().label} ${Math.round(getSeg().pct)}%</span>`
    }));
    const blockTip = createRawSnippet<[StatusBlock]>((getBlk) => ({
      render: () => `<span data-custom-blk="1">Block ${getBlk().status}</span>`
    }));

    const segs = [
      { id: 'good', label: 'Good', value: 75, color: '#078d4e' },
      { id: 'poor', label: 'Slow', value: 25, color: '#c93b3b' }
    ];

    const dHandle = mount(DistributionBar, { target: host, props: { segments: segs, tooltip: segTip } });
    flushSync();
    host
      .querySelector('.cs-dist-seg[data-segment="good"]')!
      .dispatchEvent(new PointerEvent('pointerenter', { clientX: 24, clientY: 12, bubbles: false }));
    flushSync();
    expect(document.body.querySelector('[data-custom-seg="1"]')?.textContent).toBe('Custom Good 75%');
    unmount(dHandle);

    const gHandle = mount(Gauge, {
      target: host,
      props: { value: 2.1, min: 0, max: 5, segments: segs, markerPct: 75, tooltip: segTip }
    });
    flushSync();
    host
      .querySelector('.cs-dist-seg[data-segment="poor"]')!
      .dispatchEvent(new PointerEvent('pointerenter', { clientX: 48, clientY: 12, bubbles: false }));
    flushSync();
    expect(document.body.querySelector('[data-custom-seg="1"]')?.textContent).toBe('Custom Slow 25%');
    unmount(gHandle);

    const sHandle = mount(StatusStrip, {
      target: host,
      props: { blocks: [{ id: 'd1', status: 'poor', label: 'Outage' }], tooltip: blockTip }
    });
    flushSync();
    host
      .querySelector('.cs-status-block[data-status="poor"]')!
      .dispatchEvent(new PointerEvent('pointerenter', { clientX: 30, clientY: 12, bubbles: false }));
    flushSync();
    expect(document.body.querySelector('[data-custom-blk="1"]')?.textContent).toBe('Block poor');
    unmount(sHandle);
  });

  // Failure mode: LineChart comparison hover drops the secondary comparison ring dot when hovering a slice.
  it('renders both primary and comparison hover ring dots on LineChart slice hover', () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const handle = mount(LineChart, {
      target: host,
      props: {
        width: 400,
        height: 200,
        showPoints: 'never',
        data: {
          x: [1, 2, 3, 4],
          series: [
            {
              id: 'sales',
              label: 'Sales',
              color: '#13acf0',
              y: [100, 140, 130, 180],
              comparison: [80, 110, 120, 150],
              comparisonLabel: 'Prior'
            }
          ]
        }
      }
    });
    flushSync();
    const plot = host.querySelector('.cs-plot') as HTMLElement;
    plot.getBoundingClientRect = () =>
      ({
        left: 0,
        top: 0,
        width: 320,
        height: 160,
        right: 320,
        bottom: 160,
        x: 0,
        y: 0,
        toJSON: () => ({})
      }) as DOMRect;
    plot.dispatchEvent(new PointerEvent('pointermove', { clientX: 160, clientY: 80, bubbles: true }));
    flushSync();
    const dots = host.querySelectorAll('.cs-highlight circle');
    expect(dots.length).toBe(2);
    expect(dots[0].getAttribute('fill')).toBe('#13acf0');
    expect(dots[1].getAttribute('fill')).toBe('#84cbea');
    unmount(handle);
  });

  // Failure mode: Cartesian tooltip freezes vertically at plot midpoint or overflows right chart edge instead of following pointer.
  it('moves LineChart tooltip to follow pointer X/Y and flips inside right chart edge', () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const handle = mount(LineChart, {
      target: host,
      props: {
        width: 500,
        height: 240,
        data: { x: [1, 2, 3, 4], series: [{ id: 's', label: 'Metric', y: [10, 20, 30, 40] }] }
      }
    });
    flushSync();
    const chart = host.querySelector('.cs-chart') as HTMLElement;
    const plot = host.querySelector('.cs-plot') as HTMLElement;
    const rect = {
      left: 100,
      top: 50,
      width: 420,
      height: 180,
      right: 520,
      bottom: 230,
      x: 100,
      y: 50,
      toJSON: () => ({})
    } as DOMRect;
    chart.getBoundingClientRect = () => rect;
    plot.getBoundingClientRect = () => rect;

    plot.dispatchEvent(new PointerEvent('pointermove', { clientX: 200, clientY: 75, bubbles: true }));
    flushSync();
    const tip = document.body.querySelector('[role="tooltip"]') as HTMLElement;
    expect(tip).not.toBeNull();
    const top1 = Number.parseFloat(tip.style.top);
    const left1 = Number.parseFloat(tip.style.left);

    plot.dispatchEvent(new PointerEvent('pointermove', { clientX: 200, clientY: 195, bubbles: true }));
    flushSync();
    const top2 = Number.parseFloat(tip.style.top);
    expect(top2).toBeGreaterThan(top1 + 60);

    tip.getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 160, height: 48, right: 160, bottom: 48, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;
    plot.dispatchEvent(new PointerEvent('pointermove', { clientX: 505, clientY: 110, bubbles: true }));
    flushSync();
    const leftEdge = Number.parseFloat(tip.style.left);
    expect(tip.dataset.flippedX).toBe('true');
    expect(leftEdge).toBeLessThan(505);
    expect(left1).toBeGreaterThan(200);
    unmount(handle);
  });

  // Failure mode: safeColor rejects var(--token, #hex), turning spaghetti lines invisible (stroke="none").
  it('preserves var(--token, #hex) strokes on spaghetti LineChart paths', () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const handle = mount(LineChart, {
      target: host,
      props: {
        width: 400,
        height: 200,
        spaghetti: true,
        data: { x: [1960, 1980, 2000], series: [{ id: 'ch', label: 'Switzerland', y: [71, 76, 80] }] }
      }
    });
    flushSync();
    const line = host.querySelector('path.cs-spaghetti-line');
    expect(line).not.toBeNull();
    expect(line?.getAttribute('stroke')).toBe('var(--cs-text, #0f172a)');
    expect(line?.getAttribute('stroke')).not.toBe('none');
    unmount(handle);
  });
});
