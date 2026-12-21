<script lang="ts">
  import { onMount, type Snippet } from 'svelte';

  import { asset, resolve } from '$app/paths';

  import '$lib/theme.css';
  import pkg from '../../package.json';

  const VERSION = `v${pkg.version}`;
  const RELEASE_URL = `https://github.com/ApollosWave/cleospark/releases/tag/${VERSION}`;

  let { children }: { children: Snippet } = $props();
  let theme = $state<'light' | 'dark'>('light');

  onMount(() => {
    try {
      const saved = window.localStorage.getItem('cleospark-theme');
      if (saved === 'dark' || saved === 'light') theme = saved;
    } catch {
      // ignore storage errors in restricted contexts
    }
    document.documentElement.dataset.theme = theme;
  });

  function toggleTheme(): void {
    theme = theme === 'light' ? 'dark' : 'light';
    document.documentElement.dataset.theme = theme;
    try {
      window.localStorage.setItem('cleospark-theme', theme);
    } catch {
      // ignore storage errors in restricted contexts
    }
  }
</script>

<svelte:head>
  <meta
    name="description"
    content="Zero-dependency charting library for vanilla JS, Svelte 5, and zero-JS SSR strings."
  >
  <meta property="og:title" content="cleospark">
  <meta
    property="og:description"
    content="Zero-dependency charting library for vanilla JS, Svelte 5, and zero-JS SSR strings."
  >
  <meta property="og:type" content="website">
  <meta property="og:url" content="https://cleospark.pages.dev/">
</svelte:head>

<div class="pg-shell cs-root" data-chart-theme={theme} data-theme={theme}>
  <header class="pg-header">
    <div class="pg-header-inner">
      <a class="pg-brand" href={resolve('/')}>
        <img
          class="pg-brand-logo"
          src={asset(theme === 'dark' ? '/logo-dark.svg' : '/logo-light.svg')}
          alt="cleospark"
          width="115"
          height="40"
        >
      </a>
      <div class="pg-header-right">
        <nav class="pg-nav" aria-label="Primary">
          <a href={resolve('/')}>Examples</a>
          <a href={resolve('/docs')}>Docs</a>
          <a href={resolve('/examples/[slug]', { slug: 'seasonal-editorial' })}>Playground</a>
          <a
            class="pg-gh"
            href="https://github.com/ApollosWave/cleospark"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="cleospark on GitHub"
          >
            <svg width="17" height="17" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
              <path
                d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38
                  0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13
                  -.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66
                  .07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15
                  -.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27
                  .68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12
                  .51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48
                  0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z"
              />
            </svg>
            <span>GitHub</span>
          </a>
        </nav>
        <a
          class="pg-ver"
          href={RELEASE_URL}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Release notes for ${VERSION}`}
        >
          {VERSION}
        </a>
        <button type="button" class="pg-theme-btn" onclick={toggleTheme} aria-pressed={theme === 'dark'}>
          {theme === 'light' ? 'Dark theme' : 'Light theme'}
        </button>
      </div>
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
    display: inline-flex;
    align-items: center;
    color: var(--cs-text);
    text-decoration: none;
    line-height: 0;
  }

  .pg-brand-logo {
    display: block;
    height: 36px;
    width: auto;
  }

  .pg-header-right,
  .pg-nav {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 12px 18px;
    font-size: 14px;
  }

  .pg-nav a,
  .pg-ver {
    color: var(--cs-text-muted);
    text-decoration: none;
    border-radius: 3px;
  }

  .pg-ver {
    font-size: 13px;
  }

  .pg-nav .pg-gh {
    display: inline-flex;
    align-items: center;
    gap: 5px;
  }

  .pg-nav a:hover,
  .pg-ver:hover {
    color: var(--cs-series-1);
  }

  .pg-nav a:focus-visible,
  .pg-ver:focus-visible {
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

    .pg-header-right,
    .pg-nav {
      gap: 10px;
      font-size: 13px;
    }

    .pg-main {
      padding: 18px 14px 36px;
    }
  }
</style>
