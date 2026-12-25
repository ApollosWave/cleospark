// @vitest-environment happy-dom
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { flushSync, hydrate, mount, unmount } from 'svelte';
import { createServer } from 'vite';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { mountFlameGraph, type FlameNode } from '../../src/lib/flame/index.js';
import FlameGraph from '../../src/lib/svelte/charts/FlameGraph.svelte';

const PROFILE: FlameNode = {
  id: 'root',
  name: 'root',
  value: 100,
  children: [
    {
      id: 'req',
      name: 'OrdersController#show',
      module: 'App',
      file: 'app/controllers/orders.rb',
      line: 28,
      value: 70,
      children: [
        { id: 'sql', name: 'PG::Connection#exec', module: 'PG', file: 'pg.c', line: 91, value: 45, diff: Number.NaN },
        { id: 'view', name: 'ActionView#render', module: 'ActionView', value: 23 },
        { id: 'tiny', name: 'TinySliver#noop', value: 2 }
      ]
    },
    { id: 'gc', name: 'GC.start', module: 'RubyVM', value: 30 }
  ]
};

afterEach(() => {
  document.body.innerHTML = '';
  document.head.querySelector('#cs-flame-css')?.remove();
  vi.restoreAllMocks();
});

describe('vanilla mountFlameGraph and Svelte FlameGraph', () => {
  // Failure mode: click-to-zoom, reset zoom, narrow-sliver label hiding, or XSS escaping breaks in DOM mount.
  it('mounts icicle view, hides narrow sliver labels, supports zoom/search, and escapes XSS in DOM', () => {
    const host = document.body.appendChild(document.createElement('div'));
    const zooms: Array<string | null> = [];
    const searches: Array<[string, number]> = [];
    const hostileTree: FlameNode = {
      ...PROFILE,
      children: [
        ...PROFILE.children!,
        { id: 'xss', name: '<img src=x onerror=alert(1)>', file: '<script>alert(1)</script>', value: 5 }
      ],
      value: 105
    };
    const handle = mountFlameGraph(host, hostileTree, {
      unit: 'ms',
      theme: 'dark',
      onZoomChange: (id) => zooms.push(id),
      onSearchChange: (q, pct) => searches.push([q, pct])
    });

    try {
      expect(document.head.querySelectorAll('#cs-flame-css')).toHaveLength(1);
      expect(host.querySelector('.cs-flame')?.getAttribute('data-theme')).toBe('dark');
      // XSS safety in mounted DOM
      expect(host.querySelector('img,script')).toBeNull();
      // Narrow sliver (2/105 = 1.9% < 48/640 = 7.5%) hides label text; wide bar keeps label
      expect(host.querySelector<HTMLButtonElement>('[data-frame-id="tiny"]')?.textContent).toBe('');
      expect(host.querySelector<HTMLButtonElement>('[data-frame-id="sql"]')?.textContent).toBe('PG::Connection#exec');

      // Click nested frame to zoom to 100%
      host.querySelector<HTMLButtonElement>('[data-frame-id="req"]')!.click();
      expect(zooms[zooms.length - 1]).toBe('req');
      expect(host.querySelector('[data-frame-id="gc"]')).toBeNull();
      expect(host.querySelector<HTMLButtonElement>('[data-frame-id="req"]')?.style.width).toBe('100%');
      expect(host.querySelector<HTMLButtonElement>('.cs-fl-reset')?.hidden).toBe(false);

      // Search inside zoomed view: PG::Connection#exec is 45 / 70 = 64.3%
      handle.setQuery('PG::Connection');
      expect(searches[searches.length - 1][0]).toBe('PG::Connection');
      expect(searches[searches.length - 1][1]).toBeCloseTo((45 / 70) * 100, 1);
      expect(host.querySelector('[data-frame-id="sql"]')?.classList.contains('is-match')).toBe(true);
      expect(host.querySelector('[data-frame-id="view"]')?.classList.contains('is-dim')).toBe(true);
      expect(host.querySelector('.cs-fl-readout-match')?.textContent).toContain('64.3%');

      // Click Reset zoom -> restores full tree
      host.querySelector<HTMLButtonElement>('.cs-fl-reset')!.click();
      expect(zooms[zooms.length - 1]).toBeNull();
      expect(host.querySelector('[data-frame-id="gc"]')).not.toBeNull();
    } finally {
      handle.destroy();
    }
    expect(document.body.querySelector('.cs-fl-tip')).toBeNull();
  });

  // Failure mode: showToolbar/showReadout CSS fails to hide flex rows, or custom/stale focusId shows phantom Reset.
  it('hides toolbar/readout via CSS [hidden] rule, enforces light theme, and clears custom/stale focusId', () => {
    const darkWrap = document.body.appendChild(document.createElement('div'));
    darkWrap.setAttribute('data-theme', 'dark');
    const host = darkWrap.appendChild(document.createElement('div'));
    const customRoot: FlameNode = {
      id: 'main',
      name: 'main',
      value: 50,
      children: [{ id: 'a', name: 'a', value: 50 }]
    };

    const handle = mountFlameGraph(host, customRoot, {
      theme: 'light',
      showToolbar: false,
      showReadout: false
    });
    try {
      expect(host.querySelector('.cs-flame')?.getAttribute('data-theme')).toBe('light');
      const cssText = document.head.querySelector('#cs-flame-css')?.textContent ?? '';
      expect(cssText).toContain('.cs-flame [hidden],.cs-fl-tip[hidden]{display:none!important}');
      expect(cssText).toContain('.cs-flame:is([data-theme="light"],[data-chart-theme="light"])');
      expect(cssText).toContain('.cs-fl-frame:not(.is-root):hover');
      // Interactive bars omit native title attribute (no duplicate OS tooltip) while keeping aria-label
      const bar = host.querySelector<HTMLButtonElement>('.cs-fl-frame')!;
      expect(bar.getAttribute('title')).toBeNull();
      expect(bar.getAttribute('aria-label')).toContain('main');
      expect(host.querySelector<HTMLElement>('.cs-fl-bar-top')?.hidden).toBe(true);
      expect(host.querySelector<HTMLElement>('.cs-fl-readout')?.hidden).toBe(true);

      handle.zoomTo('main');
      expect(host.querySelector<HTMLButtonElement>('.cs-fl-reset')?.hidden).toBe(true);
      handle.zoomTo('does-not-exist');
      expect(host.querySelector<HTMLButtonElement>('.cs-fl-reset')?.hidden).toBe(true);
    } finally {
      handle.destroy();
    }
  });

  // Failure mode: hover triggers CLS, emits NaN diff, fires spurious onHover on mount, or leaks tooltip on leave.
  it('shows zero-CLS portaled tooltip on hover without spurious onHover calls or NaN diff', () => {
    const host = document.body.appendChild(document.createElement('div'));
    const hovers: Array<string | null> = [];
    const handle = mountFlameGraph(host, PROFILE, {
      unit: 'ms',
      colorMode: 'diff',
      onHover: (f) => hovers.push(f?.id ?? null)
    });
    try {
      // Must NOT emit spurious onHover(null) on initial mount
      expect(hovers).toEqual([]);

      const stage = host.querySelector<HTMLElement>('.cs-fl-stage')!;
      const beforeHeight = stage.style.height;
      const beforeShellKids = host.querySelector('.cs-flame')!.children.length;
      const sqlBar = host.querySelector<HTMLButtonElement>('[data-frame-id="sql"]')!;

      sqlBar.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: 120, clientY: 80 }));
      sqlBar.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: 125, clientY: 82 }));
      expect(hovers).toEqual(['sql']);

      const tip = document.body.querySelector<HTMLElement>('.cs-fl-tip')!;
      expect(tip.hidden).toBe(false);
      expect(tip.textContent).toContain('PG::Connection#exec');
      expect(tip.textContent).toContain('pg.c:91');
      expect(tip.textContent).toContain('45 ms (45.0%)');
      expect(tip.textContent).not.toContain('NaN');
      expect(stage.style.height).toBe(beforeHeight);
      expect(host.querySelector('.cs-flame')!.children.length).toBe(beforeShellKids);

      host.querySelector('.cs-fl-body')!.dispatchEvent(new PointerEvent('pointerleave', { bubbles: false }));
      expect(tip.hidden).toBe(true);
      expect(hovers).toEqual(['sql', null]);

      // Hovering a frame then zooming clears tooltip AND emits onHover(null) instead of leaving stale hover state
      sqlBar.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: 60, clientY: 60 }));
      expect(hovers).toEqual(['sql', null, 'sql']);
      handle.zoomTo('req');
      expect(tip.hidden).toBe(true);
      expect(hovers).toEqual(['sql', null, 'sql', null]);

      // Keyboard focusin opens tooltip and window scroll dismisses it
      const reqSql = host.querySelector<HTMLButtonElement>('[data-frame-id="sql"]')!;
      reqSql.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
      expect(tip.hidden).toBe(false);
      window.dispatchEvent(new Event('scroll'));
      expect(tip.hidden).toBe(true);
    } finally {
      handle.destroy();
    }
  });

  // Failure mode: view switcher, Table/Sandwich readout consistency, Sandwich update fallback, or Table Enter breaks.
  it('switches across icicle, flame, table, and sandwich views cleanly including update() tree swap', () => {
    const host = document.body.appendChild(document.createElement('div'));
    const views: string[] = [];
    const handle = mountFlameGraph(host, PROFILE, {
      unit: 'ms',
      onViewChange: (v) => views.push(v)
    });
    try {
      // Zoom into req, then switch to Table -> readout must stay consistent with full table (no bogus Zoom:)
      handle.zoomTo('req');
      host.querySelector<HTMLButtonElement>('.cs-fl-tab[data-view="table"]')!.click();
      expect(views).toEqual(['table']);
      expect(host.querySelector('.cs-fl-readout-main')?.textContent).not.toContain('Zoom:');
      expect(host.querySelector<HTMLTableRowElement>('tbody tr')?.dataset.tableFn).toBe('PG::Connection#exec');

      // Sort by Total -> OrdersController#show (70) rises to top
      host.querySelector<HTMLButtonElement>('.cs-fl-sort[data-sort="total"]')!.click();
      const topRow = host.querySelector<HTMLTableRowElement>('tbody tr')!;
      expect(topRow.dataset.tableFn).toBe('OrdersController#show');

      // Keyboard Enter on table row opens Sandwich view centered on OrdersController#show and focuses a frame
      topRow.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      expect(views).toEqual(['table', 'sandwich']);
      expect(host.querySelector('.cs-fl-sw-mid')?.textContent).toContain('OrdersController#show');
      expect((document.activeElement as HTMLElement)?.classList.contains('cs-fl-frame')).toBe(true);
      expect(host.querySelector('.cs-fl-readout-main')?.textContent).toContain('Total: 100 ms');
      expect(host.querySelectorAll('.cs-fl-stage')).toHaveLength(2);

      // Swapping to a completely different tree in Sandwich view falls back cleanly (never "No profiling samples")
      const otherTree: FlameNode = {
        id: 'root',
        name: 'root',
        value: 20,
        children: [{ id: 'w', name: 'worker', value: 20 }]
      };
      handle.update(otherTree);
      expect(host.querySelector('.cs-fl-sw-mid')?.textContent).toContain('worker');

      // update({ direction: 'flame' }) updates view when currently icicle/flame
      handle.setView('icicle');
      handle.update(PROFILE, { direction: 'flame' });
      expect(host.querySelector<HTMLButtonElement>('[data-frame-id="root"]')?.style.top).toBe('44px');
    } finally {
      handle.destroy();
    }
  });

  // Failure mode: Enter zoom drops focus so Escape fails, or Sandwich Enter/Arrow keys corrupt zoom or teleport stages.
  it('restores focus on Enter zoom so Escape works, and keeps Sandwich keyboard nav within each stage', () => {
    const host = document.body.appendChild(document.createElement('div'));
    const zooms: Array<string | null> = [];
    const handle = mountFlameGraph(host, PROFILE, {
      unit: 'ms',
      onZoomChange: (id) => zooms.push(id)
    });
    try {
      const rootBtn = host.querySelector<HTMLButtonElement>('[data-frame-id="root"]')!;
      rootBtn.focus();
      rootBtn.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
      expect((document.activeElement as HTMLElement)?.dataset.frameId).toBe('req');

      document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
      expect((document.activeElement as HTMLElement)?.dataset.frameId).toBe('gc');

      document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
      expect((document.activeElement as HTMLElement)?.dataset.frameId).toBe('req');

      // Enter zooms AND keeps focus on the zoomed frame so pressing Escape on activeElement immediately resets zoom!
      document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      expect(host.querySelector('[data-frame-id="gc"]')).toBeNull();
      expect((document.activeElement as HTMLElement)?.dataset.frameId).toBe('req');

      document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      expect(host.querySelector('[data-frame-id="gc"]')).not.toBeNull();

      // Sandwich keyboard: ArrowRight on caller must NOT teleport to callee, and Enter re-centers without zoom leak
      const zoomsBefore = zooms.length;
      handle.update(PROFILE, { view: 'sandwich', sandwichTarget: 'OrdersController#show' });
      const callerBtn = host.querySelector<HTMLButtonElement>('[data-stage="callers"]')!;
      callerBtn.focus();
      callerBtn.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
      expect((document.activeElement as HTMLElement)?.dataset.stage).toBe('callers');

      const calleeBtn = host.querySelector<HTMLButtonElement>(
        '[data-stage="callees"][data-name="PG::Connection#exec"]'
      )!;
      calleeBtn.focus();
      calleeBtn.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      expect(zooms.length).toBe(zoomsBefore);
      expect(host.querySelector('.cs-fl-sw-mid')?.textContent).toContain('PG::Connection#exec');

      // Escape inside search input while zoomed clears search FIRST and keeps zoom + input focus
      handle.zoomTo('req');
      const searchInput = host.querySelector<HTMLInputElement>('.cs-fl-search')!;
      searchInput.focus();
      handle.setQuery('PG');
      searchInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      expect(searchInput.value).toBe('');
      expect(host.querySelector('[data-frame-id="gc"]')).toBeNull();
      expect(document.activeElement).toBe(searchInput);

      // Switching to Sandwich after zooming centers on the zoomed frame even if Sandwich was visited earlier
      handle.setView('sandwich');
      expect(host.querySelector('.cs-fl-sw-mid')?.textContent).toContain('OrdersController#show');

      // Calling zoomTo from Sandwich switches back to icicle view and shows the zoomed frame
      handle.zoomTo('sql');
      expect(host.querySelector('.cs-fl-tab[data-view="icicle"]')?.classList.contains('is-active')).toBe(true);
      expect(host.querySelector('.cs-fl-readout-main')?.textContent).toContain('Zoom: PG::Connection#exec');

      // Tree swap removing focused ID notifies onZoomChange(null, null); destroy() stops all callbacks
      const zBeforeDrop = zooms.length;
      handle.update({ id: 'root', name: 'root', value: 10, children: [{ id: 'x', name: 'x', value: 10 }] });
      expect(zooms.length).toBe(zBeforeDrop + 1);
      expect(zooms[zooms.length - 1]).toBeNull();
    } finally {
      handle.destroy();
    }
    const zAfterDestroy = zooms.length;
    handle.zoomTo('req');
    expect(zooms.length).toBe(zAfterDestroy);
  });

  // Failure mode: Svelte FlameGraph fails SSR (browser globals), drops reactive prop updates, or leaks tooltip on unmount.
  it('renders FlameGraph via svelte/server without browser globals and handles live updates in browser', async () => {
    const server = await createServer({
      configFile: false,
      logLevel: 'silent',
      appType: 'custom',
      plugins: [svelte({ hot: false, emitCss: false })],
      resolve: { conditions: ['node', 'svelte'] }
    });
    try {
      const { render } = await server.ssrLoadModule('svelte/server');
      const mod = await server.ssrLoadModule('/src/lib/svelte/charts/FlameGraph.svelte');
      const keys = ['window', 'document', 'ResizeObserver'];
      const saved = keys.map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)] as const);
      for (const [k] of saved) Object.defineProperty(globalThis, k, { configurable: true, value: undefined });
      try {
        const ssrTable = render(mod.default, { props: { data: PROFILE, view: 'table', unit: 'ms' } }).body;
        expect(ssrTable).toContain('<table class="cs-fl-table">');
        expect(ssrTable).toContain('PG::Connection#exec');

        const ssrIcicle = render(mod.default, { props: { data: PROFILE, unit: 'ms' } }).body;
        expect(ssrIcicle).toContain('cs-fl-stage');
        // Save SSR output to test real Svelte 5 hydrate() below
        (globalThis as Record<string, unknown>).__ssrFlameIcicle = ssrIcicle;
      } finally {
        for (const [k, d] of saved) if (d) Object.defineProperty(globalThis, k, d);
      }
    } finally {
      await server.close();
    }

    // Real SvelteKit SSR -> client hydrate() test: zero hydration warnings AND interactive toolbar/search/tabs mount
    const hydrateHost = document.body.appendChild(document.createElement('div'));
    hydrateHost.innerHTML = String((globalThis as Record<string, unknown>).__ssrFlameIcicle ?? '');
    delete (globalThis as Record<string, unknown>).__ssrFlameIcicle;
    const warns: unknown[][] = [];
    const origWarn = console.warn;
    console.warn = (...args: unknown[]) => warns.push(args);
    let hydrated: ReturnType<typeof hydrate>;
    try {
      hydrated = hydrate(FlameGraph, { target: hydrateHost, props: { data: PROFILE, unit: 'ms' } });
      flushSync();
    } finally {
      console.warn = origWarn;
    }
    expect(warns).toEqual([]);
    expect(hydrateHost.querySelector('.cs-flame-ssr')).toBeNull();
    expect(hydrateHost.querySelector('.cs-fl-bar-top')).not.toBeNull();
    expect(hydrateHost.querySelectorAll('.cs-fl-tab')).toHaveLength(4);
    expect(hydrateHost.querySelector('.cs-fl-search')).not.toBeNull();
    expect(hydrateHost.querySelector('.cs-fl-readout-main')?.textContent).toContain('Total: 100 ms');

    // Regression: typing in search or clicking Table -> Sandwich must NOT tear down & remount FlameGraph DOM
    const shell = hydrateHost.querySelector('.cs-flame');
    const search = hydrateHost.querySelector<HTMLInputElement>('.cs-fl-search')!;
    search.focus();
    search.value = 'PG';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();
    expect(hydrateHost.querySelector('.cs-flame')).toBe(shell);
    expect(hydrateHost.querySelector('.cs-fl-search')).toBe(search);
    expect(document.activeElement).toBe(search);
    expect(hydrateHost.querySelector('[data-frame-id="sql"]')?.classList.contains('is-match')).toBe(true);

    hydrateHost.querySelector<HTMLButtonElement>('.cs-fl-tab[data-view="table"]')!.click();
    flushSync();
    expect(hydrateHost.querySelector('.cs-flame')).toBe(shell);
    const pgRow = [...hydrateHost.querySelectorAll<HTMLTableRowElement>('tbody tr')].find(
      (r) => r.dataset.tableFn === 'PG::Connection#exec'
    )!;
    pgRow.click();
    flushSync();
    expect(hydrateHost.querySelector('.cs-flame')).toBe(shell);
    expect(hydrateHost.querySelector('.cs-fl-sw-mid')?.textContent).toContain('PG::Connection#exec');

    unmount(hydrated);
    expect(hydrateHost.querySelector('.cs-flame')).toBeNull();

    // Fresh client mount() also works cleanly
    const host = document.body.appendChild(document.createElement('div'));
    const comp = mount(FlameGraph, { target: host, props: { data: PROFILE, unit: 'ms', query: 'GC' } });
    flushSync();
    expect(host.querySelector('[data-frame-id="gc"]')?.classList.contains('is-match')).toBe(true);
    unmount(comp);
    expect(host.querySelector('.cs-flame')).toBeNull();
  });
});
