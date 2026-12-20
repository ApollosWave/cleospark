import { describe, expect, it } from 'vitest';

import {
  createBandScale,
  createLinearScale,
  createLogScale,
  createScale,
  createTimeScale,
  inferXScaleType,
  resolveXIndices,
  resolveYDomain,
  toEpochMs
} from '../../src/lib/core/scales.js';
import { formatUtcTick, logTicks, niceTicks, timeTicks } from '../../src/lib/core/ticks.js';
import type { SeriesSpec } from '../../src/lib/core/types.js';

describe('scales', () => {
  it('maps zero-span linear and time domains to range midpoint instead of NaN/Infinity', () => {
    const lin = createLinearScale([42, 42], [200, 0]);
    expect(lin(42)).toBe(100);
    expect(Number.isFinite(lin(99))).toBe(true);
    expect(lin.invert(100)).toBe(42);

    const t = Date.UTC(2025, 0, 1);
    const time = createTimeScale([t, t], [0, 400]);
    expect(time(t)).toBe(200);
    expect(time.invert(200)).toBe(t);
  });

  it('clamps descending Y ranges without flipping bounds', () => {
    const scale = createLinearScale([0, 100], [200, 0], { clamp: true });
    expect(scale(-50)).toBe(200);
    expect(scale(150)).toBe(0);
    expect(scale.invert(-20)).toBe(100);
    expect(scale.invert(250)).toBe(0);
  });

  it('throws RangeError when log scale domain includes zero, negative, or NaN bounds', () => {
    expect(() => createLogScale([0, 100], [200, 0])).toThrow(RangeError);
    expect(() => createLogScale([-10, 100], [200, 0])).toThrow(RangeError);
    expect(() => createLogScale([1, 0], [200, 0])).toThrow(RangeError);
    expect(() => createLogScale([Number.NaN, 100], [200, 0])).toThrow(RangeError);

    const log = createLogScale([1, 1000], [300, 0]);
    expect(log(10)).toBeCloseTo(200, 6);
    expect(log.invert(100)).toBeCloseTo(100, 6);
    expect(createLogScale([10, 10], [300, 0])(10)).toBe(150);
  });

  it('computes symmetric band positions and handles unknown keys cleanly', () => {
    const band = createBandScale(['Q1', 'Q2', 'Q3', 'Q4'], [0, 400], 0.2);
    expect(band.step).toBe(100);
    expect(band.bandwidth).toBe(80);
    expect(band('Q1')).toBe(10);
    expect(band('Q4')).toBe(310);
    expect(Number.isNaN(band('missing'))).toBe(true);
  });

  it('expands softMin/softMax only when data exceeds bound while honoring hard min/max', () => {
    const s = (y: Array<number | null>): SeriesSpec => ({ id: 'a', y });
    expect(resolveYDomain([s([10, 50])], [0, 1], { softMin: 0, softMax: 100 })).toEqual([0, 100]);
    expect(resolveYDomain([s([-5, 140])], [0, 1], { softMin: 0, softMax: 100 })).toEqual([-5, 140]);
    expect(resolveYDomain([s([-5, 140])], [0, 1], { min: 0, max: 100 })).toEqual([0, 100]);
    expect(resolveYDomain([s([10, 20]), s([30, 40])], [0, 1], undefined, { stacked: true })).toEqual([0, 60]);
    expect(
      resolveYDomain([s([10, 20]), s([30, 40])], [0, 1], undefined, { stacked: true, stackMode: 'percent' })
    ).toEqual([0, 100]);
  });

  it('converts Date, number, and ISO strings with toEpochMs and filters zoom X indices', () => {
    const d = new Date('2025-03-01T00:00:00Z');
    expect(toEpochMs(d)).toBe(d.getTime());
    expect(toEpochMs(1234)).toBe(1234);
    expect(toEpochMs('2025-03-01T00:00:00Z')).toBe(d.getTime());

    const xs = ['2025-01-01T00:00:00Z', '2025-01-02T00:00:00Z', '2025-01-03T00:00:00Z'];
    const z0 = Date.parse('2025-01-01T12:00:00Z');
    const z1 = Date.parse('2025-01-03T00:00:00Z');
    expect(resolveXIndices(xs, [z0, z1], 'time')).toEqual([1, 2]);
    expect(resolveXIndices(['a', 'b', 'c', 'd'], [1, 2], 'band')).toEqual([1, 2]);
  });

  // Failure mode: resolveYDomain drops un-tagged primary series when yAxis has an explicit id (e.g. 'left'), collapsing domain to [0, 1].
  it('matches defaultAxisId in resolveYDomain without leaking secondary axes', () => {
    const primary: SeriesSpec = { id: 'rev', y: [10, 50] };
    const secondary: SeriesSpec = { id: 'rate', yAxisId: 'right', y: [500, 900] };
    expect(resolveYDomain([primary, secondary], [0, 1], { id: 'left' }, { defaultAxisId: 'left' })).toEqual([10, 50]);
    expect(resolveYDomain([primary, secondary], [0, 1], { id: 'right' }, { defaultAxisId: 'left' })).toEqual([
      500, 900
    ]);
    expect(resolveYDomain([primary], [0, 1], { id: 'default' })).toEqual([10, 50]);
    expect(resolveYDomain([primary], [0, 1], { id: 'right' }, { defaultAxisId: 'left' })).toEqual([0, 1]);
  });

  // Failure mode: inferXScaleType misclassifies categorical strings as time or ignores explicit override; createScale mishandles log/time.
  it('infers band/time/linear X scale types and dispatches createScale cleanly', () => {
    expect(inferXScaleType(['Q1', 'Q2', 'Q3'])).toBe('band');
    expect(inferXScaleType(['2025-01-01', '2025-01-02'])).toBe('time');
    expect(inferXScaleType([new Date('2025-01-01')])).toBe('time');
    expect(inferXScaleType([1, 2, 3])).toBe('linear');
    expect(inferXScaleType([])).toBe('linear');
    expect(inferXScaleType(['Q1', 'Q2'], 'linear')).toBe('linear');

    const log = createScale('log', [1, 100], [200, 0]);
    expect(log(10)).toBeCloseTo(100, 6);
    const time = createScale('time', [0, 1000], [0, 100], { clamp: true });
    expect(time(2000)).toBe(100);
    expect(createScale(undefined, [0, 10], [0, 100])(5)).toBe(50);
  });
});

