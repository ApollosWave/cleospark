<script lang="ts">
  import type { Snippet } from 'svelte';

  import { layoutSankey, type SankeyLink, type SankeyNode } from '../../core/sankey.js';
  import type { SankeyData } from '../../core/types.js';
  import EmptyState from '../EmptyState.svelte';
  import { createHoverAnchor } from '../hover.svelte.js';
  import { placeTooltip, portalTooltip } from '../tooltip-portal.js';

  export interface SankeyLinkContext {
    source: SankeyNode;
    target: SankeyNode;
    value: number;
    pctOfSource: number;
    pctOfTotal: number;
    link: SankeyLink;
  }

  interface Props {
    data: SankeyData;
    width?: number;
    height?: number;
    nodeWidth?: number;
    nodePadding?: number;
    iterations?: number;
    loading?: boolean;
    showLabels?: boolean;
    ariaLabel?: string;
    emptyText?: string;
    formatValue?: (value: number) => string;
    tooltip?: Snippet<[SankeyLinkContext]>;
    nodeLabel?: Snippet<[SankeyNode]>;
    empty?: string | Snippet;
    class?: string;
  }

  let {
    data,
    width = 920,
    height = 260,
    nodeWidth = 8,
    nodePadding = 18,
    iterations = 6,
    loading = false,
    showLabels = true,
    ariaLabel = 'Sankey flow diagram',
    emptyText = 'No flow data',
    formatValue = (value: number) => String(value),
    tooltip,
    nodeLabel,
    empty,
    class: className = ''
  }: Props = $props();

  let rootEl = $state<HTMLDivElement>();
  let hoveredNodeId = $state<string | null>(null);
  const linkHover = createHoverAnchor<number>();

  const layout = $derived(layoutSankey(data, width, height, { nodeWidth, nodePadding, iterations }));

  const activeLink = $derived.by((): SankeyLinkContext | null => {
    if (linkHover.active === null) return null;
    const link = layout.links[linkHover.active];
    if (!link) return null;
    return {
      source: link.sourceNode,
      target: link.targetNode,
      value: link.value,
      pctOfSource: link.pctOfSource,
      pctOfTotal: link.pctOfTotal,
      link
    };
  });

  function walkLinks(
    start: SankeyNode,
    dir: 'up' | 'down',
    nodes: Record<string, true>,
    links: Record<number, true>
  ): void {
    const seen: Record<string, true> = Object.create(null);
    seen[start.id] = true;
    const queue: SankeyNode[] = [start];
    for (let i = 0; i < queue.length; i++) {
      const edges = dir === 'up' ? queue[i].targetLinks : queue[i].sourceLinks;
      for (const link of edges) {
        links[link.index] = true;
        const next = dir === 'up' ? link.sourceNode : link.targetNode;
        if (!seen[next.id]) {
          seen[next.id] = true;
          nodes[next.id] = true;
          queue.push(next);
        }
      }
    }
  }

  const activeSets = $derived.by((): { nodes: Record<string, true>; links: Record<number, true> } | null => {
    if (linkHover.active !== null) {
      const link = layout.links[linkHover.active];
      if (!link) return null;
      const nodes: Record<string, true> = Object.create(null);
      const links: Record<number, true> = Object.create(null);
      nodes[link.source] = true;
      nodes[link.target] = true;
      links[link.index] = true;
      return { nodes, links };
    }
    if (hoveredNodeId !== null) {
      const start = layout.nodes.find((n) => n.id === hoveredNodeId);
      if (!start) return null;
      const nodes: Record<string, true> = Object.create(null);
      const links: Record<number, true> = Object.create(null);
      nodes[start.id] = true;
      walkLinks(start, 'up', nodes, links);
      walkLinks(start, 'down', nodes, links);
      return { nodes, links };
    }
    return null;
  });

  const hasHover = $derived(activeSets !== null);
  const linkViews = $derived(
    layout.links.map((link) => ({
      link,
      active: activeSets ? Boolean(activeSets.links[link.index]) : true
    }))
  );
  const maxCol = $derived(layout.nodes.reduce((m, n) => Math.max(m, n.column), 0));
  const nodeViews = $derived(
    layout.nodes.map((node) => ({
      node,
      active: activeSets ? Boolean(activeSets.nodes[node.id]) : true,
      isRightmost: layout.columns > 1 && node.column === maxCol
    }))
  );

  function clearHover(): void {
    hoveredNodeId = null;
    linkHover.clear();
  }

  function handleNodeEnter(nodeId: string): void {
    linkHover.clear();
    hoveredNodeId = nodeId;
  }

  function handleLinkEnter(index: number, el: Element, e?: PointerEvent): void {
    hoveredNodeId = null;
    linkHover.enter(index, el, e && Number.isFinite(e.clientX) && Number.isFinite(e.clientY) ? e : undefined);
  }

  function handleLinkMove(e: PointerEvent): void {
    if (Number.isFinite(e.clientX) && Number.isFinite(e.clientY)) linkHover.move(e);
  }
</script>

