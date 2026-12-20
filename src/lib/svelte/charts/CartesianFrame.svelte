<script lang="ts">
  import type { ZoomRange } from '../../core/types.js';
  import Legend from '../Legend.svelte';
  import Tooltip from '../Tooltip.svelte';
  import type { ChartContext } from '../context.svelte.js';
  import Chart from '../primitives/Chart.svelte';
  import { buildFrameLayout, buildHoverDivs, buildReadout, buildTipRows, computeFrameMeta } from './cartesian-frame.js';
  import type { CartesianFrameProps, OverlayDiv } from './cartesian-frame.js';
  import { createBrushAttach, safeCol } from './cartesian-shared.js';
  import type { PlotDot } from './cartesian-shared.js';

  let { zoomRange = $bindable<ZoomRange | null | undefined>(undefined), ...p }: CartesianFrameProps = $props();
  let drag = $state<string | null>(null);
  const meta = $derived(computeFrameMeta(p));
</script>

{#snippet divList(list: OverlayDiv[])}
  {#each list as el, i (i)}
    <div class={el.c} style={el.s} aria-hidden="true">
      {#if el.bg}
        <span class="cs-zone-bg cs-p cs-f" style={el.bg}></span>
      {/if}
      {#if el.t}
        <span class={el.tc} style={el.ts}>{el.t}</span>
      {/if}
    </div>
  {/each}
{/snippet}

{#snippet dotsSvg(cls: string, ctx: ChartContext, dots: ReadonlyArray<PlotDot>)}
  <svg class="{cls} cs-p cs-f cs-pe" viewBox="0 0 {ctx.plotWidth} {ctx.plotHeight}" aria-hidden="true">
    {#each dots as d, i (i)}
      <circle cx={d.cx} cy={d.cy} r={d.r} fill={d.fill} fill-opacity={d.op} />
    {/each}
  </svg>
{/snippet}

<div class="cs-root cs-cart {p.variantClass} {p.class ?? ''}" style={p.style} aria-busy={p.loading ?? false}>
  {#if p.loading || meta.empty}
    {#if !p.loading && typeof p.empty === 'function'}
      {@render p.empty()}
    {:else}
      <div class="cs-state" style="height:{meta.h}px" role="status">
        {p.loading ? 'Loading chart' : typeof p.empty === 'string' ? p.empty : (p.emptyText ?? 'No data available')}
      </div>
    {/if}
  {:else}
    <Chart
      {...p}
      class=""
      style={undefined}
      height={meta.h}
      padding={meta.pad}
      hoverMode={meta.hm}
      yPad={0.06}
      formatTooltipValue={meta.tipFmt}
      bind:zoomRange
    >
      {#snippet children(ctx)}
        {const frame = $derived(buildFrameLayout(ctx, p, meta.lKey, meta.rKey, meta.grid))}
        {const base = $derived(p.buildBase(ctx))}
        {const hover = $derived(p.buildHover ? p.buildHover(ctx) : {})}
        {@render divList(base.under ? [...frame.under, ...base.under] : frame.under)}
        {#each frame.axes as ax (ax.c)}
          <div class={ax.c} aria-hidden="true">
            {#each ax.ticks as tk, ti (ti)}
              <span class={ax.tc} style={tk.s}>{tk.v}</span>
            {/each}
            <span class={ax.lc}>{ax.l}</span>
          </div>
        {/each}
        <div class="cs-base cs-p cs-f cs-pe" {@attach p.plotAttach?.(ctx)}>
          <svg class="cs-svg cs-p cs-f cs-pe" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <defs>
              {#each base.defs ?? [] as g (g.id)}
                <linearGradient id={g.id} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="100">
                  {#each g.stops as st, si (si)}
                    <stop offset="{st.offset}%" stop-color={safeCol(st.color, 'var(--cs-series-1)')} />
                  {/each}
                </linearGradient>
              {/each}
            </defs>
            {#each base.rects ?? [] as r, ri (ri)}
              <rect
                class={r.cls}
                x={r.x}
                y={r.y}
                width={r.w}
                height={r.h}
                rx={r.rx}
                ry={r.ry}
                fill={r.fill}
                fill-opacity={r.op}
              />
            {/each}
            {#each [...(base.paths ?? []), ...frame.sloped, ...(hover.path ? [hover.path] : [])] as pt (pt.key)}
              <path
                class={pt.cls}
                d={pt.d}
                fill={pt.fill ?? 'none'}
                fill-opacity={pt.fillOp}
                stroke={pt.stroke ?? 'none'}
                stroke-width={pt.width}
                stroke-opacity={pt.opacity}
                stroke-dasharray={pt.dash ? '4 4' : undefined}
                pointer-events="none"
              />
            {/each}
          </svg>
          {#if base.dots?.length}
            {@render dotsSvg('cs-pts', ctx, base.dots)}
          {/if}
        </div>
        {@render divList([...frame.over, ...buildHoverDivs(ctx, p, hover)])}
        {#if hover.dots?.length}
          {@render dotsSvg('cs-highlight', ctx, hover.dots)}
        {/if}
        {#if hover.stats?.length}
          <div class="cs-stats cs-p cs-pe" role="group" aria-label="Summary statistics">
            {#each hover.stats as tx, si (si)}
              <span>{tx}</span>
            {/each}
          </div>
        {/if}
        {#if p.zoomable}
          <div class="cs-brush-layer cs-p cs-f" {@attach createBrushAttach(ctx, ctx.plotEl, (d) => (drag = d))}>
            {#if drag}
              <div class="cs-bs cs-p cs-y cs-pe" style={drag}></div>
            {/if}
          </div>
          {#if ctx.zoomRange !== null}
            {#if p.zoomReset}
              {@render p.zoomReset(ctx.resetZoom)}
            {:else}
              <button class="cs-zr cs-p" type="button" onclick={ctx.resetZoom}>Reset zoom</button>
            {/if}
          {/if}
        {/if}
        <Tooltip open={p.showTooltip === false ? false : undefined} pad={12}>
          {#snippet children(a)}
            {#if p.tooltip}
              {@render p.tooltip(a)}
            {:else if a}
              {#each buildTipRows(ctx, p, a) as r, ri (ri)}
                <div class={r.c}>
                  {#if r.v !== undefined}
                    <span class="cs-tn">
                      {#if r.sw}
                        <span class={r.sw} style={r.st}></span>
                      {/if}{r.l}
                    </span>
                    <span class={r.sw ? 'cs-tv' : undefined}>{r.v}</span>
                  {:else}
                    {r.l}
                  {/if}
                </div>
              {/each}
            {/if}
          {/snippet}
        </Tooltip>
        {@render p.children?.(ctx)}
      {/snippet}
      {#snippet below(ctx)}
        <div class="cs-below">
          {#if p.showReadout}
            <div class="cs-ro" aria-live="polite">
              {#each buildReadout(ctx, p) as tx, ri (ri)}
                <span>{tx}</span>
              {:else}
                <span class="cs-ro-m"> Hover chart to inspect </span>
              {/each}
            </div>
          {/if}
          {#if p.showLegend ?? !p.spaghetti}
            {#if p.legend}
              {@render p.legend(ctx)}
            {:else}
              <Legend />
            {/if}
          {/if}
        </div>
      {/snippet}
    </Chart>
  {/if}
</div>

<style>
  :global(.cs-cart) :global {
    .cs-p {
      position: absolute;
    }
    .cs-pe {
      pointer-events: none;
    }
    .cs-f {
      inset: 0;
      width: 100%;
      height: 100%;
    }
    .cs-x {
      left: 0;
      right: 0;
    }
    .cs-y {
      top: 0;
      bottom: 0;
    }
    .cs-svg {
      overflow: hidden;
      & * {
        vector-effect: non-scaling-stroke;
      }
    }
    .cs-pts,
    .cs-highlight {
      overflow: visible;
    }
    .cs-highlight circle {
      stroke: var(--cs-bg);
      stroke-width: 2;
    }
    .cs-state,
    .cs-ro,
    .cs-stats,
    .cs-below {
      display: flex;
    }
    .cs-state,
    .cs-ro {
      align-items: center;
    }
    .cs-state,
    .cs-stats,
    .cs-tk,
    .cs-zl,
    .cs-ro-m {
      color: var(--cs-text-muted);
    }
    .cs-stats,
    .cs-zr,
    .cs-tk,
    .cs-zl {
      font-size: 11px;
    }
    .cs-tk,
    .cs-l {
      white-space: nowrap;
    }
    .cs-zr,
    .cs-tl,
    .cs-il {
      border-radius: 3px;
    }
    .cs-state {
      justify-content: center;
      font-size: 13px;
    }
    .cs-stats {
      left: 0;
      top: -18px;
      gap: 10px;
    }
    .cs-zr {
      right: 0;
      top: -20px;
      padding: 1px 6px;
      border: 1px solid var(--cs-axis);
      background: var(--cs-surface);
      color: var(--cs-text);
      cursor: pointer;
    }
    .cs-grid-h,
    .cs-ch,
    .cs-axis-x,
    .cs-thy {
      border-top: 1px solid var(--cs-grid);
    }
    .cs-grid-h,
    .cs-grid-v {
      opacity: 0.85;
    }
    .cs-grid-d,
    .cs-ch,
    .cs-thy {
      border-top-style: dashed;
    }
    .cs-grid-v {
      border-left: 1px dashed var(--cs-grid);
    }
    .cs-base {
      transition: opacity var(--cs-motion-duration) ease-out;
      @starting-style {
        opacity: 0;
      }
    }
    .cs-bar,
    .cs-combo-bar {
      transform-box: fill-box;
      transform-origin: bottom;
      animation: cs-grow-y var(--cs-motion-duration) var(--cs-motion-ease) both;
    }
    .cs-stacked-area,
    .cs-diverging-pos,
    .cs-diverging-neg {
      animation: cs-fade-in var(--cs-motion-duration) ease-out both;
    }
    .cs-cv {
      border-left: 1px solid var(--cs-crosshair);
    }
    .cs-annotation-v,
    .cs-thx {
      border-left: 1px dashed var(--cs-crosshair);
    }
    .cs-ch {
      border-top-color: var(--cs-crosshair);
    }
    .cs-axis-x {
      top: 100%;
    }
    .cs-tick-x {
      top: 4px;
      transform: translate(-50%);
    }
    .cs-tick-y {
      transform: translateY(-50%);
    }
    .cs-axis-y-left {
      right: 100%;
      .cs-tick-y {
        right: 6px;
      }
      .cs-axis-label-y {
        left: 100%;
      }
      .cs-tm {
        flex-direction: row-reverse;
        right: 0;
      }
    }
    .cs-axis-y-right {
      left: 100%;
      .cs-tick-y {
        left: 6px;
      }
      .cs-axis-label-y {
        right: 100%;
      }
      .cs-tm {
        left: 0;
      }
    }
    .cs-tm {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      &::before {
        content: '';
        width: 9px;
        height: 1.5px;
        background: var(--m, var(--cs-text));
      }
    }
    .cs-xm {
      top: 5px;
      &::before {
        content: '·';
        position: absolute;
        top: -11px;
        left: 50%;
        transform: translate(-50%);
      }
    }
    .cs-axis-dim {
      opacity: 0.35;
    }
    .cs-axis-label-x {
      left: 50%;
      top: 18px;
      transform: translate(-50%);
    }
    .cs-axis-label-y {
      top: -24px;
      font-weight: 500;
    }
    .cs-axis-label-x:empty,
    .cs-axis-label-y:empty,
    .cs-below:empty {
      display: none;
    }
    .cs-thy,
    .cs-thx {
      border-color: var(--cs-warn);
    }
    .cs-annotation-v {
      border-color: var(--cs-axis);
    }
    .cs-l {
      font-size: 10px;
      font-weight: 600;
    }
    .cs-tl,
    .cs-il {
      background: var(--cs-bg);
    }
    .cs-zl {
      left: 8px;
      top: 6px;
      font-weight: 500;
      opacity: 0.9;
    }
    .cs-tl {
      right: 4px;
      top: -15px;
      padding: 0 3px;
    }
    .cs-thx .cs-tl {
      right: auto;
      left: 4px;
      top: 2px;
    }
    .cs-annotation-label {
      left: 4px;
    }
    .cs-il {
      transform: translate(6px, -50%);
      padding: 1px 4px;
    }
    .cs-brush-layer {
      cursor: crosshair;
    }
    .cs-missing-gap {
      background: repeating-linear-gradient(-45deg, transparent 0 4px, var(--cs-grid) 4px 5px);
    }
    .cs-bs {
      background: var(--cs-selection);
      border-inline: 1px solid var(--cs-series-1);
    }
    .cs-ro {
      flex-wrap: wrap;
      gap: 4px 10px;
      min-height: 20px;
      font-size: 12px;
      line-height: 20px;
    }
    .cs-below {
      flex-direction: column;
      gap: 6px;
      margin-top: 14px;
    }
  }
  :global(.cs-tooltip) :global {
    .cs-th,
    .cs-tv,
    .cs-td {
      font-weight: 600;
    }
    .cs-th {
      margin-bottom: 4px;
      padding-bottom: 3px;
      border-bottom: 1px solid rgba(255, 255, 255, 0.14);
    }
    .cs-tr {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 14px;
      padding: 1px 0;
    }
    .cs-tn {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .cs-sw {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      flex: none;
    }
    .cs-sw-d {
      opacity: 0.45;
    }
    .cs-tv {
      background: rgba(255, 255, 255, 0.14);
      padding: 1px 6px;
      border-radius: 3px;
    }
    .cs-td {
      font-size: 11px;
      padding: 1px 0 2px 13px;
      color: var(--cs-text-muted);
    }
    .cs-td-u {
      color: var(--cs-good);
    }
    .cs-td-d {
      color: var(--cs-poor);
    }
    .cs-tm {
      opacity: 0.72;
    }
  }
  @keyframes cs-grow-y {
    from {
      transform: scaleY(0);
    }
  }
  @keyframes cs-fade-in {
    from {
      opacity: 0;
    }
  }
</style>
