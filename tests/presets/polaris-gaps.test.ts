// @vitest-environment happy-dom
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { computeFunnelStages } from '../../src/lib/core/presets/funnel.js';
import { computeSparkBars } from '../../src/lib/core/presets/sparkline.js';
import { resolveYDomain } from '../../src/lib/core/scales.js';
import ChartSkeleton, { type SkeletonKind } from '../../src/lib/svelte/ChartSkeleton.svelte';
import MetricHeader from '../../src/lib/svelte/MetricHeader.svelte';
import RangeSlider from '../../src/lib/svelte/RangeSlider.svelte';
import TrendIndicator from '../../src/lib/svelte/TrendIndicator.svelte';
import FunnelChart from '../../src/lib/svelte/charts/FunnelChart.svelte';
import LineChart from '../../src/lib/svelte/charts/LineChart.svelte';
import ScatterChart from '../../src/lib/svelte/charts/ScatterChart.svelte';
import SparkBar from '../../src/lib/svelte/charts/SparkBar.svelte';
import SparkFunnel from '../../src/lib/svelte/charts/SparkFunnel.svelte';
import Sparkline from '../../src/lib/svelte/charts/Sparkline.svelte';
import { reactive } from '../helpers/reactive.svelte.js';

const cleanups: Array<() => void> = [];

afterEach(() => {
  while (cleanups.length) cleanups.pop()?.();
  document.body.innerHTML = '';
});

function mountComp<T extends Record<string, unknown>>(comp: unknown, props: T): HTMLElement {
  const host = document.body.appendChild(document.createElement('div'));
  const handle = mount(comp as Parameters<typeof mount>[0], { target: host, props });
  flushSync();
  cleanups.push(() => unmount(handle));
  return host;
}

describe('SparkBar, SparkFunnel, and FunnelChart adaptive log scale', () => {
  // Failure mode: SparkBar drops targetLine, emits NaN on null gaps, or ignores invertDelta styling.
  it('renders SparkBar columns + dashed targetLine without NaN and applies invertDelta', () => {
    const geo = computeSparkBars({ values: [10, null, 30, 20], width: 100, height: 30, targetLine: 25 });
    expect(geo.bars).toHaveLength(3);
    expect(geo.targetY).not.toBeNull();
    for (const b of geo.bars) expect(Number.isFinite(b.x + b.y + b.w + b.h)).toBe(true);

    const host = mountComp(SparkBar, {
      values: [240, 220, 198],
      targetLine: 210,
      compact: true,
      value: 198,
      previous: 240,
      showDelta: true,
      invertDelta: true
    });
    expect(host.querySelectorAll('rect.cs-spark-bar')).toHaveLength(3);
    expect(host.querySelector('line.cs-spark-target')).not.toBeNull();
    expect(host.querySelector('.cs-spark-delta')?.classList.contains('is-inverted')).toBe(true);
  });

  // Failure mode: steep drop-off funnels squash final stages to <1% slivers or omit Reached/Dropped counts.
  it('auto-switches steep funnels (>=20:1) to log scale and renders SparkFunnel + Reached/Dropped', () => {
    const steep = [
      { id: 'a', label: 'Impressions', value: 120000 },
      { id: 'b', label: 'Visits', value: 18000 },
      { id: 'c', label: 'Orders', value: 150 }
    ];
    const autoStages = computeFunnelStages(steep, undefined, 'auto');
    expect(autoStages[0].isLogScaled).toBe(true);
    expect(autoStages[2].ratio).toBeGreaterThan(0.4);
    expect(autoStages[1].droppedCount).toBe(102000);

    const linStages = computeFunnelStages(steep, undefined, 'linear');
    expect(linStages[0].isLogScaled).toBe(false);
    expect(linStages[2].ratio).toBeCloseTo(150 / 120000, 5);

    const host = mountComp(FunnelChart, { data: steep, scale: 'auto' });
    expect(host.querySelector('.cs-funnel')?.getAttribute('data-scaled')).toBe('log');
    expect(host.textContent).toContain('Log scale');

    host
      .querySelector('.cs-funnel-stage[data-index="1"]')!
      .dispatchEvent(new Event('pointerenter', { bubbles: false }));
    flushSync();
    const tip = document.body.querySelector('[role="tooltip"]')?.textContent ?? '';
    expect(tip).toContain('Reached 18,000');
    expect(tip).toContain('Dropped 102,000');
    expect(tip).toContain('Drop-off');

    const sfHost = mountComp(SparkFunnel, { data: steep, width: 100, height: 32 });
    expect(sfHost.querySelectorAll('.cs-sf-bar')).toHaveLength(3);
    expect(sfHost.querySelector('.cs-spark-funnel')?.getAttribute('data-scaled')).toBe('log');
  });
});

