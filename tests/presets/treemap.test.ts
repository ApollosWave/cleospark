// @vitest-environment happy-dom
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { flushSync, mount, tick, unmount } from 'svelte';
import { createServer } from 'vite';
import { afterEach, describe, expect, it } from 'vitest';

import CohortPyramid, { type PopulationRecord } from '../../src/lib/svelte/charts/CohortPyramid.svelte';
import TreemapChart from '../../src/lib/svelte/charts/TreemapChart.svelte';
import { layoutTreemap, renderTreemapSVG, type TreemapNodeInput } from '../../src/lib/treemap/index.js';

const sampleTree: TreemapNodeInput = {
  id: 'root',
  label: 'Budget',
  children: [
    {
      id: 'eng',
      label: 'Engineering',
      children: [
        { id: 'frontend', label: 'Frontend', value: 180 },
        { id: 'backend', label: 'Backend', value: 320 },
        { id: 'infra', label: 'Infra', value: 100 }
      ]
    },
    {
      id: 'product',
      label: 'Product',
      children: [
        { id: 'design', label: 'Design', value: 120 },
        { id: 'research', label: 'Research', value: 80 }
      ]
    },
    { id: 'ops', label: 'Operations', value: 200 }
  ]
};

const samplePopulation: PopulationRecord[] = [
  [1980, [2_100_000, 1_950_000, 2_400_000, 2_600_000, 1_800_000]],
  [1990, [2_350_000, 2_200_000, 2_080_000, 1_940_000, 2_380_000]],
  [2000, [2_500_000, 2_420_000, 2_340_000, 2_190_000, 2_070_000]]
].flatMap(([year, vals]) =>
  (vals as number[]).map((v, i) => ({ year: year as number, age: i * 5, groupA: v, groupB: v - 90_000 }))
);

function stubReducedMotion(reduce: boolean): () => void {
  const original = window.matchMedia;
  const noop = () => {};
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string) => ({
      matches: reduce && query.includes('prefers-reduced-motion'),
      media: query,
      onchange: null,
      addListener: noop,
      removeListener: noop,
      addEventListener: noop,
      removeEventListener: noop,
      dispatchEvent: () => false
    })
  });
  return () => Object.defineProperty(window, 'matchMedia', { configurable: true, writable: true, value: original });
}

async function renderSsr(modulePath: string, props: Record<string, unknown>): Promise<string> {
  const server = await createServer({
    configFile: false,
    logLevel: 'silent',
    appType: 'custom',
    plugins: [svelte({ hot: false, emitCss: false })],
    resolve: { conditions: ['node', 'svelte'] }
  });
  try {
    const svelteServer = await server.ssrLoadModule('svelte/server');
    const mod = await server.ssrLoadModule(modulePath);
    return svelteServer.render(mod.default, { props }).body;
  } finally {
    await server.close();
  }
}

