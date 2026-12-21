import { svelte } from '@sveltejs/vite-plugin-svelte';
import { createServer } from 'vite';
import { describe, expect, it } from 'vitest';

import { arcSlices, ringArc, semiGaugeArc } from '../../src/lib/core/arc.js';
import { binValues } from '../../src/lib/core/bin.js';
import { fmtCoord, minMaxFinite } from '../../src/lib/core/num.js';
import { buildAreaPath, buildDivergingAreaPaths, buildLinePath, buildScatterPath } from '../../src/lib/core/path.js';
import { resolveYDomain } from '../../src/lib/core/scales.js';
import { cumulative, stackSeries, summaryStats, waterfallLayout } from '../../src/lib/core/stack.js';
import type { SeriesSpec } from '../../src/lib/core/types.js';
import { formatTipVal } from '../../src/lib/svelte/charts/cartesian-shared.js';
import type { FormatTipOptions } from '../../src/lib/svelte/charts/cartesian-shared.js';

describe('path', () => {
  it('breaks line path with M on null/undefined/NaN gaps unless connectNulls is true', () => {
    const xs = [0, 10, 20, 30, 40];
    const ys = [5, null, undefined, Number.NaN, 15];
    const broken = buildLinePath(xs, ys, { connectNulls: false });
    expect((broken.match(/M /g) ?? []).length).toBe(2);

    const bridged = buildLinePath(xs, ys, { connectNulls: true });
    expect((bridged.match(/M /g) ?? []).length).toBe(1);
    expect(bridged).toContain('L 40 15');
  });

  it('prevents Fritsch-Carlson monotone cubic overshoot on flat plateaus [0, 10, 10, 0]', () => {
    const d = buildLinePath([0, 10, 20, 30], [0, 10, 10, 0], { curve: 'monotone' });
    const nums = [...d.matchAll(/(-?\d+(?:\.\d+)?)/g)].map((m) => Number(m[1]));
    for (let i = 1; i < nums.length; i += 2) {
      expect(nums[i]).toBeGreaterThanOrEqual(0);
      expect(nums[i]).toBeLessThanOrEqual(10);
    }
  });

  it('emits step-before and step-after corners and closes area paths along baseline', () => {
    expect(buildLinePath([0, 10], [5, 15], { curve: 'step-before' })).toBe('M 0 5 L 0 15 L 10 15');
    expect(buildLinePath([0, 10], [5, 15], { curve: 'step-after' })).toBe('M 0 5 L 10 5 L 10 15');
    const area = buildAreaPath([0, 10, 20], [5, 15, 10], 100);
    expect(area.endsWith('L 20 100 L 0 100 Z')).toBe(true);
  });

  it('splits diverging area strictly at zeroY crossing without leaking negative mass into positive', () => {
    const { positive, negative } = buildDivergingAreaPaths([0, 20], [40, 60], 50);
    expect(positive).toContain('10 50');
    expect(positive).not.toContain('60');
    expect(negative).toContain('10 50');
    expect(negative).not.toContain('40');
  });

  it('uses Pancake zero-radius arc command for scatter paths and skips null points', () => {
    expect(buildScatterPath([10, 20], [5, null])).toBe('M 10 5 A0 0 0 0 1 10.0001 5.0001');
  });

  // Failure mode: buildScatterPath emits raw 17-digit floats bloating SSR/SVG payloads.
  it('rounds fractional coordinates in buildScatterPath via fmtCoord while preserving non-zero arc delta', () => {
    const d = buildScatterPath([10 / 3], [20 / 3]);
    expect(d).toBe('M 3.3333 6.6667 A0 0 0 0 1 3.3334 6.6668');
    expect(fmtCoord(Number.NaN)).toBe('0');
    expect(fmtCoord(-0.001, 2)).toBe('0');
    expect(fmtCoord(12.3456, 2)).toBe('12.35');
  });
});

