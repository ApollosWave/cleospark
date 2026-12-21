// @vitest-environment happy-dom
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { flushSync, mount, unmount } from 'svelte';
import { createServer, type ViteDevServer } from 'vite';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import pkg from '../../package.json';
import Layout from '../../src/routes/+layout.svelte';
import benchmarksData from '../../src/routes/benchmarks-data.json';
import DocsPage from '../../src/routes/docs/+page.svelte';
import * as D from '../../src/routes/docs/docs-snippets.js';

const cleanups: Array<() => void> = [];
let origTemplate: PropertyDescriptor | undefined;
let ssrServer: ViteDevServer;
let ssrRender: (comp: unknown, opts?: Record<string, unknown>) => { body: string };

beforeAll(async () => {
  origTemplate = Object.getOwnPropertyDescriptor(HTMLTemplateElement.prototype, 'innerHTML');
  if (origTemplate?.set) {
    const origSet = origTemplate.set;
    Object.defineProperty(HTMLTemplateElement.prototype, 'innerHTML', {
      configurable: true,
      get: origTemplate.get,
      set(val: string) {
        const t = typeof val === 'string' ? val.trimStart() : '';
        if (t.startsWith('<tr') || t.startsWith('<td') || t.startsWith('<th')) {
          const wrap = document.createElement('table');
          wrap.innerHTML = t.startsWith('<tr') ? `<tbody>${val}</tbody>` : `<tbody><tr>${val}</tr></tbody>`;
          this.content.replaceChildren(...wrap.querySelector(t.startsWith('<tr') ? 'tbody' : 'tr')!.childNodes);
          return;
        }
        origSet.call(this, val);
      }
    });
  }
  ssrServer = await createServer({
    configFile: false,
    logLevel: 'silent',
    appType: 'custom',
    plugins: [svelte({ hot: false, emitCss: false })],
    resolve: { conditions: ['node', 'svelte'] }
  });
  ssrRender = (await ssrServer.ssrLoadModule('svelte/server')).render;
});

afterAll(async () => {
  if (origTemplate) Object.defineProperty(HTMLTemplateElement.prototype, 'innerHTML', origTemplate);
  await ssrServer.close();
});

afterEach(() => {
  while (cleanups.length) cleanups.pop()?.();
  document.body.innerHTML = '';
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function mountComp(comp: unknown, props: Record<string, unknown> = {}): HTMLDivElement {
  const host = document.body.appendChild(document.createElement('div'));
  const handle = mount(comp as Parameters<typeof mount>[0], { target: host, props });
  flushSync();
  cleanups.push(() => unmount(handle));
  return host;
}

describe('Docs page (/docs)', () => {
  // Failure mode: TOC links point to missing section ids or layout omits the Docs link between Examples and Playground.
  it('mounts all section anchors, matching TOC links, and primary nav link order', () => {
    const host = mountComp(DocsPage);
    const tocLinks = [...host.querySelectorAll<HTMLAnchorElement>('.toc-links a')];
    expect(tocLinks.map((a) => a.getAttribute('href'))).toEqual(D.TOC_ITEMS.map(([id]) => `#${id}`));
    for (const [id] of D.TOC_ITEMS) expect(host.querySelector(`section#${id}`)).not.toBeNull();

    const layoutHost = mountComp(Layout, { children: () => {} });
    const navLinks = [...layoutHost.querySelectorAll<HTMLAnchorElement>('.pg-nav a')];
    expect(navLinks.map((a) => [a.textContent?.trim(), a.getAttribute('href')])).toEqual([
      ['Examples', '/'],
      ['Docs', '/docs'],
      ['Playground', '/examples/seasonal-editorial'],
      ['GitHub', 'https://github.com/ApollosWave/cleospark']
    ]);
    expect(layoutHost.querySelector<HTMLImageElement>('.pg-brand-logo')?.getAttribute('src')).toBe('/logo-light.svg');
  });

  // Failure mode: quick-start tabs fail to swap snippets or copy buttons fail to write clipboard and reset after 1.8s.
  it('switches quick-start tabs and copies snippets with 1.8s Copied feedback', async () => {
    vi.useFakeTimers();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    const host = mountComp(DocsPage);

    const installBtn = host.querySelector<HTMLButtonElement>('button[data-copy-id="install"]')!;
    installBtn.click();
    await vi.advanceTimersByTimeAsync(0);
    flushSync();
    expect(writeText).toHaveBeenCalledWith(D.INSTALL_CMD);
    expect(installBtn.textContent?.trim()).toBe('Copied');

    await vi.advanceTimersByTimeAsync(1800);
    flushSync();
    expect(installBtn.textContent?.trim()).toBe('Copy');

    const primTab = host.querySelector<HTMLButtonElement>('#tab-primitives')!;
    primTab.click();
    flushSync();
    expect(primTab.getAttribute('aria-selected')).toBe('true');
    const primCopy = host.querySelector<HTMLButtonElement>('button[data-copy-id="qs-primitives"]')!;
    primCopy.click();
    await vi.advanceTimersByTimeAsync(0);
    flushSync();
    expect(writeText).toHaveBeenCalledWith(D.QUICK_START_TABS[3].code);
    expect(primCopy.textContent?.trim()).toBe('Copied');
  });

  // Failure mode: subpath sizes drift into hardcoded numbers or theme token swatches omit variables from theme.css.
  it('renders live byte counts from benchmarks-data.json and all theme token swatches', () => {
    const host = mountComp(DocsPage);
    const text = host.textContent ?? '';
    for (const sub of ['cleospark/svelte/primitives', 'cleospark/vanilla']) {
      expect(text).toContain(D.fmtBytes(benchmarksData.sizes.find((s) => s.subpath === sub)!.totalBytes));
    }
    expect(text).toContain(benchmarksData.generatedAt);
    expect(host.querySelectorAll('.swatch').length).toBe(D.THEME_TOKENS.filter((t) => t[4]).length);

    // Every public export in package.json (except ./package.json) must have its own /docs row.
    const docSubpaths = new Set(D.SUBPATH_GROUPS.flatMap((g) => g.rows.map((r) => r.subpath)));
    for (const key of Object.keys(pkg.exports)) {
      if (key === './package.json') continue;
      expect(docSubpaths.has(`cleospark/${key.slice(2)}`)).toBe(true);
    }
  });

  // Failure mode: /docs accesses browser globals (window/document/navigator/ResizeObserver) during SSR prerender.
  it('renders via svelte/server without browser globals or NaN', async () => {
    const mod = await ssrServer.ssrLoadModule('/src/routes/docs/+page.svelte');
    const keys = ['window', 'document', 'navigator', 'ResizeObserver'];
    const saved = keys.map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)] as const);
    for (const [k] of saved) Object.defineProperty(globalThis, k, { configurable: true, value: undefined });
    try {
      const { body } = ssrRender(mod.default);
      for (const [id] of D.TOC_ITEMS) expect(body).toContain(`<section id="${id}"`);
      expect(body).toContain(D.fmtBytes(benchmarksData.themeCssBytes));
      expect(body).toContain('--cs-series-1');
      expect(body).toContain('--cs-bar-gap');
      expect(body).toContain('maxDepth');
      expect(body).toContain('TooltipContext');
      expect(body).not.toContain('NaN');
    } finally {
      for (const [k, d] of saved) if (d) Object.defineProperty(globalThis, k, d);
    }
  });
});
