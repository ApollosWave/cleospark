<script lang="ts">
  import { safeColor } from '../core/escape.js';
  import { clamp, isFin } from '../core/num.js';
  import { SERIES_COLORS } from '../core/palette.js';
  import { buildAreaPath, buildLinePath } from '../core/path.js';
  import { createLinearScale, inferXScaleType, toEpochMs } from '../core/scales.js';
  import { formatUtcTick } from '../core/ticks.js';
  import type { ColumnarData, SyncGroup, XDatum, ZoomRange } from '../core/types.js';
  import { clampZoomRange } from '../core/zoom.js';

  interface Props {
    data: ColumnarData;
    zoomRange?: ZoomRange | null;
    sync?: SyncGroup;
    height?: number;
    minFraction?: number;
    step?: number;
    color?: string;
    formatX?: (value: XDatum) => string;
    showReset?: boolean;
    hint?: string;
    ariaLabel?: string;
    class?: string;
    onZoomChange?: (range: ZoomRange | null) => void;
  }

  type DragKind = 'start' | 'end' | 'pan' | 'brush';

  const autoId = $props.id();
  let { zoomRange = $bindable<ZoomRange | null>(null), ...p }: Props = $props();

  let trackEl = $state<HTMLDivElement | null>(null);
  let dragKind = $state<DragKind | null>(null);

  const height = $derived(Math.max(28, p.height ?? 44));
  const minFrac = $derived(clamp(p.minFraction ?? 0.05, 0.01, 0.9));
  const snapStep = $derived(p.step && Number.isFinite(p.step) && p.step > 0 ? p.step : 0);
  const xType = $derived(inferXScaleType(p.data.x));
  const xNums = $derived(xType === 'band' ? p.data.x.map((_, i) => i) : p.data.x.map(toEpochMs));

  const bounds = $derived.by<readonly [number, number]>(() => {
    let lo = Infinity;
    let hi = -Infinity;
    for (const v of xNums) {
      if (!Number.isFinite(v)) continue;
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    return Number.isFinite(lo) && Number.isFinite(hi) ? [lo, hi] : [0, 1];
  });

  const span = $derived(Math.max(0, bounds[1] - bounds[0]));
  const active = $derived<ZoomRange>(zoomRange ? clampZoomRange(zoomRange, bounds) : [bounds[0], bounds[1]]);
  const isZoomed = $derived(
    zoomRange !== null && span > 0 && (active[0] - bounds[0] > span * 0.005 || bounds[1] - active[1] > span * 0.005)
  );
  const leftPct = $derived(span > 0 ? clamp(((active[0] - bounds[0]) / span) * 100, 0, 100) : 0);
  const rightPct = $derived(span > 0 ? clamp(((active[1] - bounds[0]) / span) * 100, leftPct, 100) : 100);

  const primary = $derived(p.data.series[0]);
  const stroke = $derived(safeColor(p.color ?? primary?.color, SERIES_COLORS[0]));

  const overview = $derived.by(() => {
    if (!primary || xNums.length < 2 || span <= 0) return { line: '', area: '' };
    let yLo = Infinity;
    let yHi = -Infinity;
    for (const v of primary.y) {
      if (!isFin(v)) continue;
      if (v < yLo) yLo = v;
      if (v > yHi) yHi = v;
    }
    if (!Number.isFinite(yLo) || !Number.isFinite(yHi)) return { line: '', area: '' };
    const pad = yHi === yLo ? 1 : (yHi - yLo) * 0.12;
    const xSc = createLinearScale(bounds, [0, 100]);
    const ySc = createLinearScale([yLo - pad, yHi + pad], [92, 10]);
    const xs = xNums.map((v) => xSc(v));
    const ys = primary.y.map((v) => (isFin(v) ? ySc(v) : null));
    const opts = { curve: primary.curve ?? 'monotone' };
    return { line: buildLinePath(xs, ys, opts), area: buildAreaPath(xs, ys, 100, opts) };
  });

  const fmtBound = (v: number): string => {
    const raw: XDatum = xType === 'band' ? (p.data.x[Math.round(v)] ?? v) : xType === 'time' ? new Date(v) : v;
    if (p.formatX) return p.formatX(raw);
    if (xType === 'band') return String(raw);
    if (xType === 'time') return formatUtcTick(v, span);
    return Number.isInteger(v) ? String(v) : v.toFixed(1);
  };

  const snapVal = (v: number): number =>
    snapStep ? clamp(bounds[0] + Math.round((v - bounds[0]) / snapStep) * snapStep, bounds[0], bounds[1]) : v;

  function commit(next: ZoomRange | null, emitSync = true): void {
    let out: ZoomRange | null = next;
    if (out && span > 0) {
      let clamped = clampZoomRange(out, bounds);
      if (snapStep) {
        let lo = snapVal(clamped[0]);
        let hi = snapVal(clamped[1]);
        if (hi - lo < snapStep) {
          hi = Math.min(bounds[1], lo + snapStep);
          lo = Math.max(bounds[0], hi - snapStep);
        }
        clamped = [lo, hi];
        out = lo <= bounds[0] && hi >= bounds[1] ? null : clamped;
      } else {
        const nearFull = clamped[0] - bounds[0] <= span * 0.004 && bounds[1] - clamped[1] <= span * 0.004;
        out = nearFull ? null : clamped;
      }
    }
    zoomRange = out;
    p.onZoomChange?.(out);
    if (emitSync) p.sync?.setZoom(out, autoId);
  }

  $effect(() => {
    const sync = p.sync;
    if (!sync) return;
    return sync.subscribe((st) => {
      if (st.sourceId !== autoId && sync.syncZoom) zoomRange = st.zoomRange;
    });
  });

  let stopDrag: (() => void) | null = null;
  $effect(() => () => stopDrag?.());

  function beginDrag(kind: DragKind, e: PointerEvent): void {
    if (e.button !== 0 || !trackEl || span <= 0) return;
    e.preventDefault();
    e.stopPropagation();
    stopDrag?.();
    const rect = trackEl.getBoundingClientRect();
    if (rect.width <= 0) return;
    const mode: DragKind = kind === 'pan' && !isZoomed ? 'brush' : kind;
    dragKind = mode;
    const startX = e.clientX;
    const init: ZoomRange = [active[0], active[1]];
    const minSpan = snapStep ? Math.max(snapStep, Math.ceil((span * minFrac) / snapStep) * snapStep) : span * minFrac;
    const pxToDom = (cx: number): number => bounds[0] + clamp((cx - rect.left) / rect.width, 0, 1) * span;
    const anchor = pxToDom(startX);

    const onMove = (ev: PointerEvent): void => {
      const dx = ((ev.clientX - startX) / rect.width) * span;
      if (mode === 'start') {
        commit([clamp(init[0] + dx, bounds[0], init[1] - minSpan), init[1]]);
      } else if (mode === 'end') {
        commit([init[0], clamp(init[1] + dx, init[0] + minSpan, bounds[1])]);
      } else if (mode === 'pan') {
        const w = snapStep ? Math.max(snapStep, snapVal(init[1]) - snapVal(init[0])) : init[1] - init[0];
        const lo = clamp(snapVal(init[0] + dx), bounds[0], bounds[1] - w);
        commit([lo, lo + w]);
      } else {
        const cur = pxToDom(ev.clientX);
        if (Math.abs(cur - anchor) >= minSpan * 0.5) {
          const lo = Math.min(anchor, cur);
          const hi = Math.max(anchor, cur);
          commit([lo, Math.max(hi, Math.min(bounds[1], lo + minSpan))]);
        }
      }
    };

    const onUp = (): void => {
      dragKind = null;
      stopDrag = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };

    stopDrag = onUp;
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  }

  function onHandleKey(side: 'start' | 'end', e: KeyboardEvent): void {
    if (span <= 0) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      commit(null);
      return;
    }
    const rawStep = span * (e.shiftKey ? 0.15 : 0.05);
    const step = snapStep ? Math.max(snapStep, Math.round(rawStep / snapStep) * snapStep) : rawStep;
    const minSpan = snapStep ? Math.max(snapStep, Math.ceil((span * minFrac) / snapStep) * snapStep) : span * minFrac;
    const [lo, hi] = active;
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
  }
