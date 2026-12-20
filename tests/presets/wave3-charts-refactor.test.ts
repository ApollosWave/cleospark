// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { flushSync, mount, unmount } from 'svelte';
import { compile } from 'svelte/compiler';
import { SvelteMap } from 'svelte/reactivity';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  computeFunnelStages,
  connectorPath,
  formatFunnelPct,
  funnelGridTemplate
} from '../../src/lib/core/presets/funnel.js';
import { computeRingGauge, computeSemiGauge } from '../../src/lib/core/presets/gauge.js';
import {
  buildPyramidModel,
  computeCohortShares,
  computePyramidHeights,
  computePyramidXDomain,
  resolvePyramidYear,
  type PopulationRecord
} from '../../src/lib/core/presets/pyramid.js';
import type { SankeyData } from '../../src/lib/core/types.js';
import DonutChart from '../../src/lib/svelte/charts/DonutChart.svelte';
import FunnelChart from '../../src/lib/svelte/charts/FunnelChart.svelte';
import Gauge from '../../src/lib/svelte/charts/Gauge.svelte';
import CohortPyramid from '../../src/lib/svelte/charts/CohortPyramid.svelte';
import RingGauge from '../../src/lib/svelte/charts/RingGauge.svelte';
import SankeyChart from '../../src/lib/svelte/charts/SankeyChart.svelte';
import Sparkline from '../../src/lib/svelte/charts/Sparkline.svelte';
import MetricHeader from '../../src/lib/svelte/MetricHeader.svelte';

const cleanups: Array<() => void> = [];

