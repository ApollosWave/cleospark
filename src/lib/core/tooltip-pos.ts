import { clamp } from './num.js';
import type { Rect, Size } from './types.js';

export interface TooltipPlacement {
  left: number;
  top: number;
  flippedX: boolean;
  flippedY: boolean;
}

const bound = (v: number, lo: number, hi: number): number => (hi < lo ? lo : clamp(v, lo, hi));

export function computeTooltipPosition(a: Rect, s: Size, b: Rect, pad = 8): TooltipPlacement {
  const maxL = b.left + b.width - s.width - pad;
  const maxT = b.top + b.height - s.height - pad;
  let left = a.left + a.width + pad;
  const flippedX = left > maxL;
  if (flippedX) left = a.left - s.width - pad;
  let top = a.top;
  const flippedY = top > maxT;
  if (flippedY) top = a.top + a.height - s.height - (a.height ? 0 : pad);
  return { left: bound(left, b.left + pad, maxL), top: bound(top, b.top + pad, maxT), flippedX, flippedY };
}
