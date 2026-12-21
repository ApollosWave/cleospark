// @vitest-environment happy-dom
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';

import { computeSparkBars } from '../../src/lib/core/presets/sparkline.js';
import BulletNeedle from '../../src/lib/svelte/charts/BulletNeedle.svelte';
import DistributionBar from '../../src/lib/svelte/charts/DistributionBar.svelte';
import DistributionStrip from '../../src/lib/svelte/charts/DistributionStrip.svelte';
import PhaseBreakdown from '../../src/lib/svelte/charts/PhaseBreakdown.svelte';
import SparkBar from '../../src/lib/svelte/charts/SparkBar.svelte';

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

describe('DistributionBar polish and DistributionStrip optional readout', () => {
  // Failure mode: hovering a distribution segment fails to dim siblings or loses the p75 pin badge.
  it('dims sibling segments on hover and renders optional value readout on DistributionStrip', () => {
    const segs = [
      { id: 'good', label: 'Good', value: 68, color: '#078d4e' },
      { id: 'warn', label: 'Needs work', value: 21, color: '#f59e0b' },
      { id: 'poor', label: 'Slow', value: 11, color: '#c93b3b' }
    ];
    const host = mountComp(DistributionBar, { segments: segs, marker: 75, markerLabel: 'p75 2.1s', showCounts: true });
    const fill = host.querySelector('.cs-dist-fill')!;
    const first = host.querySelector('.cs-dist-seg[data-segment="good"]')!;
    expect(host.querySelector('.cs-dist-pin-label')?.textContent).toBe('p75 2.1s');
    expect(fill.classList.contains('has-hover')).toBe(false);

    first.dispatchEvent(new Event('pointerenter', { bubbles: false }));
    flushSync();
    expect(fill.classList.contains('has-hover')).toBe(true);
    expect(first.classList.contains('is-hovered')).toBe(true);

    first.dispatchEvent(new Event('pointerleave', { bubbles: false }));
    flushSync();
    expect(fill.classList.contains('has-hover')).toBe(false);

    const withVal = mountComp(DistributionStrip, { segments: segs, value: '2.1s' });
    expect(withVal.querySelector('.cs-dist-strip-val')?.textContent).toBe('2.1s');
    expect(withVal.querySelectorAll('.cs-dist-strip-seg')).toHaveLength(3);

    const bare = mountComp(DistributionStrip, { segments: segs });
    expect(bare.querySelector('.cs-dist-strip-val')).toBeNull();
  });
});

describe('SparkBar tracks and per-bar threshold coloring', () => {
  // Failure mode: null values drop background tracks or threshold bands fall back to one uniform color.
  it('renders tracks for all slots including nulls and assigns per-bar band colors', () => {
    const thresholds = [
      { value: 2.5, color: '#078d4e' },
      { value: 4.0, color: '#f59e0b' },
      { value: Infinity, color: '#c93b3b' }
    ];
    const geo = computeSparkBars({
      values: [1.8, null, 3.2, 4.6],
      width: 120,
      height: 24,
      min: 0,
      max: 5,
      thresholds
    });
    expect(geo.tracks).toHaveLength(4);
    expect(geo.bars).toHaveLength(3);
    expect(geo.bars.map((b) => b.color)).toEqual(['#078d4e', '#f59e0b', '#c93b3b']);

    const host = mountComp(SparkBar, {
      values: [1.8, null, 3.2, 4.6],
      width: 120,
      height: 24,
      min: 0,
      max: 5,
      showTracks: true,
      thresholds
    });
    expect(host.querySelectorAll('rect.cs-spark-track')).toHaveLength(4);
    const barFills = [...host.querySelectorAll('rect.cs-spark-bar')].map((r) => r.getAttribute('fill'));
    expect(barFills).toEqual(['#078d4e', '#f59e0b', '#c93b3b']);
  });
});

