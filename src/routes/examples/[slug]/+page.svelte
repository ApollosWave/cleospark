<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';

  import { EXAMPLES } from '../catalog.js';
  import type { ExampleEntry } from '../catalog.js';
  import '../demo.css';
  import AreaTooltipsSection from '../sections/AreaTooltipsSection.svelte';
  import BarsGaugesSection from '../sections/BarsGaugesSection.svelte';
  import CombosSection from '../sections/CombosSection.svelte';
  import CommerceFlowsSection from '../sections/CommerceFlowsSection.svelte';
  import EditorialSection from '../sections/EditorialSection.svelte';
  import TraceGeoSection from '../sections/TraceGeoSection.svelte';

  let { data }: { data: { example: ExampleEntry } } = $props();
  const example = $derived(data.example);
  const idx = $derived(EXAMPLES.findIndex((item) => item.slug === example.slug));
  const prevEx = $derived(idx > 0 ? EXAMPLES[idx - 1] : null);
  const nextEx = $derived(idx < EXAMPLES.length - 1 ? EXAMPLES[idx + 1] : null);

  function handleNavKey(e: KeyboardEvent): void {
    if (e.defaultPrevented || e.metaKey) return;
    const el = e.target instanceof Element ? e.target : null;
    if (el?.closest('input, textarea, select, [contenteditable]')) return;

    const bare = !e.ctrlKey && !e.altKey && !e.shiftKey;
    const modArrow = (e.ctrlKey || e.altKey) && !e.shiftKey;
    const inChart = Boolean(el?.closest('.cs-root'));

    let dir: 'prev' | 'next' | null = null;
    if (bare && e.key === '[') dir = 'prev';
    else if (bare && e.key === ']') dir = 'next';
    else if ((modArrow || (bare && !inChart)) && e.key === 'ArrowLeft') dir = 'prev';
    else if ((modArrow || (bare && !inChart)) && e.key === 'ArrowRight') dir = 'next';

    const target = dir === 'prev' ? prevEx : dir === 'next' ? nextEx : null;
    if (!target) return;
    e.preventDefault();
    void goto(resolve('/examples/[slug]', { slug: target.slug }));
  }
</script>

<svelte:window onkeydown={handleNavKey} />

<svelte:head>
  <title>{example.title} - cleospark</title>
</svelte:head>

<div class="top-bar">
  <a class="back" href={resolve('/')}>All {EXAMPLES.length} examples</a>
  <span class="meta">
    <span class="nav-hint"><kbd>←</kbd> <kbd>→</kbd> or <kbd>[</kbd> <kbd>]</kbd></span>
    <span>Showcase {String(example.num).padStart(2, '0')} / {example.subpath}</span>
  </span>
</div>

<h1>{example.title}</h1>
<p class="desc">{example.summary}</p>

{#snippet edgeArrow(dir: 'prev' | 'next', prefix: string, target: ExampleEntry)}
  <a
    class="nav-edge nav-{dir}"
    href={resolve('/examples/[slug]', { slug: target.slug })}
    aria-label="{prefix}: {target.title}"
    title="{prefix}: {target.title} ({dir === 'prev' ? '←, [, Option+←, Ctrl+←' : '→, ], Option+→, Ctrl+→'})"
  >
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d={dir === 'prev' ? 'M12.5 4.5L7 10L12.5 15.5' : 'M7.5 4.5L13 10L7.5 15.5'}
        stroke="currentColor"
        stroke-width="1.8"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>
    <span class="nav-edge-kbd" aria-hidden="true">{dir === 'prev' ? '←' : '→'}</span>
    <span class="nav-edge-label">
      {target.title}
      <kbd>{dir === 'prev' ? '←' : '→'}</kbd>
    </span>
  </a>
{/snippet}

{#if prevEx}
  {@render edgeArrow('prev', 'Previous', prevEx)}
{/if}
{#if nextEx}
  {@render edgeArrow('next', 'Next', nextEx)}
{/if}

<section class="stage">
  {#key example.slug}
    {#if example.slug === 'seasonal-editorial' ||
      example.slug === 'cohort-pyramid' ||
      example.slug === 'spaghetti-highlight' ||
      example.slug === 'zoomable-treemap'}
      <EditorialSection slug={example.slug} />
    {:else if example.slug === 'dual-y-combo'}
      <CombosSection />
    {:else if example.slug === 'stacked-spline-area' ||
      example.slug === 'tooltips-live' ||
      example.slug === 'sparklines-sync'}
      <AreaTooltipsSection slug={example.slug} />
    {:else if example.slug === 'bar-charts' ||
      example.slug === 'gauges-status' ||
      example.slug === 'distribution-strips' ||
      example.slug === 'pie-donut-linked'}
      <BarsGaugesSection slug={example.slug} />
    {:else if example.slug === 'cohort-retention' ||
      example.slug === 'vertical-funnel' ||
      example.slug === 'flows-lineage'}
      <CommerceFlowsSection slug={example.slug} />
    {:else if example.slug === 'trace-geo'}
      <TraceGeoSection />
    {/if}
  {/key}
</section>

<nav class="pager" aria-label="Example navigation">
  {#if prevEx}
    <a href={resolve('/examples/[slug]', { slug: prevEx.slug })}>Previous: {prevEx.title}</a>
  {:else}
    <span></span>
  {/if}
  {#if nextEx}
    <a href={resolve('/examples/[slug]', { slug: nextEx.slug })}>Next: {nextEx.title}</a>
  {/if}
</nav>

<style>
  .top-bar {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    font-size: 13px;
    color: var(--cs-text-muted);
    margin-bottom: 10px;
  }

  .meta {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 12px;
  }

  .nav-hint {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    font-size: 11.5px;
  }

  .nav-hint kbd {
    display: inline-block;
    padding: 1px 5px;
    border: 1px solid var(--cs-grid);
    border-radius: 3px;
    background: var(--cs-surface);
    color: var(--cs-text);
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 11px;
    line-height: 1.3;
  }

  .back {
    color: var(--cs-series-5);
    text-decoration: none;
  }

  h1 {
    margin: 0 0 6px;
    font-size: clamp(22px, 5vw, 28px);
    overflow-wrap: anywhere;
  }

  .desc {
    margin: 0 0 20px;
    color: var(--cs-text-muted);
    max-width: 68ch;
  }

  .stage {
    border: 1px solid var(--cs-grid);
    background: var(--cs-surface);
    border-radius: 6px;
    padding: 20px;
    overflow-x: auto;
  }

  @media (max-width: 480px) {
    .stage {
      padding: 10px;
    }
  }
</style>