describe('LineChart forecast segments, paired range bands, and hatched missing gaps', () => {
  // Failure mode: bandUpper/bandLower clip outside Y domain, forecast fails to split, or missing runs fail to hatch.
  it('expands Y domain for bands, splits forecast stroke, hatches all-null runs, and marks isolated points', () => {
    const data = {
      x: [1, 2, 3, 4, 5, 6, 7, 8],
      series: [
        {
          id: 'rev',
          label: 'Revenue',
          forecastFrom: 5,
          bandLabel: '90% CI',
          y: [100, 110, null, 130, null, 140, 155, 170],
          bandLower: [90, 98, null, 115, null, 125, 132, 138],
          bandUpper: [110, 122, null, 145, null, 155, 185, 220]
        }
      ]
    };
    const domain = resolveYDomain(data.series, [0, 1, 2, 3, 4, 5, 6, 7]);
    expect(domain[0]).toBe(90);
    expect(domain[1]).toBe(220);

    const host = mountComp(LineChart, { data, hatchMissing: true, showPoints: 'auto', width: 500 });
    expect(host.querySelector('path.cs-band-fill')?.getAttribute('d')).toContain('Z');
    expect(host.querySelector('path.cs-line-forecast')?.getAttribute('stroke-dasharray')).toBe('4 4');
    expect(host.querySelectorAll('.cs-missing-gap').length).toBe(2);

    // Verify isolated point dot still renders even when length > 30 suppresses normal auto points
    const longData = {
      x: Array.from({ length: 35 }, (_, i) => i),
      series: [
        {
          id: 's',
          y: Array.from({ length: 35 }, (_, i) => (i === 10 || i === 12 ? null : i === 11 ? 50 : 20))
        }
      ]
    };
    const isoHost = mountComp(LineChart, { data: longData, showPoints: 'auto', width: 500 });
    expect(isoHost.querySelectorAll('svg.cs-pts circle')).toHaveLength(1);
  });
});

describe('TrendIndicator, MetricHeader invertDelta, and ChartSkeleton', () => {
  // Failure mode: inverted negative deltas render red instead of green, or ChartSkeleton leaks SVG nodes.
  it('inverts semantic trend tone on TrendIndicator and MetricHeader, and renders all 6 zero-SVG skeletons', () => {
    const tDownInv = mountComp(TrendIndicator, { value: -18.4, invert: true, label: 'Latency' });
    expect(tDownInv.querySelector('.cs-trend')?.getAttribute('data-trend')).toBe('good');

    const tUpInv = mountComp(TrendIndicator, { value: 12.1, invert: true });
    expect(tUpInv.querySelector('.cs-trend')?.getAttribute('data-trend')).toBe('poor');

    const mh = mountComp(MetricHeader, { title: 'Errors', value: '0.4%', delta: -15, invertDelta: true });
    expect(mh.querySelector('.cs-mh-delta')?.classList.contains('is-inverted')).toBe(true);

    const kinds: SkeletonKind[] = ['line', 'bar', 'donut', 'funnel', 'spark', 'normalized'];
    for (const kind of kinds) {
      const host = mountComp(ChartSkeleton, { kind });
      const el = host.querySelector(`[data-skeleton="${kind}"]`);
      expect(el?.getAttribute('aria-busy')).toBe('true');
      expect(host.querySelector('svg')).toBeNull();
    }
  });
});