describe('stack, waterfall, cumulative, summaryStats, bin', () => {
  it('outputs 0 (not NaN) for zero-sum columns in percent stack mode', () => {
    const data = {
      x: [0, 1],
      series: [
        { id: 'a', y: [0, 25] },
        { id: 'b', y: [0, 75] }
      ]
    };
    const stacked = stackSeries(data, 'percent');
    expect(stacked[0].y0[0]).toBe(0);
    expect(stacked[0].y1[0]).toBe(0);
    expect(stacked[1].y1[0]).toBe(0);
    expect(stacked[0].y1[1]).toBe(25);
    expect(stacked[1].y0[1]).toBe(25);
    expect(stacked[1].y1[1]).toBe(100);
  });

  it('builds waterfall running baseline and resets total bars to zero baseline', () => {
    const bars = waterfallLayout([100, -30, 70, 20, 90], [2, 4]);
    expect(bars[0]).toEqual({ index: 0, start: 0, end: 100, value: 100 });
    expect(bars[1]).toEqual({ index: 1, start: 100, end: 70, value: -30 });
    expect(bars[2]).toEqual({ index: 2, start: 0, end: 70, value: 70, isTotal: true });
    expect(bars[3]).toEqual({ index: 3, start: 70, end: 90, value: 20 });
    expect(bars[4]).toEqual({ index: 4, start: 0, end: 90, value: 90, isTotal: true });
  });

  it('carries prior sum across interior nulls and ignores nulls in summaryStats', () => {
    const cum = cumulative({ x: [0, 1, 2, 3, 4], series: [{ id: 'a', y: [null, 10, null, 5, undefined] }] });
    expect(cum.series[0].y).toEqual([null, 10, 10, 15, 15]);
    expect('comparison' in cum.series[0]).toBe(false);
    expect(summaryStats([null, 10, undefined, 20, 30])).toEqual({
      latest: 30,
      min: 10,
      max: 30,
      mean: 20,
      count: 3
    });
    expect(summaryStats([null, undefined])).toEqual({ latest: null, min: null, max: null, mean: null, count: 0 });
  });

  // Failure mode: cumulative() leaves comparison un-accumulated so dashed prior line diverges from running sum.
  it('accumulates comparison series alongside y in cumulative()', () => {
    const cum = cumulative({
      x: [0, 1, 2, 3],
      series: [{ id: 'rev', y: [10, 20, null, 5], comparison: [null, 4, null, 6] }]
    });
    expect(cum.series[0].y).toEqual([10, 30, 30, 35]);
    expect(cum.series[0].comparison).toEqual([null, 4, 4, 10]);
  });

  it('bins values inclusively on upper boundary and handles flat equal inputs', () => {
    const bins = binValues([0, 25, 50, 100], { count: 2, min: 0, max: 100 });
    expect(bins).toEqual([
      { from: 0, to: 50, count: 2 },
      { from: 50, to: 100, count: 2 }
    ]);
    expect(binValues([7, 7, 7])).toEqual([{ from: 7, to: 7, count: 3 }]);
  });

  // Failure mode: IEEE-754 (0.9999999999999999 / (1/7) === 7) overflows bins[idx], or NaN count/thresholds corrupt bins.
  it('clamps IEEE-754 upper-edge bin index and sanitizes NaN count and non-finite/duplicate thresholds', () => {
    const bins = binValues([0, 0.9999999999999999, 1], { count: 7, min: 0, max: 1 });
    expect(bins).toHaveLength(7);
    expect(bins[0].count).toBe(1);
    expect(bins[6].count).toBe(2);

    expect(binValues([1, 2, 3, 4], { count: Number.NaN })).toHaveLength(2);
    expect(binValues([1, 2, 3, 4], { count: -3 })).toHaveLength(2);
    expect(binValues([5, 15, 25], { thresholds: [Number.NaN, 20, 0, 20, Number.POSITIVE_INFINITY, 30] })).toEqual([
      { from: 0, to: 20, count: 2 },
      { from: 20, to: 30, count: 1 }
    ]);
    expect(binValues([1, 2], { thresholds: [Number.NaN, Number.POSITIVE_INFINITY] })).toEqual([]);
  });

  // Failure mode: non-finite values in waterfallLayout poison running sum for all subsequent bars and totals.
  it('ignores non-finite values in waterfallLayout without poisoning subsequent running totals', () => {
    const bars = waterfallLayout([100, Number.NaN, 50, Number.POSITIVE_INFINITY, 0], [4]);
    expect(bars).toEqual([
      { index: 0, start: 0, end: 100, value: 100 },
      { index: 1, start: 100, end: 100, value: 0 },
      { index: 2, start: 100, end: 150, value: 50 },
      { index: 3, start: 150, end: 150, value: 0 },
      { index: 4, start: 0, end: 150, value: 150, isTotal: true }
    ]);
  });

  // Failure mode: Math.min(...arr) overflows the JS call stack on >65k arrays.
  it('computes minMaxFinite in a single pass over 80k values while skipping non-finite entries', () => {
    const big = new Float64Array(80_000);
    for (let i = 0; i < big.length; i++) big[i] = i - 40_000;
    big[10] = Number.NaN;
    big[20] = Number.POSITIVE_INFINITY;
    expect(minMaxFinite(big)).toEqual([-40_000, 39_999]);
    expect(minMaxFinite([Number.NaN, Number.NEGATIVE_INFINITY])).toBeNull();
  });
});

describe('arc', () => {
  it('skips non-positive values so zero stray SVG paths are emitted', () => {
    const slices = arcSlices([0, -5, 40, 60], { radius: 100 });
    expect(slices.map((s) => s.index)).toEqual([2, 3]);
    expect(slices[0].share).toBeCloseTo(0.4, 6);
    expect(slices[1].share).toBeCloseTo(0.6, 6);
  });

  it('draws two 180-degree arcs for a single 100% slice and full ring so SVG A never collapses', () => {
    const slices = arcSlices([100], { radius: 100, innerRadius: 0.5 });
    expect(slices).toHaveLength(1);
    expect((slices[0].path.match(/A /g) ?? []).length).toBe(4);

    const ring = ringArc(100, 100, 50);
    expect(ring.ratio).toBe(1);
    expect((ring.fill.match(/A /g) ?? []).length).toBe(2);

    const zeroGauge = semiGaugeArc(-10, 0, 100, 50);
    expect(zeroGauge.ratio).toBe(0);
    expect(zeroGauge.fill).toBe('');
  });
});

