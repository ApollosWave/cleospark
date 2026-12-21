// @vitest-environment happy-dom
import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';

import pkg from '../../package.json';
import Layout from '../../src/routes/+layout.svelte';

let cleanup: (() => void) | null = null;

afterEach(() => {
  cleanup?.();
  cleanup = null;
  document.body.innerHTML = '';
});

describe('Site header version link', () => {
  // Failure mode: header version link drifts from package.json or points to a stale release tag.
  it('renders the dynamic package.json version link in the header pointing to its GitHub release tag', () => {
    const host = document.body.appendChild(document.createElement('div'));
    const handle = mount(Layout, {
      target: host,
      props: { children: createRawSnippet(() => ({ render: () => '<span></span>' })) }
    });
    flushSync();
    cleanup = () => unmount(handle);

    const ver = host.querySelector<HTMLAnchorElement>('.pg-header a.pg-ver');
    expect(ver).not.toBeNull();
    expect(ver?.textContent?.trim()).toBe(`v${pkg.version}`);
    expect(ver?.getAttribute('href')).toBe(`https://github.com/ApollosWave/cleospark/releases/tag/v${pkg.version}`);
    expect(ver?.getAttribute('rel')).toBe('noopener noreferrer');
  });
});
