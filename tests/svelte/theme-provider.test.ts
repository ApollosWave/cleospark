// @vitest-environment happy-dom
import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';

import { syncPortalTheme } from '../../src/lib/core/portal-theme.js';
import ThemeProvider from '../../src/lib/svelte/ThemeProvider.svelte';

afterEach(() => {
  document.body.innerHTML = '';
});

describe('ThemeProvider', () => {
  // Failure mode: ThemeProvider drops data-theme/data-chart-theme attributes, custom classes, child content, or portal theme inheritance.
  it('defaults to light theme, switches to dark with custom class, renders children, and feeds syncPortalTheme', () => {
    const child = createRawSnippet(() => ({ render: () => '<span class="inner-probe">Hello</span>' }));
    const hostA = document.body.appendChild(document.createElement('div'));
    const hA = mount(ThemeProvider, { target: hostA, props: { children: child } });
    flushSync();

    const rootA = hostA.firstElementChild as HTMLElement;
    expect(rootA.classList.contains('cs-root')).toBe(true);
    expect(rootA.getAttribute('data-theme')).toBe('light');
    expect(rootA.getAttribute('data-chart-theme')).toBe('light');
    expect(rootA.querySelector('.inner-probe')?.textContent).toBe('Hello');

    const hostB = document.body.appendChild(document.createElement('div'));
    const hB = mount(ThemeProvider, {
      target: hostB,
      props: { theme: 'dark', class: 'panel-dark', children: child }
    });
    flushSync();

    const rootB = hostB.firstElementChild as HTMLElement;
    expect(rootB.classList.contains('panel-dark')).toBe(true);
    expect(rootB.getAttribute('data-theme')).toBe('dark');
    expect(rootB.getAttribute('data-chart-theme')).toBe('dark');

    const portal = document.body.appendChild(document.createElement('div'));
    syncPortalTheme(portal, rootB.querySelector('.inner-probe'));
    expect(portal.getAttribute('data-theme')).toBe('dark');
    expect(portal.getAttribute('data-chart-theme')).toBe('dark');

    unmount(hA);
    unmount(hB);
  });
});
