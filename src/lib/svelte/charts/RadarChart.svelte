<script module lang="ts">
  export type { RadarAxis, RadarPolygon, RadarSeries, RadarVertex } from '../../core/radar.js';
</script>

<script lang="ts">
  import type { Snippet } from 'svelte';

  import {
    computeRadarLayout,
    findNearestRadarSeries,
    type RadarAxis,
    type RadarPolygon,
    type RadarSeries
  } from '../../core/radar.js';
  import EmptyState from '../EmptyState.svelte';
  import { placeTooltip, portalTooltip, type PointerPos } from '../tooltip-portal.js';

  interface Props {
    axes: ReadonlyArray<RadarAxis>;
    series: ReadonlyArray<RadarSeries>;
    min?: number;
    max?: number;
    levels?: number;
    size?: number;
    activeId?: string | null;
    showLegend?: boolean;
    showScaleLabels?: boolean;
    formatValue?: (value: number, axis: RadarAxis) => string;
    portalTarget?: HTMLElement;
    tooltip?: Snippet<[RadarPolygon]>;
    empty?: string | Snippet;
    ariaLabel?: string;
    class?: string;
    style?: string;
  }

  let {
    axes,
    series,
    min = 0,
    max = 100,
    levels = 4,
    size = 380,
    activeId = $bindable<string | null>(null),
    showLegend = true,
    showScaleLabels = true,
    formatValue = (v: number) => String(Math.round(v)),
    portalTarget,
    tooltip,
    empty,
    ariaLabel = 'Radar chart',
    class: className = '',
    style: styleAttr
  }: Props = $props();

  let rootEl = $state<HTMLDivElement>();
  let svgEl = $state<SVGSVGElement | null>(null);
  let hoveredId = $state<string | null>(null);
  let pointer = $state<PointerPos | null>(null);

  const layout = $derived(computeRadarLayout(axes, series, { min, max, levels, size }));
  const dense = $derived(layout.polygons.length > 4);
  const focusedId = $derived(hoveredId ?? activeId);
  const backgroundPolys = $derived(focusedId ? layout.polygons.filter((p) => p.id !== focusedId) : layout.polygons);
  const activePoly = $derived(focusedId ? (layout.polygons.find((p) => p.id === focusedId) ?? null) : null);
  const hoveredPoly = $derived(hoveredId ? (layout.polygons.find((p) => p.id === hoveredId) ?? null) : null);

  function toSvgCoord(e: PointerEvent | MouseEvent): [number, number] | null {
    if (!svgEl) return null;
    const r = svgEl.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return null;
    return [((e.clientX - r.left) / r.width) * layout.size, ((e.clientY - r.top) / r.height) * layout.size];
  }

  function handleSvgMove(e: PointerEvent): void {
    const pt = toSvgCoord(e);
    if (!pt) return;
    const hit = findNearestRadarSeries(layout, pt[0], pt[1], 14);
    hoveredId = hit;
    pointer = hit ? { x: e.clientX, y: e.clientY } : null;
  }

  function handleSvgClick(e: MouseEvent): void {
    const pt = toSvgCoord(e);
    const hit = pt ? findNearestRadarSeries(layout, pt[0], pt[1], 14) : hoveredId;
    if (hit) activeId = activeId === hit ? null : hit;
    else activeId = null;
  }

  function leavePoly(): void {
    hoveredId = null;
    pointer = null;
  }

  function togglePin(id: string): void {
    activeId = activeId === id ? null : id;
  }
</script>

