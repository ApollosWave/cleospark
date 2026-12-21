<script lang="ts">
  import { safeColor } from '../../core/escape.js';
  import { resolveAxisTicks } from '../../core/ticks.js';
  import type { AxisTickSpec } from '../../core/types.js';
  import { computeAxisTicks, formatAxisTick, getChartContext, resolveYTickCount } from '../context.svelte.js';

  interface Props {
    yAxisId?: string;
    position?: 'left' | 'right';
    tickCount?: number;
    ticks?: ReadonlyArray<number | AxisTickSpec>;
    tickMarks?: boolean;
    format?: (value: number) => string;
    label?: string;
    class?: string;
  }

  let {
    yAxisId,
    position,
    tickCount,
    ticks: explicitTicks,
    tickMarks,
    format,
    label,
    class: className = ''
  }: Props = $props();
  const ctx = getChartContext();

  const cfg = $derived(yAxisId ? ctx.yAxes[yAxisId] : ctx.yAxis);
  const scale = $derived(ctx.getYScale(yAxisId));
  const resolvedPos = $derived(position ?? (cfg?.position === 'right' ? 'right' : 'left'));
  const count = $derived(resolveYTickCount(tickCount, cfg?.tickCount, ctx.plotHeight));
  const tickSpecs = $derived<AxisTickSpec[]>(
    resolveAxisTicks(explicitTicks ?? cfg?.ticks) ??
      computeAxisTicks(cfg?.scale, scale.domain[0], scale.domain[1], count).map((value) => ({ value }))
  );
  const hasMarks = $derived(Boolean(tickMarks ?? cfg?.tickMarks ?? tickSpecs.some((t) => t.color)));
  const fmt = $derived(
    format ??
      (cfg?.format as ((value: number) => string) | undefined) ??
      (!yAxisId || resolvedPos !== 'right' ? ctx.formatY : undefined) ??
      formatAxisTick
  );
  const dimmed = $derived(ctx.isAxisDimmed(yAxisId));
  const axisLabel = $derived(label ?? cfg?.label);
</script>

<div
  class={['cs-axis-y', `cs-axis-y-${resolvedPos}`, hasMarks && 'cs-axis-marks', dimmed && 'cs-axis-dim', className]}
  aria-hidden="true"
>
  {#each tickSpecs as tk (tk.value)}
    <span
      class="cs-tick-y"
      style="top: {scale(tk.value)}%{tk.color ? `;--cs-tm:${safeColor(tk.color, 'var(--cs-text)')}` : ''}"
    >
      {tk.label ?? fmt(tk.value)}
    </span>
  {/each}
  {#if axisLabel}
    <span class="cs-axis-label-y">{axisLabel}</span>
  {/if}
</div>

<style>
  :global(.cs-axis-y) {
    position: absolute;
    top: 0;
    bottom: 0;
    pointer-events: none;
    font-variant-numeric: tabular-nums;
    :global {
      &.cs-axis-dim {
        opacity: 0.4;
      }
      &.cs-axis-y-left {
        right: 100%;
        padding-right: 6px;
        .cs-tick-y {
          right: 6px;
        }
        .cs-axis-label-y {
          left: 0;
        }
        &.cs-axis-marks .cs-tick-y {
          right: 0;
          padding-right: 14px;
          &::before {
            right: 0;
          }
        }
      }
      &.cs-axis-y-right {
        left: 100%;
        padding-left: 6px;
        .cs-tick-y {
          left: 6px;
        }
        .cs-axis-label-y {
          right: 0;
        }
        &.cs-axis-marks .cs-tick-y {
          left: 0;
          padding-left: 14px;
          &::before {
            left: 0;
          }
        }
      }
      .cs-tick-y,
      .cs-axis-label-y {
        position: absolute;
        font-size: 11px;
        color: var(--cs-text-muted, #64748b);
        white-space: nowrap;
      }
      .cs-tick-y {
        transform: translateY(-50%);
      }
      &.cs-axis-marks .cs-tick-y::before {
        content: '';
        position: absolute;
        top: 50%;
        width: 10px;
        height: 1.5px;
        margin-top: -0.75px;
        background: var(--cs-tm, var(--cs-text));
      }
      .cs-axis-label-y {
        top: -24px;
      }
    }
  }
</style>
