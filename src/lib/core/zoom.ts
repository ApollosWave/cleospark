import { clamp } from './num.js';
import type { ZoomRange } from './types.js';

export const normalizeZoomDrag = (a: number, b: number, minPx = 4): readonly [number, number] | null =>
  Number.isFinite(a - b) && Math.abs(b - a) >= minPx ? (a <= b ? [a, b] : [b, a]) : null;

export function clampZoomRange(r: ZoomRange, b: ZoomRange): ZoomRange {
  const lo = Math.min(b[0], b[1]);
  const hi = Math.max(b[0], b[1]);
  return [clamp(Math.min(r[0], r[1]), lo, hi), clamp(Math.max(r[0], r[1]), lo, hi)];
}

export const advanceFollowLive = (
  prev: ZoomRange | null,
  prevMax: number,
  nextMax: number,
  follow: boolean
): ZoomRange | null => {
  const d = nextMax - prevMax;
  return prev && follow && d > 0 ? [prev[0] + d, prev[1] + d] : prev;
};
