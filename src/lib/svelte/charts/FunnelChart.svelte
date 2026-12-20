<script module lang="ts">
  import type { Snippet } from 'svelte';

  import type { FunnelScale, FunnelStage, FunnelStageContext } from '../../core/presets/funnel.js';

  export type { FunnelScale, FunnelStage, FunnelStageContext };

  export interface FunnelChartProps {
    data: ReadonlyArray<FunnelStage>;
    orientation?: 'vertical' | 'horizontal';
    scale?: FunnelScale;
    invertDelta?: boolean;
    height?: number;
    color?: string;
    loading?: boolean;
    activeIndex?: number | null;
    ariaLabel?: string;
    emptyText?: string;
    formatValue?: (value: number) => string;
    tooltip?: Snippet<[FunnelStageContext]>;
    empty?: string | Snippet;
    class?: string;
    style?: string;
  }
</script>

<script lang="ts">
  import { formatDelta, formatValue as formatNum } from '../../core/format.js';
  import { computeFunnelStages, formatFunnelPct, funnelGridTemplate } from '../../core/presets/funnel.js';
  import EmptyState from '../EmptyState.svelte';
  import { createHoverAnchor } from '../hover.svelte.js';
  import { placeTooltip, portalTooltip } from '../tooltip-portal.js';

  let {
    data,
    orientation = 'vertical',
    scale = 'auto',
    invertDelta = false,
    height = 180,
    color,
    loading = false,
    activeIndex = $bindable(null),
    ariaLabel = 'Conversion funnel',
    emptyText = 'No funnel data',
    formatValue = (value: number) => formatNum(value, { kind: 'number' }),
    tooltip,
    empty,
    class: className = '',
    style: styleAttr
  }: FunnelChartProps = $props();

  let rootEl = $state<HTMLDivElement>();
  const hover = createHoverAnchor<number>();

  const computed = $derived(computeFunnelStages(data, color, scale));
  const isLogScaled = $derived(computed[0]?.isLogScaled ?? false);
  const hasActive = $derived(activeIndex !== null && activeIndex >= 0 && activeIndex < computed.length);
  const views = $derived(
    computed.map((item) => ({
      ...item,
      isActive: hasActive && activeIndex === item.index,
      isDimmed: hasActive && activeIndex !== item.index,
      connectorDimmed: hasActive && activeIndex !== item.index && activeIndex !== item.index + 1
    }))
  );
  const activeStage = $derived.by((): FunnelStageContext | null => {
    if (!hasActive || activeIndex === null) return null;
    const s = computed[activeIndex];
    return s
      ? {
          index: s.index,
          stage: s.stage,
          value: s.value,
          droppedCount: s.droppedCount,
          pctOfStart: s.pctOfStart,
          pctOfPrev: s.pctOfPrev,
          dropOffPct: s.dropOffPct,
          color: s.color
        }
      : null;
  });
  const tipAnchor = $derived(
    activeStage
      ? hover.anchorEl?.getAttribute('data-index') === String(activeStage.index)
        ? hover.anchorEl
        : (rootEl?.querySelector(`[data-index="${activeStage.index}"]`) ?? null)
      : null
  );
  const gridTemplate = $derived(funnelGridTemplate(computed.length));

  function setActive(index: number, el: Element, e?: PointerEvent): void {
    activeIndex = index;
    hover.enter(index, el, e && Number.isFinite(e.clientX) && Number.isFinite(e.clientY) ? e : undefined);
  }

  function movePointer(e: PointerEvent): void {
    if (Number.isFinite(e.clientX) && Number.isFinite(e.clientY)) hover.move(e);
  }

  function clearActive(index: number): void {
    hover.leave(index);
    if (activeIndex === index) activeIndex = null;
  }
</script>

<div
  class="cs-root cs-funnel cs-funnel-{orientation} {className}"
  style={styleAttr}
  aria-busy={loading ? 'true' : undefined}
  data-scaled={isLogScaled ? 'log' : 'linear'}
  bind:this={rootEl}