</script>

<div
  class={['cs-root cs-rs', dragKind !== null && 'is-dragging', p.class]}
  role="group"
  aria-label={p.ariaLabel ?? 'Zoom range slider'}
>
  <div
    bind:this={trackEl}
    class="cs-rs-track"
    style="height:{height}px"
    role="presentation"
    onpointerdown={(e) => beginDrag('brush', e)}
    ondblclick={() => commit(null)}
  >
    {#if overview.line}
      <svg class="cs-rs-svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <path d={overview.area} fill={stroke} fill-opacity="0.14" stroke="none" />
        <path d={overview.line} fill="none" {stroke} stroke-width="1.5" vector-effect="non-scaling-stroke" />
      </svg>
    {/if}
    <div class="cs-rs-curtain cs-rs-left" style="width:{leftPct}%" aria-hidden="true"></div>
    <div class="cs-rs-curtain cs-rs-right" style="width:{100 - rightPct}%" aria-hidden="true"></div>
    <div
      class={['cs-rs-win', isZoomed && 'is-pan']}
      style="left:{leftPct}%;width:{Math.max(0, rightPct - leftPct)}%"
      role="presentation"
      data-handle="pan"
      onpointerdown={(e) => beginDrag('pan', e)}
    ></div>
    <button
      type="button"
      class="cs-rs-handle cs-rs-h-start"
      style="left:{leftPct}%"
      data-handle="start"
      role="slider"
      aria-label="Zoom start"
      aria-valuemin={bounds[0]}
      aria-valuemax={bounds[1]}
      aria-valuenow={active[0]}
      aria-valuetext={fmtBound(active[0])}
      onpointerdown={(e) => beginDrag('start', e)}
      onkeydown={(e) => onHandleKey('start', e)}
    >
      <span class="cs-rs-grip" aria-hidden="true"></span>
    </button>
    <button
      type="button"
      class="cs-rs-handle cs-rs-h-end"
      style="left:{rightPct}%"
      data-handle="end"
      role="slider"
      aria-label="Zoom end"
      aria-valuemin={bounds[0]}
      aria-valuemax={bounds[1]}
      aria-valuenow={active[1]}
      aria-valuetext={fmtBound(active[1])}
      onpointerdown={(e) => beginDrag('end', e)}
      onkeydown={(e) => onHandleKey('end', e)}
    >
      <span class="cs-rs-grip" aria-hidden="true"></span>
    </button>
  </div>
  <div class="cs-rs-bar">
    <span class="cs-rs-bounds">{fmtBound(active[0])} to {fmtBound(active[1])}</span>
    <span class="cs-rs-meta">
      {#if isZoomed && (p.showReset ?? true)}
        <button type="button" class="cs-rs-reset" onclick={() => commit(null)}>Reset range</button>
      {:else}
        {p.hint ?? 'Drag handles or brush chart to zoom'}
      {/if}
    </span>
  </div>
</div>

<style>
  .cs-rs {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin-top: 8px;
    user-select: none;
    touch-action: none;
  }
  .cs-rs-track {
    position: relative;
    border: 1px solid var(--cs-grid, #e2e8f0);
    border-radius: 5px;
    background: var(--cs-surface, #f8fafc);
    cursor: crosshair;
    overflow: visible;
  }
  .cs-rs-svg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
    border-radius: 4px;
  }
  .cs-rs-curtain {
    position: absolute;
    top: 0;
    bottom: 0;
    background: var(--cs-surface-2, #e5e9ee);
    opacity: 0.68;
    pointer-events: none;
  }
  .cs-rs-left {
    left: 0;
    border-radius: 4px 0 0 4px;
  }
  .cs-rs-right {
    right: 0;
    border-radius: 0 4px 4px 0;
  }
  .cs-rs-win {
    position: absolute;
    top: -1px;
    bottom: -1px;
    border-top: 1.5px solid var(--cs-series-1, #13acf0);
    border-bottom: 1.5px solid var(--cs-series-1, #13acf0);
    background: var(--cs-selection, rgba(19, 172, 240, 0.14));
    box-sizing: border-box;
  }
  .cs-rs-win.is-pan {
    cursor: grab;
  }
  .cs-rs.is-dragging .cs-rs-win.is-pan {
    cursor: grabbing;
  }
  .cs-rs-handle {
    position: absolute;
    top: 50%;
    transform: translate(-50%, -50%);
    width: 12px;
    height: 26px;
    padding: 0;
    border: 1.5px solid var(--cs-series-1, #13acf0);
    border-radius: 3px;
    background: var(--cs-bg, #ffffff);
    cursor: ew-resize;
    display: flex;
    align-items: center;
    justify-content: center;
    box-shadow: 0 1px 2px rgba(15, 23, 42, 0.16);
    z-index: 2;
  }
  .cs-rs-handle:focus-visible {
    outline: 2px solid var(--cs-series-1, #13acf0);
    outline-offset: 1px;
  }
  .cs-rs-grip {
    width: 2px;
    height: 10px;
    border-left: 1px solid var(--cs-axis, #94a3b8);
    border-right: 1px solid var(--cs-axis, #94a3b8);
  }
  .cs-rs-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    font-size: 11px;
    font-variant-numeric: tabular-nums;
    color: var(--cs-text-muted, #64748b);
  }
  .cs-rs-bounds {
    font-weight: 500;
    color: var(--cs-text, #0f172a);
  }
  .cs-rs-reset {
    border: 1px solid var(--cs-grid, #e2e8f0);
    background: var(--cs-bg, #ffffff);
    color: var(--cs-text, #0f172a);
    border-radius: 4px;
    padding: 1px 7px;
    font: inherit;
    cursor: pointer;
  }
  .cs-rs-reset:hover {
    border-color: var(--cs-series-1, #13acf0);
  }
</style>
