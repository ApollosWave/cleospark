// @vitest-environment happy-dom
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { createServer } from 'vite';
import { afterEach, describe, expect, it, vi } from 'vitest';

import MetricHeader from '../../src/lib/svelte/MetricHeader.svelte';

const cleanups: Array<() => void> = [];

afterEach(() => {
  while (cleanups.length) cleanups.pop()?.();
  document.body.innerHTML = '';
});

function mountHeader(props: Record<string, unknown>): HTMLDivElement {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const handle = mount(MetricHeader, { target: host, props: props as never });
  flushSync();
  cleanups.push(() => unmount(handle));
  return host;
}

describe('MetricHeader accessible KPI heading tooltip', () => {
  // Failure mode: dotted heading offers no tooltip on hover/focus, misses aria-describedby, or fails to dismiss on Escape.
  it('opens a portaled explanation tooltip with formula on hover/focus and closes on Escape or leave', () => {
    const host = mountHeader({
      title: 'Gross sales vs prior week',
      value: '$111,500',
      delta: 4.4,
      description: 'Total sales before discounts and returns.',
      formula: 'sum(price * qty)'
    });

    const trigger = host.querySelector<HTMLButtonElement>('.cs-mh-trigger')!;
    expect(trigger).not.toBeNull();
    expect(host.querySelector('.cs-mh-delta-up')?.textContent).toContain('4.4%');
    expect(trigger.getAttribute('aria-describedby')).toBeNull();

    trigger.dispatchEvent(new Event('pointerenter', { bubbles: false }));
    flushSync();

    const tip = document.body.querySelector<HTMLElement>('[role="tooltip"]')!;
    expect(tip).not.toBeNull();
    expect(tip.parentElement).toBe(document.body);
    expect(trigger.getAttribute('aria-describedby')).toBe(tip.id);
    expect(tip.textContent).toContain('Total sales before discounts and returns.');
    expect(tip.textContent).toContain('sum(price * qty)');

    trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    flushSync();
    expect(document.body.querySelector('[role="tooltip"]')).toBeNull();
    expect(trigger.getAttribute('aria-describedby')).toBeNull();

    trigger.dispatchEvent(new Event('focus', { bubbles: false }));
    flushSync();
    expect(document.body.querySelector('[role="tooltip"]')).not.toBeNull();
    trigger.dispatchEvent(new Event('blur', { bubbles: false }));
    flushSync();
    expect(document.body.querySelector('[role="tooltip"]')).toBeNull();
  });

  // Failure mode: heading without description still renders a misleading dotted help button.
  it('renders a plain heading span without a dotted button when no explanation or snippet is given', () => {
    const host = mountHeader({ title: 'Plain metric', value: '42' });
    expect(host.querySelector('.cs-mh-trigger')).toBeNull();
    expect(host.querySelector('.cs-mh-title')?.textContent).toBe('Plain metric');
  });

  // Failure mode: custom tooltip snippet override is ignored or SSR touches browser globals.
  it('renders custom tooltip snippets and clean SSR markup without browser globals', async () => {
    const customTip = createRawSnippet(() => ({ render: () => '<span class="custom-def">Custom metric help</span>' }));
    const host = mountHeader({ title: 'Net margin', value: '38%', tooltip: customTip });
    host
      .querySelector<HTMLButtonElement>('.cs-mh-trigger')!
      .dispatchEvent(new Event('pointerenter', { bubbles: false }));
    flushSync();
    expect(document.body.querySelector('.custom-def')?.textContent).toBe('Custom metric help');

    const server = await createServer({
      configFile: false,
      logLevel: 'silent',
      appType: 'custom',
      plugins: [svelte({ hot: false, emitCss: false })],
      resolve: { conditions: ['node', 'svelte'] }
    });
    try {
      const [{ render }, { default: Comp }] = await Promise.all([
        server.ssrLoadModule('svelte/server'),
        server.ssrLoadModule('/src/lib/svelte/MetricHeader.svelte')
      ]);
      for (const k of ['document', 'window']) vi.stubGlobal(k, undefined);
      const html = render(Comp, {
        props: { title: 'Revenue', value: '$9,000', delta: -2.5, description: 'Net revenue.' }
      }).body as string;
      expect(html).toContain('cs-mh-trigger');
      expect(html).toContain('$9,000');
      expect(html).toContain('2.5%');
      expect(html).not.toContain('role="tooltip"');
    } finally {
      vi.unstubAllGlobals();
      await server.close();
    }
  });
});
