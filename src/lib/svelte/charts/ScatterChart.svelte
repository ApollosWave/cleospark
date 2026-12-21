<script module lang="ts">
  export type {
    ParetoGoal,
    ParetoOptions,
    PlottedScatterPoint,
    PlottedScatterTrajectory,
    ScatterPoint,
    ScatterQuadrant,
    ScatterQuadrantBox,
    ScatterShape,
    ScatterTrajectory,
    ScatterZoneLabelPos
  } from '../../core/pareto.js';
</script>

<script lang="ts">
  import type { Snippet } from 'svelte';

  import { safeColor } from '../../core/escape.js';
  import { formatSI } from '../../core/format.js';
  import {
    computeScatterLayout,
    type ParetoOptions,
    type PlottedScatterPoint,
    type PlottedScatterTrajectory,
    type ScatterPoint,
    type ScatterQuadrant,
    type ScatterTrajectory
  } from '../../core/pareto.js';
  import EmptyState from '../EmptyState.svelte';
  import { resolveGrid, type GridProp } from '../grid.js';
  import { placeTooltip, portalTooltip, type PointerPos } from '../tooltip-portal.js';
  import ScatterLegend from './ScatterLegend.svelte';

  interface Props {
    points: ReadonlyArray<ScatterPoint>;
    xScale?: 'linear' | 'log';
    yScale?: 'linear' | 'log';
    xMin?: number;
    xMax?: number;
    yMin?: number;
    yMax?: number;
    xTickCount?: number;
    yTickCount?: number;
    xLabel?: string;
    yLabel?: string;
    formatX?: (value: number) => string;
    formatY?: (value: number) => string;
    pareto?: boolean | (ParetoOptions & { label?: string; color?: string });
    quadrant?: ScatterQuadrant;
    zones?: ReadonlyArray<ScatterQuadrant>;
    trajectories?: ReadonlyArray<ScatterTrajectory>;
    grid?: GridProp;
    showLabels?: boolean;
    showLegend?: boolean;
    height?: number;
    activeFamily?: string | null;
    activeGroup?: string | null;
    portalTarget?: HTMLElement;
    tooltip?: Snippet<[ScatterPoint]>;
    empty?: string | Snippet;
    ariaLabel?: string;
    class?: string;
    style?: string;
  }

  let {
    points,
    xScale = 'linear',
    yScale = 'linear',
    xMin,
    xMax,
    yMin,
    yMax,
    xTickCount,
    yTickCount,
    xLabel = '',
    yLabel = '',
    formatX,
    formatY,
    pareto = false,
    quadrant,
    zones,
    trajectories,
    grid,
    showLabels = true,
    showLegend = true,
    height = 380,
    activeFamily = $bindable<string | null>(null),
    activeGroup = $bindable<string | null>(null),
    portalTarget,
    tooltip,
    empty,
    ariaLabel = 'Scatter chart',
    class: className = '',
    style: styleAttr
  }: Props = $props();

  let rootEl = $state<HTMLDivElement>();
  let stageEl = $state<HTMLDivElement | null>(null);
  let plotW = $state(640);
  let plotH = $state(320);
  let hoveredId = $state<string | null>(null);
  let pointer = $state<PointerPos | null>(null);

  const resolvedGrid = $derived(resolveGrid(grid, undefined, undefined, undefined));
  const layout = $derived(
    computeScatterLayout(points, {
      xScale,
      yScale,
      xMin,
      xMax,
      yMin,
      yMax,
      xTickCount,
      yTickCount,
      pareto,
      quadrant,
      zones,
      trajectories
    })
  );
  const hovered = $derived(hoveredId ? (layout.points.find((p) => p.point.id === hoveredId) ?? null) : null);

  const focusedFamily = $derived(hovered ? (hovered.point.family ?? null) : activeFamily);
  const focusedGroup = $derived(hovered ? null : activeGroup);
  const hasFocus = $derived(Boolean(hovered || focusedFamily || focusedGroup));

  const isHighlighted = (item: PlottedScatterPoint): boolean => {
    if (!hasFocus) return true;
    if (hovered) {
      if (item.point.id === hovered.point.id) return true;
      return Boolean(hovered.point.family && item.point.family === hovered.point.family);
    }
    if (focusedGroup) return item.point.group === focusedGroup;
    if (focusedFamily) return item.point.family === focusedFamily;
    return false;
  };

  const paretoLabel = $derived(typeof pareto === 'object' && pareto.label ? pareto.label : 'Pareto line');
  const paretoColor = $derived(
    typeof pareto === 'object' && pareto.color
      ? safeColor(pareto.color, 'var(--cs-text, #0f172a)')
      : 'var(--cs-text, #0f172a)'
  );
  const activeFamEntry = $derived(focusedFamily ? layout.families[focusedFamily] : null);
  const fmtXVal = (v: number): string => (formatX ? formatX(v) : Math.abs(v) >= 1000 ? formatSI(v) : String(v));
  const fmtYVal = (v: number): string => (formatY ? formatY(v) : Math.abs(v) >= 1000 ? formatSI(v) : String(v));
  const toPxX = (pct: number): number => (pct / 100) * plotW;
  const toPxY = (pct: number): number => (pct / 100) * plotH;

  const paretoPxPoints = $derived(
    layout.points
      .filter((p) => p.isPareto)
      .sort((a, b) => a.xPct - b.xPct)
      .map((p) => `${toPxX(p.xPct)},${toPxY(p.yPct)}`)
      .join(' ')
  );

  const famPxPoints = $derived(
    activeFamEntry ? activeFamEntry.points.map((p) => `${toPxX(p.xPct)},${toPxY(p.yPct)}`).join(' ') : ''
  );
  const diamondPts = (cx: number, cy: number, r: number): string => {
    const d = r * 1.35;
    return `${cx},${cy - d} ${cx + d},${cy} ${cx},${cy + d} ${cx - d},${cy}`;
  };
  const renderedPoints = $derived(
    layout.points.map((item) => ({
      item,
      cx: toPxX(item.xPct),
      cy: toPxY(item.yPct),
      r: hovered?.point.id === item.point.id ? item.radius + 1.5 : item.radius
    }))
  );
  const trajActive = (tr: PlottedScatterTrajectory): boolean => !hasFocus || tr.points.some((p) => isHighlighted(p));

  function ptAttrs(item: PlottedScatterPoint) {
    const hi = isHighlighted(item);
    const hollow = item.hollow;
    return {
      class: ['cs-sc-pt', hi ? 'is-hi' : 'is-dim', hollow && 'is-hollow'],
      'data-id': item.point.id,
      'data-pareto': item.isPareto ? 'true' : undefined,
      'data-shape': item.shape,
      fill: hollow ? 'var(--cs-bg, #ffffff)' : item.color,
      'fill-opacity': hollow ? (hi ? 1 : 0.45) : hi ? 0.94 : 0.22,
      stroke: hollow ? item.color : 'var(--cs-bg, #ffffff)',
      'stroke-opacity': hi ? 1 : 0.25,
      'stroke-width': hollow ? 2 : 1.5,
      role: 'button' as const,
      tabindex: 0,
      'aria-label': `${item.point.label}: ${fmtXVal(item.point.x)}, ${fmtYVal(item.point.y)}`,
      onpointerenter: (e: PointerEvent) => enterPoint(item, e),
      onpointermove: movePoint,
      onpointerleave: leavePoint,
      onfocus: (e: FocusEvent) => focusPoint(item, e),
      onblur: leavePoint,
      onclick: (e: MouseEvent) => togglePoint(item, e),
      onkeydown: (e: KeyboardEvent) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          togglePoint(item, e);
        }
      }
    };
  }

  function enterPoint(item: PlottedScatterPoint, e: PointerEvent): void {
    hoveredId = item.point.id;
    pointer = { x: e.clientX, y: e.clientY };
  }

  function focusPoint(item: PlottedScatterPoint, e: FocusEvent): void {
    hoveredId = item.point.id;
    const r = (e.currentTarget as Element).getBoundingClientRect();
    pointer = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }

  function movePoint(e: PointerEvent): void {
    pointer = { x: e.clientX, y: e.clientY };
  }

  function leavePoint(): void {
    hoveredId = null;
    pointer = null;
  }

  function togglePoint(item: PlottedScatterPoint, e?: Event): void {
    e?.stopPropagation();
    if (item.point.family) {
      activeGroup = null;
      activeFamily = activeFamily === item.point.family ? null : item.point.family;
    } else if (item.point.group) {
      activeFamily = null;
      activeGroup = activeGroup === item.point.group ? null : item.point.group;
    }
  }

  function toggleGroup(name: string): void {
    activeFamily = null;
    activeGroup = activeGroup === name ? null : name;
  }

  function clearFocus(): void {
    activeFamily = null;
    activeGroup = null;
  }

  $effect(() => {
    if (!stageEl || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([e]) => {
      if (e?.contentRect.width > 0) plotW = e.contentRect.width;
      if (e?.contentRect.height > 0) plotH = e.contentRect.height;
    });
    ro.observe(stageEl);
    return () => ro.disconnect();
  });
