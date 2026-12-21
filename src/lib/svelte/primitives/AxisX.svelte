<script module lang="ts">
  import type { XDatum } from '../../core/types.js';

  export interface XTickContext {
    value: XDatum;
    index: number;
    label: string;
    angle: number;
  }
</script>

<script lang="ts">
  import type { Snippet } from 'svelte';

  import { formatUtcTick } from '../../core/ticks.js';
  import { computeAxisTicks, formatAxisTick, getChartContext } from '../context.svelte.js';

  interface Props {
    ticks?: ReadonlyArray<number>;
    tickCount?: number;
    tickAngle?: number;
    format?: (value: XDatum) => string;
    label?: string;
    xTick?: Snippet<[XTickContext]>;
    class?: string;
  }

  let { ticks: explicitTicks, tickCount, tickAngle, format, label, xTick, class: className = '' }: Props = $props();
  const ctx = getChartContext();

  const spanMs = $derived(Math.abs(ctx.xDomain[1] - ctx.xDomain[0]));
  const angle = $derived(tickAngle ?? ctx.xAxis?.tickAngle ?? 0);
  const ticks = $derived(
    explicitTicks ??
      computeAxisTicks(
        ctx.xScaleType,
        ctx.xDomain[0],
        ctx.xDomain[1],
        tickCount ?? ctx.xAxis?.tickCount ?? 6,
        ctx.plotWidth,
        ctx.xNums,
        ctx.xAxis?.timeZone ?? ctx.timeZone
      )
  );
  const fmt = $derived(
    format ??
      ctx.formatX ??
      ctx.xAxis?.format ??
      ((v: XDatum) =>
        ctx.xScaleType === 'time'
          ? formatUtcTick(Number(v), spanMs, ctx.xAxis?.locale ?? ctx.locale, ctx.xAxis?.timeZone ?? ctx.timeZone)
          : ctx.xScaleType === 'band'
            ? String(ctx.data.x[Math.round(Number(v))] ?? '')
            : formatAxisTick(Number(v)))
  );
  const axisLabel = $derived(label ?? ctx.xAxis?.label);
</script>

<div class="cs-axis-x {className}" aria-hidden="true">
  {#each ticks as tick, i (tick)}
    <span
      class={['cs-tick-x', !xTick && angle < 0 && 'is-ang-neg', !xTick && angle > 0 && 'is-ang-pos']}
      style="left: {ctx.xScale(tick)}%; {angle ? `--cs-ta:${angle}deg` : ''}"
    >
      {#if xTick}
        {@render xTick({ value: tick, index: i, label: fmt(tick), angle })}
      {:else}
        {fmt(tick)}
      {/if}
    </span>
  {/each}
  {#if axisLabel}
    <span class="cs-axis-label-x">{axisLabel}</span>
  {/if}
</div>

<style>
  :global(.cs-axis-x) {
    position: absolute;
    left: 0;
    right: 0;
    top: 100%;
    border-top: 1px solid var(--cs-axis, #94a3b8);
    pointer-events: none;
    font-variant-numeric: tabular-nums;
    :global {
      .cs-tick-x,
      .cs-axis-label-x {
        position: absolute;
        transform: translateX(-50%);
        font-size: 11px;
        color: var(--cs-text-muted, #64748b);
      }
      .cs-tick-x {
        top: 4px;
        white-space: nowrap;
      }
      .cs-tick-x.is-ang-neg {
        transform-origin: 100% 0;
        transform: translateX(-100%) rotate(var(--cs-ta));
        text-align: right;
      }
      .cs-tick-x.is-ang-pos {
        transform-origin: 0 0;
        transform: translateX(0) rotate(var(--cs-ta));
        text-align: left;
      }
      .cs-axis-label-x {
        left: 50%;
        top: 18px;
      }
    }
  }
</style>
