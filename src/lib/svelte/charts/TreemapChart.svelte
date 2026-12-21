<script module lang="ts">
  export type { TreemapTooltipContext } from './treemap-view.js';
</script>

<script lang="ts">
  import { tick, type Snippet } from 'svelte';
  import { cubicOut } from 'svelte/easing';
  import { Tween } from 'svelte/motion';

  import { formatSI } from '../../core/format.js';
  import { layoutTreemap, TREEMAP_PALETTE, type TreemapNodeInput, type TreemapRect } from '../../core/treemap.js';
  import EmptyState from '../EmptyState.svelte';
  import { createHoverAnchor } from '../hover.svelte.js';
  import { createReducedMotion } from '../motion.svelte.js';
  import { placeTooltip, portalTooltip } from '../tooltip-portal.js';
  import TreemapBar from './TreemapBar.svelte';
  import {
    buildActiveTiles,
    buildChildBoxes,
    buildTreemapTooltip,
    indexTreemapNodes,
    projectRect,
    type TreemapTooltipContext,
    type ViewExtents
  } from './treemap-view.js';

  interface Props {
    data: TreemapNodeInput;
    height?: number;
    palette?: ReadonlyArray<string>;
    duration?: number;
    maxDepth?: number;
    showLegend?: boolean;
    hatchLabel?: string;
    ariaLabel?: string;
    emptyText?: string;
    empty?: string | Snippet;
    formatValue?: (value: number) => string;
    onSelect?: (node: TreemapRect) => void;
    tooltip?: Snippet<[TreemapTooltipContext]>;
    class?: string;
    style?: string;
  }

  let {
    data,
    height = 380,
    palette = TREEMAP_PALETTE,
    duration = 500,
    maxDepth = 3,
    showLegend = false,
    hatchLabel = 'Reclaimable',
    ariaLabel = 'Zoomable treemap',
    emptyText = 'No treemap data',
    empty,
    formatValue = (v: number) => formatSI(v, 1),
    onSelect,
    tooltip,
    class: className = '',
    style: styleAttr
  }: Props = $props();

  let rootEl = $state<HTMLDivElement>();
  let stageEl = $state<HTMLDivElement>();
  let selectedId = $state<string | null>(null);
  let hoveredSubId = $state<string | null>(null);
  const hover = createHoverAnchor<string>();
  const motion = createReducedMotion();

  const extents = new Tween<ViewExtents>({ x0: 0, y0: 0, x1: 100, y1: 100 }, { duration: 500, easing: cubicOut });
  const layout = $derived(layoutTreemap(data, 100, 100, palette));
  const rootNode = $derived(layout.nodes[0] ?? null);
  const indexed = $derived(indexTreemapNodes(layout.nodes));
  const hasHatched = $derived(layout.nodes.some((n) => n.hatched));
  const selectedNode = $derived((selectedId !== null ? indexed.byId[selectedId] : undefined) ?? rootNode);
  const breadcrumbs = $derived(selectedNode ? selectedNode.path.map((id) => indexed.byId[id]).filter(Boolean) : []);
  const legendItems = $derived(rootNode ? (indexed.byParent[rootNode.id] ?? []) : []);
  const activeTileItems = $derived(buildActiveTiles(selectedNode, indexed.byParent));
  const interactiveTiles = $derived(
    activeTileItems.map((item) => ({ ...item, box: projectRect(item.node, extents.current) }))
  );
  const activeTooltip = $derived(buildTreemapTooltip(indexed.byId, layout.total, hover.active, hoveredSubId));

  function animateTo(t: TreemapRect): void {
    extents.set(
      { x0: t.x0, y0: t.y0, x1: t.x1, y1: t.y1 },
      { duration: motion.reduced ? 0 : duration, easing: cubicOut }
    );
  }

  $effect(() => {
    if (!selectedNode) return;
    const t = extents.target;
    if (t.x0 !== selectedNode.x0 || t.y0 !== selectedNode.y0 || t.x1 !== selectedNode.x1 || t.y1 !== selectedNode.y1) {
      animateTo(selectedNode);
    }
  });

  function zoomTo(nodeId: string): void {
    const target = indexed.byId[nodeId];
    if (!target) return;
    const restoreFocus = Boolean(stageEl && document.activeElement && stageEl.contains(document.activeElement));
    selectedId = target.id;
    hoveredSubId = null;
    hover.clear();
    onSelect?.(target);
    animateTo(target);
    if (restoreFocus) {
      tick().then(() => stageEl?.querySelector<HTMLButtonElement>('.cs-treemap-tile')?.focus());
    }
  }

  const handleTileClick = (node: TreemapRect) => (node.hasChildren ? zoomTo(node.id) : onSelect?.(node));
  const updateSubHover = (e: PointerEvent) => {
    hoveredSubId =
      (e.target instanceof Element ? e.target.closest<HTMLElement>('[data-sub-id]')?.dataset.subId : null) ?? null;
  };
  const handleTileEnter = (nodeId: string, el: HTMLElement, e?: PointerEvent) => {
    if (e) updateSubHover(e);
    hover.enter(nodeId, el, e);
  };
  const handleTileMove = (e: PointerEvent) => {
    updateSubHover(e);
    hover.move(e);
  };
  const clearHover = () => {
    hoveredSubId = null;
    hover.clear();
  };
  function handleKeydown(e: KeyboardEvent): void {
    if (e.key === 'Escape' && selectedNode?.parentId) {
      e.preventDefault();
      zoomTo(selectedNode.parentId);
    }
  }
