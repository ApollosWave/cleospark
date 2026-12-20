import { describe, expect, it } from 'vitest';

import { assignAnnotationLanes } from '../../src/lib/core/annotations.js';
import { createLinearScale } from '../../src/lib/core/scales.js';
import { classifyThreshold, thresholdGradientStops } from '../../src/lib/core/thresholds.js';
import type { AnnotationSpec, SeriesSpec, ThresholdSpec } from '../../src/lib/core/types.js';

const baseSeries: SeriesSpec = { id: 'cpu', y: [50, 85, 96] };

describe('thresholds', () => {
  it('evaluates above (>=) and below (<=) boundaries and picks most severe matching threshold', () => {
    const specs: ThresholdSpec[] = [
      { value: 80, direction: 'above', color: '#d97706' },
      { value: 95, direction: 'above', color: '#dc2626' },
      { value: 20, direction: 'below', color: '#0284c7' }
    ];
    expect(classifyThreshold(79.9, null, specs, '#16a34a', baseSeries)).toBe('#16a34a');
    expect(classifyThreshold(80, null, specs, '#16a34a', baseSeries)).toBe('#d97706');
    expect(classifyThreshold(95, null, specs, '#16a34a', baseSeries)).toBe('#dc2626');
    expect(classifyThreshold(20, null, specs, '#16a34a', baseSeries)).toBe('#0284c7');
  });

  it('prefers classifyBand callback when provided', () => {
    const specs: ThresholdSpec[] = [
      {
        value: 50,
        classifyBand: (v, prev) => (prev !== null && v > prev ? '#ef4444' : '#0f766e')
      }
    ];
    expect(classifyThreshold(60, 50, specs, '#334155', baseSeries)).toBe('#ef4444');
    expect(classifyThreshold(40, 50, specs, '#334155', baseSeries)).toBe('#0f766e');
  });

  it('normalizes gradient stop offsets strictly inside 0..100 for inverted SVG Y range', () => {
    const yScale = createLinearScale([0, 100], [200, 0]);
    const stops = thresholdGradientStops([{ value: 80, direction: 'above', color: '#dc2626' }], yScale, '#0f766e');
    expect(stops[0]).toEqual({ offset: 0, color: '#dc2626' });
    expect(stops[1]).toEqual({ offset: 20, color: '#dc2626' });
    expect(stops[2]).toEqual({ offset: 20, color: '#0f766e' });
    expect(stops[3]).toEqual({ offset: 100, color: '#0f766e' });
    for (const stop of stops) {
      expect(stop.offset).toBeGreaterThanOrEqual(0);
      expect(stop.offset).toBeLessThanOrEqual(100);
    }
  });

  // Failure mode: thresholdGradientStops filters out classifyBand-only thresholds (no color field), returning flat baseColor.
  it('emits multi-color gradient stops for classifyBand-only thresholds and skips non-finite values', () => {
    const yScale = createLinearScale([0, 100], [200, 0]);
    const stops = thresholdGradientStops(
      [
        { value: Number.NaN, color: '#000' },
        { value: 50, classifyBand: (v) => (v >= 50 ? '#c93b3b' : '#078d4e') }
      ],
      yScale,
      '#13acf0'
    );
    expect(stops).toEqual([
      { offset: 0, color: '#c93b3b' },
      { offset: 50, color: '#c93b3b' },
      { offset: 50, color: '#078d4e' },
      { offset: 100, color: '#078d4e' }
    ]);
  });
});

describe('annotations', () => {
  it('assigns non-overlapping vertical label lanes deterministically when X coords collide', () => {
    const xScale = (v: number | Date | string) => Number(v);
    const items: AnnotationSpec[] = [
      { kind: 'horizontal', value: 50, label: 'ignored' },
      { kind: 'vertical', x: 100, label: 'Deploy A', style: 'dashed' },
      { kind: 'vertical', x: 120, label: 'Deploy B', style: 'solid' },
      { kind: 'vertical', x: 140, label: 'Deploy C' },
      { kind: 'vertical', x: 220, label: 'Deploy D' }
    ];
    const placed = assignAnnotationLanes(items, xScale, 400, 88);
    expect(placed.map((p) => p.label)).toEqual(['Deploy A', 'Deploy B', 'Deploy C', 'Deploy D']);
    expect(placed.map((p) => p.lane)).toEqual([0, 1, 2, 0]);
    expect(placed[0].xPct).toBe(25);
    expect(placed[0].style).toBe('dashed');
    expect(placed[1].style).toBe('solid');
  });
});