describe('ticks', () => {
  it('thins tick count when axisWidthPx is narrow to prevent label overlap', () => {
    const wide = niceTicks(0, 100, 6, 600);
    const narrow = niceTicks(0, 100, 6, 150);
    expect(wide.length).toBeGreaterThanOrEqual(4);
    expect(narrow.length).toBeLessThanOrEqual(2);
    expect(niceTicks(5, 5, 5)).toEqual([5]);
    // Regression: Math.ceil((0 - eps) / step) * step produces -0 in JS; assert positive 0.
    expect(Object.is(niceTicks(0, 10, 5)[0], 0)).toBe(true);
    expect(String(niceTicks(0, 10, 5)[0])).toBe('0');
  });

  it('formats DST transition instants in UTC by default so midnight ticks never drift', () => {
    const dstSpring = Date.UTC(2025, 2, 9, 7, 0, 0);
    expect(formatUtcTick(dstSpring, 3_600_000)).toBe('07:00');
    expect(formatUtcTick(dstSpring, 30_000)).toBe('07:00:00');
    expect(formatUtcTick(dstSpring, 86_400_000 * 10)).toBe('Mar 9');
    expect(formatUtcTick(dstSpring, 86_400_000 * 200)).toBe('Mar 2025');
  });

  // Failure mode: niceTicks collapses to a single tick or unrounded endpoints at narrow widths (< 216) or breaks on NaN.
  it('steps down niceTicks cleanly at narrow widths and handles non-finite count or axisWidthPx', () => {
    expect(niceTicks(0.25, 6.25, 5, 210)).toEqual([2.5, 5]);
    expect(niceTicks(2, 11, 5, 200)).toEqual([5, 10]);
    expect(niceTicks(1, 1.8, 5, 210)).toEqual([1, 1.5]);
    expect(niceTicks(0.4, 1.4, 5, 200)).toEqual([0.5, 1]);
    expect(niceTicks(0, 10, Number.NaN, Number.NaN)).toEqual([0, 2.5, 5, 7.5, 10]);
    expect(niceTicks(0, 10, Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY)).toEqual([0, 2.5, 5, 7.5, 10]);
  });

  // Failure mode: log axes using linear niceTicks emit non-logarithmic ticks or fail on sub-decade / wide-decade ranges.
  it('generates clean decade and 1-2-5 logTicks within maxCount and rejects non-positive domains', () => {
    expect(logTicks(1, 1000, 6)).toEqual([1, 10, 100, 1000]);
    expect(logTicks(1, 10, 6)).toEqual([1, 2, 5, 10]);
    expect(logTicks(0.01, 100, 6)).toEqual([0.01, 0.1, 1, 10, 100]);
    expect(logTicks(2, 8, 6)).toEqual([2, 5]);
    const wide = logTicks(1, 1e10, 6);
    expect(wide.length).toBeGreaterThanOrEqual(2);
    expect(wide.length).toBeLessThanOrEqual(6);
    expect(wide.every((v) => Number.isInteger(Math.log10(v)))).toBe(true);
    expect(logTicks(3, 4.5, 6).length).toBeGreaterThanOrEqual(2);
    expect(logTicks(0, 100)).toEqual([]);
    expect(logTicks(-5, 10)).toEqual([]);
    expect(logTicks(10, 10)).toEqual([10]);
  });

  // Failure mode: decimal niceTicks on epoch ms emits arbitrary off-hour timestamps like 03:46:40Z instead of UTC boundaries.
  it('aligns timeTicks to clean UTC hour, day, month, and year boundaries', () => {
    const day0 = Date.UTC(2025, 0, 1, 0, 0, 0);
    const day1 = Date.UTC(2025, 0, 2, 0, 0, 0);
    const hourly = timeTicks(day0, day1, 5);
    expect(hourly).toEqual([
      Date.UTC(2025, 0, 1, 0),
      Date.UTC(2025, 0, 1, 6),
      Date.UTC(2025, 0, 1, 12),
      Date.UTC(2025, 0, 1, 18),
      Date.UTC(2025, 0, 2, 0)
    ]);

    const year0 = Date.UTC(2025, 0, 1);
    const year1 = Date.UTC(2026, 0, 1);
    const quarterly = timeTicks(year0, year1, 5);
    expect(quarterly).toEqual([
      Date.UTC(2025, 0, 1),
      Date.UTC(2025, 3, 1),
      Date.UTC(2025, 6, 1),
      Date.UTC(2025, 9, 1),
      Date.UTC(2026, 0, 1)
    ]);

    const multiYear = timeTicks(Date.UTC(2020, 0, 1), Date.UTC(2030, 0, 1), 6);
    expect(multiYear.length).toBeGreaterThanOrEqual(2);
    expect(multiYear.every((t) => new Date(t).getUTCMonth() === 0 && new Date(t).getUTCDate() === 1)).toBe(true);

    const narrow = timeTicks(Date.UTC(2025, 0, 1, 8, 30), Date.UTC(2025, 0, 1, 15, 30), 5, 180);
    expect(narrow.length).toBeGreaterThanOrEqual(2);
    expect(narrow.every((t) => new Date(t).getUTCMinutes() === 0 && new Date(t).getUTCSeconds() === 0)).toBe(true);
    expect(timeTicks(Number.NaN, day1)).toEqual([]);
    expect(timeTicks(day0, day0)).toEqual([day0]);
  });
});
