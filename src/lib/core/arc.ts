import { fmtCoord } from './num.js';

export interface ArcSlice {
  index: number;
  value: number;
  share: number;
  startAngle: number;
  endAngle: number;
  path: string;
  centroid: readonly [number, number];
}

const fmt = (n: number): string => fmtCoord(n, 3);

function fullRingPath(cx: number, cy: number, r: number, sweepFlag: 0 | 1): string {
  const topY = cy - r;
  const botY = cy + r;
  return (
    `M ${fmt(cx)} ${fmt(topY)} A ${fmt(r)} ${fmt(r)} 0 1 ${sweepFlag} ${fmt(cx)} ${fmt(botY)}` +
    ` A ${fmt(r)} ${fmt(r)} 0 1 ${sweepFlag} ${fmt(cx)} ${fmt(topY)} Z`
  );
}

export function arcSlices(
  values: ReadonlyArray<number>,
  opts: { radius: number; innerRadius?: number; padAngle?: number; cx?: number; cy?: number }
): ArcSlice[] {
  const positive: Array<{ index: number; value: number }> = [];
  let total = 0;
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (Number.isFinite(v) && v > 0) {
      positive.push({ index: i, value: v });
      total += v;
    }
  }
  if (total <= 0) return [];

  const rOut = opts.radius;
  const innerRatio = Math.max(0, Math.min(1, opts.innerRadius ?? 0.62));
  const rIn = rOut * innerRatio;
  const cx = opts.cx ?? 0;
  const cy = opts.cy ?? 0;
  const padAngle = opts.padAngle ?? 0;

  const slices: ArcSlice[] = [];
  let cursor = -Math.PI / 2;
  const midR = (rOut + rIn) / 2;

  for (const item of positive) {
    const share = item.value / total;
    const sweep = share * Math.PI * 2;
    const halfPad = positive.length > 1 ? Math.min(padAngle / 2, sweep / 2 - 1e-6) : 0;
    const a0 = cursor + halfPad;
    const a1 = cursor + sweep - halfPad;
    cursor += sweep;

    let path: string;
    if (positive.length === 1 || a1 - a0 >= Math.PI * 2 - 1e-9) {
      const outer = fullRingPath(cx, cy, rOut, 1);
      path = rIn > 0 ? `${outer} ${fullRingPath(cx, cy, rIn, 0)}` : outer;
    } else {
      const largeArc = a1 - a0 > Math.PI ? 1 : 0;
      const x0 = cx + Math.cos(a0) * rOut;
      const y0 = cy + Math.sin(a0) * rOut;
      const x1 = cx + Math.cos(a1) * rOut;
      const y1 = cy + Math.sin(a1) * rOut;
      if (rIn > 0) {
        const ix1 = cx + Math.cos(a1) * rIn;
        const iy1 = cy + Math.sin(a1) * rIn;
        const ix0 = cx + Math.cos(a0) * rIn;
        const iy0 = cy + Math.sin(a0) * rIn;
        path =
          `M ${fmt(x0)} ${fmt(y0)} A ${fmt(rOut)} ${fmt(rOut)} 0 ${largeArc} 1 ${fmt(x1)} ${fmt(y1)}` +
          ` L ${fmt(ix1)} ${fmt(iy1)} A ${fmt(rIn)} ${fmt(rIn)} 0 ${largeArc} 0 ${fmt(ix0)} ${fmt(iy0)} Z`;
      } else {
        path =
          `M ${fmt(cx)} ${fmt(cy)} L ${fmt(x0)} ${fmt(y0)}` +
          ` A ${fmt(rOut)} ${fmt(rOut)} 0 ${largeArc} 1 ${fmt(x1)} ${fmt(y1)} Z`;
      }
    }

    const midA = (a0 + a1) / 2;
    slices.push({
      index: item.index,
      value: item.value,
      share,
      startAngle: a0,
      endAngle: a1,
      path,
      centroid: [cx + Math.cos(midA) * midR, cy + Math.sin(midA) * midR]
    });
  }
  return slices;
}

export function semiGaugeArc(
  value: number,
  min: number,
  max: number,
  radius: number,
  cx = 0,
  cy = 0
): { track: string; fill: string; ratio: number } {
  const span = max - min;
  const raw = span === 0 ? 0 : (value - min) / span;
  const ratio = Number.isFinite(raw) ? Math.max(0, Math.min(1, raw)) : 0;
  const sx = cx - radius;
  const exTrack = cx + radius;
  const track = `M ${fmt(sx)} ${fmt(cy)} A ${fmt(radius)} ${fmt(radius)} 0 0 1 ${fmt(exTrack)} ${fmt(cy)}`;
  if (ratio <= 0) return { track, fill: '', ratio };
  const angle = Math.PI + ratio * Math.PI;
  const ex = cx + Math.cos(angle) * radius;
  const ey = cy + Math.sin(angle) * radius;
  const fill = `M ${fmt(sx)} ${fmt(cy)} A ${fmt(radius)} ${fmt(radius)} 0 0 1 ${fmt(ex)} ${fmt(ey)}`;
  return { track, fill, ratio };
}

export function ringArc(
  value: number,
  max: number,
  radius: number,
  cx = 0,
  cy = 0
): { track: string; fill: string; ratio: number } {
  const raw = max <= 0 ? 0 : value / max;
  const ratio = Number.isFinite(raw) ? Math.max(0, Math.min(1, raw)) : 0;
  const topY = cy - radius;
  const botY = cy + radius;
  const full =
    `M ${fmt(cx)} ${fmt(topY)} A ${fmt(radius)} ${fmt(radius)} 0 1 1 ${fmt(cx)} ${fmt(botY)}` +
    ` A ${fmt(radius)} ${fmt(radius)} 0 1 1 ${fmt(cx)} ${fmt(topY)}`;
  if (ratio <= 0) return { track: full, fill: '', ratio };
  if (ratio >= 1) return { track: full, fill: full, ratio };
  const angle = -Math.PI / 2 + ratio * Math.PI * 2;
  const ex = cx + Math.cos(angle) * radius;
  const ey = cy + Math.sin(angle) * radius;
  const largeArc = ratio > 0.5 ? 1 : 0;
  const fill = `M ${fmt(cx)} ${fmt(topY)} A ${fmt(radius)} ${fmt(radius)} 0 ${largeArc} 1 ${fmt(ex)} ${fmt(ey)}`;
  return { track: full, fill, ratio };
}
