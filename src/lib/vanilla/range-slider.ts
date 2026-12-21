import { safeColor } from '../core/escape.js';
import { clamp, isFin, minMaxFinite } from '../core/num.js';
import { SERIES_COLORS } from '../core/palette.js';
import { buildAreaPath, buildLinePath } from '../core/path.js';
import { createLinearScale, inferXScaleType, toEpochMs } from '../core/scales.js';
import { formatUtcTick } from '../core/ticks.js';
import type { ColumnarData, SyncGroup, XDatum, ZoomRange } from '../core/types.js';
import { clampZoomRange } from '../core/zoom.js';
import { ensureRangeSliderStyles } from './range-slider-styles.js';

export interface MountRangeSliderOptions {
  data: ColumnarData;
  zoomRange?: ZoomRange | null;
  sync?: SyncGroup;
  height?: number;
  minFraction?: number;
  step?: number;
  color?: string;
  theme?: 'light' | 'dark';
  locale?: string;
  timeZone?: string;
  formatX?: (value: XDatum) => string;
  showReset?: boolean;
  hint?: string;
  ariaLabel?: string;
  className?: string;
  onZoomChange?: (range: ZoomRange | null) => void;
}

export interface RangeSliderHandle {
  update(next: MountRangeSliderOptions): void;
  setZoom(range: ZoomRange | null): void;
  reset(): void;
  destroy(): void;
}

type DragKind = 'start' | 'end' | 'pan' | 'brush';

const SVG_NS = 'http://www.w3.org/2000/svg';
let uid = 0;

const mk = <K extends keyof HTMLElementTagNameMap>(
  doc: Document,
  tag: K,
  cls?: string,
  text?: string
): HTMLElementTagNameMap[K] => {
  const n = doc.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
};