afterEach(() => {
  while (cleanups.length) cleanups.pop()?.();
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

function mountDark<P extends object>(Comp: unknown, props: P): HTMLDivElement {
  const host = document.createElement('div');
  host.setAttribute('data-theme', 'dark');
  document.body.appendChild(host);
  const handle = mount(Comp as never, { target: host, props: props as never });
  flushSync();
  cleanups.push(() => unmount(handle));
  return host;
}

const samplePyramid: PopulationRecord[] = [
  { year: 2025, age: 0, groupA: 120, groupB: 80 },
  { year: 2025, age: 5, groupA: 100, groupB: 100 },
  { year: 2020, age: 0, groupA: 90, groupB: 60 },
  { year: 2020, age: 5, groupA: 0, groupB: 0 },
  { year: 2030, age: 0, groupA: 150, groupB: 150 }
];

describe('core/presets/pyramid & core/presets/funnel pure math', () => {
  // Failure mode: pyramid model mis-sorts years, divides by zero on empty cohorts, or mishandles year resolution.
  it('sorts years, aggregates age-band totals, handles zero-total shares, and resolves year precedence', () => {
    const model = buildPyramidModel([...samplePyramid, { year: Number.NaN, age: 5, groupA: 10, groupB: 10 }], 5);
    expect(model.years).toEqual([2020, 2025, 2030]);
    expect(model.minAge).toBe(0);
    expect(model.maxAge).toBe(5);
    expect(model.yMax).toBeGreaterThanOrEqual(150);
    expect(model.totalsByYear[2025]).toEqual({
      totalA: 220,
      totalB: 180,
      total: 400,
      shareA: 55,
      shareB: 45
    });
    expect(computeCohortShares(0, 0)).toEqual({ total: 0, shareA: 0, shareB: 0 });
    expect(computeCohortShares(30, 70)).toEqual({ total: 100, shareA: 30, shareB: 70 });

    expect(resolvePyramidYear(model.years, 2020, 2025)).toBe(2020);
    expect(resolvePyramidYear(model.years, undefined, 2025)).toBe(2025);
    expect(resolvePyramidYear(model.years, undefined, 1999)).toBe(2030);
    expect(resolvePyramidYear([], 2020, 2025)).toBe(0);

    expect(computePyramidXDomain(2025, 0, 5, 5)).toEqual({ x0: 2017.5, x1: 2027.5 });
    const heights = computePyramidHeights(model, 2025);
    expect(heights.length).toBe(model.birthYears.length * 2);
    expect(heights.every(Number.isFinite)).toBe(true);

    const empty = buildPyramidModel([], 5);
    expect(empty.years).toEqual([]);
    expect(empty.yMax).toBe(1);
  });

  // Failure mode: funnel ratios/drop-off divide by zero on empty/zero stages or emit invalid Bezier curves.
  it('computes funnel ratios, drop-off pct, zero-start guards, and valid Bezier connector paths', () => {
    const stages = computeFunnelStages([
      { id: 'v', label: 'Visit', value: 1000, delta: 12 },
      { id: 'c', label: 'Cart', value: 400, delta: -5 },
      { id: 'p', label: 'Paid', value: 100, delta: 0 }
    ]);
    expect(stages.map((s) => s.ratio)).toEqual([1, 0.4, 0.1]);
    expect(stages.map((s) => s.pctOfStart)).toEqual([100, 40, 10]);
    expect(stages.map((s) => s.dropOffPct)).toEqual([null, 60, 75]);
    expect(stages.map((s) => s.deltaClass)).toEqual(['cs-delta-up', 'cs-delta-down', 'cs-delta-flat']);
    expect(stages[0].connectorD).toBe(connectorPath(1, 0.4));
    expect(stages[2].connectorD).toBeNull();
    expect(connectorPath(1, 0.4)).toBe('M 0 0 C 50 0 50 60 100 60 L 100 100 L 0 100 Z');
    expect(funnelGridTemplate(3)).toBe('repeat(2, minmax(0, 1fr) minmax(16px, 0.4fr)) minmax(0, 1fr)');
    expect(formatFunnelPct(null)).toBe('—');

    const zero = computeFunnelStages([
      { label: 'Zero', value: 0 },
      { label: 'Next', value: 0 }
    ]);
    expect(zero.map((s) => s.ratio)).toEqual([0, 0]);
    expect(zero.map((s) => s.pctOfStart)).toEqual([null, null]);
    expect(zero.map((s) => s.dropOffPct)).toEqual([null, null]);
  });
});

describe('CohortPyramid controlled year, callback & dark-theme portal', () => {
  // Failure mode: controlled year ignores parent updates, omits onYearChange, or drops data-theme on portaled tooltip.
  it('supports controlled year, fires onYearChange, and propagates data-theme="dark" to portaled tooltip', () => {
    const store = new SvelteMap<string, number | undefined>([['year', 2025]]);
    const changes: number[] = [];
    const props = {
      records: samplePyramid,
      initialYear: 2030,
      onYearChange: (y: number) => {
        changes.push(y);
        store.set('year', y);
      },
      get year() {
        return store.get('year');
      },
      set year(v: number | undefined) {
        store.set('year', v);
      }
    };
    const host = mountDark(CohortPyramid, props);
    const yrEl = () => host.querySelector<HTMLElement>('[data-year]')!;
    expect(yrEl().getAttribute('data-year')).toBe('2025');

    host.querySelector<HTMLButtonElement>('[data-action="prev-year"]')!.click();
    flushSync();
    expect(yrEl().getAttribute('data-year')).toBe('2020');
    expect(changes).toEqual([2020]);

    store.set('year', 2030);
    flushSync();
    expect(yrEl().getAttribute('data-year')).toBe('2030');

    const col = host.querySelector<HTMLElement>('.cs-pyr-col')!;
    col.dispatchEvent(new PointerEvent('pointerenter', { clientX: 120, clientY: 80, bubbles: false }));
    flushSync();
    const tip = document.body.querySelector<HTMLElement>('[role="tooltip"]');
    expect(tip?.parentElement).toBe(document.body);
    expect(tip?.getAttribute('data-theme')).toBe('dark');
  });
});

describe('FunnelChart horizontal subgrid alignment & dark-theme portal', () => {
  // Failure mode: independent row grids misalign horizontal bar tracks or portaled tooltip drops data-theme="dark".
  it('uses CSS subgrid across horizontal funnel rows and propagates data-theme="dark" on tooltip', () => {
    const src = readFileSync(resolve(import.meta.dirname, '../../src/lib/svelte/charts/FunnelChart.svelte'), 'utf8');
    const css = compile(src, { filename: 'FunnelChart.svelte', css: 'external' }).css?.code ?? '';
    expect(css).toMatch(/\.cs-funnel-rows[^{]*\{[^}]*display:\s*grid/);
    expect(css).toMatch(/\.cs-funnel-row[^{]*\{[^}]*grid-template-columns:\s*subgrid/);

    const host = mountDark(FunnelChart, {
      orientation: 'horizontal' as const,
      data: [
        { id: 'a', label: 'Landing page visitors', value: 10000 },
        { id: 'b', label: 'Cart', value: 3200 },
        { id: 'c', label: 'Paid', value: 840 }
      ]
    });
    const rowsWrap = host.querySelector('.cs-funnel-rows');
    expect([...(rowsWrap?.children ?? [])].filter((el) => el.classList.contains('cs-funnel-row'))).toHaveLength(3);

    const row1 = host.querySelector<HTMLElement>('.cs-funnel-row[data-index="1"]')!;
    row1.dispatchEvent(new PointerEvent('pointerenter', { clientX: 150, clientY: 90, bubbles: false }));
    flushSync();
    const tip = document.body.querySelector<HTMLElement>('[role="tooltip"]');
    expect(tip?.parentElement).toBe(document.body);
    expect(tip?.getAttribute('data-theme')).toBe('dark');
  });
});

describe('SankeyChart synced palette & dark-theme portal', () => {
  // Failure mode: SankeyChart drifts series-2 to #d94e28 or loses dark-theme on portaled link tooltip.
  it('consumes synced var(--cs-series-2, #10b981) without #d94e28 drift and propagates data-theme="dark"', () => {
    const data: SankeyData = {
      nodes: [
        { id: 'a', label: 'Alpha' },
        { id: 'b', label: 'Beta' }
      ],
      links: [{ source: 'a', target: 'b', value: 50 }]
    };
    const host = mountDark(SankeyChart, { data, width: 480, height: 220 });
    const nodeB = host.querySelector('[data-node="b"]');
    expect(nodeB?.getAttribute('fill')).toBe('var(--cs-series-2, #10b981)');
    expect(host.innerHTML).not.toContain('#d94e28');

    const link = host.querySelector('[data-source="a"][data-target="b"]')!;
    link.dispatchEvent(new PointerEvent('pointerenter', { clientX: 140, clientY: 110, bubbles: false }));
    flushSync();
    const tip = document.body.querySelector<HTMLElement>('[role="tooltip"]');
    expect(tip?.parentElement).toBe(document.body);
    expect(tip?.getAttribute('data-theme')).toBe('dark');
  });
});

describe('Sparkline deduplication, layer isolation & MetricHeader formatDelta', () => {
  // Failure mode: Sparkline re-introduces cross-layer sparkline/index.js import or diverges compact vs row SVG paths.
  it('imports core/presets/sparkline, syncs series-2 stroke, and renders identical paths in compact/row modes', () => {
    const src = readFileSync(resolve(import.meta.dirname, '../../src/lib/svelte/charts/Sparkline.svelte'), 'utf8');
    expect(src).toContain('../../core/presets/sparkline.js');
    expect(src).not.toContain('../../sparkline/index.js');
    expect(src).not.toContain('#2a6f97');

    const shared = {
      values: [10, 25, 15, 40],
      comparison: [8, 20, 18, 30],
      splitIndex: 2,
      width: 120,
      height: 28
    };
    const compactHost = mountDark(Sparkline, { ...shared, compact: true });
    const rowHost = mountDark(Sparkline, { ...shared, compact: false });

    const elapsedC = compactHost.querySelector('.cs-spark-elapsed');
    const elapsedR = rowHost.querySelector('.cs-spark-elapsed');
    expect(elapsedC?.getAttribute('d')).toBe(elapsedR?.getAttribute('d'));
    expect(elapsedC?.getAttribute('stroke')).toBe('var(--cs-series-2, #10b981)');
    expect(compactHost.querySelector('[data-role="comparison"]')?.getAttribute('d')).toBe(
      rowHost.querySelector('[data-role="comparison"]')?.getAttribute('d')
    );
    expect(compactHost.querySelector('[data-role="remaining"]')?.getAttribute('d')).toBe(
      rowHost.querySelector('[data-role="remaining"]')?.getAttribute('d')
    );

    const emptySpark = mountDark(Sparkline, { values: [], empty: 'No trend data' });
    expect(emptySpark.querySelector('.cs-spark-empty')?.textContent).toBe('No trend data');

    const headerHost = mountDark(MetricHeader, {
      title: 'ARR',
      value: '$42k',
      delta: -3.25,
      deltaDecimals: 1,
      description: 'Annual recurring revenue'
    });
    expect(headerHost.querySelector('.cs-mh-delta-down')?.textContent).toBe('↘ 3.3%');
    headerHost.querySelector<HTMLButtonElement>('.cs-mh-trigger')!.dispatchEvent(new Event('pointerenter'));
    flushSync();
    expect(document.body.querySelector('[role="tooltip"]')?.getAttribute('data-theme')).toBe('dark');

    const donutHost = mountDark(DonutChart, { data: [{ label: 'Direct', value: 60 }] });
    donutHost.querySelector('.cs-donut-slice')!.dispatchEvent(new Event('pointerenter'));
    flushSync();
    expect(document.body.querySelectorAll('[role="tooltip"]').length).toBeGreaterThanOrEqual(1);
    expect(document.body.querySelector('.cs-donut-tip')?.getAttribute('data-theme')).toBe('dark');
  });
});

describe('Gauge & RingGauge dynamic matchMedia reduced-motion updates', () => {
  // Failure mode: matchMedia change event throws or fails to snap Gauge/RingGauge after reduced-motion toggles on.
  it('handles live prefers-reduced-motion change events cleanly without throwing', () => {
    let matches = false;
    const listeners = new Set<(e: MediaQueryListEvent) => void>();
    vi.spyOn(window, 'matchMedia').mockImplementation(
      (q: string) =>
        ({
          get matches() {
            return q.includes('prefers-reduced-motion') ? matches : false;
          },
          media: q,
          onchange: null,
          addListener: () => {},
          removeListener: () => {},
          addEventListener: (_type: string, fn: (e: MediaQueryListEvent) => void) => listeners.add(fn),
          removeEventListener: (_type: string, fn: (e: MediaQueryListEvent) => void) => listeners.delete(fn),
          dispatchEvent: () => false
        }) as unknown as MediaQueryList
    );

    const gStore = new SvelteMap<string, number>([['v', 20]]);
    const rStore = new SvelteMap<string, number>([['v', 30]]);
    const gHost = mountDark(Gauge, {
      min: 0,
      max: 100,
      get value() {
        return gStore.get('v')!;
      }
    });
    const rHost = mountDark(RingGauge, {
      max: 100,
      get value() {
        return rStore.get('v')!;
      }
    });

    expect(listeners.size).toBeGreaterThanOrEqual(2);
    matches = true;
    for (const fn of listeners) fn({ matches: true } as MediaQueryListEvent);
    flushSync();

    flushSync(() => {
      gStore.set('v', 85);
      rStore.set('v', 90);
    });
    expect(gHost.querySelector('.cs-gauge-value')?.textContent).toBe('85');
    expect(gHost.querySelector('.cs-gauge-fill')?.getAttribute('d')).toBe(computeSemiGauge(85).fill);
    expect(rHost.querySelector('.cs-ring-fill')?.getAttribute('d')).toBe(computeRingGauge(90).fill);
    expect(rHost.querySelector('.cs-ring-value')?.textContent).toBe('90%');

    while (cleanups.length) cleanups.pop()?.();
    expect(listeners.size).toBe(0);
  });
});
