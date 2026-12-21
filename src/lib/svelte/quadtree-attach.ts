import { clamp, isFin } from '../core/num.js';
import { createQuadtree } from '../core/quadtree.js';
import type { QuadPoint } from '../core/quadtree.js';
import { buildPointContext } from '../core/tooltip-context.js';
import type { SeriesSpec } from '../core/types.js';
import type { ChartContext } from './context.svelte.js';

export function attachQuadtree(
  ctx: ChartContext,
  getSeries?: () => ReadonlyArray<SeriesSpec>,
  getRadius?: () => number
) {
  return (node: HTMLElement) => {
    const el = ctx.plotEl ?? node;
    ctx.registerQuadtree(true);
    let rafId: number | null = null;
    let lx = 0;
    let ly = 0;
    let cKey = '';
    let cData: unknown = null;
    let cTree: ReturnType<typeof createQuadtree> | null = null;
    const resolve = () => {
      rafId = null;
      const w = ctx.plotWidth;
      const h = ctx.plotHeight;
      if (!w || !h) return;
      const r = el.getBoundingClientRect();
      const px = lx - r.left;
      const py = ly - r.top;
      const src = getSeries?.() ?? ctx.visibleSeries;
      const key = `${w}|${h}|${ctx.xDomain}|${ctx.yDomain}|${src.length}`;
      if (cKey !== key || cData !== ctx.data) {
        cKey = key;
        cData = ctx.data;
        const pts: QuadPoint[] = [];
        const xPx = ctx.xNums.map((v) => (ctx.xScale(v) / 100) * w);
        src.forEach((s, si) => {
          if (!ctx.isSeriesVisible(s.id)) return;
          const yS = ctx.getYScale(s.yAxisId);
          xPx.forEach((x, pi) => {
            const yv = s.y[pi];
            if (isFin(yv)) pts.push({ x, y: (yS(yv) / 100) * h, seriesIndex: si, pointIndex: pi });
          });
        });
        cTree = createQuadtree(pts);
      }
      const hit = cTree!.findNearest(
        px,
        py,
        undefined,
        undefined,
        getRadius?.() ?? Math.max(48, w / Math.max(1, ctx.data.x.length - 1))
      );
      const spec = hit && src[hit.seriesIndex];
      const pt = spec ? buildPointContext(ctx.data.x, spec, hit.pointIndex, ctx.seriesIndexOf(spec)) : null;
      ctx.setHover(pt?.x ?? null, pt, pt ? [clamp(px, 0, w), clamp(py, 0, h)] : undefined);
    };
    const onMove = (e: PointerEvent) => {
      if ((e.buttons & 1) !== 0 || ctx.hoverMode !== 'point') return;
      lx = e.clientX;
      ly = e.clientY;
      rafId ??= requestAnimationFrame(resolve);
    };
    const stop = () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      rafId = null;
    };
    el.addEventListener('pointermove', onMove, { passive: true });
    el.addEventListener('pointerleave', stop);
    return () => {
      ctx.registerQuadtree(false);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerleave', stop);
      stop();
    };
  };
}