describe('BulletNeedle threshold rails and null handling', () => {
  // Failure mode: threshold rails misalign, overflow values break 100% bounds, or null cells drop rails.
  it('positions rails at exact percentages, colors by band, clamps overflow, and preserves rails when empty', () => {
    const thresholds = [
      { value: 2.5, color: '#078d4e' },
      { value: 4.0, color: '#f59e0b' },
      { value: Infinity, color: '#c93b3b' }
    ];
    const ok = mountComp(BulletNeedle, {
      value: 3.5,
      max: 5,
      thresholds,
      formatValue: (v: number) => `${v.toFixed(1)}s`
    });
    expect(ok.querySelector('.cs-needle-val')?.textContent).toBe('3.5s');
    const rails = [...ok.querySelectorAll<HTMLElement>('.cs-needle-rail')];
    expect(rails).toHaveLength(2);
    expect(rails[0].style.left).toBe('50%');
    expect(rails[1].style.left).toBe('80%');
    const stem = ok.querySelector<HTMLElement>('.cs-needle-stem')!;
    const dot = ok.querySelector<HTMLElement>('.cs-needle-dot')!;
    expect(stem.style.width).toBe('70%');
    expect(dot.style.left).toBe('70%');
    expect(stem.style.background).toBe('#f59e0b');

    const overflow = mountComp(BulletNeedle, { value: 9.0, max: 5, thresholds });
    expect(overflow.querySelector<HTMLElement>('.cs-needle-stem')?.style.width).toBe('100%');
    expect(overflow.querySelector<HTMLElement>('.cs-needle-dot')?.style.background).toBe('#c93b3b');

    const empty = mountComp(BulletNeedle, { value: null, max: 5, thresholds });
    expect(empty.querySelector('.cs-needle')?.getAttribute('data-empty')).toBe('true');
    expect(empty.querySelector('.cs-needle-val')?.textContent).toBe('—');
    expect(empty.querySelectorAll('.cs-needle-rail')).toHaveLength(2);
    expect(empty.querySelector('.cs-needle-stem')).toBeNull();
  });
});

describe('PhaseBreakdown stacked phases, savings delta, and axis ticks', () => {
  // Failure mode: phase widths overflow, delta sign flips, near-zero afterValue clips, or empty data emits NaN.
  it('renders proportional phases, negative savings badge, near-zero above placement, and empty fallback', () => {
    const phases = [
      { id: 'ttfb', label: 'TTFB', value: 0.14, tone: 'hollow' as const },
      { id: 'delay', label: 'Load delay', value: 0.31, tone: 'line' as const },
      { id: 'dur', label: 'Load duration', value: 1.15, tone: 'solid' as const },
      { id: 'render', label: 'Render delay', value: 0.75, tone: 'muted' as const }
    ];
    const host = mountComp(PhaseBreakdown, {
      phases,
      markerLabel: 'LCP',
      afterValue: 1.72,
      afterLabel: 'Defer scripts',
      unit: 's'
    });
    expect(host.querySelectorAll('.cs-phase-seg')).toHaveLength(4);
    expect(host.querySelector('.cs-phase-tag')?.textContent).toBe('LCP');
    expect(host.querySelector('.cs-phase-badge')?.textContent?.trim()).toBe('-0.63 s');
    expect(host.querySelector('.cs-phase-delta-row')?.classList.contains('is-good')).toBe(true);
    expect(host.querySelectorAll('.cs-phase-tick').length).toBeGreaterThanOrEqual(2);
    expect(host.innerHTML).not.toContain('NaN');

    // Hovering a phase segment opens a portaled tooltip with phase share & timing window.
    host.querySelector('.cs-phase-seg[data-phase="dur"]')!.dispatchEvent(new Event('pointerenter', { bubbles: false }));
    flushSync();
    const tipText = document.body.querySelector('[role="tooltip"]')?.textContent ?? '';
    expect(tipText).toContain('Load duration');
    expect(tipText).toContain('1.15 s');
    expect(tipText).toContain('48.9%');

    const nearZero = mountComp(PhaseBreakdown, {
      phases: [{ id: 'cls', label: 'Shift', value: 0.28, tone: 'muted' as const }],
      markerLabel: 'CLS',
      afterValue: 0.01,
      showPhaseLabels: false
    });
    expect(nearZero.querySelector('.cs-phase-delta-row')?.classList.contains('label-above')).toBe(true);
    expect(nearZero.querySelector('.cs-phase-badge')?.textContent?.trim()).toBe('-0.27');

    const regressed = mountComp(PhaseBreakdown, {
      phases: [{ id: 'a', label: 'Total', value: 1.0 }],
      afterValue: 1.4,
      unit: 's'
    });
    expect(regressed.querySelector('.cs-phase-delta-row')?.classList.contains('is-poor')).toBe(true);
    expect(regressed.querySelector('.cs-phase-badge')?.textContent?.trim()).toBe('+0.40 s');

    const empty = mountComp(PhaseBreakdown, { phases: [], empty: 'No phases' });
    expect(empty.textContent).toContain('No phases');

    // Zero delta must not render with a leading minus sign, and tiny totals must not crash on duplicate tick keys.
    const zeroDelta = mountComp(PhaseBreakdown, {
      phases: [{ id: 'a', label: 'Total', value: 1.0 }],
      afterValue: 1.0,
      unit: 's'
    });
    expect(zeroDelta.querySelector('.cs-phase-badge')?.textContent?.trim()).toBe('0.00 s');

    const tiny = mountComp(PhaseBreakdown, {
      phases: [{ id: 'tiny', label: 'Tiny', value: 0.001 }],
      unit: 's'
    });
    expect(tiny.querySelectorAll('.cs-phase-tick').length).toBeGreaterThanOrEqual(2);
  });
});
