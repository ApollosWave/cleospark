<script lang="ts">
  import { onMount, type Snippet } from 'svelte';

  import { resolve } from '$app/paths';

  import '$lib/theme.css';

  let { children }: { children: Snippet } = $props();
  let theme = $state<'light' | 'dark'>('light');

  onMount(() => {
    try {
      const saved = window.localStorage.getItem('cleospark-theme');
      if (saved === 'dark' || saved === 'light') theme = saved;
    } catch {
      // ignore storage errors in restricted contexts
    }
  });

  function toggleTheme(): void {
    theme = theme === 'light' ? 'dark' : 'light';
    try {
      window.localStorage.setItem('cleospark-theme', theme);
    } catch {
      // ignore storage errors in restricted contexts
    }
  }
</script>

<div class="pg-shell cs-root" data-chart-theme={theme} data-theme={theme}>
  <header class="pg-header">
    <div class="pg-header-inner">
      <a class="pg-brand" href={resolve('/')}>cleospark</a>
      <nav class="pg-nav" aria-label="Primary">
        <a href={resolve('/')}>Examples</a>
        <a href={resolve('/docs')}>Docs</a>
        <a href={resolve('/examples/[slug]', { slug: 'seasonal-editorial' })}>Playground</a>
        <button type="button" class="pg-theme-btn" onclick={toggleTheme} aria-pressed={theme === 'dark'}>
          {theme === 'light' ? 'Dark theme' : 'Light theme'}
        </button>
      </nav>
    </div>
  </header>

  <main class="pg-main">
    {@render children()}
  </main>

  <footer class="pg-footer">
    <span>BSD-3-Clause license. Zero runtime dependencies.</span>
    <span>Default UTC time scale and optional light/dark CSS tokens.</span>
  </footer>
</div>

<style>
  :global(html, body) {
    margin: 0;
    padding: 0;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif;
    line-height: 1.5;
  }

  :global(*, *::before, *::after) {
    box-sizing: border-box;
  }

  .pg-shell {
    min-height: 100vh;
    display: flex;
    flex-direction: column;
    background: var(--cs-bg);
    color: var(--cs-text);
  }

  .pg-header {
    border-bottom: 1px solid var(--cs-grid);
    background: var(--cs-surface);
  }

  .pg-header-inner {
    max-width: 1120px;
    margin: 0 auto;
    padding: 14px 20px;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 10px 16px;
  }

  .pg-brand {
    color: var(--cs-text);
    text-decoration: none;
    font-weight: 700;
    font-size: 16px;
    letter-spacing: -0.02em;
  }

  .pg-nav {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 12px 18px;
    font-size: 14px;
  }

  .pg-nav a {
    color: var(--cs-text-muted);
    text-decoration: none;
    border-radius: 3px;
  }

  .pg-nav a:hover {
    color: var(--cs-series-1);
  }

  .pg-nav a:focus-visible {
    color: var(--cs-series-1);
    outline: 2px solid var(--cs-selection);
    outline-offset: 2px;
  }

  .pg-theme-btn {
    border: 1px solid var(--cs-grid);
    background: var(--cs-bg);
    color: var(--cs-text);
    border-radius: 4px;
    padding: 5px 10px;
    font: inherit;
    font-size: 13px;
    cursor: pointer;
  }

  .pg-theme-btn:hover,
  .pg-theme-btn:focus-visible {
    border-color: var(--cs-series-2);
    outline: 2px solid var(--cs-selection);
    outline-offset: 1px;
  }

  .pg-main {
    flex: 1;
    width: 100%;
    max-width: 1120px;
    margin: 0 auto;
    padding: 28px 20px 48px;
  }

  .pg-footer {
    border-top: 1px solid var(--cs-grid);
    padding: 16px 20px;
    font-size: 13px;
    color: var(--cs-text-muted);
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 8px 20px;
    max-width: 1120px;
    width: 100%;
    margin: 0 auto;
  }

  @media (max-width: 480px) {
    .pg-header-inner {
      padding: 12px 14px;
    }

    .pg-nav {
      gap: 10px;
      font-size: 13px;
    }

    .pg-main {
      padding: 18px 14px 36px;
    }
  }
</style>
