import { fmtCoord, isFin } from './num.js';
import type { CurveType } from './types.js';

export interface PathOpts {
  curve?: CurveType;
  connectNulls?: boolean;
}

type Pt = readonly [x: number, y: number, idx: number];

const fmt = (n: number): string => fmtCoord(n, 3);
const curveOf = (o?: PathOpts): CurveType => o?.curve ?? 'linear';

function collectRuns(xs: ReadonlyArray<number>, ys: ReadonlyArray<number | null | undefined>, opts?: PathOpts): Pt[][] {
  const bridge = Boolean(opts?.connectNulls);
  const runs: Pt[][] = [];
  let cur: Pt[] = [];
  const n = Math.min(xs.length, ys.length);
  for (let i = 0; i < n; i++) {
    const x = xs[i];
    const y = ys[i];
    if (Number.isFinite(x) && isFin(y)) {
      cur.push([x, y, i]);
    } else if (!bridge && cur.length) {
      runs.push(cur);
      cur = [];
    }
  }
  if (cur.length) runs.push(cur);
  return runs;
}

function expandStep(pts: ReadonlyArray<Pt>, curve: CurveType): Pt[] {
  if (curve !== 'step-before' && curve !== 'step-after') return [...pts];
  const out: Pt[] = [pts[0]];
  const bef = curve === 'step-before';
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    out.push(bef ? [a[0], b[1], b[2]] : [b[0], a[1], a[2]], b);
  }
  return out;
}

function monotoneTangents(pts: ReadonlyArray<Pt>): number[] {
  const n = pts.length;
  const m: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const dx = pts[i + 1][0] - pts[i][0];
    m.push(dx ? (pts[i + 1][1] - pts[i][1]) / dx : 0);
  }
  const t = [m[0]];
  for (let i = 1; i < n - 1; i++) t.push(m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2);
  t.push(m[n - 2]);
  for (let i = 0; i < n - 1; i++) {
    const mi = m[i];
    if (!mi) {
      t[i] = t[i + 1] = 0;
      continue;
    }
    const a = t[i] / mi;
    const b = t[i + 1] / mi;
    const h = a * a + b * b;
    if (h > 9) {
      const s = (3 / Math.sqrt(h)) * mi;
      t[i] = s * a;
      t[i + 1] = s * b;
    }
  }
  return t;
}

function curveCmds(pts: ReadonlyArray<Pt>, curve: CurveType): string {
  if (pts.length < 2) return '';
  if (curve === 'monotone' && pts.length > 2) {
    const tg = monotoneTangents(pts);
    return pts
      .slice(0, -1)
      .map((p, i) => {
        const q = pts[i + 1];
        const d = (q[0] - p[0]) / 3;
        return (
          `C ${fmt(p[0] + d)} ${fmt(p[1] + tg[i] * d)} ` +
          `${fmt(q[0] - d)} ${fmt(q[1] - tg[i + 1] * d)} ${fmt(q[0])} ${fmt(q[1])}`
        );
      })
      .join(' ');
  }
  const src = expandStep(pts, curve);
  let out = '';
  for (let i = 1; i < src.length; i++) out += ` L ${fmt(src[i][0])} ${fmt(src[i][1])}`;
  return out.slice(1);
}

const runLine = (pts: ReadonlyArray<Pt>, curve: CurveType): string => {
  const tail = curveCmds(pts, curve);
  return `M ${fmt(pts[0][0])} ${fmt(pts[0][1])}${tail ? ` ${tail}` : ''}`;
};

const closeFlat = (run: ReadonlyArray<Pt>, curve: CurveType, base: number): string =>
  `${runLine(run, curve)} L ${fmt(run[run.length - 1][0])} ${fmt(base)} L ${fmt(run[0][0])} ${fmt(base)} Z`;

function splitAtZero(pts: ReadonlyArray<Pt>, z: number, pos: boolean): Pt[][] {
  const runs: Pt[][] = [];
  let cur: Pt[] = [];
  const push = (p: Pt): void => {
    const l = cur[cur.length - 1];
    if (!l || l[0] !== p[0] || l[1] !== p[1]) cur.push(p);
  };
  const flush = (): void => {
    if (cur.length >= 2 && cur.some((p) => p[1] !== z)) runs.push(cur);
    cur = [];
  };
  const cross = (a: Pt, b: Pt): Pt => [a[0] + ((z - a[1]) / (b[1] - a[1])) * (b[0] - a[0]), z, a[2]];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const aIn = pos ? a[1] < z : a[1] > z;
    const bIn = pos ? b[1] < z : b[1] > z;
    if (aIn && bIn) {
      push(a);
      push(b);
    } else if (aIn) {
      push(a);
      push(cross(a, b));
      flush();
    } else if (bIn) {
      push(cross(a, b));
      push(b);
    } else if (a[1] === z && b[1] === z) {
      flush();
    }
  }
  flush();
  return runs;
}

export function buildLinePath(
  xs: ReadonlyArray<number>,
  ys: ReadonlyArray<number | null | undefined>,
  opts?: PathOpts
): string {
  const c = curveOf(opts);
  return collectRuns(xs, ys, opts)
    .map((r) => runLine(r, c))
    .join(' ');
}

export function buildAreaPath(
  xs: ReadonlyArray<number>,
  ys: ReadonlyArray<number | null | undefined>,
  baselineY: ReadonlyArray<number> | number,
  opts?: PathOpts
): string {
  const curve = curveOf(opts);
  const parts: string[] = [];
  for (const run of collectRuns(xs, ys, opts)) {
    if (run.length < 2) continue;
    if (typeof baselineY === 'number') {
      parts.push(closeFlat(run, curve, baselineY));
    } else {
      const rev: Pt[] = [...run].reverse().map((p) => [p[0], baselineY[p[2]], p[2]]);
      const rc: CurveType = curve === 'step-before' ? 'step-after' : curve === 'step-after' ? 'step-before' : curve;
      parts.push(`${runLine(run, curve)} L ${fmt(rev[0][0])} ${fmt(rev[0][1])} ${curveCmds(rev, rc)} Z`);
    }
  }
  return parts.join(' ');
}

export function buildDivergingAreaPaths(
  xs: ReadonlyArray<number>,
  ys: ReadonlyArray<number | null | undefined>,
  zeroY: number,
  opts?: PathOpts
): { positive: string; negative: string } {
  const curve = curveOf(opts);
  const subC: CurveType = curve === 'step-before' || curve === 'step-after' ? 'linear' : curve;
  const exp = collectRuns(xs, ys, opts)
    .filter((r) => r.length >= 2)
    .map((r) => expandStep(r, curve));
  const side = (p: boolean): string =>
    exp
      .flatMap((r) => splitAtZero(r, zeroY, p))
      .map((s) => closeFlat(s, subC, zeroY))
      .join(' ');
  return { positive: side(true), negative: side(false) };
}

export function buildScatterPath(xs: ReadonlyArray<number>, ys: ReadonlyArray<number | null | undefined>): string {
  const out: string[] = [];
  const n = Math.min(xs.length, ys.length);
  for (let i = 0; i < n; i++) {
    const x = xs[i];
    const y = ys[i];
    if (Number.isFinite(x) && isFin(y)) {
      out.push(`M ${fmtCoord(x, 4)} ${fmtCoord(y, 4)} A0 0 0 0 1 ${fmtCoord(x + 1e-4, 4)} ${fmtCoord(y + 1e-4, 4)}`);
    }
  }
  return out.join(' ');
}
