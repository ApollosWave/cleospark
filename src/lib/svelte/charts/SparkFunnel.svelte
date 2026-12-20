<script lang="ts">
  import type { Snippet } from 'svelte';

  import { formatValue as formatNum } from '../../core/format.js';
  import {
    computeFunnelStages,
    formatFunnelPct,
    type FunnelScale,
    type FunnelStage,
    type FunnelStageContext
  } from '../../core/presets/funnel.js';
  import EmptyState from '../EmptyState.svelte';
  import { createHoverAnchor } from '../hover.svelte.js';
  import { placeTooltip, portalTooltip } from '../tooltip-portal.js';

  interface Props {
    data: ReadonlyArray<FunnelStage>;
    width?: number;
    height?: number;
    color?: string;
    scale?: FunnelScale;
    loading?: boolean;
    ariaLabel?: string;
    formatValue?: (value: number) => string;
    tooltip?: Snippet<[FunnelStageContext]>;
    empty?: string | Snippet;
    class?: string;
    style?: string;
  }

  let {
    data,
    width = 96,
    height = 32,
    color,
    scale = 'auto',
    loading = false,
    ariaLabel = 'Spark funnel chart',
    formatValue = (v: number) => formatNum(v, { kind: 'number' }),
    tooltip,
    empty,
    class: className = '',
    style: styleAttr
  }: Props = $props();

  let rootEl = $state<HTMLDivElement>();
  const hover = createHoverAnchor<number>();
  const stages = $derived(computeFunnelStages(data, color, scale));
  const activeStage = $derived(hover.active !== null ? (stages[hover.active] ?? null) : null);
</script>

<div
  class="cs-root cs-spark-funnel {className}"
  style="width: {width}px; height: {height}px;{styleAttr ?? ''}"
  aria-busy={loading ? 'true' : undefined}
  data-scaled={stages[0]?.isLogScaled ? 'log' : 'linear'}
  bind:this={rootEl}
>
  {#if loading}
    <span class="cs-sf-skel" role="status" aria-label="Loading funnel"></span>
  {:else if stages.length === 0}
    <EmptyState {empty} fallback="—" />
  {:else}
    <div class="cs-sf-grid" role="group" aria-label={ariaLabel}>
      {#each stages as s (s.stage.id ?? s.index)}
        <div
          class={['cs-sf-bar-wrap', hover.active !== null && hover.active !== s.index && 'is-dimmed']}
          role="button"
          tabindex="0"
          data-index={s.index}
          aria-label="{s.stage.label}: {formatValue(s.value)} ({formatFunnelPct(s.pctOfStart)})"
          onpointerenter={(e) => hover.enter(s.index, e.currentTarget, e)}
          onpointermove={hover.move}
          onpointerleave={() => hover.leave(s.index)}
          onfocus={(e) => hover.enter(s.index, e.currentTarget)}
          onblur={() => hover.leave(s.index)}
        >
          <span
            class="cs-sf-bar"
            style="height: {(Math.max(0.08, s.ratio) * 100).toFixed(1)}%; background: {s.color}"
          ></span>
        </div>
        {#if s.connectorD}
          <svg class="cs-sf-conn" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <path d={s.connectorD} fill={s.color} fill-opacity="0.24" />
          </svg>
        {/if}
      {/each}
    </div>
  {/if}

  {#if activeStage}
    <div
      class="cs-tip cs-sf-tip"
      role="tooltip"
      {@attach portalTooltip(rootEl)}
      {@attach placeTooltip(hover.pointer, hover.anchorEl, rootEl)}
    >
      {#if tooltip}
        {@render tooltip(activeStage)}
      {:else}
        <strong>{activeStage.stage.label}</strong>
        <div class="cs-sf-tip-row">
          <span>{formatValue(activeStage.value)}</span>
          <span>{formatFunnelPct(activeStage.pctOfStart)}</span>
        </div>
      {/if}
    </div>
  {/if}
</div>

<style>
  .cs-spark-funnel {
    display: inline-flex;
    align-items: stretch;
    font-variant-numeric: tabular-nums;
  }
  .cs-sf-grid {
    display: flex;
    align-items: flex-end;
    width: 100%;
    height: 100%;
  }
  .cs-sf-bar-wrap {
    flex: 1 1 0;
    height: 100%;
    display: flex;
    align-items: flex-end;
    cursor: pointer;
    transition: opacity 140ms ease;
  }
  .cs-sf-bar-wrap.is-dimmed {
    opacity: 0.4;
  }
  .cs-sf-bar-wrap:focus-visible {
    outline: 2px solid var(--cs-series-1, #13acf0);
    outline-offset: 1px;
    border-radius: 2px;
  }
  .cs-sf-bar {
    display: block;
    width: 100%;
    border-radius: 2px 2px 0 0;
  }
  .cs-sf-conn {
    flex: 0.35 1 0;
    height: 100%;
    pointer-events: none;
  }
  .cs-sf-skel {
    width: 100%;
    height: 100%;
    border-radius: 3px;
    background: var(--cs-surface-2, #e5e9ee);
  }
  .cs-sf-tip-row {
    display: flex;
    gap: 8px;
    margin-top: 2px;
  }
</style>
