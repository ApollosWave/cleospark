<script lang="ts">
  import { safeColor } from '../../core/escape.js';
  import { resolveAxisTicks } from '../../core/ticks.js';
  import { computeAxisTicks, getChartContext, resolveYTickCount } from '../context.svelte.js';

  interface Props {
    horizontal?: boolean;
    vertical?: boolean;
    dashed?: boolean;
    color?: string;
    yAxisId?: string;
    xCount?: number;
    yCount?: number;
    class?: string;
  }

  let {
    horizontal = true,
    vertical = false,
    dashed = false,
    color,
    yAxisId,
    xCount,
    yCount,
    class: className = ''
  }: Props = $props();

  const ctx = getChartContext();
  const yCfg = $derived(yAxisId ? ctx.yAxes[yAxisId] : ctx.yAxis);
  const yScale = $derived(ctx.getYScale(yAxisId));
  const safeGridCol = $derived(color ? safeColor(color, '') : '');
  const yTicks = $derived(
    horizontal
      ? (resolveAxisTicks(yCfg?.ticks)?.map((t) => t.value) ??
          computeAxisTicks(
            yCfg?.scale,
            yScale.domain[0],
            yScale.domain[1],
            resolveYTickCount(yCount, yCfg?.tickCount, ctx.plotHeight)
          ))
      : []
  );
  const xTicks = $derived(
    vertical
      ? (resolveAxisTicks(ctx.xAxis?.ticks)?.map((t) => t.value) ??
          computeAxisTicks(
            ctx.xScaleType,
            ctx.xDomain[0],
            ctx.xDomain[1],
            xCount ?? ctx.xAxis?.tickCount ?? 6,
            ctx.plotWidth,
            ctx.xNums,
            ctx.xAxis?.timeZone ?? ctx.timeZone
          ))
      : []
  );
</script>

<div class="cs-grid {className}" aria-hidden="true">
  {#each yTicks as tick (tick)}
    <div
      class={['cs-grid-h', dashed && 'cs-grid-d']}
      style="top: {yScale(tick)}%{safeGridCol ? `;border-color:${safeGridCol}` : ''}"
    ></div>
  {/each}
  {#each xTicks as tick (tick)}
    <div class="cs-grid-v" style="left: {ctx.xScale(tick)}%{safeGridCol ? `;border-color:${safeGridCol}` : ''}"></div>
  {/each}
</div>

<style>
  :global(.cs-grid) {
    position: absolute;
    inset: 0;
    pointer-events: none;
    :global {
      .cs-grid-h,
      .cs-grid-v {
        position: absolute;
      }
      .cs-grid-h {
        left: 0;
        right: 0;
        border-top: 1px solid var(--cs-grid, #e2e8f0);
      }
      .cs-grid-h.cs-grid-d {
        border-top-style: dashed;
      }
      .cs-grid-v {
        top: 0;
        bottom: 0;
        border-left: 1px solid var(--cs-grid, #e2e8f0);
      }
    }
  }
</style>