<div class="cs-root cs-radar {className}" style={styleAttr} bind:this={rootEl} role="group" aria-label={ariaLabel}>
  {#if layout.spokes.length === 0 || layout.polygons.length === 0}
    <div class="cs-radar-empty" style="height: {size}px"><EmptyState {empty} fallback="No radar data" /></div>
  {:else}
    <div class="cs-radar-stage">
      <svg
        bind:this={svgEl}
        class={['cs-radar-svg', hoveredId && 'has-hit']}
        viewBox="0 0 {layout.size} {layout.size}"
        style="max-width: {size}px"
        role="presentation"
        onpointermove={handleSvgMove}
        onpointerleave={leavePoly}
        onclick={handleSvgClick}
      >
        {#each layout.rings as ring (ring.level)}
          <polygon class="cs-radar-ring" points={ring.points} />
        {/each}
        {#each layout.spokes as sp (sp.id)}
          <line class="cs-radar-spoke" x1={layout.cx} y1={layout.cy} x2={sp.x2} y2={sp.y2} />
          <text
            class="cs-radar-axis"
            x={sp.labelX}
            y={sp.labelY}
            text-anchor={sp.anchor}
            dominant-baseline={sp.baseline}
          >
            {sp.label}
          </text>
        {/each}
        {#if showScaleLabels}
          {#each layout.rings as ring (ring.level)}
            <text class="cs-radar-scale" x={ring.labelX} y={ring.labelY} text-anchor="middle">{ring.value}</text>
          {/each}
        {/if}

        {#each backgroundPolys as poly (poly.id)}
          <polygon
            class="cs-radar-poly"
            data-series={poly.id}
            points={poly.points}
            fill={poly.color}
            fill-opacity={focusedId ? 0.015 : dense ? 0.03 : 0.1}
            stroke={poly.color}
            stroke-opacity={focusedId ? 0.14 : dense ? 0.24 : 0.8}
            stroke-width="1.25"
          />
        {/each}

        {#if activePoly}
          <polygon
            class="cs-radar-poly is-active"
            data-series={activePoly.id}
            points={activePoly.points}
            fill={activePoly.color}
            fill-opacity="0.16"
            stroke={activePoly.color}
            stroke-opacity="1"
            stroke-width="2.1"
          />
          {#each activePoly.vertices as v (v.axisId)}
            <circle
              class="cs-radar-dot"
              cx={v.x}
              cy={v.y}
              r="3.2"
              fill={activePoly.color}
              stroke="var(--cs-bg, #ffffff)"
              stroke-width="1.25"
            />
          {/each}
        {/if}
      </svg>
    </div>

    {#if showLegend}
      <div class="cs-radar-legend">
        {#each layout.polygons as poly (poly.id)}
          <button
            type="button"
            class={[
              'cs-radar-leg',
              focusedId === poly.id && 'is-active',
              focusedId && focusedId !== poly.id && 'is-dim'
            ]}
            title="Click to highlight"
            onpointerenter={() => (hoveredId = poly.id)}
            onpointerleave={() => (hoveredId = null)}
            onclick={() => togglePin(poly.id)}
          >
            <span class="cs-radar-swatch" style="background: {poly.color}"></span>
            <span>{poly.label}</span>
          </button>
        {/each}
      </div>
    {/if}
  {/if}

  {#if hoveredPoly && pointer}
    <div
      class="cs-tip cs-radar-tip"
      role="tooltip"
      {@attach portalTooltip(rootEl, portalTarget)}
      {@attach placeTooltip(pointer, svgEl, rootEl)}
    >
      {#if tooltip}
        {@render tooltip(hoveredPoly)}
      {:else}
        <div class="cs-radar-tip-head">
          <span class="cs-radar-swatch" style="background: {hoveredPoly.color}"></span>
          <strong>{hoveredPoly.label}</strong>
        </div>
        <div class="cs-radar-tip-grid">
          {#each hoveredPoly.vertices as v, idx (v.axisId)}
            <span>{v.axisLabel}</span>
            <strong>{formatValue(v.value, axes[idx])}</strong>
          {/each}
        </div>
      {/if}
    </div>
  {/if}
</div>

<style>
  .cs-radar {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12px;
    width: 100%;
    font-variant-numeric: tabular-nums;
  }
  .cs-radar-stage {
    width: 100%;
    display: flex;
    justify-content: center;
  }
  .cs-radar-svg {
    width: 100%;
    height: auto;
    overflow: visible;
    outline: none;
    user-select: none;
  }
  .cs-radar-svg.has-hit {
    cursor: pointer;
  }
  .cs-radar-ring,
  .cs-radar-spoke,
  .cs-radar-axis,
  .cs-radar-scale,
  .cs-radar-poly,
  .cs-radar-dot {
    pointer-events: none;
  }
  .cs-radar-ring,
  .cs-radar-spoke {
    fill: none;
    stroke: var(--cs-grid, #e2e8f0);
    stroke-width: 1;
  }
  .cs-radar-axis {
    font-size: 11.5px;
    fill: var(--cs-text-muted, #64748b);
  }
  .cs-radar-scale {
    font-size: 9.5px;
    fill: var(--cs-text-muted, #64748b);
  }
  .cs-radar-poly {
    transition:
      stroke-opacity 140ms ease,
      fill-opacity 140ms ease;
  }
  .cs-radar-legend {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 5px 12px;
    width: 100%;
    font-size: 12px;
  }
  .cs-radar-leg {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 2px 6px;
    border: none;
    border-radius: 4px;
    background: none;
    color: var(--cs-text-muted, #64748b);
    font: inherit;
    cursor: pointer;
    transition: opacity 140ms ease;
  }
  .cs-radar-leg.is-active {
    color: var(--cs-text, #0f172a);
    font-weight: 600;
    background: var(--cs-surface, #f8fafc);
  }
  .cs-radar-leg.is-dim {
    opacity: 0.45;
  }
  .cs-radar-swatch {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    flex: 0 0 auto;
  }
  .cs-radar-empty {
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--cs-text-muted, #64748b);
  }
  .cs-radar-tip {
    min-width: 170px;
    display: flex;
    flex-direction: column;
    gap: 5px;
  }
  .cs-radar-tip-head {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .cs-radar-tip-grid {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 2px 14px;
    font-size: 11.5px;
  }
</style>
