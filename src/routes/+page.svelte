<script lang="ts">
  import { resolve } from '$app/paths';

  import Benchmarks from './Benchmarks.svelte';
  import CardPreview from './CardPreview.svelte';
  import { EXAMPLE_GROUPS, EXAMPLES } from './examples/catalog.js';

  const RELEASE_TGZ = 'https://github.com/ApollosWave/cleospark/releases/download/v0.1.4/cleospark-0.1.4.tgz';
  const installSnippet = `npm install ${RELEASE_TGZ}`;
  const subpathSnippet = [
    `import 'cleospark/theme.css';`,
    `import { mountChart } from 'cleospark/vanilla';`,
    `import { renderToHTML } from 'cleospark/ssr';`,
    `import LineChart from 'cleospark/svelte/line';`
  ].join('\n');

  let copied = $state<'install' | 'subpath' | null>(null);
  let copyTimer: ReturnType<typeof setTimeout> | null = null;

  $effect(() => {
    return () => {
      if (copyTimer) clearTimeout(copyTimer);
    };
  });

  async function copyText(kind: 'install' | 'subpath', text: string): Promise<void> {
    try {
      await navigator.clipboard?.writeText(text);
      copied = kind;
      if (copyTimer) clearTimeout(copyTimer);
      copyTimer = setTimeout(() => {
        copied = null;
        copyTimer = null;
      }, 1800);
    } catch {
      copied = null;
    }
  }
</script>

<svelte:head>
  <title>cleospark examples</title>
</svelte:head>

<section class="hero">
  <p class="eyebrow">ZERO-DEPENDENCY CHARTING</p>
  <h1>{EXAMPLES.length} showcase pages</h1>
  <p class="lead">
    cleospark ships a pure TypeScript core with escaped zero-JS SSR output, plus vanilla and Svelte 5 chart wrappers
    with optional light and dark CSS tokens.
  </p>
</section>

<section class="setup-grid" aria-label="Install and quick imports">
  <div class="code-card">
    <div class="code-head">
      <span>Install</span>
      <button type="button" onclick={() => copyText('install', installSnippet)}>
        {copied === 'install' ? 'Copied' : 'Copy'}
      </button>
    </div>
    <pre class="install-code"><code>{installSnippet}</code></pre>
  </div>

  <div class="code-card">
    <div class="code-head">
      <span>Subpath imports</span>
      <button type="button" onclick={() => copyText('subpath', subpathSnippet)}>
        {copied === 'subpath' ? 'Copied' : 'Copy'}
      </button>
    </div>
    <pre><code>{subpathSnippet}</code></pre>
  </div>
</section>

<section class="ssr-note" aria-label="Zero-JS SSR note">
  <h2>Zero-JS SSR output</h2>
  <p>
    Backend templates can call <code>renderToHTML(spec)</code> or <code>renderToSVG(spec)</code> from
    <code>cleospark/ssr</code> to emit escaped HTML and SVG with 0 B of browser JavaScript. Time scales default to UTC
    with <code>en-US</code> formatting so server markup matches browser hydration.
  </p>
</section>

<Benchmarks />

{#each EXAMPLE_GROUPS as group (group.name)}
  <section class="group">
    <h2>{group.name}</h2>
    <div class="grid">
      {#each group.items as item (item.slug)}
        <a class="card" href={resolve('/examples/[slug]', { slug: item.slug })}>
          <CardPreview slug={item.slug} />
          <span class="num">{String(item.num).padStart(2, '0')}</span>
          <h3>{item.title}</h3>
          <p>{item.summary}</p>
          <span class="subpath">{item.subpath}</span>
        </a>
      {/each}
    </div>
  </section>
{/each}

<style>
  .hero {
    margin-bottom: 24px;
  }

  .eyebrow {
    margin: 0 0 8px;
    font-size: 12px;
    font-weight: 600;
    letter-spacing: 0.14em;
    color: var(--cs-series-1);
  }

  h1 {
    margin: 0 0 10px;
    font-size: clamp(28px, 4vw, 40px);
    line-height: 1.15;
    letter-spacing: -0.02em;
  }

  .lead {
    margin: 0;
    max-width: 68ch;
    color: var(--cs-text-muted);
    font-size: 16px;
  }

  .setup-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 440px), 1fr));
    gap: 14px;
    margin-bottom: 24px;
  }

  .code-card {
    border: 1px solid var(--cs-grid);
    background: var(--cs-surface);
    border-radius: 6px;
    padding: 12px 14px;
  }

  .code-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 12px;
    font-weight: 600;
    color: var(--cs-text-muted);
    margin-bottom: 8px;
  }

  .code-head button {
    border: 1px solid var(--cs-grid);
    background: var(--cs-bg);
    color: var(--cs-text);
    border-radius: 4px;
    padding: 2px 8px;
    font: inherit;
    font-size: 12px;
    cursor: pointer;
  }

  pre {
    margin: 0;
    overflow-x: auto;
    font-size: 13px;
    line-height: 1.45;
  }

  .install-code {
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }

  .ssr-note {
    border-left: 3px solid var(--cs-series-1);
    padding: 10px 16px;
    background: var(--cs-surface);
    margin-bottom: 28px;
  }

  .ssr-note h2 {
    margin: 0 0 4px;
    font-size: 15px;
  }

  .ssr-note p {
    margin: 0;
    font-size: 14px;
    color: var(--cs-text-muted);
  }

  .group {
    margin-bottom: 28px;
  }

  .group h2 {
    margin: 0 0 12px;
    font-size: 18px;
    border-bottom: 1px solid var(--cs-grid);
    padding-bottom: 6px;
  }

  .grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 12px;
  }

  @media (max-width: 960px) {
    .grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (max-width: 540px) {
    .grid {
      grid-template-columns: 1fr;
    }
  }

  .card {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 14px;
    border: 1px solid var(--cs-grid);
    background: var(--cs-surface);
    border-radius: 6px;
    color: inherit;
    text-decoration: none;
  }

  .card:hover,
  .card:focus-visible {
    border-color: var(--cs-series-1);
    outline: 2px solid var(--cs-selection);
    outline-offset: 1px;
  }

  .num {
    font-size: 12px;
    font-weight: 600;
    color: var(--cs-series-1);
    font-variant-numeric: tabular-nums;
  }

  .card h3 {
    margin: 0;
    font-size: 15px;
  }

  .card p {
    margin: 0;
    font-size: 13px;
    color: var(--cs-text-muted);
    flex: 1;
  }

  .subpath {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 11px;
    color: var(--cs-series-5);
  }
</style>
