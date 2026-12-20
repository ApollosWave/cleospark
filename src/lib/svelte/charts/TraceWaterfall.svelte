<script lang="ts">
  import type { Snippet } from 'svelte';
  import { SvelteSet } from 'svelte/reactivity';

  import {
    formatDurationMs,
    formatOffsetMs,
    layoutTrace,
    traceSpanColor,
    type TraceLayoutRow,
    type TraceSpan
  } from '../../core/presets/trace.js';
  import EmptyState from '../EmptyState.svelte';
  import { createHoverAnchor } from '../hover.svelte.js';
  import { placeTooltip, portalTooltip } from '../tooltip-portal.js';
  import TraceSpanTable from './TraceSpanTable.svelte';

  interface Props {
    spans: ReadonlyArray<TraceSpan>;
    totalMs?: number;
    minBarPct?: number;
    collapsible?: boolean;
    showDetails?: boolean;
    loading?: boolean;
    activeId?: string | null;
    ariaLabel?: string;
    emptyText?: string;
    tooltip?: Snippet<[TraceLayoutRow]>;
    details?: Snippet<[TraceLayoutRow]>;
    empty?: string | Snippet;
    class?: string;
  }

  let {
    spans,
    totalMs,
    minBarPct,
    collapsible = true,
    showDetails = false,
    loading = false,
    activeId = $bindable<string | null>(null),
    ariaLabel = 'Trace waterfall',
    emptyText = 'No trace spans',
    tooltip,
    details,
    empty,
    class: className = ''
  }: Props = $props();

  let rootEl = $state<HTMLDivElement>();
  const collapsed = new SvelteSet<string>();
  const hover = createHoverAnchor<string>();
  let focusedId = $state<string | null>(null);
  let focusEl = $state<Element | null>(null);
  let showTooltip = $state(false);

  const layout = $derived(layoutTrace(spans, { totalMs, minBarPct }));

  const visibleRows = $derived.by(() => {
    const out: Array<{ row: TraceLayoutRow; isCollapsed: boolean; indent: number }> = [];
    let skipDepth: number | null = null;
    for (const row of layout.rows) {
      if (skipDepth !== null) {
        if (row.depth > skipDepth) continue;
        skipDepth = null;
      }
      const isCollapsed = collapsible && row.hasChildren && collapsed.has(row.span.id);
      out.push({ row, isCollapsed, indent: Math.min(row.depth, 8) * 14 });
      if (isCollapsed) skipDepth = row.depth;
    }
    return out;
  });

  const tooltipRow = $derived.by((): TraceLayoutRow | null => {
    if (!showTooltip) return null;
    const targetId = hover.active ?? activeId;
    if (targetId === null) return null;
    return layout.rows.find((r) => r.span.id === targetId) ?? null;
  });

  function toggleCollapse(id: string): void {
    if (collapsed.has(id)) collapsed.delete(id);
    else collapsed.add(id);
  }

  function handleEnter(id: string, el: Element, e: PointerEvent): void {
    hover.enter(id, el, e);
    showTooltip = true;
  }

  function handleLeave(): void {
    hover.clear();
    if (!focusedId) showTooltip = false;
  }

  function handleFocus(id: string, el: Element): void {
    hover.clear();
    activeId = id;
    focusedId = id;
    focusEl = el;
    showTooltip = true;
  }

  function handleClick(id: string, el: Element): void {
    activeId = id;
    focusEl = el;
    showTooltip = true;
  }

  function handleBlur(id: string): void {
    if (focusedId === id) {
      focusedId = null;
      if (!hover.active) showTooltip = false;
    }
  }

  function handleKeydown(e: KeyboardEvent): void {
    if (e.key === 'Escape') {
      hover.clear();
      focusedId = null;
      focusEl = null;
      showTooltip = false;
    }
  }
</script>

<div
  class="cs-root cs-trace {className}"
  role="region"
  aria-label={ariaLabel}
  aria-busy={loading ? 'true' : undefined}
  bind:this={rootEl}
