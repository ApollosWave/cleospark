// @vitest-environment happy-dom
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { flushSync, mount, unmount, type Component } from 'svelte';
import { SvelteMap } from 'svelte/reactivity';
import { createServer, type ViteDevServer } from 'vite';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { computeRingGauge, computeSemiGauge } from '../../src/lib/core/presets/gauge.js';
import type { ColumnarData } from '../../src/lib/core/types.js';
import DonutChart from '../../src/lib/svelte/charts/DonutChart.svelte';
import FunnelChart from '../../src/lib/svelte/charts/FunnelChart.svelte';
import Gauge from '../../src/lib/svelte/charts/Gauge.svelte';
import RingGauge from '../../src/lib/svelte/charts/RingGauge.svelte';

const BASE = '/src/lib/svelte/charts';
let ssrServer: ViteDevServer;
let renderSsr: (comp: unknown, opts?: Record<string, unknown>) => { body: string };

beforeAll(async () => {
  ssrServer = await createServer({
    configFile: false,
    logLevel: 'silent',
    appType: 'custom',
    plugins: [svelte({ hot: false, emitCss: false })],
    resolve: { conditions: ['node', 'svelte'] }
  });
  renderSsr = (await ssrServer.ssrLoadModule('svelte/server')).render;
});

afterAll(() => ssrServer.close());
afterEach(() => {
  document.body.innerHTML = '';
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function stubReducedMotion(reduce: boolean): void {
  const noop = () => {};
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (q: string) =>
      ({
        matches: q.includes('prefers-reduced-motion') ? reduce : false,
        media: q,
        onchange: null,
        addListener: noop,
        removeListener: noop,
        addEventListener: noop,
        removeEventListener: noop,
        dispatchEvent: () => false
      }) as MediaQueryList
  );
}

const ssrBody = async (file: string, props: Record<string, unknown>) =>
  renderSsr((await ssrServer.ssrLoadModule(`${BASE}/${file}`)).default, { props }).body;

function reactiveProps<T extends object>(initial: number, extra: T) {
  const store = new SvelteMap<string, number>([['v', initial]]);
  const props = Object.assign(extra, {}) as T & { readonly value: number };
  Object.defineProperty(props, 'value', { enumerable: true, get: () => store.get('v')! });
  return { set: (next: number) => flushSync(() => store.set('v', next)), props };
}

function assertSpringArc(
  host: HTMLElement,
  Comp: unknown,
  sel: string,
  from: number,
  to: number,
  arcOf: (v: number) => string,
  extra: Record<string, unknown>
): void {
  const state = reactiveProps(from, extra);
  const handle = mount(Comp as Component<Record<string, unknown>>, { target: host, props: state.props });
  flushSync();
  const [startD, endD] = [arcOf(from), arcOf(to)];
  state.set(to);
  expect(host.querySelector(sel)?.getAttribute('d')).toBe(startD);
  vi.advanceTimersByTime(48);
  flushSync();
  const midD = host.querySelector(sel)?.getAttribute('d') ?? '';
  expect([midD !== startD, midD !== endD, !midD.includes('NaN')]).toEqual([true, true, true]);
  vi.advanceTimersByTime(3000);
  flushSync();
  expect(host.querySelector(sel)?.getAttribute('d')).toBe(endD);
  state.set(Number.NaN);
  expect(host.querySelector(sel)).toBeNull();
  unmount(handle);
}

describe('Chart animations, Spring updates & reduced-motion safety', () => {
  // Failure mode: Spring starts at 0 during SSR (arc flash), leaks NaN, or draws empty 0% fill path.
  it('renders exact final SSR arcs for Gauge and RingGauge with 0% and NaN safety', async () => {
    const g75 = await ssrBody('Gauge.svelte', { value: 75, min: 0, max: 100 });
    const r60 = await ssrBody('RingGauge.svelte', { value: 60, max: 100 });
    expect(g75).toContain(computeSemiGauge(75, { min: 0, max: 100 }).fill);
    expect(r60).toContain(computeRingGauge(60, { max: 100 }).fill);
    expect(g75 + r60).not.toContain('NaN');
    for (const bad of [0, Number.NaN]) {
      const gOut = await ssrBody('Gauge.svelte', { value: bad, min: 0, max: 100 });
      const rOut = await ssrBody('RingGauge.svelte', { value: bad, max: 100 });
      expect([gOut.includes('cs-gauge-fill'), rOut.includes('cs-ring-fill')]).toEqual([false, false]);
      expect(gOut + rOut).not.toContain('NaN');
    }
  });

  // Failure mode: Gauge/RingGauge ignore reduced-motion or break Spring interpolation on reactive updates.
  it('snaps Gauge and RingGauge under reduced motion and interpolates via Spring otherwise', () => {
    const host = document.body.appendChild(document.createElement('div'));
    stubReducedMotion(true);
    const g1 = reactiveProps(20, { min: 0, max: 100 });
    const gSnap = mount(Gauge, { target: host, props: g1.props });
    flushSync();
    expect(host.querySelector('.cs-gauge-fill')?.getAttribute('d')).toBe(computeSemiGauge(20).fill);
    g1.set(80);
    expect(host.querySelector('.cs-gauge-fill')?.getAttribute('d')).toBe(computeSemiGauge(80).fill);
    unmount(gSnap);

    const r1 = reactiveProps(25, { max: 100 });
    const rSnap = mount(RingGauge, { target: host, props: r1.props });
    flushSync();
    r1.set(75);
    expect(host.querySelector('.cs-ring-fill')?.getAttribute('d')).toBe(computeRingGauge(75).fill);
    expect(host.querySelector('.cs-ring-value')?.textContent).toBe('75%');
    unmount(rSnap);

    vi.restoreAllMocks();
    vi.useFakeTimers();
    stubReducedMotion(false);
    assertSpringArc(host, Gauge, '.cs-gauge-fill', 20, 80, (v) => computeSemiGauge(v).fill, { min: 0, max: 100 });
    assertSpringArc(host, RingGauge, '.cs-ring-fill', 25, 75, (v) => computeRingGauge(v).fill, { max: 100 });
  });

  // Failure mode: DonutChart drops center transform-origin, sticks hover state on leave, or breaks SSR.
  it('pops active DonutChart slice, dims others, cleans up on pointerleave, and preserves SSR', async () => {
    const items = [
      { id: 'a', label: 'Direct', value: 60 },
      { id: 'b', label: 'Organic', value: 40 }
    ];
    const body = await ssrBody('DonutChart.svelte', { data: items, size: 200 });
    expect(body).not.toContain('NaN');
    expect([body.includes('cs-donut-svg'), body.includes('transform-origin: 100px 100px')]).toEqual([true, true]);

    const host = document.body.appendChild(document.createElement('div'));
    const handle = mount(DonutChart, { target: host, props: { data: items, size: 200 } });
    flushSync();
    const s0 = host.querySelector('.cs-donut-slice[data-index="0"]')!;
    const s1 = host.querySelector('.cs-donut-slice[data-index="1"]')!;
    s0.dispatchEvent(new Event('pointerenter', { bubbles: false }));
    flushSync();
    expect([s0.classList.contains('is-active'), s0.getAttribute('data-active')]).toEqual([true, 'true']);
    expect([s1.classList.contains('is-dimmed'), s1.getAttribute('opacity')]).toEqual([true, '0.58']);
    s0.dispatchEvent(new Event('pointerleave', { bubbles: false }));
    flushSync();
    expect(host.querySelectorAll('.cs-donut-slice.is-active, .cs-donut-slice.is-dimmed')).toHaveLength(0);
    expect(s1.getAttribute('opacity')).toBe('1');
    unmount(handle);
  });

  // Failure mode: BarChart modes or FunnelChart leak NaN in SSR, drop bar classes, or stick ramp dim state.
  it('renders clean SSR for BarChart modes and FunnelChart and dims non-adjacent ramps on hover', async () => {
    const data: ColumnarData = {
      x: ['API', 'Docs', 'Blog'],
      series: [{ id: 'v', label: 'Views', y: [120, 80, 150], comparison: [90, 100, 110] }]
    };
    const paired = await ssrBody('BarChart.svelte', { data, mode: 'paired-comparison' });
    const horiz = await ssrBody('BarChart.svelte', { data, mode: 'horizontal' });
    const col = await ssrBody('BarChart.svelte', { data, mode: 'column' });
    expect(paired + horiz + col).not.toContain('NaN');
    const has = (s: string, tokens: string[]) => tokens.every((t) => s.includes(t));
    expect(has(paired, ['cs-paired-primary', 'cs-paired-prev'])).toBe(true);
    expect(has(horiz, ['cs-hbar-rail', 'cs-hbar-seg'])).toBe(true);
    expect(has(col, ['cs-bar-svg', 'cs-bar'])).toBe(true);

    const stages = [
      { id: 's0', label: 'Visit', value: 1000 },
      { id: 's1', label: 'Signup', value: 400 },
      { id: 's2', label: 'Active', value: 200 },
      { id: 's3', label: 'Paid', value: 80 }
    ];
    const fv = await ssrBody('FunnelChart.svelte', { data: stages, orientation: 'vertical' });
    const fh = await ssrBody('FunnelChart.svelte', { data: stages, orientation: 'horizontal' });
    expect(fv + fh).not.toContain('NaN');
    expect(has(fv, ['cs-funnel-bar-v', 'cs-funnel-connector'])).toBe(true);
    expect(fh).toContain('cs-funnel-bar-h');

    const host = document.body.appendChild(document.createElement('div'));
    const handle = mount(FunnelChart, { target: host, props: { data: stages, orientation: 'vertical' } });
    flushSync();
    const st0 = host.querySelector('.cs-funnel-stage[data-index="0"]')!;
    st0.dispatchEvent(new Event('pointerenter', { bubbles: false }));
    flushSync();
    expect(host.querySelectorAll('.cs-funnel-gap.is-dimmed')).toHaveLength(2);
    st0.dispatchEvent(new Event('pointerleave', { bubbles: false }));
    flushSync();
    expect(host.querySelectorAll('.cs-funnel-gap.is-dimmed')).toHaveLength(0);
    unmount(handle);
  });
});
