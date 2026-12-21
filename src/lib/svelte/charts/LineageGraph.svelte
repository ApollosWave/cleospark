<script lang="ts">
  import type { Snippet } from 'svelte';

  import {
    layoutLineage,
    LINEAGE_STATUS_COLORS,
    traceLineageAncestry,
    type LineageData,
    type LineageLayoutNode,
    type LineageLayoutStage,
    type LineageStatus
  } from '../../core/lineage.js';
  import type { Rect } from '../../core/types.js';
  import EmptyState from '../EmptyState.svelte';
  import Tooltip from '../Tooltip.svelte';
  import { toRect } from '../tooltip-portal.js';

  export type LineageTooltipContext = { node: LineageLayoutNode; upstream: number; downstream: number };

  interface Props {
    data: LineageData;
    colWidth?: number;
    colGap?: number;
    cardHeight?: number;
    rowGap?: number;
    showLegend?: boolean;
    legendLabels?: Partial<Record<LineageStatus, string>>;
    ariaLabel?: string;
    onSelect?: (node: LineageLayoutNode | null) => void;
    onselect?: (node: LineageLayoutNode | null) => void;
    tooltip?: Snippet<[LineageTooltipContext]>;
    empty?: string | Snippet;
    class?: string;
  }

  const STATUSES: readonly LineageStatus[] = ['winner', 'active', 'historical', 'failed'];
  const DEFAULT_LEGEND: Record<LineageStatus, string> = {
    winner: 'Winning path',
    active: 'Active',
    historical: 'Historical',
    failed: 'Halted / failed'
  };

  let {
    data,
    colWidth,
    colGap,
    cardHeight,
    rowGap,
    showLegend = true,
    legendLabels,
    ariaLabel = 'Staged lineage graph',
    onSelect,
    onselect,
    tooltip,
    empty,
    class: className = ''
  }: Props = $props();

  let rootEl = $state<HTMLDivElement>();
  let scrollEl = $state<HTMLDivElement>();
  let containerWidth = $state(0);
  let selectedId = $state<string | null>(null);
  let hoveredId = $state<string | null>(null);
  let focusedId = $state<string | null>(null);
  let anchorRect = $state<Rect | null>(null);

  $effect(() => {
    const el = scrollEl;
    if (!el) return;
    const sync = (w: number) => {
      if (w > 0) containerWidth = w;
    };
    sync(el.clientWidth);
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((es) => sync(es[0]?.contentRect.width ?? el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  });

  const fittedOpts = $derived.by(() => {
    const stageCount = new Set(data.stages.map((s) => s.id)).size;
    const w = colWidth ?? 208;
    const g = colGap ?? 52;
    const gaps = Math.max(0, stageCount - 1);
    if (containerWidth <= 0 || stageCount <= 0 || 28 + stageCount * w + gaps * g <= containerWidth) {
      return { colWidth, colGap, cardHeight, rowGap };
    }
    const avail = Math.max(0, containerWidth - 28);
    const minG = Math.min(g, 18);
    const fits = gaps > 0 && avail >= stageCount * w + gaps * minG;
    return {
      colWidth: fits ? w : Math.max(Math.min(w, 152), Math.floor((avail - gaps * minG) / stageCount)),
      colGap: fits ? Math.floor((avail - stageCount * w) / gaps) : minG,
      cardHeight,
      rowGap
    };
  });

  const layout = $derived(layoutLineage(data, fittedOpts));
  const laneTop = $derived(Math.min(4, layout.pad));
  const labels = $derived<Record<LineageStatus, string>>({ ...DEFAULT_LEGEND, ...legendLabels });
  const nodeMap = $derived<Record<string, LineageLayoutNode>>(
    Object.assign(Object.create(null), Object.fromEntries(layout.nodes.map((n) => [n.id, n])))
  );
  const lockedId = $derived(selectedId && nodeMap[selectedId] ? selectedId : null);
  const traceId = $derived(lockedId ?? hoveredId ?? focusedId);
  const ancestry = $derived(traceId ? traceLineageAncestry(data.edges, traceId) : null);

  const tipCtx = $derived.by((): LineageTooltipContext | null => {
    const id = hoveredId ?? focusedId;
    const node = id ? nodeMap[id] : undefined;
    if (!node) return null;
    const trace = id === traceId && ancestry ? ancestry : traceLineageAncestry(data.edges, node.id);
    return { node, upstream: trace.upstream, downstream: trace.downstream };
  });

  const stageStyle = (s: LineageLayoutStage) =>
    `left:${s.x - layout.lanePad}px;top:${s.y - laneTop}px;width:${s.width + layout.lanePad * 2}px;height:${s.height + laneTop * 2}px`;
  const cardStyle = (n: LineageLayoutNode) =>
    `left:${n.x}px;top:${n.y}px;width:${n.width}px;height:${n.height}px;--cs-card-accent:${n.color}`;
  const notifySelect = (node: LineageLayoutNode | null) => (onSelect ?? onselect)?.(node);
  const pointAnchor = (el: Element, e?: PointerEvent): Rect =>
    e && (e.clientX || e.clientY)
      ? { left: e.clientX, top: e.clientY, width: 0, height: 0 }
      : toRect(el.getBoundingClientRect());
  const onEnter = (id: string, e: PointerEvent) => {
    hoveredId = id;
    anchorRect = pointAnchor(e.currentTarget as Element, e);
  };
  const onMove = (e: PointerEvent) => {
    if (e.clientX || e.clientY) anchorRect = pointAnchor(e.currentTarget as Element, e);
  };
  const onFocus = (id: string, e: FocusEvent) => {
    focusedId = id;
    anchorRect = pointAnchor(e.currentTarget as Element);
  };

  function leave(id: string, kind: 'hover' | 'focus'): void {
    if (kind === 'hover' && hoveredId === id) hoveredId = null;
    if (kind === 'focus' && focusedId === id) focusedId = null;
    if (!hoveredId && !focusedId) anchorRect = null;
  }

  function select(node: LineageLayoutNode): void {
    const next = lockedId === node.id ? null : node;
    selectedId = next ? next.id : null;
    notifySelect(next);
  }

  function onKey(e: KeyboardEvent): void {
    if (e.key !== 'Escape') return;
    const t = e.target;
    if (
      rootEl &&
      t instanceof Element &&
      t !== document.body &&
      t !== document.documentElement &&
      !rootEl.contains(t)
    ) {
      return;
    }
    const hadLock = lockedId !== null;
    selectedId = hoveredId = focusedId = null;
    anchorRect = null;
    if (hadLock) notifySelect(null);
  }
</script>

<svelte:window onkeydown={onKey} />

<div bind:this={rootEl} class={['cs-root', 'cs-lineage', className]} role="region" aria-label={ariaLabel}>
  {#if layout.nodes.length === 0}
    <EmptyState {empty} fallback="No lineage nodes" class="cs-lineage-empty" />
  {:else}
    {#if showLegend}
      <div class="cs-lineage-legend" role="group" aria-label="Lineage status legend">
        {#each STATUSES as st (st)}
          <span data-status={st}>
            <span
              class={['cs-lineage-swatch', st === 'failed' && 'is-dashed']}
              style="border-top:2px {st === 'failed' ? 'dashed' : 'solid'} {LINEAGE_STATUS_COLORS[st]}"
              aria-hidden="true"
            ></span>{labels[st]}
          </span>
        {/each}
      </div>
    {/if}

    <div class="cs-lineage-scroll" bind:this={scrollEl}>
      <div class="cs-lineage-canvas" style="width:{layout.width}px;height:{layout.height}px">
        {#each layout.stages as stage (stage.id)}
          <div class="cs-lineage-stage" data-stage={stage.id} style={stageStyle(stage)}>
            <div
              class="cs-lineage-head"
              style="height:{layout.headerHeight}px;padding:{laneTop}px {layout.lanePad + 2}px 0"
            >
              <span>{stage.label}</span><span>{stage.count}</span>
            </div>
          </div>
        {/each}

        <svg
          class="cs-lineage-edges"
          viewBox="0 0 {layout.width} {layout.height}"
          width={layout.width}
          height={layout.height}
          aria-hidden="true"
        >
          {#each layout.edges as edge, idx (`${edge.key}#${idx}`)}
            <path
              class={[
                'cs-lineage-edge',
                ancestry?.edges.has(edge.key) && 'is-active',
                ancestry && !ancestry.edges.has(edge.key) && 'is-dimmed',
                edge.dashed && 'is-dashed'
              ]}
              d={edge.path}
              fill="none"
              stroke={edge.color}
              stroke-width={ancestry?.edges.has(edge.key) ? 2.4 : edge.status === 'winner' ? 2 : 1.4}
              stroke-dasharray={edge.dashed ? '4 3' : undefined}
              data-source={edge.source}
              data-target={edge.target}
              data-status={edge.status}
            />
          {/each}
        </svg>

        {#each layout.nodes as node (node.id)}
          <button
            type="button"
            class={[
              'cs-lineage-card',
              `is-${node.status}`,
              ancestry?.nodes.has(node.id) && 'is-active',
              ancestry && !ancestry.nodes.has(node.id) && 'is-dimmed',
              lockedId === node.id && 'is-selected'
            ]}
            style={cardStyle(node)}
            aria-pressed={lockedId === node.id}
            data-node-id={node.id}
            data-stage={node.stage}
            data-status={node.status}
            onpointerenter={(e) => onEnter(node.id, e)}
            onpointermove={onMove}
            onpointerleave={() => leave(node.id, 'hover')}
            onfocus={(e) => onFocus(node.id, e)}
            onblur={() => leave(node.id, 'focus')}
            onclick={() => select(node)}
          >
            <span class="cs-lineage-top">
              <span class="cs-lineage-title">{node.title}</span>
              {#if node.badge}
                <span class="cs-lineage-badge">{node.badge}</span>
              {/if}
            </span>
            {#if node.subtitle}
              <span class="cs-lineage-sub">{node.subtitle}</span>
            {/if}
          </button>
        {/each}
      </div>
    </div>

    <Tooltip open={tipCtx !== null} anchor={anchorRect} class="cs-tip cs-lineage-tip">
      {#if tipCtx}
        {#if tooltip}
          {@render tooltip(tipCtx)}
        {:else}
          <div class="cs-lineage-tip-title">{tipCtx.node.title}</div>
          {#if tipCtx.node.subtitle}
            <div class="cs-lineage-tip-sub">{tipCtx.node.subtitle}</div>
          {/if}
          <div class="cs-lineage-tip-meta">
            <span>{tipCtx.node.stageLabel}</span><span>{labels[tipCtx.node.status]}</span>
          </div>
          <div class="cs-lineage-tip-meta">{tipCtx.upstream} upstream · {tipCtx.downstream} downstream</div>
        {/if}
      {/if}
    </Tooltip>
  {/if}
</div>

<style>
  .cs-lineage {
    font-size: 12px;
    font-variant-numeric: tabular-nums;
  }
  .cs-lineage-legend,
  .cs-lineage-head,
  .cs-lineage-sub,
  .cs-lineage :global(.cs-lineage-empty) {
    color: var(--cs-text-muted, #64748b);
  }
  .cs-lineage-legend,
  .cs-lineage-head,
  .cs-lineage-tip-meta,
  .cs-lineage-sub,
  .cs-lineage-tip-sub {
    font-size: 11px;
  }
  .cs-lineage-legend {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 14px;
    margin-bottom: 8px;
  }
  .cs-lineage-legend > span,
  .cs-lineage-head,
  .cs-lineage-top {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .cs-lineage-head,
  .cs-lineage-top {
    justify-content: space-between;
    width: 100%;
    min-width: 0;
    box-sizing: border-box;
  }
  .cs-lineage-swatch {
    width: 14px;
  }
  .cs-lineage-scroll {
    overflow-x: auto;
  }
  .cs-lineage-canvas {
    position: relative;
    transition: opacity var(--cs-motion-duration, 320ms) var(--cs-motion-ease, cubic-bezier(0.22, 1, 0.36, 1));
  }
  @starting-style {
    .cs-lineage-canvas {
      opacity: 0;
    }
  }
  .cs-lineage-stage,
  .cs-lineage-card,
  .cs-lineage-edges {
    position: absolute;
  }
  .cs-lineage-stage,
  .cs-lineage-card {
    box-sizing: border-box;
    border-radius: var(--cs-radius, 6px);
  }
  .cs-lineage-stage {
    background: var(--cs-surface, #f8fafc);
    border: 1px solid var(--cs-grid, #e2e8f0);
  }
  .cs-lineage-head > span:first-child,
  .cs-lineage-title,
  .cs-lineage-sub {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    min-width: 0;
  }
  .cs-lineage-head > span:first-child,
  .cs-lineage-title,
  .cs-lineage-tip-title {
    font-weight: 600;
  }
  .cs-lineage-head > span:last-child,
  .cs-lineage-badge,
  .cs-lineage-swatch {
    flex-shrink: 0;
  }
  .cs-lineage-edges {
    inset: 0;
    z-index: 1;
    pointer-events: none;
    overflow: visible;
  }
  .cs-lineage-edge {
    opacity: 0.72;
    transition: 180ms ease;
    transition-property: opacity, stroke-width;
  }
  .cs-lineage-edge.is-active {
    opacity: 1;
  }
  .cs-lineage-edge.is-dimmed {
    opacity: 0.12;
  }
  .cs-lineage-card {
    z-index: 2;
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 2px;
    margin: 0;
    padding: 6px 9px 6px 10px;
    overflow: hidden;
    text-align: left;
    font: inherit;
    color: var(--cs-text, #0f172a);
    background: var(--cs-bg, #ffffff);
    border: 1px solid var(--cs-grid, #e2e8f0);
    border-left: 3px solid var(--cs-card-accent);
    cursor: pointer;
    transition: 180ms ease;
    transition-property: opacity, border-color, transform, box-shadow;
  }
  .cs-lineage-card:hover {
    transform: translateY(-1px);
    box-shadow: 0 2px 8px rgba(15, 23, 42, 0.08);
  }
  .cs-lineage-card.is-failed {
    border-style: dashed dashed dashed solid;
  }
  .cs-lineage-card.is-failed,
  .cs-lineage-card.is-active,
  .cs-lineage-card.is-selected {
    border-color: var(--cs-card-accent);
  }
  .cs-lineage-card.is-selected {
    box-shadow: 0 0 0 2px var(--cs-selection, rgba(42, 111, 151, 0.24));
  }
  .cs-lineage-card.is-dimmed {
    opacity: 0.22;
  }
  .cs-lineage-card:focus-visible {
    outline: 2px solid var(--cs-series-2, #2a6f97);
    outline-offset: 2px;
  }
  .cs-lineage-badge {
    font: 600 10px / 1.2 inherit;
    color: var(--cs-card-accent);
    white-space: nowrap;
  }
  .cs-lineage-sub,
  .cs-lineage-tip-sub {
    line-height: 1.25;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  }
  .cs-lineage :global(.cs-lineage-empty) {
    padding: 12px;
  }
  .cs-lineage-tip-sub {
    opacity: 0.9;
    margin: 2px 0 4px;
  }
  .cs-lineage-tip-meta {
    display: flex;
    gap: 8px;
    opacity: 0.85;
    margin-top: 2px;
  }
  @media (prefers-reduced-motion: reduce) {
    .cs-lineage * {
      transition: none;
    }
    .cs-lineage-card:hover {
      transform: none;
    }
  }
</style>
