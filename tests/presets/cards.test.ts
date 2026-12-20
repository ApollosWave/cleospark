// @vitest-environment happy-dom
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { flushSync, mount, unmount } from 'svelte';
import type { Snippet } from 'svelte';
import { createServer } from 'vite';
import { afterEach, describe, expect, it } from 'vitest';

import { renderCohortGrid } from '../../src/lib/cohort/index.js';
import { computeCohortSummary, cohortCellColors, formatCohortValue } from '../../src/lib/core/presets/cohort.js';
import { normalizeDistribution } from '../../src/lib/core/presets/distribution.js';
import {
  classifyGaugeStatus,
  computeRingGauge,
  computeSemiGauge,
  gaugeColor
} from '../../src/lib/core/presets/gauge.js';
import type { CohortRow, DistributionSegment } from '../../src/lib/core/types.js';
import {
  renderDistributionBar,
  renderDistributionStrip,
  renderStatusStrip
} from '../../src/lib/distribution-bar/index.js';
import DistributionBar from '../../src/lib/svelte/charts/DistributionBar.svelte';
import Gauge from '../../src/lib/svelte/charts/Gauge.svelte';
import RingGauge from '../../src/lib/svelte/charts/RingGauge.svelte';
import StatusStrip from '../../src/lib/svelte/charts/StatusStrip.svelte';

const baseSegments: ReadonlyArray<DistributionSegment> = [
  { id: 'good', label: 'Good', value: 70, color: '#1e8e5a' },
  { id: 'warn', label: 'Moderate', value: 20, color: '#d9822b' },
  { id: 'poor', label: 'Poor', value: 10, color: '#c93b3b' }
];

describe('Distribution presets & standalone HTML/CSS', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  // Failure mode: zero-total or negative values divide by zero (NaN%) and marker pin escapes [0%, 100%].
  it('avoids NaN% on zero-total segments and clamps marker pin to [0%, 100%]', () => {
    const zero = normalizeDistribution(
      [
        { id: 'good', label: 'Good', value: 0, color: '#1e8e5a' },
        { id: 'poor', label: 'Poor', value: -5, color: '#c93b3b' }
      ],
      { marker: 140, min: 0, max: 100 }
    );
    expect(zero.total).toBe(0);
    expect(zero.segments.map((s) => s.pct)).toEqual([0, 0]);
    expect(zero.markerPct).toBe(100);

    const lowPin = normalizeDistribution(baseSegments, { marker: -20, min: 0, max: 100 });
    expect(lowPin.markerPct).toBe(0);

    const rangedPin = normalizeDistribution(baseSegments, { marker: 3000, min: 1000, max: 5000 });
    expect(rangedPin.markerPct).toBe(50);

    const htmlZero = renderDistributionBar([{ id: 'a', label: 'A', value: 0, color: '#1e8e5a' }], {
      marker: 150,
      min: 0,
      max: 100
    });
    expect(htmlZero).not.toContain('NaN');
    expect(htmlZero).toContain('left:100%');
    expect(htmlZero).not.toContain('<svg');
  });

  // Failure mode: untrusted label or color in standalone HTML/CSS injects markup or CSS rules.
  it('escapes HTML labels and strips unsafe CSS color tokens in standalone renderers', () => {
    const evilSegs: ReadonlyArray<DistributionSegment> = [
      { id: 'x', label: '<script>alert(1)</script>', value: 10, color: 'red;background:url(javascript:1)' }
    ];
    const strip = renderDistributionStrip(evilSegs);
    expect(strip).not.toContain('<script>');
    expect(strip).not.toContain('url(');
    expect(strip).not.toContain('<svg');
    expect(strip).toContain('&lt;script&gt;');

    const status = renderStatusStrip([
      { status: 'good', label: '<img onerror=1>', color: 'red;opacity:0' },
      { status: 'poor', label: 'Down' }
    ]);
    expect(status).not.toContain('<img');
    expect(status).not.toContain('opacity:0');
    expect(status).toContain('&lt;img onerror=1&gt;');
    expect(status).not.toContain('<svg');
  });

  // Failure mode: DistributionBar drops pin or NaN leaks when mounted with zero-total data in Svelte.
  it('mounts DistributionBar with safe empty track and clamped pin', () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const handle = mount(DistributionBar, {
      target: host,
      props: {
        segments: [
          { id: 'good', label: 'Good', value: 0, color: '#1e8e5a' },
          { id: 'poor', label: 'Poor', value: 0, color: '#c93b3b' }
        ],
        marker: 4500,
        min: 0,
        max: 4000,
        markerLabel: 'p75',
        stats: [{ label: 'p50', value: '0 ms' }],
        showCounts: true
      }
    });
    flushSync();

    expect(host.innerHTML).not.toContain('NaN');
    expect(host.querySelector('svg')).toBeNull();
    const pin = host.querySelector('.cs-dist-pin') as HTMLElement | null;
    expect(pin).not.toBeNull();
    expect(pin?.style.left).toBe('100%');
    expect(host.textContent).toContain('p50');

    unmount(handle);
  });

  // Failure mode: DistributionBar and StatusStrip fail to portal hover tooltips or drop start/end captions.
  it('portals hover tooltips on DistributionBar segments and StatusStrip blocks with start/end captions', () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const dHandle = mount(DistributionBar, { target: host, props: { segments: baseSegments, showCounts: true } });
    flushSync();
    const goodSeg = host.querySelector('.cs-dist-seg[data-segment="good"]')!;
    goodSeg.dispatchEvent(new PointerEvent('pointerenter', { clientX: 40, clientY: 20, bubbles: false }));
    flushSync();
    const dTip = document.body.querySelector('[role="tooltip"]');
    expect(dTip?.parentElement).toBe(document.body);
    expect(dTip?.textContent).toContain('Good: 70 (70%)');
    goodSeg.dispatchEvent(new PointerEvent('pointerleave', { bubbles: false }));
    flushSync();
    expect(document.body.querySelector('[role="tooltip"]')).toBeNull();
    unmount(dHandle);

    const sHandle = mount(StatusStrip, {
      target: host,
      props: {
        blocks: [
          { id: 'd1', status: 'good', title: 'Day 1: Up' },
          { id: 'd2', status: 'poor', label: 'Day 2: Outage' }
        ],
        startLabel: '30 days ago',
        endLabel: 'Today'
      }
    });
    flushSync();
    expect(host.querySelector('.cs-status-caption')?.textContent).toContain('30 days ago');
    expect(host.querySelector('.cs-status-caption')?.textContent).toContain('Today');
    const badBlock = host.querySelector('.cs-status-block[data-status="poor"]')!;
    badBlock.dispatchEvent(new PointerEvent('pointerenter', { clientX: 60, clientY: 20, bubbles: false }));
    flushSync();
    expect(document.body.querySelector('[role="tooltip"]')?.textContent).toContain('Day 2: Outage');
    unmount(sHandle);
    expect(document.body.querySelector('[role="tooltip"]')).toBeNull();
  });
});