</script>

{#snippet nestedChildren(parent: TreemapRect, relDepth: number, parentW: number, parentH: number)}
  {#each buildChildBoxes(indexed.byParent[parent.id] ?? [], parent, parentW, parentH) as child (child.node.id)}
    <span class="cs-tm-child" style={child.style}>
      {#if child.node.hasChildren && relDepth < maxDepth && child.stageW >= 11 && child.stageH >= 15}
        <span class="cs-tm-sub" style="--tm-c: {child.node.color};" data-sub-id={child.node.id}>
          <span class="cs-tm-sub-head">
            <span class="cs-tm-sub-name">{child.node.label}</span>
            {#if child.stageW >= 16}
              <span class="cs-tm-sub-val">{formatValue(child.node.value)}</span>
            {/if}
          </span>
          <span class="cs-tm-sub-body">
            {@render nestedChildren(child.node, relDepth + 1, child.stageW, child.stageH)}
          </span>
        </span>
      {:else}
        <span
          class={['cs-tm-cell', child.node.hatched && 'is-hatched', hoveredSubId === child.node.id && 'is-sub-hover']}
          style="--tm-c: {child.node.color}; --tm-mix: {child.mix}%;"
          data-sub-id={child.node.id}
        >
          {#if child.stageW >= 7 && child.stageH >= 8.5}
            <span class="cs-tm-cell-name">{child.node.label}</span>
          {/if}
          {#if child.stageW >= 8.5 && child.stageH >= 14}
            <span class="cs-tm-cell-val">{formatValue(child.node.value)}</span>
          {/if}
        </span>
      {/if}
    </span>
  {/each}
{/snippet}

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div
  class={['cs-root cs-treemap', className]}
  style={styleAttr}
  bind:this={rootEl}
  role="region"
  aria-label={ariaLabel}
  onkeydown={handleKeydown}
>
  {#if !selectedNode || layout.total <= 0}
    <EmptyState {empty} fallback={emptyText} class="cs-treemap-empty" />
  {:else}
    <TreemapBar
      {breadcrumbs}
      total={selectedNode.value}
      {showLegend}
      {legendItems}
      {hasHatched}
      {hatchLabel}
      {formatValue}
      onZoom={zoomTo}
    />

    <div class="cs-treemap-stage" style="height: {height}px" bind:this={stageEl}>
      {#each interactiveTiles as item (item.node.id)}
        <button
          type="button"
          class={[
            'cs-treemap-tile',
            item.node.hasChildren ? 'is-group' : 'is-leaf',
            hover.active === item.node.id && 'is-hovered'
          ]}
          style="{item.box.style} --tm-c: {item.node.color}; --tm-mix: {item.mix}%;"
          data-node-id={item.node.id}
          data-depth={item.node.depth}
          data-has-children={item.node.hasChildren ? 'true' : 'false'}
          aria-label="{item.node.label}: {formatValue(item.node.value)} ({item.pctOfParent.toFixed(1)}%)"
          onclick={() => handleTileClick(item.node)}
          onpointerenter={(e) => handleTileEnter(item.node.id, e.currentTarget, e)}
          onpointermove={handleTileMove}
          onpointerleave={clearHover}
          onfocus={(e) => handleTileEnter(item.node.id, e.currentTarget)}
          onblur={clearHover}
        >
          {#if item.node.hasChildren}
            <span class={['cs-tm-group', maxDepth <= 1 && 'is-flat']}>
              {#if item.box.width >= 6 && item.box.height >= 7}
                <span class="cs-tm-head">
                  <span class="cs-tm-name">{item.node.label}</span>
                  {#if item.box.width >= 11}
                    <span class="cs-tm-val">{formatValue(item.node.value)}</span>
                  {/if}
                </span>
              {/if}
              {#if maxDepth > 1 && item.box.width >= 6 && item.box.height >= 12}
                <span class="cs-tm-body">{@render nestedChildren(item.node, 2, item.box.width, item.box.height)}</span>
              {:else if item.box.width >= 10 && item.box.height >= 18}
                <span class="cs-tm-group-pct">{item.pctOfParent.toFixed(1)}%</span>
              {/if}
            </span>
          {:else}
            <span class={['cs-tm-leaf', item.node.hatched && 'is-hatched']}>
              {#if item.box.width >= 5 && item.box.height >= 6}
                <span class="cs-tm-leaf-name">{item.node.label}</span>
                {#if item.box.height >= 12 && item.box.width >= 9}
                  <span class="cs-tm-leaf-val">{formatValue(item.node.value)}</span>
                {/if}
                {#if item.box.height >= 20 && item.box.width >= 12}
                  <span class="cs-tm-leaf-pct">{item.pctOfParent.toFixed(1)}%</span>
                {/if}
              {/if}
            </span>
          {/if}
        </button>
      {/each}
    </div>

    {#if activeTooltip}
      <div
        class="cs-tip cs-treemap-tip"
        role="tooltip"
        {@attach portalTooltip(rootEl)}
        {@attach placeTooltip(hover.pointer, hover.anchorEl, rootEl)}
      >
        {#if tooltip}
          {@render tooltip(activeTooltip)}
        {:else}
          <div class="cs-treemap-tip-title">{activeTooltip.node.label}</div>
          <div class="cs-treemap-tip-meta">
            <span>{formatValue(activeTooltip.node.value)}</span>
            <span>{activeTooltip.pctOfTotal.toFixed(1)}% of total</span>
            {#if activeTooltip.parent && activeTooltip.parent.id !== rootNode?.id}
              <span>{activeTooltip.pctOfParent.toFixed(1)}% of {activeTooltip.parent.label}</span>
            {/if}
          </div>
          {#if activeTooltip.zoomParent}
            <div class="cs-treemap-tip-hint">Click to open {activeTooltip.zoomParent}</div>
          {/if}
        {/if}
      </div>
    {/if}
  {/if}
</div>

<style>
  .cs-treemap {
    width: 100%;
    font-size: 13px;
    font-variant-numeric: tabular-nums;
  }
  :is(.cs-tm-val, .cs-tm-sub-val, .cs-tm-cell-val, .cs-tm-leaf-val, .cs-tm-leaf-pct, .cs-tm-group-pct) {
    color: var(--cs-text-muted, #64748b);
  }
  .cs-treemap :global(.cs-treemap-empty) {
    color: var(--cs-text-muted, #64748b);
    padding: 16px;
  }
  :is(.cs-treemap-tip-title, .cs-tm-name, .cs-tm-sub-name, .cs-tm-leaf-name) {
    font-weight: 600;
  }
  .cs-treemap-stage {
    position: relative;
    width: 100%;
    overflow: hidden;
    border-radius: 6px;
    background: var(--cs-bg, #ffffff);
  }
  .cs-treemap-tile {
    position: absolute;
    box-sizing: border-box;
    margin: 0;
    padding: calc(var(--cs-treemap-gap, 4px) / 2);
    border: 0;
    background: transparent;
    text-align: left;
    font: inherit;
    color: var(--cs-text, #0f172a);
    overflow: hidden;
  }
  .cs-treemap-tile.is-group {
    cursor: zoom-in;
  }
  .cs-treemap-tile:focus {
    outline: none;
  }
  :is(.cs-tm-group, .cs-tm-leaf, .cs-tm-sub, .cs-tm-cell) {
    display: flex;
    flex-direction: column;
    box-sizing: border-box;
    width: 100%;
    height: 100%;
    overflow: hidden;
  }
  :is(.cs-tm-group, .cs-tm-leaf) {
    border-radius: 5px;
    border: 1px solid color-mix(in srgb, var(--tm-c) 32%, var(--cs-grid, #e2e8f0));
    border-top: 2.5px solid var(--tm-c);
    transition:
      border-color 0.14s ease,
      box-shadow 0.14s ease;
  }
  .cs-tm-group {
    background: color-mix(in srgb, var(--tm-c) 6%, var(--cs-surface, #f8fafc));
  }
  :is(.cs-tm-group.is-flat, .cs-tm-leaf) {
    background: color-mix(in srgb, var(--tm-c) var(--tm-mix, 16%), var(--cs-bg, #ffffff));
  }
  .cs-tm-leaf {
    padding: 8px 10px;
    gap: 2px;
  }
  :is(.cs-treemap-tile.is-hovered, .cs-treemap-tile:focus-visible) :is(.cs-tm-group, .cs-tm-leaf) {
    border-color: var(--tm-c);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--tm-c) 65%, transparent);
  }
  :is(.cs-tm-head, .cs-tm-sub-head) {
    flex: 0 0 auto;
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    min-width: 0;
  }
  .cs-tm-head {
    gap: 8px;
    padding: 4px 7px 3px;
  }
  .cs-tm-sub-head {
    gap: 5px;
    padding: 2px 5px;
    font-size: 11px;
    line-height: 1.25;
  }
  :is(
    .cs-tm-name,
    .cs-tm-val,
    .cs-tm-sub-name,
    .cs-tm-sub-val,
    .cs-tm-cell-name,
    .cs-tm-cell-val,
    .cs-tm-leaf-name,
    .cs-tm-leaf-val
  ) {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .cs-tm-name {
    font-size: 12px;
    line-height: 1.25;
  }
  :is(.cs-tm-val, .cs-tm-sub-val) {
    flex: 0 0 auto;
    font-size: 11px;
  }
  .cs-tm-sub-val {
    font-size: 10px;
  }
  :is(.cs-tm-body, .cs-tm-sub-body) {
    flex: 1 1 0;
    position: relative;
    min-height: 0;
  }
  .cs-tm-body {
    margin: 0 3px 3px;
  }
  .cs-tm-sub-body {
    margin: 0 2px 2px;
  }
  .cs-tm-child {
    position: absolute;
    box-sizing: border-box;
    padding: 1.5px;
  }
  .cs-tm-sub {
    border-radius: 3px;
    border: 1px solid color-mix(in srgb, var(--tm-c) 26%, var(--cs-grid, #e2e8f0));
    background: color-mix(in srgb, var(--tm-c) 8%, var(--cs-bg, #ffffff));
  }
  .cs-tm-cell {
    gap: 1px;
    padding: 4px 6px;
    border-radius: 3px;
    border: 1px solid color-mix(in srgb, var(--tm-c) 28%, var(--cs-grid, #e2e8f0));
    background: color-mix(in srgb, var(--tm-c) var(--tm-mix, 14%), var(--cs-bg, #ffffff));
    transition: box-shadow 0.12s ease;
  }
  .cs-tm-cell.is-sub-hover {
    border-color: var(--tm-c);
    box-shadow: inset 0 0 0 1px var(--tm-c);
  }
  :is(.cs-tm-cell, .cs-tm-leaf).is-hatched {
    background-image: repeating-linear-gradient(
      -45deg,
      transparent 0 4px,
      color-mix(in srgb, var(--tm-c) 20%, transparent) 4px 5.5px
    );
  }
  .cs-tm-cell-name {
    font-size: 11.5px;
    font-weight: 500;
    line-height: 1.25;
  }
  .cs-tm-cell-val {
    font-size: 10.5px;
    line-height: 1.2;
  }
  .cs-tm-leaf-name {
    font-size: 13px;
    line-height: 1.25;
  }
  .cs-tm-leaf-val {
    font-size: 12px;
  }
  :is(.cs-tm-leaf-pct, .cs-tm-group-pct) {
    margin-top: auto;
    font-size: 11px;
  }
  .cs-tm-group-pct {
    padding: 0 7px 6px;
  }
  .cs-treemap-tip-title {
    margin-bottom: 2px;
  }
  .cs-treemap-tip-meta {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .cs-treemap-tip-hint {
    margin-top: 4px;
    font-size: 11px;
    opacity: 0.72;
  }
</style>
