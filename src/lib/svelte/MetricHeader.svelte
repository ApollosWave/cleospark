<script lang="ts">
  import type { Snippet } from 'svelte';

  import { formatDelta } from '../core/format.js';
  import { placeTooltip, portalTooltip } from './tooltip-portal.js';

  interface Props {
    title: string;
    value?: string;
    delta?: number | null;
    deltaDecimals?: number;
    invertDelta?: boolean;
    subtitle?: string;
    description?: string;
    formula?: string;
    portalTarget?: HTMLElement;
    tooltip?: Snippet;
    class?: string;
  }

  let p: Props = $props();
  const uid = $props.id();
  const hasTip = $derived(Boolean(p.description || p.formula || p.tooltip));
  let rootEl = $state<HTMLDivElement>();
  let triggerEl = $state<HTMLButtonElement | null>(null);
  let open = $state(false);
  const deltaDir = $derived(
    p.delta == null || !Number.isFinite(p.delta) ? null : p.delta > 0 ? 'up' : p.delta < 0 ? 'down' : 'flat'
  );
  const deltaText = $derived(deltaDir ? formatDelta(p.delta ?? null, p.deltaDecimals ?? 1) : '');
  const openTip = (e: Event) => {
    triggerEl = e.currentTarget as HTMLButtonElement;
    open = true;
  };
</script>

<div class="cs-root cs-mh {p.class ?? ''}" bind:this={rootEl}>
  <div class="cs-mh-main">
    {#if hasTip}
      <button
        type="button"
        class="cs-mh-trigger"
        aria-describedby={open ? `cs-mh-tip-${uid}` : undefined}
        onpointerenter={openTip}
        onpointerleave={() => (open = false)}
        onfocus={openTip}
        onblur={() => (open = false)}
        onkeydown={(e) => {
          if (e.key === 'Escape' && open) open = false;
        }}
      >
        {p.title}
      </button>
    {:else}
      <span class="cs-mh-title">{p.title}</span>
    {/if}
    {#if p.value !== undefined}
      <div class="cs-mh-val-row">
        <strong class="cs-mh-value">{p.value}</strong>
        {#if deltaDir}
          <span class={['cs-mh-delta', `cs-mh-delta-${deltaDir}`, p.invertDelta && 'is-inverted']}>{deltaText}</span>
        {/if}
      </div>
    {/if}
  </div>
  {#if p.subtitle}
    <span class="cs-mh-sub">{p.subtitle}</span>
  {/if}
  {#if hasTip && open}
    <div
      id="cs-mh-tip-{uid}"
      class="cs-tip cs-mh-tip"
      role="tooltip"
      {@attach portalTooltip(rootEl, p.portalTarget)}
      {@attach placeTooltip(null, triggerEl, rootEl, 8)}
    >
      {#if p.tooltip}
        {@render p.tooltip()}
      {:else}
        <div class="cs-mh-tip-title">{p.title}</div>
        {#if p.description}
          <p class="cs-mh-tip-desc">{p.description}</p>
        {/if}
        {#if p.formula}
          <code class="cs-mh-tip-formula">{p.formula}</code>
        {/if}
      {/if}
    </div>
  {/if}
</div>

<style>
  .cs-mh {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: 6px 14px;
    margin-bottom: 14px;
    font-variant-numeric: tabular-nums;
  }
  .cs-mh-main {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .cs-mh-title,
  .cs-mh-trigger {
    font-size: 13px;
    font-weight: 600;
    color: var(--cs-text, #0f172a);
    width: fit-content;
    line-height: 1.3;
  }
  .cs-mh-trigger {
    appearance: none;
    padding: 0 0 2px;
    border: 0;
    border-bottom: 1px dotted var(--cs-axis, #94a3b8);
    background: none;
    font-family: inherit;
    cursor: help;
    text-align: left;
    transition: border-color 140ms ease;
  }
  .cs-mh-trigger:hover,
  .cs-mh-trigger:focus-visible {
    border-bottom-color: var(--cs-text, #0f172a);
    outline: none;
  }
  .cs-mh-trigger:focus-visible {
    box-shadow: 0 2px 0 0 var(--cs-series-1, #13acf0);
  }
  .cs-mh-val-row {
    display: inline-flex;
    align-items: baseline;
    gap: 8px;
  }
  .cs-mh-value {
    font-size: 24px;
    font-weight: 700;
    letter-spacing: -0.02em;
    color: var(--cs-text, #0f172a);
  }
  .cs-mh-delta {
    font-size: 12px;
    font-weight: 600;
  }
  .cs-mh-delta-up,
  .cs-mh-delta-down.is-inverted {
    color: var(--cs-good, #078d4e);
  }
  .cs-mh-delta-down,
  .cs-mh-delta-up.is-inverted {
    color: var(--cs-poor, #c93b3b);
  }
  .cs-mh-delta-flat,
  .cs-mh-sub {
    color: var(--cs-text-muted, #64748b);
  }
  .cs-mh-sub {
    font-size: 12px;
  }
  .cs-mh-tip {
    max-width: 280px;
  }
  .cs-mh-tip-title {
    font-weight: 600;
    margin-bottom: 4px;
  }
  .cs-mh-tip-desc {
    margin: 0;
    opacity: 0.88;
    line-height: 1.45;
  }
  .cs-mh-tip-formula {
    display: block;
    margin-top: 6px;
    padding: 3px 6px;
    border-radius: 4px;
    background: rgba(255, 255, 255, 0.12);
    font: 11px monospace;
    opacity: 0.92;
  }
</style>
