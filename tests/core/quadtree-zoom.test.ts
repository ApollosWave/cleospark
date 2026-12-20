import { describe, expect, it } from 'vitest';

import { bisectNearestX, createQuadtree } from '../../src/lib/core/quadtree.js';
import type { QuadPoint } from '../../src/lib/core/quadtree.js';
import { advanceFollowLive, clampZoomRange, normalizeZoomDrag } from '../../src/lib/core/zoom.js';

describe('quadtree', () => {
  it('handles 50 coincident points without infinite recursion or dropped ties', () => {
    const pts: QuadPoint[] = Array.from({ length: 50 }, (_, i) => ({
      x: 10,
      y: 20,
      seriesIndex: i % 3,
      pointIndex: i
    }));
    const tree = createQuadtree(pts);
    const hit = tree.findNearest(10, 20);
    expect(hit).not.toBeNull();
    expect(hit?.x).toBe(10);
    expect(hit?.y).toBe(20);
  });

  it('respects radiusPx in pixel-scaled queries and prevents distant false hits', () => {
    const tree = createQuadtree([
      { x: 0, y: 0, seriesIndex: 0, pointIndex: 0 },
      { x: 1000, y: 10, seriesIndex: 0, pointIndex: 1 }
    ]);
    expect(tree.findNearest(500, 5, 1000, 100, 10)).toBeNull();
    expect(tree.findNearest(995, 9.8, 1000, 100, 10)?.pointIndex).toBe(1);
  });

  it('caps depth at 24 for near-coincident floating coordinates without stack overflow', () => {
    const pts: QuadPoint[] = Array.from({ length: 40 }, (_, i) => ({
      x: 1 + i * 1e-12,
      y: 2 + i * 1e-12,
      seriesIndex: 0,
      pointIndex: i
    }));
    const tree = createQuadtree(pts);
    expect(tree.findNearest(1, 2)?.pointIndex).toBe(0);
  });

  it('finds nearest sorted X via binary search and returns null outside tolerance', () => {
    const xs = [10, 20, 35, 50];
    expect(bisectNearestX(xs, 33)).toBe(2);
    expect(bisectNearestX(xs, 27.5)).toBe(1);
    expect(bisectNearestX(xs, 100, 5)).toBeNull();
    expect(bisectNearestX([], 10)).toBeNull();
  });
});

describe('zoom', () => {
  it('ignores sub-4px accidental click drags and normalizes reversed right-to-left drags', () => {
    expect(normalizeZoomDrag(100, 103.9)).toBeNull();
    expect(normalizeZoomDrag(100, 104)).toEqual([100, 104]);
    expect(normalizeZoomDrag(240, 120)).toEqual([120, 240]);
  });

  it('clamps zoom range inside bounds and preserves zoomed window when followLive is false', () => {
    expect(clampZoomRange([-10, 500], [0, 200])).toEqual([0, 200]);
    expect(advanceFollowLive([20, 80], 100, 120, false)).toEqual([20, 80]);
    expect(advanceFollowLive([20, 80], 100, 120, true)).toEqual([40, 100]);
    expect(advanceFollowLive(null, 100, 120, true)).toBeNull();
  });
});
