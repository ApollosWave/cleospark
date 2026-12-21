<script lang="ts">
  import type { Snippet } from 'svelte';

  import { toEpochMs } from '../../core/scales.js';
  import { buildSliceContext } from '../../core/tooltip-context.js';
  import type { TooltipContext, XDatum, ZoomRange } from '../../core/types.js';
  import { advanceFollowLive, clampZoomRange } from '../../core/zoom.js';
  import { setChartContext } from '../context.svelte.js';
  import type { ChartContext } from '../context.svelte.js';
  import { computeChartLayout, findLayoutXIndex, keyToSlice, pointerToSlice } from './chart-layout.js';
  import type { ChartLayout, ChartLayoutProps } from './chart-layout.js';

  interface Props extends ChartLayoutProps {
    id?: string;
    zoomRange?: ZoomRange | null;
    followLive?: boolean;
    ariaLabel?: string;
    class?: string;
    style?: string;
    onZoomChange?: (range: ZoomRange | null) => void;
    onHover?: (ctx: TooltipContext | null) => void;
    children?: Snippet<[ChartContext]>;
    below?: Snippet<[ChartContext]>;
  }

  const autoId = $props.id();
  let { zoomRange = $bindable<ZoomRange | null | undefined>(undefined), ...p }: Props = $props();

  let containerEl = $state<HTMLElement | null>(null);
  let plotEl = $state<HTMLElement | null>(null);
  let measuredW = $state(0);
  let internalZoom = $state<ZoomRange | null>(null);
  let active = $state<TooltipContext | null>(null);
  let cursorPx = $state<readonly [number, number] | null>(null);
  let visO = $state<Record<string, boolean>>({});
  let quadCount = 0;

  const chartId = $derived(p.id ?? autoId);
  const activeZoom = $derived(zoomRange !== undefined ? zoomRange : internalZoom);
  const layout = $derived.by(() => computeChartLayout(chartId, p, activeZoom, visO, measuredW || (p.width ?? 640)));

  function commit(next: TooltipContext | null, emit: boolean, ptr?: readonly [number, number]): void {
    active = next;
    cursorPx =
      next === null
        ? null
        : (ptr ?? [
            (layout.xScale(layout.xNums[next.pointIndex] ?? toEpochMs(next.x)) / 100) * layout.plotWidth,
            ((next.mode === 'point' ? layout.getYScale(next.series.yAxisId)(next.y) : 50) / 100) * layout.plotHeight
          ]);
    p.onHover?.(next);
    if (emit) p.sync?.setCursor(next?.x ?? null, chartId);
  }

  const hoverAt = (x: XDatum | null, emit: boolean, ptr?: readonly [number, number]): void => {
    const i = x === null ? null : findLayoutXIndex(layout, x, p.sync?.tolerance);
    commit(i === null ? null : buildSliceContext(p.data.x, layout.visibleSeries, i), emit, ptr);
  };

  const setZ = (next: ZoomRange | null): void => {
    internalZoom = zoomRange = next;
  };

  const actions = {
    setHover(x: XDatum | null, pt?: TooltipContext | null, ptr?: readonly [number, number]): void {
      if (pt !== undefined) commit(pt, true, ptr);
      else hoverAt(x, true, ptr);
    },
    setZoom(range: ZoomRange | null): void {
      const next = range === null ? null : clampZoomRange(range, layout.fullXBounds);
      setZ(next);
      p.onZoomChange?.(next);
      p.sync?.setZoom(next, chartId);
    },
    resetZoom: () => actions.setZoom(null),
    toggleSeries(sid: string, solo = false): void {
      const only = layout.visibleSeries.length === 1 && layout.visibleSeries[0].id === sid;
      visO = solo
        ? Object.fromEntries(p.data.series.map((s) => [s.id, only || s.id === sid]))
        : { ...visO, [sid]: !layout.isSeriesVisible(sid) };
    },
    registerQuadtree(on: boolean): void {
      quadCount = Math.max(0, quadCount + (on ? 1 : -1));
    }
  };

  function onMove(e: PointerEvent): void {
    if ((e.buttons & 1) !== 0 || (layout.hoverMode === 'point' && quadCount > 0) || !plotEl) return;
    const hit = pointerToSlice(layout, plotEl, e);
    if (hit) commit(hit[0], true, hit[1]);
  }

  function onKey(e: KeyboardEvent): void {
    const res = keyToSlice(layout, active, e);
    if (res !== undefined) commit(res, true);
  }

  let prevMax: number | null = null;
  $effect(() => {
    const cur = layout.fullXBounds[1];
    if (p.followLive && prevMax !== null && cur > prevMax) {
      const adv = advanceFollowLive(activeZoom, prevMax, cur, true);
      if (adv !== activeZoom) {
        setZ(adv);
        p.onZoomChange?.(adv);
      }
    }
    prevMax = cur;
  });

  $effect(() => {
    if (!containerEl || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((es) => {
      const w = es[0]?.contentRect.width;
      if (w && w > 0) measuredW = w;
    });
    ro.observe(containerEl);
    return () => ro.disconnect();
  });

  $effect(() => {
    const sync = p.sync;
    if (!sync) return;
    let lx = sync.getState().x;
    let lz = sync.getState().zoomRange;
    return sync.subscribe((st) => {
      const xc = !Object.is(st.x, lx);
      const zc = !Object.is(st.zoomRange, lz);
      lx = st.x;
      lz = st.zoomRange;
      if (st.sourceId === chartId) return;
      if (sync.syncZoom && zc) setZ(st.zoomRange);
      if (sync.syncTooltips && xc) hoverAt(st.x, false);
    });
  });

  const ctx = setChartContext(
    new Proxy(actions as ChartContext, {
      get: (t, k) =>
        k === 'active'
          ? active
          : k === 'activeIndex'
            ? (active?.pointIndex ?? null)
            : k === 'cursorPx'
              ? cursorPx
              : k === 'plotEl'
                ? plotEl
                : k in t
                  ? t[k as keyof typeof t]
                  : layout[k as keyof ChartLayout]
    })
  );
</script>

<div
  bind:this={containerEl}
  class="cs-chart {p.class ?? ''}"
  style="height:{layout.height}px{p.style ? `;${p.style}` : ''}"
  role="group"
  aria-label={p.ariaLabel ?? 'Chart'}
>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
  <div
    bind:this={plotEl}
    class="cs-plot"
    style="inset:{layout.padding.top}px {layout.padding.right}px {layout.padding.bottom}px {layout.padding.left}px"
    role="application"
    tabindex="0"
    aria-label="{p.ariaLabel ?? 'Chart'} interactive plot"
    onpointermove={onMove}
    onpointerleave={() => commit(null, true)}
    onkeydown={onKey}
  >
    {@render p.children?.(ctx)}
  </div>
</div>
{@render p.below?.(ctx)}

<style>
  :global(.cs-chart) {
    position: relative;
    width: 100%;
  }
  :global(.cs-chart > .cs-plot) {
    position: absolute;
    outline: 0;
    touch-action: pan-y;
  }
</style>
