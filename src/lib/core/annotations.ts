import { isFin } from './num.js';
import type { AnnotationSpec, XDatum } from './types.js';

export interface VerticalAnnotationPlacement {
  index: number;
  xPct: number;
  label: string;
  color?: string;
  style: 'dashed' | 'solid';
  lane: number;
}

export function assignAnnotationLanes(
  annotations: ReadonlyArray<AnnotationSpec>,
  xScale: (v: XDatum) => number,
  chartWidthPx: number,
  minGapPx = 88
): VerticalAnnotationPlacement[] {
  const items: Array<[number, VerticalAnnotationPlacement]> = [];
  annotations.forEach((a, i) => {
    if (a.kind !== 'vertical') return;
    const xPx = xScale(a.x);
    if (!isFin(xPx)) return;
    const p: VerticalAnnotationPlacement = {
      index: i,
      xPct: chartWidthPx > 0 ? (xPx / chartWidthPx) * 100 : 0,
      label: a.label ?? '',
      style: a.style ?? 'dashed',
      lane: 0
    };
    if (a.color !== undefined) p.color = a.color;
    items.push([xPx, p]);
  });

  items.sort((a, b) => a[0] - b[0] || a[1].index - b[1].index);
  const ends: number[] = [];
  for (const [xPx, p] of items) {
    let lane = ends.findIndex((e) => xPx - e >= minGapPx);
    if (lane < 0) lane = ends.push(xPx) - 1;
    else ends[lane] = xPx;
    p.lane = lane;
  }
  return items.map(([, p]) => p).sort((a, b) => a.index - b.index);
}
