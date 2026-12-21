import { describe, expect, it } from 'vitest';

import { escapeAttr, escapeHtml, safeColor } from '../../src/lib/core/escape.js';
import { deltaPct, formatDelta, formatSI, formatValue } from '../../src/lib/core/format.js';
import { fromRows } from '../../src/lib/core/from-rows.js';
import { easeOutCubic, interpolateNumbers, shouldReduceMotion } from '../../src/lib/core/motion.js';
import { SERIES_COLORS, STATUS_COLORS, seriesColor } from '../../src/lib/core/palette.js';
import { createSyncGroup } from '../../src/lib/core/sync.js';
import { buildPointContext, buildSliceContext } from '../../src/lib/core/tooltip-context.js';
import { computeTooltipPosition } from '../../src/lib/core/tooltip-pos.js';
import type { SeriesSpec } from '../../src/lib/core/types.js';

describe('format', () => {
  it('formats integer minorUnits cents without IEEE-754 float division drift', () => {
    expect(formatValue(1999, { kind: 'currency', currency: 'USD', minorUnits: true })).toBe('$19.99');
    expect(formatValue(-105, { kind: 'currency', currency: 'USD', minorUnits: true })).toBe('-$1.05');
    expect(formatValue(-50, { kind: 'currency', currency: 'USD', minorUnits: true })).toBe('-$0.50');
    expect(formatValue(982720, { kind: 'currency', currency: 'USD', minorUnits: true })).toBe('$9,827.20');
  });

  it('preserves 4 decimals for FX rates and returns null on zero previous deltaPct', () => {
    expect(formatValue(1.0842, { kind: 'fx', decimals: 4 })).toBe('1.0842');
    expect(deltaPct(10, 0)).toBeNull();
    expect(deltaPct(null, 10)).toBeNull();
    expect(deltaPct(114, 100)).toBeCloseTo(14, 6);
    expect(formatDelta(14)).toBe('↗ 14%');
    expect(formatDelta(-10)).toBe('↘ 10%');
    expect(formatDelta(null)).toBe('—');
    expect(formatSI(262_100)).toBe('262.1k');
    expect(formatSI(1_250_000_000, 2)).toBe('1.25B');
    expect(formatSI(187_700_000)).toBe('187.7M');
  });

  // Failure mode: formatSI(-0.01, 1) formats negative values rounding to zero as '-0'.
  it('normalizes negative values rounding to zero in formatSI', () => {
    expect(formatSI(-0.01, 1)).toBe('0');
    expect(formatSI(-0.004, 2)).toBe('0');
    expect(formatSI(-0.06, 1)).toBe('-0.1');
  });

  // Failure mode: formatSI(999950) emits '1000k' instead of promoting to '1M', and minorUnits hardcodes 2 decimals for JPY/KWD.
  it('promotes SI units on rounding rollover and respects ISO-4217 minor unit digits for JPY and KWD', () => {
    expect(formatSI(999_950, 1)).toBe('1M');
    expect(formatSI(-999_950, 1)).toBe('-1M');
    expect(formatSI(999.96, 1)).toBe('1k');
    expect(formatValue(1500, { kind: 'currency', currency: 'JPY', minorUnits: true })).toBe('¥1,500');
    expect(formatValue(-500, { kind: 'currency', currency: 'JPY', minorUnits: true })).toBe('-¥500');
    expect(formatValue(12345, { kind: 'currency', currency: 'KWD', minorUnits: true })).toContain('12.345');
  });
});

describe('tooltip-pos', () => {
  it('flips left and top and clamps inside boundary pad when anchor is near bottom-right corner', () => {
    const placed = computeTooltipPosition(
      { left: 790, top: 290, width: 0, height: 0 },
      { width: 120, height: 60 },
      { left: 0, top: 0, width: 800, height: 300 },
      8
    );
    expect(placed.flippedX).toBe(true);
    expect(placed.flippedY).toBe(true);
    expect(placed.left).toBe(662);
    expect(placed.top).toBe(222);

    const clamped = computeTooltipPosition(
      { left: 2, top: 2, width: 0, height: 0 },
      { width: 120, height: 60 },
      { left: 0, top: 0, width: 100, height: 50 },
      8
    );
    expect(clamped.left).toBe(8);
    expect(clamped.top).toBe(8);
  });
});

