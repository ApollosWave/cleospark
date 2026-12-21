<script module lang="ts">
  export type { PhaseSegment, PhaseTone, PhaseTooltipInfo } from '../../core/presets/phase.js';
</script>

<script lang="ts">
  import type { Snippet } from 'svelte';

  import {
    computePhaseLayout,
    formatPhaseTick,
    formatPhaseValue,
    type NormalizedPhase,
    type PhaseSegment,
    type PhaseTooltipInfo
  } from '../../core/presets/phase.js';
  import type { Rect } from '../../core/types.js';
  import EmptyState from '../EmptyState.svelte';
  import Tooltip from '../Tooltip.svelte';
  import { toRect } from '../tooltip-portal.js';

  interface Props {
    phases: ReadonlyArray<PhaseSegment>;
    markerLabel?: string;
    afterValue?: number;
    afterLabel?: string;
    unit?: string;
    formatValue?: (value: number) => string;
    showPhaseLabels?: boolean;
    tickCount?: number;
    max?: number;
    tooltip?: Snippet<[PhaseTooltipInfo]>;
    ariaLabel?: string;
    empty?: string | Snippet;
    class?: string;
  }

  let {
    phases,
    markerLabel = '',
    afterValue,
    afterLabel = '',
    unit = '',
    formatValue,
    showPhaseLabels = true,
    tickCount = 5,
    max,
    tooltip,
    ariaLabel = 'Phase breakdown',
    empty,
    class: className = ''
  }: Props = $props();

  let hoveredId = $state<string | null>(null);
  let tipInfo = $state<PhaseTooltipInfo | null>(null);
  let tipAnchor = $state<Rect | null>(null);

  const lay = $derived(computePhaseLayout(phases, { afterValue, afterLabel, max, tickCount }));
  const fmt = (v: number): string => formatPhaseValue(v, unit, formatValue);
  const deltaText = $derived(
    lay.delta === null ? '' : `${lay.delta > 0 ? '+' : lay.delta < 0 ? '-' : ''}${fmt(Math.abs(lay.delta))}`
  );

  const anchorFrom = (e: PointerEvent, el: Element): Rect =>
    e.clientX || e.clientY
      ? { left: e.clientX, top: e.clientY, width: 0, height: 0 }
      : toRect(el.getBoundingClientRect());

  function enterSeg(seg: NormalizedPhase, e: PointerEvent): void {
    hoveredId = seg.id;
    tipInfo = {
      kind: 'phase',
      label: seg.label,
      value: seg.value,
      start: seg.start,
      end: seg.start + seg.value,
      pct: lay.total > 0 ? (seg.value / lay.total) * 100 : 0,
      tone: seg.tone,
      color: seg.color
    };
    tipAnchor = anchorFrom(e, e.currentTarget as Element);
  }

  function enterDelta(e: PointerEvent): void {
    if (!lay.hasAfter || lay.delta === null) return;
    tipInfo = {
      kind: 'delta',
      label: afterLabel || (lay.improved ? 'Projected improvement' : 'Projected change'),
      value: lay.total,
      start: 0,
      end: lay.total,
      pct: lay.total > 0 ? (Math.abs(lay.delta) / lay.total) * 100 : 0,
      afterValue: afterValue as number,
      delta: lay.delta
    };
    tipAnchor = anchorFrom(e, e.currentTarget as Element);
  }

  function moveTip(e: PointerEvent): void {
    tipAnchor = anchorFrom(e, e.currentTarget as Element);
  }

  function leaveTip(): void {
    hoveredId = null;
    tipInfo = null;
    tipAnchor = null;
  }
</script>

