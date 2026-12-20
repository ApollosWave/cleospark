import { clamp, minMaxFinite } from '../core/num.js';
import { DEFAULT_WIDTH_PX, buildPlotLayout } from '../core/plot-model.js';
import type { PlotLayout } from '../core/plot-model.js';
import { bisectNearestX, createQuadtree } from '../core/quadtree.js';
import type { QuadPoint, QuadtreeIndex } from '../core/quadtree.js';
import { toEpochMs } from '../core/scales.js';
import { buildPointContext, buildSliceContext } from '../core/tooltip-context.js';
import type { ChartHandle, ChartSpec, SyncGroup, SyncState, TooltipContext, XDatum, ZoomRange } from '../core/types.js';
import { advanceFollowLive, clampZoomRange, normalizeZoomDrag } from '../core/zoom.js';
import { renderPlotHtml } from '../ssr/html.js';
import { createPortalTooltip } from './tooltip.js';

let uid = 0;

const maxNumX = (x: ReadonlyArray<XDatum>): number | null => {
  const b = minMaxFinite(x.map(toEpochMs));
  return b ? b[1] : null;
};

const mkDiv = (className: string): HTMLDivElement =>
  Object.assign(document.createElement('div'), { className, hidden: true });

export function createChartController(el: HTMLElement, initialSpec: ChartSpec): ChartHandle {
  const id = initialSpec.id ?? `cs-${++uid}`;
  const tip = createPortalTooltip(el);
  const ac = new AbortController();
  let spec = initialSpec;
  let zoom: ZoomRange | null = initialSpec.zoomRange ?? null;
  let width = Math.round(el.getBoundingClientRect().width) || DEFAULT_WIDTH_PX;
  let prevMax = maxNumX(initialSpec.data.x);
  let dead = false;
  let m: PlotLayout;
  let quad: QuadtreeIndex | null = null;
  let quadKey = '';
  let plot: HTMLElement | null = null;
  let cross: HTMLDivElement | null = null;
  let brush: HTMLDivElement | null = null;
  let dragStart: number | null = null;
  let dragPid: number | null = null;
  let activeIdx: number | null = null;
  let lastSyncedX: XDatum | null = null;
  let group: SyncGroup | undefined;
  let unsub: (() => void) | null = null;

  const plotRect = (): DOMRect | null => {
    const r = plot && plot.getBoundingClientRect();
    return r && r.width > 0 ? r : null;
  };

  const hide = (): void => {
    activeIdx = null;
    if (cross) cross.hidden = true;
    tip.hide();
  };

  const leave = (emit: boolean): void => {
    hide();
    if (spec.onHover) spec.onHover(null);
    if (emit && group && group.syncTooltips) group.setCursor(null, id);
  };

  const capture = (rel: boolean, pid: number): void => {
    try {
      const fn = plot && (rel ? plot.releasePointerCapture : plot.setPointerCapture);
      if (fn) fn.call(plot, pid);
    } catch {
      /* Synthetic pointer events may not hold capture. */
    }
  };

  const clearBrush = (): void => {
    if (brush) brush.hidden = true;
    if (dragPid !== null) capture(true, dragPid);
    dragStart = dragPid = null;
  };

  const render = (): void => {
    const active = { ...spec, zoomRange: zoom };
    m = buildPlotLayout(active, width);
    quad = activeIdx = null;
    quadKey = '';
    el.innerHTML = renderPlotHtml(active, m);
    plot = el.querySelector('.cs-plot');
    if (plot) {
      cross = mkDiv('cs-crosshair');
      brush = mkDiv('cs-brush');
      plot.append(cross, brush);
    } else cross = brush = null;
  };

  const showAt = (idx: number, ctx: TooltipContext, emit: boolean, mx?: number, my?: number): void => {
    if (!plot || !cross) return;
    activeIdx = idx;
    const xPct = m.xc[idx];
    const r = plot.getBoundingClientRect();
    cross.style.left = `${xPct}%`;
    cross.hidden = false;
    tip.show(ctx, mx ?? r.left + (xPct / 100) * r.width, my ?? r.top + r.height / 2, spec);
    if (spec.onHover) spec.onHover(ctx);
    if (emit && group && group.syncTooltips) group.setCursor(spec.data.x[m.xi[idx]], id);
  };

  const showSlice = (idx: number, emit: boolean, mx?: number, my?: number): void => {
    const ctx = buildSliceContext(spec.data.x, m.vis, m.xi[idx]);
    if (ctx) showAt(idx, ctx, emit, mx, my);
  };

  const hoverDatum = (x: XDatum | null): void => {
    if (dead) return;
    if (m.empty || x === null) {
      leave(false);
      return;
    }
    const idx = m.xSc
      ? bisectNearestX(m.xn, toEpochMs(x), group ? group.tolerance : undefined)
      : m.xi.findIndex((i) => String(spec.data.x[i]) === String(x));
    if (idx === null || idx < 0) {
      hide();
      return;
    }
    showSlice(idx, false);
  };

  const applyZoom = (next: ZoomRange | null, emit: boolean): void => {
    if (dead) return;
    zoom = next && m.xb ? clampZoomRange(next, m.xb) : next;
    render();
    hide();
    if (spec.onZoomChange) spec.onZoomChange(zoom);
    if (emit && group && group.syncZoom) group.setZoom(zoom, id);
  };

  const bindSync = (): void => {
    const s = spec.sync;
    if (s === group) return;
    if (unsub) unsub();
    unsub = null;
    group = s;
    if (!s) return;
    lastSyncedX = s.getState().x;
    unsub = s.subscribe((st: SyncState) => {
      if (dead || st.sourceId === id) {
        lastSyncedX = st.x;
        return;
      }
      const zr = st.zoomRange;
      if (s.syncZoom && !(zr === zoom || (zr && zoom && zr[0] === zoom[0] && zr[1] === zoom[1]))) {
        applyZoom(zr, false);
      }
      const sx = st.x;
      if (
        s.syncTooltips &&
        !(sx === lastSyncedX || (sx instanceof Date && lastSyncedX instanceof Date && +sx === +lastSyncedX))
      ) {
        lastSyncedX = sx;
        hoverDatum(sx);
      }
    });
  };

  const on = <K extends keyof HTMLElementEventMap>(t: K, fn: (e: HTMLElementEventMap[K]) => void): void =>
    el.addEventListener(t, fn, { signal: ac.signal });

  on('pointermove', (e) => {
    const r = !m.empty ? plotRect() : null;
    if (!r || r.height <= 0) return;
    const px = e.clientX - r.left;
    if (dragStart !== null && brush) {
      const drag = normalizeZoomDrag(dragStart, px, 0);
      if (drag) {
        const l = Math.max(0, drag[0]);
        brush.style.left = `${l}px`;
        brush.style.width = `${Math.max(0, Math.min(r.width, drag[1]) - l)}px`;
        brush.hidden = false;
      }
      return hide();
    }
    if (spec.hoverMode === 'point') {
      const qk = `${r.width}x${r.height}`;
      if (!quad || quadKey !== qk) {
        const pts: QuadPoint[] = [];
        m.sd.forEach(({ ys }, s) => {
          m.xc.forEach((x, i) => {
            if (ys[i] !== null) {
              pts.push({ x: (x / 100) * r.width, y: (ys[i]! / 100) * r.height, seriesIndex: s, pointIndex: i });
            }
          });
        });
        quad = createQuadtree(pts);
        quadKey = qk;
      }
      const pt = quad.findNearest(px, e.clientY - r.top, undefined, undefined, 28);
      if (!pt) return hide();
      const ctx = buildPointContext(spec.data.x, m.sd[pt.seriesIndex].s, m.xi[pt.pointIndex], pt.seriesIndex);
      if (ctx) showAt(pt.pointIndex, ctx, true, e.clientX, e.clientY);
    } else {
      const idx = bisectNearestX(m.xc, (px / r.width) * 100);
      if (idx === null) return hide();
      showSlice(idx, true, e.clientX, e.clientY);
    }
  });
  on('pointerdown', (e) => {
    const r = !m.empty && spec.zoomable !== false && !e.button ? plotRect() : null;
    if (!r) return;
    dragStart = e.clientX - r.left;
    dragPid = e.pointerId;
    capture(false, dragPid);
  });
  on('pointerup', (e) => {
    if (dragStart === null) return;
    const start = dragStart;
    const r = plotRect();
    clearBrush();
    const drag = r && m.xb && normalizeZoomDrag(start, e.clientX - r.left, 4);
    if (!drag) return;
    const u0 = clamp(drag[0] / r.width, 0, 1);
    const u1 = clamp(drag[1] / r.width, 0, 1);
    if (m.xSc) applyZoom([m.xSc.invert(u0 * 100), m.xSc.invert(u1 * 100)], true);
    else if (m.xi.length > 1) {
      const n = m.xi.length - 1;
      applyZoom([m.xi[Math.floor(u0 * n)], m.xi[Math.ceil(u1 * n)]], true);
    }
  });
  on('pointercancel', () => {
    clearBrush();
    hide();
  });
  on('pointerleave', () => dragStart === null && leave(true));
  on('dblclick', () => spec.zoomable !== false && applyZoom(null, true));
  on('keydown', (e) => {
    const k = e.key;
    if (k === 'Escape') {
      if (dragStart !== null) clearBrush();
      else if (zoom !== null) applyZoom(null, true);
      else if (activeIdx !== null) leave(true);
      return;
    }
    const last = m.xi.length - 1;
    if (m.empty || last < 0) return;
    const d = k === 'ArrowRight' ? 1 : k === 'ArrowLeft' ? -1 : 0;
    const next = d
      ? activeIdx === null
        ? d > 0
          ? 0
          : last
        : clamp(activeIdx + d, 0, last)
      : k === 'Home'
        ? 0
        : k === 'End'
          ? last
          : -1;
    if (next >= 0) {
      e.preventDefault();
      showSlice(next, true);
    }
  });

  let ro: ResizeObserver | null = null;
  if (typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver((es) => {
      const nw = Math.round(es[0] ? es[0].contentRect.width : 0);
      if (!dead && nw > 0 && nw !== width) {
        width = nw;
        render();
      }
    });
    ro.observe(el);
  }
  render();
  bindSync();

  return {
    update(next): void {
      if (dead) return;
      const nextMax = maxNumX(next.data.x);
      if (next.zoomRange !== undefined) zoom = next.zoomRange;
      else if (next.followLive && prevMax !== null && nextMax !== null) {
        zoom = advanceFollowLive(zoom, prevMax, nextMax, true);
      }
      prevMax = nextMax;
      spec = next;
      bindSync();
      render();
      hide();
    },
    resetZoom(): void {
      if (dead) return;
      clearBrush();
      applyZoom(null, true);
    },
    setHover: hoverDatum,
    destroy(): void {
      if (dead) return;
      dead = true;
      clearBrush();
      ac.abort();
      if (ro) ro.disconnect();
      if (unsub) unsub();
      unsub = null;
      tip.destroy();
    }
  };
}