describe('sync, motion, fromRows', () => {
  it('broadcasts cursor and zoom updates and honors unsubscribe and disabled flags', () => {
    const sync = createSyncGroup({ syncZoom: false, syncTooltips: true, tolerance: 5 });
    const seen: Array<unknown> = [];
    const unsub = sync.subscribe((s) => seen.push(s));
    sync.setCursor(42, 'chart-a');
    sync.setZoom([10, 20], 'chart-a');
    unsub();
    sync.setCursor(99, 'chart-b');

    expect(seen).toEqual([{ x: 42, sourceId: 'chart-a', zoomRange: null }]);
    expect(sync.getState()).toEqual({ x: 99, sourceId: 'chart-b', zoomRange: null });
    expect(sync.tolerance).toBe(5);
  });

  it('interpolates mismatched arrays safely and returns false for matchMedia in Node SSR', () => {
    expect(interpolateNumbers([0], [10, 20], 0.5)).toEqual([5, 20]);
    expect(easeOutCubic(0)).toBe(0);
    expect(easeOutCubic(1)).toBe(1);
    expect(easeOutCubic(0.5)).toBeCloseTo(0.875, 6);
    expect(shouldReduceMotion()).toBe(false);
  });

  it('converts row objects into ColumnarData in one pass preserving series metadata', () => {
    const rows = [
      { ts: '2025-01-01', rev: 100, cost: 40 },
      { ts: '2025-01-02', rev: null, cost: 55 }
    ];
    const out = fromRows(rows, {
      x: (r) => r.ts,
      series: [
        { id: 'rev', label: 'Revenue', y: (r) => r.rev, color: '#0f766e', kind: 'area' },
        { id: 'cost', y: (r) => r.cost }
      ]
    });
    expect(out.x).toEqual(['2025-01-01', '2025-01-02']);
    expect(out.series[0]).toEqual({
      id: 'rev',
      label: 'Revenue',
      y: [100, null],
      color: '#0f766e',
      kind: 'area'
    });
    expect(out.series[1]).toEqual({ id: 'cost', y: [40, 55] });
  });
});

describe('escape, palette, and tooltip-context', () => {
  // Failure mode: safeColor rejects var(--token, #hex) fallbacks or permits CSS injection tokens.
  it('shares escapeAttr with escapeHtml and validates var(--token, #hex) in safeColor', () => {
    expect(escapeAttr).toBe(escapeHtml);
    expect(safeColor('var(--cs-good, #078d4e)', '#000')).toBe('var(--cs-good, #078d4e)');
    expect(safeColor('var(--cs-series-1)', '#000')).toBe('var(--cs-series-1)');
    expect(safeColor('var(--cs-good, url(javascript:alert(1)))', '#000')).toBe('#000');
    expect(safeColor('red;background:url(evil)', '#000')).toBe('#000');
  });

  // Failure mode: seriesColor fails on negative/out-of-range indices or leaks unsafe explicit colors.
  it('wraps seriesColor modulo 8, sanitizes explicit colors, and exposes theme-synced status tokens', () => {
    expect(SERIES_COLORS).toHaveLength(8);
    expect(seriesColor(0)).toBe('var(--cs-series-1, #13acf0)');
    expect(seriesColor(8)).toBe('var(--cs-series-1, #13acf0)');
    expect(seriesColor(-1)).toBe('var(--cs-series-8, #475569)');
    expect(seriesColor(Number.NaN)).toBe('var(--cs-series-1, #13acf0)');
    expect(seriesColor(2, '#d94e28')).toBe('#d94e28');
    expect(seriesColor(2, 'javascript:alert(1)')).toBe('var(--cs-series-3, #0d9488)');
    expect(STATUS_COLORS).toEqual({
      good: 'var(--cs-good, #078d4e)',
      warn: 'var(--cs-warn, #f59e0b)',
      poor: 'var(--cs-poor, #c93b3b)',
      unknown: 'var(--cs-axis, #94a3b8)'
    });
  });

  // Failure mode: tooltip context leaks Infinity/NaN points or drops default palette colors when series.color is unset.
  it('filters non-finite values and supplies default colors in buildSliceContext and buildPointContext', () => {
    const x = ['2025-01-01', '2025-01-02'];
    const series: SeriesSpec[] = [
      { id: 'rev', label: 'Revenue', y: [120, Number.POSITIVE_INFINITY], comparison: [100, 80] },
      { id: 'err', label: 'Errors', y: [Number.NaN, 4], color: 'javascript:alert(1)' },
      { id: 'lat', y: [25, null], color: '#0d9488', comparison: [Number.NaN, 10] }
    ];

    const slice0 = buildSliceContext(x, series, 0);
    expect(slice0).not.toBeNull();
    expect(slice0?.missing).toEqual(['Errors']);
    expect(slice0?.items).toHaveLength(2);
    expect(slice0?.items[0].color).toBe('var(--cs-series-1, #13acf0)');
    expect(slice0?.items[0].comparison).toBe(100);
    expect(slice0?.items[0].deltaPct).toBeCloseTo(20, 6);
    expect(slice0?.items[1].color).toBe('#0d9488');
    expect(slice0?.items[1].comparison).toBeNull();
    expect(slice0?.items[1].deltaPct).toBeNull();

    const slice1 = buildSliceContext(x, series, 1);
    expect(slice1?.missing).toEqual(['Revenue', 'lat']);
    expect(slice1?.items).toHaveLength(1);
    expect(slice1?.items[0].color).toBe('var(--cs-series-2, #10b981)');

    expect(buildSliceContext(x, series, -1)).toBeNull();
    expect(buildSliceContext(x, series, 2)).toBeNull();
    expect(buildSliceContext(x, series, 0.5)).toBeNull();

    const pt = buildPointContext(x, series[0], 0, 0);
    expect(pt).toEqual({
      mode: 'point',
      x: '2025-01-01',
      y: 120,
      series: series[0],
      pointIndex: 0,
      color: 'var(--cs-series-1, #13acf0)',
      comparison: 100,
      deltaPct: 20
    });
    expect(buildPointContext(x, series[0], 1, 0)).toBeNull();
    expect(buildPointContext(x, series[1], 0, 1)).toBeNull();
    expect(buildPointContext(x, series[1], 1, 1)?.color).toBe('var(--cs-series-2, #10b981)');
  });
});