describe('CohortGrid weighted summary & XSS safety', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  // Failure mode: "All cohorts" averages percentages equally instead of weighting by cohort size.
  it('weights All cohorts summary row by cohort size (A: n=100 @ 10%, B: n=300 @ 2% => 4%)', () => {
    const rows: ReadonlyArray<CohortRow> = [
      { label: 'Jan', size: 100, values: [100, 10, 5] },
      { label: 'Feb', size: 300, values: [100, 2, null] }
    ];
    const summary = computeCohortSummary(rows);
    expect(summary.totalSize).toBe(400);
    expect(summary.colCount).toBe(3);
    expect(summary.summary[0]).toBeCloseTo(100, 5);
    expect(summary.summary[1]).toBeCloseTo(4, 5);
    expect(summary.summary[1]).not.toBeCloseTo(6, 5);
    expect(summary.summary[2]).toBeCloseTo(5, 5);

    const html = renderCohortGrid(rows, { decimals: 0 });
    expect(html).toContain('All cohorts');
    expect(html).toContain('400');
    expect(html).toContain('4%');
    expect(html).not.toContain('<svg');
  });

  // Failure mode: malicious cohort labels render unescaped HTML in SSR output.
  it('escapes malicious cohort labels and caption in renderCohortGrid', () => {
    const rows: ReadonlyArray<CohortRow> = [{ label: '<script>xss()</script>', size: 50, values: [100, 20] }];
    const html = renderCohortGrid(rows, { caption: '<b>Cap</b>', summaryLabel: '<svg onload=1>' });
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<b>Cap</b>');
    expect(html).not.toContain('<svg');
    expect(html).toContain('&lt;script&gt;xss()&lt;/script&gt;');
    expect(html).toContain('&lt;b&gt;Cap&lt;/b&gt;');
    expect(html).toContain('&lt;svg onload=1&gt;');
  });

  // Failure mode: cohort cell ramp fails to scale monotonically or leaks background on null cells.
  it('uses a monotonic steel-blue ramp', () => {
    const low = cohortCellColors(10);
    const high = cohortCellColors(90);
    expect(high.ratio).toBeGreaterThan(low.ratio);
    expect(cohortCellColors(null).background).toBe('');
  });

  // Failure mode: decimals > 0 drops trailing zeros (2.5% vs 2.50%) breaking vertical column alignment.
  it('pads trailing zeros uniformly in formatCohortValue when decimals > 0 and keeps decimals=0 integer', () => {
    expect(formatCohortValue(2.5, 2)).toBe('2.50%');
    expect(formatCohortValue(0.9, 2)).toBe('0.90%');
    expect(formatCohortValue(1.8, 2)).toBe('1.80%');
    expect(formatCohortValue(-0.0001, 2)).toBe('0.00%');
    expect(formatCohortValue(4, 0)).toBe('4%');
    expect(formatCohortValue(Number.NaN, 2)).toBe('—');
  });

  // Failure mode: Svelte CohortGrid fails to render custom cell snippet or weighted summary row.
  // Verified via svelte/server SSR because happy-dom 17.4.4 strips bare <tr>/<td> in <template>.
  it('renders Svelte CohortGrid weighted summary row and custom cell snippet via SSR', async () => {
    const server = await createServer({
      configFile: false,
      logLevel: 'silent',
      appType: 'custom',
      plugins: [svelte({ hot: false, emitCss: false })],
      resolve: { conditions: ['node', 'svelte'] }
    });
    try {
      const svelteServer = await server.ssrLoadModule('svelte/server');
      const cohortMod = await server.ssrLoadModule('/src/lib/svelte/charts/CohortGrid.svelte');
      const rows: ReadonlyArray<CohortRow> = [
        { label: 'Cohort A', size: 100, values: [100, 10] },
        { label: 'Cohort B', size: 300, values: [100, 2] }
      ];
      const cell = ((renderer: { push: (chunk: string) => void }, ctx: { value: number; isSummary: boolean }) => {
        renderer.push(`<em data-sum="${ctx.isSummary}">${ctx.value}%</em>`);
      }) as unknown as Snippet<[{ row: CohortRow | null; periodIndex: number; value: number; isSummary: boolean }]>;

      const { body } = svelteServer.render(cohortMod.default, { props: { rows, cell } });
      expect(body).not.toContain('<svg');
      expect(body).toContain('All cohorts');
      expect(body).toContain('<em data-sum="true">4%</em>');
      expect(body).toContain('<em data-sum="false">10%</em>');
      expect(body).not.toContain('<em data-sum="true">6%</em>');
    } finally {
      await server.close();
    }
  });
});