describe('cartesian domain, per-axis formatting, and render XSS boundary', () => {
  // Failure mode: resolveYDomain clips dashed comparison lines or floats zero-anchored bar axes off zero.
  it('includes comparison values in resolveYDomain and keeps zero baseline pinned when pad > 0', () => {
    const cmp: SeriesSpec = { id: 'rev', y: [140, 180], comparison: [120, 195] };
    expect(resolveYDomain([cmp], [0, 1])).toEqual([120, 195]);
    const barDom = resolveYDomain([{ id: 'vol', y: [390, 550] }], [0, 1], undefined, { includeZero: true, pad: 0.06 });
    expect(barDom).toEqual([0, 583]);
    expect(resolveYDomain([{ id: 'ln', y: [10, 110] }], [0, 1], undefined, { pad: 0.06 })).toEqual([4, 116]);
  });

  // Failure mode: formatTipVal formats right-axis Samples with left-axis formatY or drops right-axis %.
  it('resolves formatTipVal per axis: formatTooltipValue -> formatRightY -> yAxes[id].format -> formatY', () => {
    const samples: SeriesSpec = { id: 'vol', label: 'Samples', yAxisId: 'right', y: [510] };
    const cvr: SeriesSpec = { id: 'cvr', label: 'Conversion', yAxisId: 'conv', y: [4.2] };
    const avg: SeriesSpec = { id: 'avg', label: 'Average', yAxisId: 'left', y: [2.3] };
    const base: FormatTipOptions = {
      rightKey: 'right',
      formatY: (v) => `${v.toFixed(1)}s`,
      formatRightY: (v) => String(Math.round(v)),
      yAxes: { conv: { format: (v) => `${Number(v).toFixed(1)}%` } }
    };
    expect(formatTipVal(base, 510, samples)).toBe('510');
    expect(formatTipVal(base, 4.2, cvr)).toBe('4.2%');
    expect(formatTipVal(base, 2.3, avg)).toBe('2.3s');
    expect(formatTipVal({ ...base, formatTooltipValue: (v, s) => `${s.id}=${v}` }, 510, samples)).toBe('vol=510');
  });

  // Failure mode: SSR LineChart renderer lets raw HTML tags or javascript: CSS payloads pass unescaped.
  it('escapes HTML/attribute payloads and rejects unsafe CSS colors in SSR LineChart', async () => {
    const xss = `<img src=x onerror="alert(1)">`;
    const badCol = `red;background:url(javascript:alert(1))`;
    const server = await createServer({
      configFile: false,
      logLevel: 'silent',
      appType: 'custom',
      plugins: [svelte({ hot: false, emitCss: false })],
      resolve: { conditions: ['node', 'svelte'] }
    });
    try {
      const [{ render }, { default: LineChart }] = await Promise.all([
        server.ssrLoadModule('svelte/server'),
        server.ssrLoadModule('/src/lib/svelte/charts/LineChart.svelte')
      ]);
      const out: string = render(LineChart, {
        props: {
          width: 500,
          showReadout: true,
          showStats: true,
          data: {
            x: [1, 2],
            series: [
              {
                id: 's',
                label: xss,
                color: badCol,
                colorMode: 'threshold',
                y: [10, 20],
                comparison: [8, 15],
                comparisonLabel: xss
              }
            ]
          },
          xAxis: { label: xss },
          yAxis: { label: xss },
          zones: [{ from: 10, to: 15, label: xss, color: badCol }],
          thresholds: [{ value: 15, label: xss, color: badCol }],
          annotations: [{ kind: 'vertical', x: 1.5, label: xss, color: badCol }],
          formatX: () => xss,
          formatY: () => xss
        }
      }).body;
      expect(out).not.toContain('<img');
      expect(out).not.toContain('javascript:');
      expect(out).toContain('&lt;img src=x onerror=');
    } finally {
      await server.close();
    }
  });

  // Failure mode: binValues counts out-of-range points when min===max, and semiGaugeArc/ringArc leak NaN into SVG paths on non-finite input.
  it('counts only exact matches when binValues min===max and guards non-finite gauge arc inputs', () => {
    expect(binValues([1, 5, 5, 10], { min: 5, max: 5 })).toEqual([{ from: 5, to: 5, count: 2 }]);
    expect(binValues([1, 2, 3], { min: 5, max: 5 })).toEqual([{ from: 5, to: 5, count: 0 }]);

    for (const res of [
      semiGaugeArc(Number.NaN, 0, 100, 40),
      semiGaugeArc(50, Number.NaN, 100, 40),
      ringArc(Number.NaN, 100, 40),
      ringArc(50, Number.NaN, 40)
    ]) {
      expect(res.ratio).toBe(0);
      expect(res.fill).toBe('');
      expect(res.track).not.toContain('NaN');
    }
  });
});
