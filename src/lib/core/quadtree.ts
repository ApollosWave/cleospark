import { isFin } from './num.js';

export interface QuadPoint {
  x: number;
  y: number;
  seriesIndex: number;
  pointIndex: number;
}

export interface QuadtreeIndex {
  findNearest(qx: number, qy: number, widthPx?: number, heightPx?: number, radiusPx?: number): QuadPoint | null;
}

type QuadNode = [x0: number, y0: number, x1: number, y1: number, b: QuadPoint[] | null, c: QuadNode[] | null];

const mk = (x0: number, y0: number, x1: number, y1: number): QuadNode => [x0, y0, x1, y1, [], null];
const cIdx = (n: QuadNode, x: number, y: number): number =>
  (x >= (n[0] + n[2]) / 2 ? 1 : 0) + (y >= (n[1] + n[3]) / 2 ? 2 : 0);

function insert(n: QuadNode, pt: QuadPoint, depth: number): void {
  if (n[5]) {
    insert(n[5][cIdx(n, pt.x, pt.y)], pt, depth + 1);
    return;
  }
  const b = n[4]!;
  if (!b.length || depth >= 24 || (b[0].x === pt.x && b[0].y === pt.y)) {
    b.push(pt);
    return;
  }
  const mx = (n[0] + n[2]) / 2;
  const my = (n[1] + n[3]) / 2;
  const c = [mk(n[0], n[1], mx, my), mk(mx, n[1], n[2], my), mk(n[0], my, mx, n[3]), mk(mx, my, n[2], n[3])];
  n[5] = c;
  n[4] = null;
  for (const e of b) insert(c[cIdx(n, e.x, e.y)], e, depth + 1);
  insert(c[cIdx(n, pt.x, pt.y)], pt, depth + 1);
}

export function createQuadtree(points: ReadonlyArray<QuadPoint>): QuadtreeIndex {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  const valid: QuadPoint[] = [];
  for (const p of points) {
    if (!isFin(p.x + p.y)) continue;
    valid.push(p);
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  if (!valid.length) return { findNearest: () => null };

  const spanX = maxX - minX;
  const spanY = maxY - minY;
  const root = mk(minX, minY, spanX ? maxX : minX + 1, spanY ? maxY : minY + 1);
  for (const p of valid) insert(root, p, 0);

  return {
    findNearest(qx, qy, w, h, rad) {
      const sx = w !== undefined && spanX > 0 ? w / spanX : 1;
      const sy = h !== undefined && spanY > 0 ? h / spanY : 1;
      let best: QuadPoint | null = null;
      let bestSq = rad !== undefined ? rad * rad : Infinity;

      const visit = (n: QuadNode): void => {
        const dx = Math.max(n[0] - qx, 0, qx - n[2]) * sx;
        const dy = Math.max(n[1] - qy, 0, qy - n[3]) * sy;
        if (dx * dx + dy * dy > bestSq) return;
        if (n[4]) {
          for (const p of n[4]) {
            const dSq = ((p.x - qx) * sx) ** 2 + ((p.y - qy) * sy) ** 2;
            if (dSq < bestSq || (dSq === bestSq && !best)) {
              bestSq = dSq;
              best = p;
            }
          }
          return;
        }
        const first = cIdx(n, qx, qy);
        visit(n[5]![first]);
        for (let i = 0; i < 4; i++) if (i !== first) visit(n[5]![i]);
      };
      visit(root);
      return best;
    }
  };
}

export function bisectNearestX(xs: ReadonlyArray<number>, target: number, tol?: number): number | null {
  const n = xs.length;
  if (!n || !isFin(target)) return null;
  let lo = 0;
  let hi = n;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (xs[mid] < target) lo = mid + 1;
    else hi = mid;
  }
  const best = !lo ? 0 : lo >= n ? n - 1 : target - xs[lo - 1] <= xs[lo] - target ? lo - 1 : lo;
  return tol !== undefined && Math.abs(xs[best] - target) > tol ? null : best;
}