describe('Gauge & RingGauge arc safety & threshold direction', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  // Failure mode: 0% or 100% or NaN values produce degenerate/NaN SVG arc commands.
  it('keeps 0%, 100%, and non-finite arcs valid for semi-gauge and ring gauge', () => {
    const s0 = computeSemiGauge(0, { min: 0, max: 100, size: 160, strokeWidth: 12 });
    expect(s0.ratio).toBe(0);
    expect(s0.fill).toBe('');
    expect(s0.track).not.toContain('NaN');

    const s100 = computeSemiGauge(100, { min: 0, max: 100, size: 160, strokeWidth: 12 });
    expect(s100.ratio).toBe(1);
    expect(s100.fill.length).toBeGreaterThan(0);
    expect(s100.fill).not.toContain('NaN');

    const sNan = computeSemiGauge(Number.NaN, { min: 0, max: 100, size: 160, strokeWidth: 12 });
    expect(sNan.ratio).toBe(0);
    expect(sNan.fill).toBe('');
    expect(sNan.track).not.toContain('NaN');

    const r0 = computeRingGauge(0, { max: 100, size: 80, strokeWidth: 8 });
    expect(r0.ratio).toBe(0);
    expect(r0.fill).toBe('');
    expect(r0.track).not.toContain('NaN');

    const r100 = computeRingGauge(100, { max: 100, size: 80, strokeWidth: 8 });
    expect(r100.ratio).toBe(1);
    expect(r100.fill).toBe(r100.track);
    expect(r100.fill).not.toContain('NaN');
  });

  // Failure mode: above vs below threshold direction is inverted (e.g., high uptime marked poor).
  it('switches status colors properly between direction above and direction below', () => {
    expect(classifyGaugeStatus(4500, { warn: 2500, poor: 4000, direction: 'above' })).toBe('poor');
    expect(classifyGaugeStatus(3000, { warn: 2500, poor: 4000, direction: 'above' })).toBe('warn');
    expect(classifyGaugeStatus(1800, { warn: 2500, poor: 4000, direction: 'above' })).toBe('good');

    expect(classifyGaugeStatus(95, { warn: 90, poor: 70, direction: 'below' })).toBe('good');
    expect(classifyGaugeStatus(80, { warn: 90, poor: 70, direction: 'below' })).toBe('warn');
    expect(classifyGaugeStatus(65, { warn: 90, poor: 70, direction: 'below' })).toBe('poor');

    expect(gaugeColor(4500, { warn: 2500, poor: 4000, direction: 'above' })).toContain('#c93b3b');
    expect(gaugeColor(95, { warn: 90, poor: 70, direction: 'below' })).toContain('#078d4e');
  });

  // Failure mode: 0% Gauge/RingGauge mounts empty <path d=""> or 100% loses fill path.
  it('omits fill path at 0% and renders full fill path at 100% in Gauge and RingGauge', () => {
    const host = document.createElement('div');
    document.body.appendChild(host);

    const g0 = mount(Gauge, {
      target: host,
      props: {
        value: 0,
        min: 0,
        max: 100,
        label: 'LCP',
        thresholds: { warn: 60, poor: 80, direction: 'above' },
        segments: baseSegments
      }
    });
    flushSync();
    expect(host.querySelector('.cs-gauge-fill')).toBeNull();
    expect(host.querySelector('.cs-dist-bar')).not.toBeNull();
    unmount(g0);

    const gHigh = mount(Gauge, {
      target: host,
      props: { value: 90, min: 0, max: 100, label: 'LCP', thresholds: { warn: 60, poor: 80, direction: 'above' } }
    });
    flushSync();
    const gFill = host.querySelector('.cs-gauge-fill') as SVGPathElement | null;
    expect(gFill?.getAttribute('stroke')).toContain('#c93b3b');
    unmount(gHigh);

    const r100 = mount(RingGauge, {
      target: host,
      props: { value: 100, max: 100, thresholds: { warn: 90, poor: 70, direction: 'below' }, label: 'SLA' }
    });
    flushSync();
    const fill = host.querySelector('.cs-ring-fill') as SVGPathElement | null;
    expect(fill).not.toBeNull();
    expect(fill?.getAttribute('stroke')).toContain('#078d4e');
    expect(fill?.getAttribute('d')).not.toContain('NaN');
    unmount(r100);

    // Failure mode: Gauge plots p75 value/max (42%) onto count segments instead of true markerPct (75%).
    const gPct = mount(Gauge, {
      target: host,
      props: { value: 2.1, min: 0, max: 5, segments: baseSegments, marker: 2.1, markerPct: 75, markerLabel: 'p75' }
    });
    flushSync();
    expect((host.querySelector('.cs-dist-pin') as HTMLElement | null)?.style.left).toBe('75%');
    unmount(gPct);
  });
});