describe('layoutTreemap squarified invariants', () => {
  // Failure mode: row subdivision loses area, overlaps siblings, or fails to order deterministically.
  it('conserves area at every depth with non-overlapping rects and deterministic descending order', () => {
    const layout = layoutTreemap(sampleTree, 400, 250);
    expect(layout.total).toBe(1000);
    expect(layout.nodes).toHaveLength(9);

    const byParent = new Map<string, typeof layout.nodes>();
    for (const node of layout.nodes) {
      expect(Number.isFinite(node.x0 + node.y0 + node.x1 + node.y1)).toBe(true);
      expect(node.x1).toBeGreaterThanOrEqual(node.x0);
      expect(node.y1).toBeGreaterThanOrEqual(node.y0);
      if (node.parentId !== null) {
        const list = byParent.get(node.parentId) ?? [];
        list.push(node);
        byParent.set(node.parentId, list);
      }
    }

    const totalArea = 400 * 250;
    for (const parent of layout.nodes) {
      if (!parent.hasChildren) continue;
      const children = byParent.get(parent.id) ?? [];
      expect(children.length).toBeGreaterThan(0);
      const parentArea = (parent.x1 - parent.x0) * (parent.y1 - parent.y0);
      let childAreaSum = 0;

      for (let i = 0; i < children.length; i++) {
        const c = children[i];
        const area = (c.x1 - c.x0) * (c.y1 - c.y0);
        childAreaSum += area;
        expect(c.x0).toBeGreaterThanOrEqual(parent.x0 - 1e-6);
        expect(c.y0).toBeGreaterThanOrEqual(parent.y0 - 1e-6);
        expect(c.x1).toBeLessThanOrEqual(parent.x1 + 1e-6);
        expect(c.y1).toBeLessThanOrEqual(parent.y1 + 1e-6);
        expect(Math.abs(area - (c.value / layout.total) * totalArea)).toBeLessThan(1e-6);
        if (i > 0) expect(children[i - 1].value).toBeGreaterThanOrEqual(c.value);

        for (let j = i + 1; j < children.length; j++) {
          const other = children[j];
          const ovW = Math.min(c.x1, other.x1) - Math.max(c.x0, other.x0);
          const ovH = Math.min(c.y1, other.y1) - Math.max(c.y0, other.y0);
          expect(Math.max(0, ovW) * Math.max(0, ovH)).toBeLessThan(1e-6);
        }
      }
      expect(Math.abs(childAreaSum - parentArea)).toBeLessThan(1e-6);
    }

    const reversed: TreemapNodeInput = {
      ...sampleTree,
      children: [...(sampleTree.children ?? [])]
        .reverse()
        .map((g) => (g.children ? { ...g, children: [...g.children].reverse() } : g))
    };
    expect(layoutTreemap(reversed, 400, 250).nodes).toEqual(layout.nodes);
  });

  // Failure mode: negative, zero, NaN, or Infinity leaf values poison parent totals or produce NaN bounds.
  it('ignores negative, zero, NaN, and Infinity leaves cleanly without emitting NaN', () => {
    const dirty: TreemapNodeInput = {
      id: 'root',
      children: [
        { id: 'ok-a', value: 60 },
        { id: 'neg', value: -25 },
        { id: 'zero', value: 0 },
        { id: 'nan', value: Number.NaN },
        { id: 'inf', value: Number.POSITIVE_INFINITY },
        {
          id: 'dead-branch',
          children: [
            { id: 'dead-1', value: 0 },
            { id: 'dead-2', value: -5 }
          ]
        },
        { id: 'ok-b', value: 40 }
      ]
    };

    const layout = layoutTreemap(dirty, 100, 100);
    expect(layout.total).toBe(100);
    expect(layout.nodes.map((n) => n.id)).toEqual(['root', 'ok-a', 'ok-b']);
    for (const n of layout.nodes) {
      expect(Number.isFinite(n.x0 + n.y0 + n.x1 + n.y1 + n.value)).toBe(true);
    }
    expect(layoutTreemap({ id: 'empty', children: [{ id: 'z', value: 0 }] }, 100, 100).nodes).toEqual([]);
    expect(layoutTreemap(sampleTree, 0, 100).nodes).toEqual([]);
    expect(layoutTreemap(sampleTree, Number.NaN, 100).nodes).toEqual([]);
  });
});

describe('renderTreemapSVG XSS & zero-canvas safety', () => {
  // Failure mode: untrusted labels, IDs, or colors inject raw HTML/script or unsafe CSS in SSR SVG.
  it('escapes HTML/attributes, sanitizes colors, and emits zero canvas', () => {
    const evil: TreemapNodeInput = {
      id: 'root',
      children: [
        {
          id: 'x" onclick="alert(1)',
          label: '<script>alert(1)</script>',
          value: 70,
          color: 'red;background:url(javascript:alert(2))'
        },
        { id: 'safe', label: '<img src=x onerror=alert(3)>', value: 30, color: 'expression(evil())' }
      ]
    };

    const svg = renderTreemapSVG(evil, 400, 200, {
      ariaLabel: 'Map" onmouseover="bad',
      stroke: 'url(javascript:x)'
    });
    for (const bad of ['<script>', '<img ', '<canvas', ' onclick="', ' onmouseover="', 'url(', 'expression(']) {
      expect(svg).not.toContain(bad);
    }
    expect(svg).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(svg).toContain('&lt;img src=x onerror=alert(3)&gt;');
    expect(svg).toContain('data-id="x&quot; onclick=&quot;alert(1)"');
    expect(svg).toContain('#2a6f97');
  });
});