>
  {#if loading}
    <div class="cs-trace-state">Loading trace</div>
  {:else if layout.rows.length === 0}
    <EmptyState {empty} fallback={emptyText} class="cs-trace-state" />
  {:else}
    <div class="cs-trace-header">
      <span class="cs-trace-head-span">Span</span>
      <span class="cs-trace-axis">
        <span>0.00ms</span>
        <span>{formatDurationMs(layout.totalMs)}</span>
      </span>
      <span class="cs-trace-dur-head">Duration</span>
    </div>

    <div class="cs-trace-rows">
      {#each visibleRows as { row, isCollapsed, indent }, idx (`${row.span.id}-${idx}`)}
        <div
          class={['cs-trace-row', activeId === row.span.id && 'is-active']}
          data-span-id={row.span.id}
          data-depth={row.depth}
        >
          {#if collapsible && row.hasChildren}
            <button
              type="button"
              class="cs-trace-toggle"
              style="left: {4 + indent}px"
              aria-expanded={!isCollapsed}
              aria-label="{isCollapsed ? 'Expand' : 'Collapse'} {row.span.label}"
              onclick={() => toggleCollapse(row.span.id)}
            >
              <span aria-hidden="true">{isCollapsed ? '▸' : '▾'}</span>
            </button>
          {/if}
          <button
            type="button"
            class="cs-trace-select"
            aria-pressed={activeId === row.span.id}
            data-span-id={row.span.id}
            onpointerenter={(e) => handleEnter(row.span.id, e.currentTarget, e)}
            onpointermove={hover.move}
            onpointerleave={handleLeave}
            onfocus={(e) => handleFocus(row.span.id, e.currentTarget)}
            onblur={() => handleBlur(row.span.id)}
            onclick={(e) => handleClick(row.span.id, e.currentTarget)}
            onkeydown={handleKeydown}
          >
            <span class="cs-trace-label" style="padding-left: {24 + indent}px" title={row.span.label}>
              {row.span.label}
            </span>
            <span class="cs-trace-track">
              <span
                class="cs-trace-bar"
                style="left: {row.leftPct}%; width: {row.widthPct}%; background: {traceSpanColor(row.span)}"
              ></span>
            </span>
            <span class="cs-trace-duration">{formatDurationMs(row.span.durationMs)}</span>
          </button>
        </div>
      {/each}
    </div>

    {#if showDetails}
      <TraceSpanTable rows={visibleRows.map((v) => v.row)} {details} />
    {/if}

    {#if tooltipRow}
      <div
        class="cs-tip cs-trace-tip"
        role="tooltip"
        {@attach portalTooltip(rootEl)}
        {@attach placeTooltip(hover.pointer, hover.anchorEl ?? focusEl, rootEl)}
      >
        {#if tooltip}
          {@render tooltip(tooltipRow)}
        {:else}
          <div class="cs-trace-tip-title">{tooltipRow.span.label}</div>
          <div class="cs-trace-tip-row">
            <span>{formatDurationMs(tooltipRow.span.durationMs)}</span>
            <span>{formatOffsetMs(tooltipRow.offsetMs)}</span>
            {#if tooltipRow.span.kind}
              <span>{tooltipRow.span.kind}</span>
            {/if}
            {#if tooltipRow.span.status !== undefined && tooltipRow.span.status !== null}
              <span>{tooltipRow.span.status}</span>
            {/if}
          </div>
          {#if tooltipRow.span.meta}
            <div class="cs-trace-tip-meta">{tooltipRow.span.meta}</div>
          {/if}
        {/if}
      </div>
    {/if}
  {/if}
</div>

<style>
  .cs-trace {
    display: block;
    width: 100%;
    font-size: 12px;
    font-variant-numeric: tabular-nums;
  }

  .cs-trace-header,
  .cs-trace-select {
    display: grid;
    grid-template-columns: clamp(140px, 34%, 280px) minmax(100px, 1fr) 76px;
    align-items: center;
    justify-items: stretch;
    gap: 8px;
    width: 100%;
    margin: 0;
    padding: 4px 6px;
    box-sizing: border-box;
  }

  .cs-trace-header {
    font-size: 11px;
    color: var(--cs-text-muted, #64748b);
    border-bottom: 1px solid var(--cs-grid, #e2e8f0);
  }

  .cs-trace-head-span {
    padding-left: 24px;
    min-width: 0;
    box-sizing: border-box;
  }

  .cs-trace-axis {
    display: flex;
    justify-content: space-between;
    width: 100%;
    min-width: 0;
    box-sizing: border-box;
  }

  .cs-trace-dur-head,
  .cs-trace-duration {
    text-align: right;
    width: 100%;
    min-width: 0;
  }

  .cs-trace-row {
    position: relative;
    border-bottom: 1px solid var(--cs-grid, #e2e8f0);
  }

  .cs-trace-row.is-active .cs-trace-select {
    background: var(--cs-selection, rgba(42, 111, 151, 0.16));
  }

  .cs-trace-toggle {
    position: absolute;
    top: 50%;
    transform: translateY(-50%);
    z-index: 2;
    width: 18px;
    height: 18px;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--cs-text-muted, #64748b);
    cursor: pointer;
    line-height: 1;
  }

  .cs-trace-select {
    appearance: none;
    -webkit-appearance: none;
    border: 0;
    background: transparent;
    color: var(--cs-text, #0f172a);
    font: inherit;
    text-align: left;
    cursor: pointer;
    transition: background 140ms ease;
  }

  .cs-trace-select:hover {
    background: var(--cs-surface, #f8fafc);
  }

  .cs-trace-select:focus-visible,
  .cs-trace-toggle:focus-visible {
    outline: 2px solid var(--cs-series-2, #2a6f97);
    outline-offset: -2px;
  }

  .cs-trace-label {
    display: block;
    width: 100%;
    min-width: 0;
    box-sizing: border-box;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .cs-trace-track {
    position: relative;
    display: block;
    width: 100%;
    min-width: 0;
    height: 14px;
    border-radius: 3px;
    background: var(--cs-surface, #f8fafc);
    overflow: hidden;
    box-sizing: border-box;
  }

  .cs-trace-bar {
    position: absolute;
    top: 2px;
    bottom: 2px;
    border-radius: 2px;
    transform-origin: left;
    transform: scaleX(1);
    transition:
      width 260ms var(--cs-motion-ease, cubic-bezier(0.22, 1, 0.36, 1)),
      left 260ms var(--cs-motion-ease, cubic-bezier(0.22, 1, 0.36, 1)),
      opacity 160ms ease,
      transform var(--cs-motion-duration, 320ms) var(--cs-motion-ease, cubic-bezier(0.22, 1, 0.36, 1)),
      filter 160ms ease;
  }

  .cs-trace-select:hover .cs-trace-bar {
    filter: brightness(1.08);
  }

  @starting-style {
    .cs-trace-bar {
      transform: scaleX(0);
    }
  }

  .cs-trace-duration {
    white-space: nowrap;
    color: var(--cs-text, #0f172a);
  }

  .cs-trace :global(.cs-trace-state) {
    padding: 12px;
    color: var(--cs-text-muted, #64748b);
  }

  .cs-trace-tip-title {
    font-weight: 600;
    margin-bottom: 2px;
  }

  .cs-trace-tip-row {
    display: flex;
    gap: 8px;
  }

  .cs-trace-tip-meta {
    margin-top: 2px;
    max-width: 320px;
    word-break: break-word;
    opacity: 0.85;
  }

  @media (prefers-reduced-motion: reduce) {
    .cs-trace-select,
    .cs-trace-bar {
      transition: none;
    }
  }
</style>