describe('RangeSlider, ScatterChart, and Sparkline Batch 2 interaction regressions', () => {
  // Failure mode: RangeSlider displays raw epoch ms on time axes or leaks window drag listeners when unmounted mid-drag.
  it('formats time bounds with formatUtcTick and removes active window drag listeners on unmount', () => {
    const onZoomChange = vi.fn();
    const host = document.body.appendChild(document.createElement('div'));
    const handle = mount(RangeSlider, {
      target: host,
      props: {
        data: {
          x: ['2026-01-01T00:00:00Z', '2026-01-10T00:00:00Z'],
          series: [{ id: 's', y: [10, 20] }]
        },
        onZoomChange
      }
    });
    flushSync();

    const text = host.textContent ?? '';
    expect(text).toContain('Jan 1');
    expect(text).not.toMatch(/1767\d{9}/);

    const track = host.querySelector<HTMLElement>('.cs-rs-track')!;
    vi.spyOn(track, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 200,
      height: 44,
      right: 200,
      bottom: 44,
      x: 0,
      y: 0,
      toJSON: () => ({})
    } as DOMRect);
    track.dispatchEvent(new PointerEvent('pointerdown', { button: 0, clientX: 20, bubbles: true }));
    unmount(handle);

    window.dispatchEvent(new PointerEvent('pointermove', { clientX: 160 }));
    expect(onZoomChange).not.toHaveBeenCalled();
  });

  // Failure mode: ScatterChart Space scrolls page, keyboard focus shows no tooltip, or removed hovered point leaves stale tooltip.
  it('prevents Space scroll, opens tooltip on focus/closes on blur, and clears tooltip when point is removed', () => {
    const host = document.body.appendChild(document.createElement('div'));
    const pts = [
      { id: 'p1', label: 'Alpha', x: 10, y: 20, group: 'A' },
      { id: 'p2', label: 'Beta', x: 30, y: 40, group: 'B' }
    ];
    const props = reactive({ points: pts });
    const handle = mount(ScatterChart, { target: host, props });
    flushSync();
    cleanups.push(() => unmount(handle));

    const pt1 = host.querySelector<SVGCircleElement>('circle[data-id="p1"]')!;
    const spaceEv = new KeyboardEvent('keydown', { key: ' ', cancelable: true, bubbles: true });
    pt1.dispatchEvent(spaceEv);
    expect(spaceEv.defaultPrevented).toBe(true);

    pt1.dispatchEvent(new FocusEvent('focus'));
    flushSync();
    expect(document.body.querySelector('[role="tooltip"]')?.textContent).toContain('Alpha');

    pt1.dispatchEvent(new FocusEvent('blur'));
    flushSync();
    expect(document.body.querySelector('[role="tooltip"]')).toBeNull();

    pt1.dispatchEvent(new PointerEvent('pointerenter', { clientX: 50, clientY: 50 }));
    flushSync();
    expect(document.body.querySelector('[role="tooltip"]')?.textContent).toContain('Alpha');

    props.points = [pts[1]];
    flushSync();
    expect(document.body.querySelector('[role="tooltip"]')).toBeNull();
  });

  // Failure mode: shrinking Sparkline values while hovered leaves hoverIdx out of bounds, emitting NaN% styles.
  it('emits zero NaN% hover styles when Sparkline values shrink during hover', () => {
    const host = document.body.appendChild(document.createElement('div'));
    const props = reactive({ values: [10, 20, 30, 40, 50], width: 100, height: 24 });
    const handle = mount(Sparkline, { target: host, props });
    flushSync();
    cleanups.push(() => unmount(handle));

    const stage = host.querySelector<HTMLElement>('.cs-spark-stage')!;
    vi.spyOn(stage, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 100,
      height: 24,
      right: 100,
      bottom: 24,
      x: 0,
      y: 0,
      toJSON: () => ({})
    } as DOMRect);
    stage.dispatchEvent(new PointerEvent('pointermove', { clientX: 98, bubbles: true }));
    flushSync();
    expect(host.querySelector('.cs-spark-hover-dot')).not.toBeNull();

    props.values = [10, 20];
    flushSync();
    expect(host.innerHTML).not.toContain('NaN');
  });
});