>
  {#if loading}
    <div class="cs-funnel-state">Loading funnel</div>
  {:else if computed.length === 0}
    <EmptyState empty={empty ?? emptyText} fallback="No funnel data" class="cs-funnel-state" />
  {:else if orientation === 'vertical'}
    {#if isLogScaled}
      <div class="cs-funnel-scale-note">Log scale (steep drop-off)</div>
    {/if}
    <div class="cs-funnel-grid" style="grid-template-columns: {gridTemplate}" role="group" aria-label={ariaLabel}>
      {#each views as item (item.stage.id ?? item.index)}
        <div
          class={['cs-funnel-stage', item.isActive && 'is-active', item.isDimmed && 'is-dimmed']}
          role="button"
          tabindex="0"
          data-index={item.index}
          data-active={item.isActive ? 'true' : undefined}
          onpointerenter={(e) => setActive(item.index, e.currentTarget, e)}
          onpointermove={movePointer}
          onpointerleave={() => clearActive(item.index)}
          onfocus={(e) => setActive(item.index, e.currentTarget)}
          onblur={() => clearActive(item.index)}
        >
          <div class="cs-funnel-header">
            <span class="cs-funnel-label">{item.stage.label}</span>
            <span class="cs-funnel-pct">{formatFunnelPct(item.pctOfStart)}</span>
            <div class="cs-funnel-meta">
              <span class="cs-funnel-count">{formatValue(item.value)}</span>
              {#if item.stage.delta !== undefined}
                <span class={['cs-funnel-delta', item.deltaClass, invertDelta && 'is-inverted']}>
                  {formatDelta(item.stage.delta, 0)}
                </span>
              {/if}
            </div>
          </div>
          <div class="cs-funnel-track-v" style="height: {height}px">
            <div
              class="cs-funnel-bar-v"
              style="height: {(item.ratio * 100).toFixed(2)}%; background: {item.color}"
            ></div>
          </div>
        </div>
        {#if item.connectorD !== null}
          <div class={['cs-funnel-gap', item.connectorDimmed && 'is-dimmed']} aria-hidden="true">
            <div class="cs-funnel-gap-head">
              <span class="cs-funnel-dropoff">
                {item.nextDropOffPct === null ? '—' : `↘ ${formatFunnelPct(item.nextDropOffPct)}`}
              </span>
            </div>
            <svg
              class="cs-funnel-connector"
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              style="height: {height}px"
              aria-hidden="true"
            >
              <path d={item.connectorD} fill={item.color} fill-opacity="0.22" />
            </svg>
          </div>
        {/if}
      {/each}
    </div>
  {:else}
    {#if isLogScaled}
      <div class="cs-funnel-scale-note">Log scale (steep drop-off)</div>
    {/if}
    <div class="cs-funnel-rows" role="group" aria-label={ariaLabel}>
      {#each views as item, i (item.stage.id ?? item.index)}
        <div
          class={['cs-funnel-row', item.isActive && 'is-active', item.isDimmed && 'is-dimmed']}
          role="button"
          tabindex="0"
          data-index={item.index}
          data-active={item.isActive ? 'true' : undefined}
          onpointerenter={(e) => setActive(item.index, e.currentTarget, e)}
          onpointermove={movePointer}
          onpointerleave={() => clearActive(item.index)}
          onfocus={(e) => setActive(item.index, e.currentTarget)}
          onblur={() => clearActive(item.index)}
        >
          <span class="cs-funnel-row-label">{item.stage.label}</span>
          <div class="cs-funnel-track-h">
            <div
              class="cs-funnel-bar-h"
              style="width: {(item.ratio * 100).toFixed(2)}%; background: {item.color}"
            ></div>
          </div>
          <span class="cs-funnel-row-count">{formatValue(item.value)}</span>
          <span class="cs-funnel-row-pct">{formatFunnelPct(item.pctOfStart)}</span>
          <span class="cs-funnel-row-drop">
            {i > 0 ? (item.dropOffPct === null ? '—' : `↘ ${formatFunnelPct(item.dropOffPct)}`) : ''}
          </span>
        </div>
      {/each}
    </div>
  {/if}

  {#if activeStage}
    <div
      class="cs-tip cs-funnel-tip"
      role="tooltip"
      {@attach portalTooltip(rootEl)}
      {@attach placeTooltip(hover.pointer, tipAnchor, rootEl)}
    >
      {#if tooltip}
        {@render tooltip(activeStage)}
      {:else}
        <div class="cs-funnel-tip-title">{activeStage.stage.label}</div>
        <div class="cs-funnel-tip-row">
          <span>Reached {formatValue(activeStage.value)}</span>
          <span>{formatFunnelPct(activeStage.pctOfStart)}</span>
        </div>
        {#if activeStage.index > 0}
          <div class="cs-funnel-tip-row cs-funnel-tip-sub">
            <span>Dropped {formatValue(activeStage.droppedCount)}</span>
            <span>Drop-off {formatFunnelPct(activeStage.dropOffPct)}</span>
          </div>
        {/if}
      {/if}
    </div>
  {/if}
</div>

<style>
  .cs-funnel {
    width: 100%;
    font-size: 13px;
    font-variant-numeric: tabular-nums;
  }
  .cs-funnel-grid {
    display: grid;
    align-items: end;
    width: 100%;
  }
  .cs-funnel-stage {
    display: flex;
    flex-direction: column;
    gap: 10px;
    cursor: pointer;
    transition: opacity var(--cs-motion-duration, 220ms) var(--cs-motion-ease, cubic-bezier(0.22, 1, 0.36, 1));
  }
  .cs-funnel-stage:focus,
  .cs-funnel-row:focus {
    outline: none;
  }
  .cs-funnel-stage:focus-visible,
  .cs-funnel-row:focus-visible {
    outline: 2px solid var(--cs-text, #0f172a);
    outline-offset: 2px;
    border-radius: 4px;
  }
  .cs-funnel-stage.is-dimmed,
  .cs-funnel-row.is-dimmed,
  .cs-funnel-gap.is-dimmed {
    opacity: 0.45;
  }
  .cs-funnel-header {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .cs-funnel-label {
    font-size: 12px;
    color: var(--cs-text-muted, #64748b);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .cs-funnel-pct {
    font-size: 18px;
    font-weight: 700;
    color: var(--cs-text, #0f172a);
    line-height: 1.15;
  }
  .cs-funnel-meta {
    display: flex;
    align-items: baseline;
    gap: 6px;
    font-size: 12px;
    color: var(--cs-text-muted, #64748b);
  }
  .cs-funnel-delta {
    color: var(--cs-text-muted, #64748b);
    font-weight: 500;
  }
  .cs-funnel-delta.cs-delta-up,
  .cs-funnel-delta.cs-delta-down.is-inverted {
    color: var(--cs-good, #1e8e5a);
  }
  .cs-funnel-delta.cs-delta-down,
  .cs-funnel-delta.cs-delta-up.is-inverted {
    color: var(--cs-poor, #c93b3b);
  }
  .cs-funnel-scale-note {
    margin-bottom: 6px;
    font-size: 11px;
    color: var(--cs-text-muted, #64748b);
    text-align: right;
  }
  .cs-funnel-tip-sub {
    opacity: 0.8;
    margin-top: 2px;
  }
  .cs-funnel-track-v {
    display: flex;
    align-items: flex-end;
    background: var(--cs-surface, #f8fafc);
    border-bottom: 1px solid var(--cs-grid, #e2e8f0);
  }
  .cs-funnel-bar-v {
    width: 100%;
    transform-origin: bottom;
    transform: scaleY(1);
    transition:
      height 320ms var(--cs-motion-ease, cubic-bezier(0.22, 1, 0.36, 1)),
      opacity 180ms ease,
      transform 220ms var(--cs-motion-ease, cubic-bezier(0.22, 1, 0.36, 1));
  }
  .cs-funnel-gap {
    display: flex;
    flex-direction: column;
    gap: 10px;
    align-items: stretch;
    transition: opacity 180ms ease;
  }
  .cs-funnel-gap-head {
    display: flex;
    justify-content: center;
    align-items: flex-end;
    min-height: 18px;
    font-size: 11px;
    color: var(--cs-text-muted, #64748b);
  }
  .cs-funnel-connector {
    display: block;
    width: 100%;
  }
  .cs-funnel-connector path {
    transform-origin: bottom;
    transform: scaleY(1);
    transition:
      opacity 180ms ease,
      fill-opacity 180ms ease,
      transform 220ms var(--cs-motion-ease, cubic-bezier(0.22, 1, 0.36, 1));
  }
  .cs-funnel-rows {
    display: grid;
    grid-template-columns: minmax(90px, max-content) minmax(100px, 1fr) auto auto auto;
    gap: var(--cs-bar-gap, 8px) 10px;
  }
  .cs-funnel-row {
    display: grid;
    grid-column: 1 / -1;
    grid-template-columns: subgrid;
    align-items: center;
    padding: 4px 6px;
    border-radius: 4px;
    cursor: pointer;
    transition: opacity var(--cs-motion-duration, 220ms) var(--cs-motion-ease, cubic-bezier(0.22, 1, 0.36, 1));
  }
  .cs-funnel-row.is-active {
    background: var(--cs-surface, #f8fafc);
  }
  .cs-funnel-row-label {
    color: var(--cs-text, #0f172a);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .cs-funnel-track-h {
    height: 16px;
    background: var(--cs-surface, #f8fafc);
    border-radius: 3px;
    overflow: hidden;
  }
  .cs-funnel-bar-h {
    height: 100%;
    transform-origin: left;
    transform: scaleX(1);
    transition:
      width 320ms var(--cs-motion-ease, cubic-bezier(0.22, 1, 0.36, 1)),
      opacity 180ms ease,
      transform 220ms var(--cs-motion-ease, cubic-bezier(0.22, 1, 0.36, 1));
  }
  @starting-style {
    .cs-funnel-bar-v {
      transform: scaleY(0);
    }
    .cs-funnel-bar-h {
      transform: scaleX(0);
    }
    .cs-funnel-connector path {
      transform: scaleY(0);
      opacity: 0;
    }
  }
  .cs-funnel-row-count,
  .cs-funnel-row-pct,
  .cs-funnel-row-drop {
    text-align: right;
    white-space: nowrap;
  }
  .cs-funnel-row-pct,
  .cs-funnel-row-drop {
    color: var(--cs-text-muted, #64748b);
    font-size: 12px;
  }
  .cs-funnel :global(.cs-funnel-state) {
    color: var(--cs-text-muted, #64748b);
    padding: 12px;
  }
  .cs-funnel-tip-title {
    font-weight: 600;
    margin-bottom: 2px;
  }
  .cs-funnel-tip-row {
    display: flex;
    gap: 8px;
  }
  @media (prefers-reduced-motion: reduce) {
    .cs-funnel-stage,
    .cs-funnel-row,
    .cs-funnel-gap,
    .cs-funnel-bar-v,
    .cs-funnel-bar-h,
    .cs-funnel-connector path {
      transition: none;
    }
  }
</style>