describe('TreemapChart.svelte SSR & interactive zoom', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  // Failure mode: browser globals crash svelte/server SSR or fail to render root view and breadcrumbs.
  it('renders root treemap and breadcrumb via svelte/server without browser globals', async () => {
    const body = await renderSsr('/src/lib/svelte/charts/TreemapChart.svelte', { data: sampleTree });
    for (const token of ['data-crumb-id="root"', 'Budget', 'data-node-id="eng"', 'data-node-id="product"']) {
      expect(body).toContain(token);
    }
    expect(body).toContain('data-node-id="ops"');
    expect(body).not.toContain('<canvas');
    expect(body).not.toContain('NaN');
  });

  // Failure mode: clicking a parent group fails to drill down, drops tooltip pcts, or ignores breadcrumb/Escape reset.
  it('zooms into parent group on click, shows portaled tooltip, and resets via breadcrumb or Escape', () => {
    const restoreMotion = stubReducedMotion(true);
    const host = document.createElement('div');
    document.body.appendChild(host);
    const handle = mount(TreemapChart, { target: host, props: { data: sampleTree, duration: 0 } });
    flushSync();

    const attrs = (sel: string, attr: string) => [...host.querySelectorAll(sel)].map((el) => el.getAttribute(attr));

    try {
      expect(attrs('[data-node-id]', 'data-node-id')).toEqual(['eng', 'ops', 'product']);
      expect(attrs('[data-crumb-id]', 'data-crumb-id')).toEqual(['root']);

      host.querySelector<HTMLButtonElement>('[data-node-id="eng"]')!.click();
      flushSync();
      expect(attrs('[data-crumb-id]', 'data-crumb-id')).toEqual(['root', 'eng']);
      expect(attrs('[data-node-id]', 'data-node-id')).toEqual(['backend', 'frontend', 'infra']);

      const backendBtn = host.querySelector<HTMLButtonElement>('[data-node-id="backend"]')!;
      backendBtn.dispatchEvent(new Event('pointerenter', { bubbles: false }));
      flushSync();

      const tip = document.body.querySelector('[role="tooltip"]');
      expect(tip?.parentElement).toBe(document.body);
      expect(tip?.textContent).toContain('Backend');
      expect(tip?.textContent).toContain('32.0% of total');
      expect(tip?.textContent).toContain('53.3% of Engineering');

      host.querySelector<HTMLButtonElement>('[data-crumb-id="root"]')!.click();
      flushSync();
      expect(attrs('[data-crumb-id]', 'data-crumb-id')).toEqual(['root']);
      expect(attrs('[data-node-id]', 'data-node-id')).toEqual(['eng', 'ops', 'product']);

      host.querySelector<HTMLButtonElement>('[data-node-id="product"]')!.click();
      flushSync();
      expect(attrs('[data-crumb-id]', 'data-crumb-id')).toEqual(['root', 'product']);
      host.querySelector('.cs-treemap')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      flushSync();
      expect(attrs('[data-crumb-id]', 'data-crumb-id')).toEqual(['root']);
    } finally {
      unmount(handle);
      restoreMotion();
    }
    expect(document.body.querySelector('[role="tooltip"]')).toBeNull();
  });

  // Failure mode: zooming into a treemap branch detaches the focused tile so Escape stops working for keyboard users.
  it('moves focus onto a child tile after zoomTo so Escape continues zooming out', async () => {
    const restoreMotion = stubReducedMotion(true);
    const host = document.createElement('div');
    document.body.appendChild(host);
    const handle = mount(TreemapChart, { target: host, props: { data: sampleTree, duration: 0 } });
    flushSync();

    try {
      const engTile = host.querySelector<HTMLButtonElement>('[data-node-id="eng"]')!;
      engTile.focus();
      expect(document.activeElement).toBe(engTile);
      engTile.click();
      flushSync();
      await tick();

      const active = document.activeElement as HTMLElement | null;
      expect(active?.classList.contains('cs-treemap-tile')).toBe(true);
      expect(host.contains(active)).toBe(true);

      active!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      flushSync();
      expect([...host.querySelectorAll('[data-crumb-id]')].map((el) => el.getAttribute('data-crumb-id'))).toEqual([
        'root'
      ]);
    } finally {
      unmount(handle);
      restoreMotion();
    }
  });
});