describe('SSR zero-SVG & zero-browser-global checks', () => {
  // Failure mode: micro strips or CohortGrid emit <svg> or depend on ResizeObserver during SSR.
  it('renders DistributionStrip, DistributionBar, StatusStrip, and CohortGrid without <svg>', async () => {
    const server = await createServer({
      configFile: false,
      logLevel: 'silent',
      appType: 'custom',
      plugins: [svelte({ hot: false, emitCss: false })],
      resolve: { conditions: ['node', 'svelte'] }
    });
    const savedRO = globalThis.ResizeObserver;
    Reflect.deleteProperty(globalThis, 'ResizeObserver');
    try {
      const svelteServer = await server.ssrLoadModule('svelte/server');
      const distStripMod = await server.ssrLoadModule('/src/lib/svelte/charts/DistributionStrip.svelte');
      const distBarMod = await server.ssrLoadModule('/src/lib/svelte/charts/DistributionBar.svelte');
      const statusMod = await server.ssrLoadModule('/src/lib/svelte/charts/StatusStrip.svelte');
      const cohortMod = await server.ssrLoadModule('/src/lib/svelte/charts/CohortGrid.svelte');

      const stripOut = svelteServer.render(distStripMod.default, { props: { segments: baseSegments } });
      expect(stripOut.body).not.toContain('<svg');
      expect(stripOut.body).not.toContain('<table');
      expect(stripOut.body).not.toContain('NaN');

      const barOut = svelteServer.render(distBarMod.default, {
        props: { segments: baseSegments, marker: 75, min: 0, max: 100 }
      });
      expect(barOut.body).not.toContain('<svg');
      expect(barOut.body).not.toContain('NaN');

      const statusOut = svelteServer.render(statusMod.default, {
        props: { blocks: [{ status: 'good' }, { status: 'warn' }, { status: 'poor' }] }
      });
      expect(statusOut.body).not.toContain('<svg');

      const cohortOut = svelteServer.render(cohortMod.default, {
        props: {
          rows: [
            { label: 'Jan', size: 100, values: [100, 10] },
            { label: 'Feb', size: 300, values: [100, 2] }
          ]
        }
      });
      expect(cohortOut.body).not.toContain('<svg');
      expect(cohortOut.body).toContain('All cohorts');
      expect(cohortOut.body).toContain('4%');
    } finally {
      if (savedRO !== undefined) globalThis.ResizeObserver = savedRO;
      await server.close();
    }
  });
});