<div class="cs-root cs-sankey {className}" aria-busy={loading ? 'true' : undefined} bind:this={rootEl}>
  {#if loading}
    <div class="cs-sankey-state">Loading diagram</div>
  {:else if layout.nodes.length === 0}
    <EmptyState empty={empty ?? emptyText} fallback="No flow data" class="cs-sankey-state" />
  {:else}
    <svg
      class="cs-sankey-svg"
      viewBox="0 0 {layout.width} {layout.height}"
      width={layout.width}
      height={layout.height}
      role="group"
      aria-label={ariaLabel}
    >
      <g class="cs-sankey-links">
        {#each linkViews as { link, active } (link.index)}
          <path
            class={['cs-sankey-link', hasHover && active && 'is-active', hasHover && !active && 'is-dimmed']}
            d={link.path}
            fill="none"
            stroke={link.color}
            stroke-width={link.width}
            stroke-opacity={hasHover ? (active ? 0.58 : 0.06) : 0.22}
            role="button"
            tabindex="0"
            aria-label="{link.sourceNode.label} to {link.targetNode.label}: {formatValue(link.value)}"
            data-source={link.source}
            data-target={link.target}
            onpointerenter={(e) => handleLinkEnter(link.index, e.currentTarget, e)}
            onpointermove={handleLinkMove}
            onpointerleave={clearHover}
            onfocus={(e) => handleLinkEnter(link.index, e.currentTarget)}
            onblur={clearHover}
          />
        {/each}
      </g>

      <g class="cs-sankey-nodes">
        {#each nodeViews as { node, active } (node.id)}
          <rect
            class={['cs-sankey-node', hasHover && !active && 'is-dimmed']}
            x={node.x0}
            y={node.y0}
            width={Math.max(0, node.x1 - node.x0)}
            height={node.height}
            rx="2"
            fill={node.color}
            opacity={hasHover && !active ? 0.3 : 1}
            role="button"
            tabindex="0"
            aria-label="{node.label}: {formatValue(node.value)}"
            data-node={node.id}
            onpointerenter={() => handleNodeEnter(node.id)}
            onpointerleave={clearHover}
            onfocus={() => handleNodeEnter(node.id)}
            onblur={clearHover}
          />
        {/each}
      </g>

      {#if showLabels}
        <g class="cs-sankey-labels">
          {#each nodeViews as { node, active, isRightmost } (node.id)}
            <text
              class={['cs-sankey-label', hasHover && !active && 'is-dimmed']}
              x={isRightmost ? node.x0 - 6 : node.x1 + 6}
              y={node.y0 + node.height / 2}
              text-anchor={isRightmost ? 'end' : 'start'}
              dominant-baseline="middle"
              opacity={hasHover && !active ? 0.35 : 1}
            >
              {#if nodeLabel}
                {@render nodeLabel(node)}
              {:else}
                {node.label}
              {/if}
            </text>
          {/each}
        </g>
      {/if}
    </svg>

    {#if activeLink}
      <div
        class="cs-tip cs-sankey-tip"
        role="tooltip"
        {@attach portalTooltip(rootEl)}
        {@attach placeTooltip(linkHover.pointer, linkHover.anchorEl, rootEl, 14)}
      >
        {#if tooltip}
          {@render tooltip(activeLink)}
        {:else}
          <div class="cs-sankey-tip-title">{activeLink.source.label} → {activeLink.target.label}</div>
          <div class="cs-sankey-tip-row">
            <span>{formatValue(activeLink.value)}</span>
            <span>{activeLink.pctOfSource.toFixed(1)}% of source</span>
            <span>{activeLink.pctOfTotal.toFixed(1)}% of total</span>
          </div>
        {/if}
      </div>
    {/if}
  {/if}
</div>

<style>
  .cs-sankey {
    display: block;
    width: 100%;
    max-width: 100%;
    font-size: 12px;
    font-variant-numeric: tabular-nums;
  }
  .cs-sankey-svg {
    display: block;
    width: 100%;
    max-width: 100%;
    height: auto;
    opacity: 1;
    transition: opacity var(--cs-motion-duration, 320ms) var(--cs-motion-ease, cubic-bezier(0.22, 1, 0.36, 1));
  }
  @starting-style {
    .cs-sankey-svg {
      opacity: 0;
    }
  }
  .cs-sankey-link,
  .cs-sankey-node,
  .cs-sankey-label {
    transition:
      opacity 180ms ease,
      stroke-opacity 180ms ease,
      fill-opacity 180ms ease;
  }
  .cs-sankey-link:focus,
  .cs-sankey-node:focus {
    outline: none;
  }
  .cs-sankey-link:focus-visible {
    stroke-opacity: 0.85;
  }
  .cs-sankey-node:focus-visible {
    stroke: var(--cs-text, #0f172a);
    stroke-width: 2;
  }
  .cs-sankey-label {
    fill: var(--cs-text, #0f172a);
    font-size: 12px;
    pointer-events: none;
  }
  .cs-sankey :global(.cs-sankey-state) {
    color: var(--cs-text-muted, #64748b);
    padding: 12px;
  }
  .cs-sankey-tip-title {
    font-weight: 600;
    margin-bottom: 2px;
  }
  .cs-sankey-tip-row {
    display: flex;
    gap: 8px;
    color: var(--cs-tooltip-fg, #f8fafc);
  }
  @media (prefers-reduced-motion: reduce) {
    .cs-sankey-svg,
    .cs-sankey-link,
    .cs-sankey-node,
    .cs-sankey-label {
      transition: none;
    }
  }
</style>