describe('CohortPyramid.svelte SSR and Spring cohort shift', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  // Failure mode: Spring or browser globals break SSR rendering of initial year, birth-year cohorts, or Y-axis.
  it('renders initial year, birth-year keyed cohorts, right Y-axis, and age labels via svelte/server', async () => {
    const body = await renderSsr('/src/lib/svelte/charts/CohortPyramid.svelte', {
      records: samplePopulation,
      initialYear: 1990,
      groupALabel: 'Male',
      groupBLabel: 'Female'
    });
    for (const token of [
      'data-year="1990"',
      'data-birth-year="1970"',
      'data-birth-year="1990"',
      'cs-pyr-yaxis',
      '2M',
      '0 yrs',
      'Male',
      'Female'
    ]) {
      expect(body).toContain(token);
    }
    expect(body).not.toContain('<canvas');
    expect(body).not.toContain('NaN');
  });

  // Failure mode: stepping year recreates DOM bars instead of sliding birth-year keyed cohorts or leaks tooltip.
  it('steps year, preserves birth-year DOM node identity while shifting cohort left%, and opens tooltip', () => {
    const restoreMotion = stubReducedMotion(true);
    const host = document.createElement('div');
    document.body.appendChild(host);
    const handle = mount(CohortPyramid, {
      target: host,
      props: { records: samplePopulation, initialYear: 1990, groupALabel: 'Male', groupBLabel: 'Female' }
    });
    flushSync();

    try {
      const yearEl = host.querySelector<HTMLElement>('[data-year]')!;
      expect(yearEl.getAttribute('data-year')).toBe('1990');

      const cohort1980Before = host.querySelector<HTMLElement>('[data-birth-year="1980"]')!;
      const leftBefore = Number.parseFloat(cohort1980Before.style.left);

      host.querySelector<HTMLButtonElement>('[data-action="next-year"]')!.click();
      flushSync();

      expect(yearEl.getAttribute('data-year')).toBe('2000');
      const cohort1980After = host.querySelector<HTMLElement>('[data-birth-year="1980"]')!;
      expect(cohort1980After).toBe(cohort1980Before);
      expect(Number.parseFloat(cohort1980After.style.left)).toBeLessThan(leftBefore);
      expect(cohort1980After.getAttribute('data-age')).toBe('20');

      yearEl.dispatchEvent(new PointerEvent('pointerdown', { clientX: 200, pointerId: 1, bubbles: true }));
      yearEl.dispatchEvent(new PointerEvent('pointermove', { clientX: 164, pointerId: 1, bubbles: true }));
      flushSync();
      expect(yearEl.getAttribute('data-year')).toBe('1980');
      yearEl.dispatchEvent(new PointerEvent('pointermove', { clientX: 200, pointerId: 1, bubbles: true }));
      yearEl.dispatchEvent(new PointerEvent('pointerup', { clientX: 200, pointerId: 1, bubbles: true }));
      flushSync();
      expect(yearEl.getAttribute('data-year')).toBe('2000');

      cohort1980After.dispatchEvent(new Event('pointerenter', { bubbles: false }));
      flushSync();
      const tip = document.body.querySelector('[role="tooltip"]');
      expect(tip?.parentElement).toBe(document.body);
      expect(tip?.textContent).toContain('Born 1980');
      expect(tip?.textContent).toContain('Male');
      expect(tip?.textContent).toContain('Female');
      expect(tip?.textContent).toContain('2.1M');
    } finally {
      unmount(handle);
      restoreMotion();
    }
    expect(document.body.querySelector('[role="tooltip"]')).toBeNull();
  });
});
