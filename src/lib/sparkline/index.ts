import { escapeHtml, safeColor } from '../core/escape.js';
import { fmtCoord } from '../core/num.js';
import {
  computeSparkline,
  DEFAULT_SPARKLINE_COMPARISON_STROKE,
  DEFAULT_SPARKLINE_STROKE,
  snapX,
  type SparklineGeometry,
  type SparklineHandle,
  type SparklineHoverPoint,
  type SparklineOptions
} from '../core/presets/sparkline.js';

export { computeSparkline, snapX };
export type { SparklineGeometry, SparklineHandle, SparklineHoverPoint, SparklineOptions };

const ok = (v: number | null | undefined): v is number => typeof v === 'number' && Number.isFinite(v);

function toSvg(o: SparklineOptions, g: SparklineGeometry, interactive = false): string {
  const sw = o.strokeWidth ?? 1.5;
  const s = safeColor(o.stroke, DEFAULT_SPARKLINE_STROKE);
  const c = safeColor(o.comparisonStroke, DEFAULT_SPARKLINE_COMPARISON_STROKE);
  const pa = (cls: string, d: string, k: string, a = ''): string =>
    d ? `<path class="${cls}"${a} d="${d}" stroke="${k}" fill="none" stroke-width="${sw}"/>` : '';
  const fa = ' stroke-dasharray="2 3" opacity="0.55"';
  const guide = interactive
    ? `<line class="cs-spark-crosshair" y1="0" y2="${g.h}" stroke="${c}" ` +
      'stroke-dasharray="2 2" style="display:none"/>' +
      `<circle class="cs-spark-hover-dot" r="2.5" fill="${s}" style="display:none"/>`
    : '';
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" class="cs-spark" width="${g.w}" height="${g.h}" ` +
    `viewBox="0 0 ${g.w} ${g.h}" role="img" aria-label="${escapeHtml(o.ariaLabel ?? 'Sparkline')}">` +
    (g.b !== null
      ? `<line class="cs-spark-baseline" x1="0" y1="${g.b}" x2="${g.w}" y2="${g.b}" stroke="${c}" opacity="0.35"/>`
      : '') +
    pa('cs-spark-comparison', g.c, c, ` data-role="comparison"${fa}`) +
    pa('cs-spark-comparison', g.r, c, ` data-role="remaining"${fa}`) +
    pa('cs-spark-elapsed', g.e, s) +
    (g.dot ? `<circle class="cs-spark-dot" cx="${g.dot[0]}" cy="${g.dot[1]}" r="${sw}" fill="${s}"/>` : '') +
    `${guide}</svg>`
  );
}

export const renderSparklineSVG = (o: SparklineOptions): string => toSvg(o, computeSparkline(o));

export function mountSparkline(el: HTMLElement, init: SparklineOptions): SparklineHandle {
  let o = init;
  let g: SparklineGeometry;
  let svg: SVGSVGElement | null = null;
  let ln: Element | null = null;
  let dt: Element | null = null;
  let ro: ResizeObserver | null = null;
  let mw = 0;

  const show = (e: Element | null, v: boolean): void => {
    if (e) (e as HTMLElement).style.display = v ? '' : 'none';
  };
  const render = (): void => {
    const a = !o.compact && o.width === undefined && mw > 0 ? { ...o, width: mw } : o;
    g = computeSparkline(a);
    el.innerHTML = toSvg(a, g, !o.compact && o.crosshair !== false);
    svg = el.querySelector('svg');
    ln = el.querySelector('.cs-spark-crosshair');
    dt = el.querySelector('.cs-spark-hover-dot');
  };
  const onMove = (ev: PointerEvent): void => {
    if (!svg || !g.xPx.length) return;
    const rc = svg.getBoundingClientRect();
    const t = Math.max(0, Math.min(1, (ev.clientX - rc.left) / (rc.width || g.w)));
    const i = snapX(g.xs, g.xs[0] + t * (g.xs[g.xs.length - 1] - g.xs[0]));
    if (i < 0) return;
    const px = fmtCoord(g.xPx[i]);
    const py = g.yPx[i];
    if (ln) {
      ln.setAttribute('x1', px);
      ln.setAttribute('x2', px);
      show(ln, true);
    }
    show(dt, py !== null);
    if (dt && py !== null) {
      dt.setAttribute('cx', px);
      dt.setAttribute('cy', fmtCoord(py));
    }
    const rv = o.values[i];
    const rcV = o.comparison?.[i];
    o.onHover?.({
      index: i,
      x: o.x?.[i] ?? i,
      value: ok(rv) ? rv : null,
      comparison: ok(rcV) ? rcV : null,
      px: g.xPx[i],
      py
    });
  };
  const onLeave = (): void => {
    show(ln, false);
    show(dt, false);
    o.onHover?.(null);
  };
  const bindRO = (): void => {
    if (o.compact || o.width !== undefined || typeof ResizeObserver === 'undefined') {
      ro?.disconnect();
      ro = null;
    } else if (!ro) {
      ro = new ResizeObserver(([e]) => {
        const w = e?.contentRect.width;
        if (w && w !== mw) {
          mw = w;
          render();
        }
      });
      ro.observe(el);
    }
  };

  render();
  el.addEventListener('pointermove', onMove);
  el.addEventListener('pointerleave', onLeave);
  bindRO();

  return {
    update(next: SparklineOptions): void {
      o = next;
      bindRO();
      render();
    },
    destroy(): void {
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerleave', onLeave);
      ro?.disconnect();
      ro = null;
      el.innerHTML = '';
    }
  };
}