<div class="cs-root cs-phase {className}" role="img" aria-label={ariaLabel}>
  {#if empty && lay.total === 0}
    <EmptyState {empty} class="cs-phase-empty" />
  {:else}
    <div class={['cs-phase-canvas', markerLabel && 'has-tag']}>
      {#if lay.total > 0}
        <span class="cs-phase-drop" style="left: {lay.totalPct}%" aria-hidden="true">
          {#if markerLabel}
            <span class="cs-phase-tag">{markerLabel}</span>
          {/if}
        </span>
      {/if}

      <div class={['cs-phase-bar', hoveredId !== null && 'has-hover']}>
        {#each lay.clean as seg (seg.id)}
          {#if seg.value > 0}
            <span
              class={['cs-phase-seg', `is-${seg.tone}`, hoveredId === seg.id && 'is-hovered']}
              data-phase={seg.id}
              style="left: {lay.pct(seg.start)}%; width: {lay.pct(seg.value)}%; {seg.color
                ? `--phase-c: ${seg.color}`
                : ''}"
              role="presentation"
              onpointerenter={(e) => enterSeg(seg, e)}
              onpointermove={moveTip}
              onpointerleave={leaveTip}
            ></span>
          {/if}
        {/each}
      </div>

      {#if showPhaseLabels}
        <div class="cs-phase-labels">
          {#each lay.clean as seg (seg.id)}
            {#if seg.value > 0}
              <span
                class={['cs-phase-item', hoveredId !== null && hoveredId !== seg.id && 'is-dim']}
                role="presentation"
                onpointerenter={(e) => enterSeg(seg, e)}
                onpointermove={moveTip}
                onpointerleave={leaveTip}
              >
                <span
                  class={['cs-phase-swatch', `is-${seg.tone}`]}
                  style={seg.color ? `--phase-c: ${seg.color}` : undefined}
                ></span>
                <span>{seg.label}</span>
                <strong class="cs-phase-val">{fmt(seg.value)}</strong>
              </span>
            {/if}
          {/each}
        </div>
      {/if}

      {#if lay.hasAfter && lay.afterPct !== null && lay.delta !== null}
        <div
          class={['cs-phase-delta-row', lay.improved ? 'is-good' : 'is-poor', lay.placeAfterAbove && 'label-above']}
          role="presentation"
          onpointerenter={enterDelta}
          onpointermove={moveTip}
          onpointerleave={leaveTip}
        >
          <span class="cs-phase-arrow" style="left: {lay.arrowLeft}%; width: {lay.arrowWidth}%">
            <span class={['cs-phase-head', lay.improved ? 'is-left' : 'is-right']}></span>
          </span>
          {#if lay.placeAfterAbove}
            <span class="cs-phase-after is-above" style="left: {lay.aboveLeft}%">
              {#if afterLabel}
                <span class="cs-phase-after-label">{afterLabel}</span>
              {/if}
              <strong>{fmt(afterValue as number)}</strong>
            </span>
          {:else}
            <span class="cs-phase-after is-inline" style="right: {100 - lay.arrowLeft}%">
              {#if afterLabel}
                <span class="cs-phase-after-label">{afterLabel}</span>
              {/if}
              <strong>{fmt(afterValue as number)}</strong>
            </span>
          {/if}
          <span class="cs-phase-badge" style="left: calc({Math.max(lay.totalPct, lay.afterPct)}% + 6px)">
            {deltaText}
          </span>
        </div>
      {/if}
    </div>

    <div class="cs-phase-axis" aria-hidden="true">
      {#each lay.ticks as tick, idx (idx)}
        <span class="cs-phase-tick" style="left: {lay.pct(tick)}%">
          <span class="cs-phase-tick-mark"></span>
          <span class="cs-phase-tick-text">{formatPhaseTick(tick, idx === lay.ticks.length - 1, unit)}</span>
        </span>
      {/each}
    </div>
  {/if}

  {#if tipInfo}
    <Tooltip open={true} anchor={tipAnchor}>
      {#if tooltip}
        {@render tooltip(tipInfo)}
      {:else if tipInfo.kind === 'phase'}
        <div class="cs-phase-tip">
          <div class="cs-phase-tip-head">
            <span
              class={['cs-phase-swatch', `is-${tipInfo.tone ?? 'solid'}`]}
              style={tipInfo.color ? `--phase-c: ${tipInfo.color}` : undefined}
            ></span>
            <strong>{tipInfo.label}</strong>
            <span>{fmt(tipInfo.value)}</span>
          </div>
          <div class="cs-phase-tip-sub">
            {tipInfo.pct.toFixed(1)}% of {fmt(lay.total)} ({fmt(tipInfo.start)} to {fmt(tipInfo.end)})
          </div>
        </div>
      {:else}
        <div class="cs-phase-tip">
          <div class="cs-phase-tip-head"><strong>{tipInfo.label}</strong></div>
          <div class="cs-phase-tip-sub">
            {fmt(tipInfo.value)} -&gt; {fmt(tipInfo.afterValue ?? 0)} ({deltaText}, {tipInfo.pct.toFixed(1)}%)
          </div>
        </div>
      {/if}
    </Tooltip>
  {/if}
</div>

<style>
  .cs-phase,
  .cs-phase-canvas,
  .cs-phase-tip {
    display: flex;
    flex-direction: column;
  }
  .cs-phase {
    font-variant-numeric: tabular-nums;
    font-size: 12px;
  }
  .cs-phase-canvas {
    position: relative;
    gap: 10px;
    padding-bottom: 10px;
  }
  .cs-phase-canvas.has-tag {
    padding-top: 24px;
  }
  :is(
    .cs-phase-drop,
    .cs-phase-tag,
    .cs-phase-seg,
    .cs-phase-arrow,
    .cs-phase-head,
    .cs-phase-after,
    .cs-phase-badge,
    .cs-phase-tick
  ) {
    position: absolute;
  }
  .cs-phase-drop {
    top: 0;
    bottom: 0;
    width: 1px;
    background: var(--cs-text, #0f172a);
    pointer-events: none;
    z-index: 2;
  }
  .cs-phase-canvas.has-tag .cs-phase-drop {
    top: 22px;
  }
  .cs-phase-tag {
    bottom: 100%;
    left: 50%;
    transform: translateX(-50%);
    padding: 2px 6px;
    border-radius: 2px;
    background: var(--cs-text, #0f172a);
    color: var(--cs-bg, #ffffff);
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.03em;
    line-height: 1.25;
    white-space: nowrap;
  }
  .cs-phase-bar {
    position: relative;
    width: 100%;
    height: 11px;
  }
  .cs-phase-seg {
    top: 0;
    height: 100%;
    box-sizing: border-box;
    cursor: pointer;
    transition: opacity 140ms ease;
  }
  .cs-phase-bar.has-hover .cs-phase-seg:not(.is-hovered) {
    opacity: 0.34;
  }
  :is(.cs-phase-seg, .cs-phase-swatch).is-hollow {
    background: var(--cs-bg, #ffffff);
    border: 1.25px solid var(--cs-axis, #64748b);
  }
  .cs-phase-seg.is-line {
    top: 50%;
    height: 1.5px;
    transform: translateY(-50%);
    background: var(--cs-axis, #64748b);
  }
  .cs-phase-swatch.is-line {
    height: 1.5px;
    background: var(--cs-axis, #64748b);
  }
  :is(.cs-phase-seg, .cs-phase-swatch).is-solid {
    background: var(--phase-c, var(--cs-text, #0f172a));
  }
  :is(.cs-phase-seg, .cs-phase-swatch).is-muted {
    background: var(--phase-c, var(--cs-text-muted, #64748b));
    opacity: 0.72;
  }
  :is(.cs-phase-seg, .cs-phase-swatch).is-accent {
    background: var(--phase-c, var(--cs-series-1, #13acf0));
  }
  .cs-phase-labels {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 14px;
    position: relative;
    z-index: 1;
  }
  .cs-phase-item {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    font-size: 11.5px;
    color: var(--cs-text-muted, #64748b);
    cursor: pointer;
    transition: opacity 140ms ease;
  }
  .cs-phase-item.is-dim {
    opacity: 0.38;
  }
  .cs-phase-val {
    font-weight: 600;
    color: var(--cs-text, #0f172a);
  }
  .cs-phase-swatch {
    width: 9px;
    height: 6px;
    flex: 0 0 auto;
    box-sizing: border-box;
  }
  .cs-phase-delta-row {
    position: relative;
    height: 24px;
    cursor: pointer;
    --delta-c: var(--cs-good, #1e8e5a);
  }
  .cs-phase-delta-row.is-poor {
    --delta-c: var(--cs-poor, #c93b3b);
  }
  .cs-phase-delta-row.label-above {
    margin-top: 14px;
  }
  .cs-phase-arrow {
    top: 50%;
    height: 1.5px;
    transform: translateY(-50%);
    background: var(--delta-c);
  }
  .cs-phase-head {
    top: 50%;
    width: 0;
    height: 0;
    border-block: 4px solid transparent;
    transform: translateY(-50%);
  }
  .cs-phase-head.is-left {
    left: -1px;
    border-right: 6px solid var(--delta-c);
  }
  .cs-phase-head.is-right {
    right: -1px;
    border-left: 6px solid var(--delta-c);
  }
  .cs-phase-after {
    display: inline-flex;
    align-items: baseline;
    gap: 5px;
    font-size: 11.5px;
    color: var(--delta-c);
    white-space: nowrap;
  }
  .cs-phase-after.is-inline {
    top: 50%;
    transform: translateY(-50%);
    padding-right: 8px;
  }
  .cs-phase-after.is-above {
    bottom: calc(50% + 4px);
  }
  .cs-phase-after-label {
    font-weight: 500;
  }
  .cs-phase-badge {
    top: 50%;
    transform: translateY(-50%);
    padding: 2px 6px;
    border-radius: 3px;
    background: var(--delta-c);
    color: #fff;
    font-size: 11px;
    font-weight: 600;
    line-height: 1.25;
    white-space: nowrap;
  }
  .cs-phase-axis {
    position: relative;
    height: 20px;
    border-top: 1px solid var(--cs-axis, #94a3b8);
  }
  .cs-phase-tick {
    top: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    transform: translateX(-50%);
  }
  .cs-phase-tick:first-child {
    transform: none;
    align-items: flex-start;
  }
  .cs-phase-tick-mark {
    width: 1px;
    height: 4px;
    background: var(--cs-axis, #94a3b8);
  }
  .cs-phase-tick-text {
    margin-top: 2px;
    font-size: 10.5px;
    color: var(--cs-text-muted, #64748b);
    white-space: nowrap;
  }
  .cs-phase :global(.cs-phase-empty) {
    color: var(--cs-text-muted, #64748b);
  }
  .cs-phase-tip {
    gap: 2px;
    white-space: nowrap;
  }
  .cs-phase-tip-head {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .cs-phase-tip-sub {
    font-size: 11px;
    opacity: 0.78;
  }
</style>