</script>

<div
  class="cs-root cs-scatter-chart {className}"
  style={styleAttr}
  bind:this={rootEl}
  role="group"
  aria-label={ariaLabel}
>
  {#if layout.points.length === 0}
    <div class="cs-sc-empty" style="height: {height}px"><EmptyState {empty} fallback="No scatter points" /></div>
  {:else}
    <ScatterLegend
      zones={layout.zones}
      trajectories={layout.trajectories}
      showPareto={Boolean(pareto && layout.paretoPath)}
      {paretoLabel}
      {paretoColor}
      {focusedFamily}
      familyColor={activeFamEntry?.color}
      groups={layout.groups}
      {showLegend}
      activeGroup={focusedGroup}
      onToggleGroup={toggleGroup}
    />

    <div class="cs-sc-frame" style="height: {height}px; padding: 14px 18px {xLabel ? 42 : 28}px {yLabel ? 56 : 46}px">
      {#if yLabel}
        <span class="cs-sc-ylabel">{yLabel}</span>
      {/if}
      <div class="cs-sc-plot" bind:this={stageEl}>
        {#each layout.zones as z, zi (zi)}
          <div
            class={['cs-sc-quad', z.borderStyle !== 'none' && `is-${z.borderStyle}`]}
            style="left:{z.left}%;top:{z.top}%;width:{z.width}%;height:{z.height}%;border-color:{z.borderColor}"
            aria-hidden="true"
          >
            <span class="cs-sc-quad-bg" style="background:{z.color};opacity:{z.opacity}"></span>
            {#if (z.label || z.subtitle) && z.labelPosition !== 'legend'}
              <div class={['cs-sc-quad-lbl', `pos-${z.labelPosition}`]}>
                {#if z.label}
                  <span class="cs-sc-quad-title" style="color:{z.borderColor}">{z.label}</span>
                {/if}
                {#if z.subtitle}
                  <span class="cs-sc-quad-sub">{z.subtitle}</span>
                {/if}
              </div>
            {/if}
          </div>
        {/each}
        {#if resolvedGrid.horizontal}
          {#each layout.yTicks as tk (tk.value)}
            <span
              class={['cs-sc-gh', resolvedGrid.dashed && 'is-dash']}
              style="top:{tk.pct}%"
              aria-hidden="true"
            ></span>
          {/each}
        {/if}
        {#if resolvedGrid.vertical}
          {#each layout.xTicks as tk (tk.value)}
            <span class="cs-sc-gv" style="left:{tk.pct}%" aria-hidden="true"></span>
          {/each}
        {/if}

        <svg class="cs-sc-svg" viewBox="0 0 {plotW} {plotH}" role="presentation" onclick={clearFocus}>
          {#if pareto && paretoPxPoints}
            <polyline
              class="cs-sc-pareto"
              points={paretoPxPoints}
              fill="none"
              stroke={paretoColor}
              stroke-width="1.6"
              stroke-dasharray="2 5"
              stroke-linecap="round"
            />
          {/if}
          {#each layout.trajectories as tr (tr.id)}
            <polyline
              class="cs-sc-traj"
              data-trajectory={tr.id}
              points={tr.points.map((p) => `${toPxX(p.xPct)},${toPxY(p.yPct)}`).join(' ')}
              fill="none"
              stroke={tr.color}
              stroke-width={tr.strokeWidth}
              stroke-dasharray={tr.dashed ? '6 4' : undefined}
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-opacity={trajActive(tr) ? 0.92 : 0.22}
            />
          {/each}
          {#if famPxPoints && activeFamEntry}
            <polyline
              class="cs-sc-family"
              points={famPxPoints}
              fill="none"
              stroke={activeFamEntry.color}
              stroke-width="1.8"
              stroke-opacity="0.72"
            />
          {/if}
          {#each renderedPoints as { item, cx, cy, r } (item.point.id)}
            {#if item.shape === 'diamond'}
              <polygon {...ptAttrs(item)} points={diamondPts(cx, cy, r)} />
            {:else if item.shape === 'square'}
              <rect {...ptAttrs(item)} x={cx - r} y={cy - r} width={r * 2} height={r * 2} rx="1.2" />
            {:else}
              <circle {...ptAttrs(item)} {cx} {cy} {r} />
            {/if}
          {/each}
        </svg>

        {#if showLabels}
          <div class="cs-sc-labels" aria-hidden="true">
            {#each layout.points as item (item.point.id)}
              {#if (hasFocus && isHighlighted(item)) || item.showDefaultLabel}
                <span
                  class={[
                    'cs-sc-lbl',
                    `pos-${item.labelPos}`,
                    item.point.pinLabel && 'is-pinned',
                    hasFocus && !isHighlighted(item) && 'is-dim',
                    hovered?.point.id === item.point.id && 'is-active'
                  ]}
                  style="left:{item.xPct}%;top:{item.yPct}%"
                >
                  {item.point.label}
                </span>
              {/if}
            {/each}
          </div>
        {/if}

        <div class="cs-sc-ay" aria-hidden="true">
          {#each layout.yTicks as tk (tk.value)}
            <span class="cs-sc-ty" style="top:{tk.pct}%">{fmtYVal(tk.value)}</span>
          {/each}
        </div>
        <div class="cs-sc-ax" aria-hidden="true">
          {#each layout.xTicks as tk (tk.value)}
            <span class="cs-sc-tx" style="left:{tk.pct}%">{fmtXVal(tk.value)}</span>
          {/each}
          {#if xLabel}
            <span class="cs-sc-xlabel">{xLabel}</span>
          {/if}
        </div>
      </div>
    </div>
  {/if}

  {#if hovered}
    <div
      class="cs-tip cs-sc-tip"
      role="tooltip"
      {@attach portalTooltip(rootEl, portalTarget)}
      {@attach placeTooltip(pointer, stageEl, rootEl)}
    >
      {#if tooltip}
        {@render tooltip(hovered.point)}
      {:else}
        <div class="cs-sc-tip-head">
          <span class="cs-sc-dot" style="background: {hovered.color}"></span>
          <strong>{hovered.point.label}</strong>
        </div>
        <div class="cs-sc-tip-row"><span>{xLabel || 'X'}</span><strong>{fmtXVal(hovered.point.x)}</strong></div>
        <div class="cs-sc-tip-row"><span>{yLabel || 'Y'}</span><strong>{fmtYVal(hovered.point.y)}</strong></div>
      {/if}
    </div>
  {/if}
</div>

<style>
  .cs-scatter-chart,
  .cs-sc-tip {
    display: flex;
    flex-direction: column;
  }
  .cs-scatter-chart {
    gap: 8px;
    font-variant-numeric: tabular-nums;
  }
  .cs-sc-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    flex: 0 0 auto;
  }
  .cs-sc-frame,
  .cs-sc-plot {
    position: relative;
    width: 100%;
  }
  .cs-sc-frame {
    box-sizing: border-box;
  }
  .cs-sc-plot {
    height: 100%;
  }
  :is(
    .cs-sc-quad,
    .cs-sc-gh,
    .cs-sc-gv,
    .cs-sc-svg,
    .cs-sc-labels,
    .cs-sc-ay,
    .cs-sc-ax,
    .cs-sc-lbl,
    .cs-sc-ty,
    .cs-sc-tx,
    .cs-sc-xlabel,
    .cs-sc-ylabel
  ) {
    position: absolute;
  }
  :is(.cs-sc-quad, .cs-sc-gh, .cs-sc-gv, .cs-sc-labels, .cs-sc-ay, .cs-sc-ax) {
    pointer-events: none;
  }
  :is(.cs-sc-gh, .cs-sc-ax) {
    left: 0;
    right: 0;
  }
  :is(.cs-sc-gv, .cs-sc-ay) {
    top: 0;
    bottom: 0;
  }
  .cs-sc-quad {
    box-sizing: border-box;
    &.is-solid {
      border: 1px solid;
    }
    &.is-dashed {
      border: 1.5px dashed;
    }
  }
  .cs-sc-quad-bg {
    position: absolute;
    inset: 0;
  }
  .cs-sc-quad-lbl {
    position: absolute;
    display: flex;
    flex-direction: column;
    gap: 1px;
    white-space: nowrap;
    font-size: 10.5px;
    line-height: 1.25;
    &.pos-inside-top {
      top: 5px;
      left: 8px;
    }
    &.pos-inside-top-right {
      top: 5px;
      right: 8px;
      text-align: right;
    }
    &.pos-outside-top {
      left: 0;
      bottom: calc(100% + 4px);
    }
  }
  .cs-sc-quad-title {
    font-weight: 600;
  }
  .cs-sc-quad-sub {
    color: var(--cs-text-muted, #64748b);
    font-size: 10px;
  }
  .cs-sc-gh {
    border-top: 1px solid var(--cs-grid, #e2e8f0);
    opacity: 0.8;
  }
  .cs-sc-gh.is-dash {
    border-top-style: dashed;
  }
  .cs-sc-gv {
    border-left: 1px dashed var(--cs-grid, #e2e8f0);
    opacity: 0.7;
  }
  .cs-sc-svg,
  .cs-sc-labels {
    inset: 0;
  }
  .cs-sc-svg {
    width: 100%;
    height: 100%;
    overflow: visible;
    outline: none;
    user-select: none;
  }
  .cs-sc-pt {
    cursor: pointer;
    transition:
      fill-opacity 140ms ease,
      r 120ms ease;
    outline: none;
  }
  .cs-sc-pt:focus-visible {
    stroke: var(--cs-text, #0f172a);
    stroke-width: 2.2;
  }
  :is(.cs-sc-lbl, .cs-sc-ty, .cs-sc-tx, .cs-sc-xlabel, .cs-sc-ylabel) {
    white-space: nowrap;
  }
  :is(.cs-sc-ty, .cs-sc-tx, .cs-sc-xlabel, .cs-sc-ylabel, .cs-sc-empty) {
    color: var(--cs-text-muted, #64748b);
  }
  :is(.cs-sc-ty, .cs-sc-tx) {
    font-size: 11px;
  }
  :is(.cs-sc-xlabel, .cs-sc-ylabel) {
    font-size: 11.5px;
    font-weight: 500;
  }
  .cs-sc-lbl {
    font-size: 10.5px;
    color: var(--cs-text, #0f172a);
    transition: opacity 140ms ease;
    &.pos-r {
      transform: translate(8px, -50%);
    }
    &.pos-l {
      transform: translate(calc(-100% - 8px), -50%);
    }
    &.pos-t {
      transform: translate(-50%, calc(-100% - 7px));
    }
    &.pos-b {
      transform: translate(-50%, 8px);
    }
    &.pos-tl {
      transform: translate(calc(-100% - 6px), calc(-100% - 5px));
    }
    &.pos-tr {
      transform: translate(7px, calc(-100% - 5px));
    }
    &.pos-bl {
      transform: translate(calc(-100% - 6px), 6px);
    }
    &.pos-br {
      transform: translate(7px, 6px);
    }
    &.is-dim {
      opacity: 0.25;
    }
    &.is-pinned {
      font-weight: 600;
    }
    &.is-active {
      font-weight: 700;
    }
  }
  .cs-sc-ay {
    right: 100%;
  }
  .cs-sc-ty {
    right: 8px;
    transform: translateY(-50%);
  }
  .cs-sc-ax {
    top: 100%;
    border-top: 1px solid var(--cs-axis, #94a3b8);
  }
  .cs-sc-tx {
    top: 5px;
    transform: translateX(-50%);
  }
  .cs-sc-xlabel {
    left: 50%;
    top: 22px;
    transform: translateX(-50%);
  }
  .cs-sc-ylabel {
    left: 6px;
    top: 50%;
    transform: translateY(-50%) rotate(-90deg);
    transform-origin: left center;
  }
  .cs-sc-empty {
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .cs-sc-tip {
    min-width: 170px;
    gap: 4px;
  }
  .cs-sc-tip-head {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-bottom: 2px;
  }
  .cs-sc-tip-row {
    display: flex;
    justify-content: space-between;
    gap: 14px;
    font-size: 12px;
  }
</style>