export function mountRangeSlider(el: HTMLElement, init: MountRangeSliderOptions): RangeSliderHandle {
  const doc = el.ownerDocument;
  ensureRangeSliderStyles(el);

  const id = `cs-rs-${++uid}`;
  let opts = init;
  let zoomRange: ZoomRange | null = init.zoomRange ?? null;
  let xType = inferXScaleType(init.data.x);
  let xNums: number[] = [];
  let bounds: readonly [number, number] = [0, 1];
  let span = 0;
  let dead = false;
  let group: SyncGroup | undefined;
  let unsub: (() => void) | null = null;
  let stopDrag: (() => void) | null = null;
  const ac = new AbortController();
  const sig = { signal: ac.signal };

  const root = mk(doc, 'div', 'cs-root cs-rs');
  root.setAttribute('role', 'group');

  const track = mk(doc, 'div', 'cs-rs-track');
  track.setAttribute('role', 'presentation');

  const svg = doc.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'cs-rs-svg');
  svg.setAttribute('viewBox', '0 0 100 100');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('aria-hidden', 'true');
  const areaPath = doc.createElementNS(SVG_NS, 'path');
  areaPath.setAttribute('fill-opacity', '0.14');
  areaPath.setAttribute('stroke', 'none');
  const linePath = doc.createElementNS(SVG_NS, 'path');
  linePath.setAttribute('fill', 'none');
  linePath.setAttribute('stroke-width', '1.5');
  linePath.setAttribute('vector-effect', 'non-scaling-stroke');
  svg.append(areaPath, linePath);

  const curL = mk(doc, 'div', 'cs-rs-curtain cs-rs-left');
  const curR = mk(doc, 'div', 'cs-rs-curtain cs-rs-right');
  curL.setAttribute('aria-hidden', 'true');
  curR.setAttribute('aria-hidden', 'true');

  const win = mk(doc, 'div', 'cs-rs-win');
  win.setAttribute('role', 'presentation');
  win.dataset.handle = 'pan';

  const makeHandle = (side: 'start' | 'end', label: string): HTMLButtonElement => {
    const b = mk(doc, 'button', `cs-rs-handle cs-rs-h-${side}`);
    b.type = 'button';
    b.dataset.handle = side;
    b.setAttribute('role', 'slider');
    b.setAttribute('aria-label', label);
    const grip = mk(doc, 'span', 'cs-rs-grip');
    grip.setAttribute('aria-hidden', 'true');
    b.append(grip);
    return b;
  };
  const hStart = makeHandle('start', 'Zoom start');
  const hEnd = makeHandle('end', 'Zoom end');

  track.append(svg, curL, curR, win, hStart, hEnd);

  const bar = mk(doc, 'div', 'cs-rs-bar');
  const boundsEl = mk(doc, 'span', 'cs-rs-bounds');
  const metaEl = mk(doc, 'span', 'cs-rs-meta');
  const resetBtn = mk(doc, 'button', 'cs-rs-reset', 'Reset range');
  resetBtn.type = 'button';
  bar.append(boundsEl, metaEl);
  root.append(track, bar);
  el.replaceChildren(root);

  const minFrac = (): number => clamp(opts.minFraction ?? 0.05, 0.01, 0.9);
  const snapStep = (): number => (opts.step && isFin(opts.step) && opts.step > 0 ? opts.step : 0);
  const snapVal = (v: number): number => {
    const st = snapStep();
    return st ? clamp(bounds[0] + Math.round((v - bounds[0]) / st) * st, bounds[0], bounds[1]) : v;
  };
  const activeRange = (): ZoomRange => (zoomRange ? clampZoomRange(zoomRange, bounds) : [bounds[0], bounds[1]]);
  const zoomed = (a: ZoomRange): boolean =>
    zoomRange !== null && span > 0 && (a[0] - bounds[0] > span * 0.005 || bounds[1] - a[1] > span * 0.005);

  const fmtBound = (v: number): string => {
    const raw: XDatum = xType === 'band' ? (opts.data.x[Math.round(v)] ?? v) : xType === 'time' ? new Date(v) : v;
    if (opts.formatX) return opts.formatX(raw);
    if (xType === 'band') return String(raw);
    if (xType === 'time') return formatUtcTick(v, span, opts.locale, opts.timeZone);
    return Number.isInteger(v) ? String(v) : v.toFixed(1);
  };

  const syncView = (): void => {
    const a = activeRange();
    const isZ = zoomed(a);
    const lp = span > 0 ? clamp(((a[0] - bounds[0]) / span) * 100, 0, 100) : 0;
    const rp = span > 0 ? clamp(((a[1] - bounds[0]) / span) * 100, lp, 100) : 100;
    curL.style.width = `${lp}%`;
    curR.style.width = `${100 - rp}%`;
    win.style.left = `${lp}%`;
    win.style.width = `${Math.max(0, rp - lp)}%`;
    win.classList.toggle('is-pan', isZ);
    hStart.style.left = `${lp}%`;
    hEnd.style.left = `${rp}%`;
    const t0 = fmtBound(a[0]);
    const t1 = fmtBound(a[1]);
    for (const [btn, val, txt] of [
      [hStart, a[0], t0],
      [hEnd, a[1], t1]
    ] as const) {
      btn.setAttribute('aria-valuemin', String(bounds[0]));
      btn.setAttribute('aria-valuemax', String(bounds[1]));
      btn.setAttribute('aria-valuenow', String(val));
      btn.setAttribute('aria-valuetext', txt);
    }
    boundsEl.textContent = `${t0} to ${t1}`;
    if (isZ && (opts.showReset ?? true)) {
      if (metaEl.firstChild !== resetBtn) metaEl.replaceChildren(resetBtn);
    } else {
      metaEl.textContent = opts.hint ?? 'Drag handles or brush chart to zoom';
    }
  };

  const syncData = (): void => {
    root.className = `cs-root cs-rs ${opts.className ?? ''}`.trim();
    if (opts.theme === 'dark') root.setAttribute('data-theme', 'dark');
    else root.removeAttribute('data-theme');
    root.setAttribute('aria-label', opts.ariaLabel ?? 'Zoom range slider');
    track.style.height = `${Math.max(28, opts.height ?? 44)}px`;

    xType = inferXScaleType(opts.data.x);
    xNums = xType === 'band' ? opts.data.x.map((_, i) => i) : opts.data.x.map(toEpochMs);
    bounds = minMaxFinite(xNums) ?? [0, 1];
    span = Math.max(0, bounds[1] - bounds[0]);

    const primary = opts.data.series.find((s) => s.visible !== false) ?? opts.data.series[0];
    const stroke = safeColor(opts.color ?? primary?.color, SERIES_COLORS[0]);
    let line = '';
    let area = '';
    if (primary && xNums.length >= 2 && span > 0) {
      const yBnd = minMaxFinite(primary.y);
      if (yBnd) {
        const pad = yBnd[1] === yBnd[0] ? 1 : (yBnd[1] - yBnd[0]) * 0.12;
        const xSc = createLinearScale(bounds, [0, 100]);
        const ySc = createLinearScale([yBnd[0] - pad, yBnd[1] + pad], [92, 10]);
        const xs = xNums.map((v) => xSc(v));
        const ys = primary.y.map((v) => (isFin(v) ? ySc(v) : null));
        const pOpts = { curve: primary.curve ?? 'monotone' };
        line = buildLinePath(xs, ys, pOpts);
        area = buildAreaPath(xs, ys, 100, pOpts);
      }
    }
    svg.style.display = line ? '' : 'none';
    areaPath.setAttribute('d', area);
    areaPath.setAttribute('fill', stroke);
    linePath.setAttribute('d', line);
    linePath.setAttribute('stroke', stroke);
    syncView();
  };

  const commit = (next: ZoomRange | null, emitSync = true): void => {
    let out: ZoomRange | null = next;
    if (out && span > 0) {
      let clamped = clampZoomRange(out, bounds);
      const st = snapStep();
      if (st) {
        let lo = snapVal(clamped[0]);
        let hi = snapVal(clamped[1]);
        if (hi - lo < st) {
          hi = Math.min(bounds[1], lo + st);
          lo = Math.max(bounds[0], hi - st);
        }
        clamped = [lo, hi];
        out = lo <= bounds[0] && hi >= bounds[1] ? null : clamped;
      } else {
        const nearFull = clamped[0] - bounds[0] <= span * 0.004 && bounds[1] - clamped[1] <= span * 0.004;
        out = nearFull ? null : clamped;
      }
    }
    zoomRange = out;
    syncView();
    opts.onZoomChange?.(out);
    if (emitSync && opts.sync?.syncZoom) opts.sync.setZoom(out, id);
  };

  const bindSync = (): void => {
    if (opts.sync === group) return;
    unsub?.();
    unsub = null;
    group = opts.sync;
    if (!group) return;
    const syncRef = group;
    unsub = syncRef.subscribe((st) => {
      if (dead || st.sourceId === id || !syncRef.syncZoom) return;
      zoomRange = st.zoomRange;
      syncView();
    });
  };

  const beginDrag = (kind: DragKind, e: PointerEvent): void => {
    if (e.button !== 0 || span <= 0) return;
    e.preventDefault();
    e.stopPropagation();
    stopDrag?.();
    const rect = track.getBoundingClientRect();
    if (rect.width <= 0) return;
    const cur = activeRange();
    const mode: DragKind = kind === 'pan' && !zoomed(cur) ? 'brush' : kind;
    root.classList.add('is-dragging');
    const startX = e.clientX;
    const st = snapStep();
    const mf = minFrac();
    const minSpan = st ? Math.max(st, Math.ceil((span * mf) / st) * st) : span * mf;
    const toDom = (cx: number): number => bounds[0] + clamp((cx - rect.left) / rect.width, 0, 1) * span;
    const anchor = toDom(startX);

    const onMove = (ev: PointerEvent): void => {
      const dx = ((ev.clientX - startX) / rect.width) * span;
      if (mode === 'start') {
        commit([clamp(cur[0] + dx, bounds[0], cur[1] - minSpan), cur[1]]);
      } else if (mode === 'end') {
        commit([cur[0], clamp(cur[1] + dx, cur[0] + minSpan, bounds[1])]);
      } else if (mode === 'pan') {
        const w = st ? Math.max(st, snapVal(cur[1]) - snapVal(cur[0])) : cur[1] - cur[0];
        const lo = clamp(snapVal(cur[0] + dx), bounds[0], bounds[1] - w);
        commit([lo, lo + w]);
      } else {
        const pt = toDom(ev.clientX);
        if (Math.abs(pt - anchor) >= minSpan * 0.5) {
          const lo = Math.min(anchor, pt);
          const hi = Math.max(anchor, pt);
          commit([lo, Math.max(hi, Math.min(bounds[1], lo + minSpan))]);
        }
      }
    };
    const onUp = (): void => {
      root.classList.remove('is-dragging');
      stopDrag = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
    stopDrag = onUp;
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const onHandleKey = (side: 'start' | 'end', e: KeyboardEvent): void => {
    if (span <= 0) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      commit(null);
      return;
    }
    const rawStep = span * (e.shiftKey ? 0.15 : 0.05);
    const st = snapStep();
    const mf = minFrac();
    const step = st ? Math.max(st, Math.round(rawStep / st) * st) : rawStep;
    const minSpan = st ? Math.max(st, Math.ceil((span * mf) / st) * st) : span * mf;
    const [lo, hi] = activeRange();
    let next: ZoomRange | null = null;
    if (e.key === 'ArrowLeft') {
      next =
        side === 'start'
          ? [clamp(lo - step, bounds[0], hi - minSpan), hi]
          : [lo, clamp(hi - step, lo + minSpan, bounds[1])];
    } else if (e.key === 'ArrowRight') {
      next =
        side === 'start'
          ? [clamp(lo + step, bounds[0], hi - minSpan), hi]
          : [lo, clamp(hi + step, lo + minSpan, bounds[1])];
    } else if (e.key === 'Home') {
      next = side === 'start' ? [bounds[0], hi] : [lo, Math.min(bounds[1], lo + minSpan)];
    } else if (e.key === 'End') {
      next = side === 'start' ? [Math.max(bounds[0], hi - minSpan), hi] : [lo, bounds[1]];
    }
    if (next) {
      e.preventDefault();
      commit(next);
    }
  };

  track.addEventListener('pointerdown', (e) => beginDrag('brush', e), sig);
  track.addEventListener('dblclick', () => commit(null), sig);
  win.addEventListener('pointerdown', (e) => beginDrag('pan', e), sig);
  hStart.addEventListener('pointerdown', (e) => beginDrag('start', e), sig);
  hEnd.addEventListener('pointerdown', (e) => beginDrag('end', e), sig);
  hStart.addEventListener('keydown', (e) => onHandleKey('start', e), sig);
  hEnd.addEventListener('keydown', (e) => onHandleKey('end', e), sig);
  resetBtn.addEventListener('click', () => commit(null), sig);

  syncData();
  bindSync();

  return {
    update(next: MountRangeSliderOptions): void {
      if (dead) return;
      opts = next;
      if (next.zoomRange !== undefined) zoomRange = next.zoomRange;
      syncData();
      bindSync();
    },
    setZoom(range: ZoomRange | null): void {
      if (!dead) commit(range, true);
    },
    reset(): void {
      if (!dead) commit(null, true);
    },
    destroy(): void {
      if (dead) return;
      dead = true;
      stopDrag?.();
      ac.abort();
      unsub?.();
      unsub = null;
      el.innerHTML = '';
    }
  };
}
