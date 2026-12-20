// @vitest-environment happy-dom
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { flushSync, mount, unmount } from 'svelte';
import type { Snippet } from 'svelte';
import { createServer } from 'vite';
import { afterEach, describe, expect, it } from 'vitest';

import type { SankeyData } from '../../src/lib/core/types.js';
import { layoutSankey, renderSankeySVG, SankeyCycleError } from '../../src/lib/sankey/index.js';
import SankeyChart, { type SankeyLinkContext } from '../../src/lib/svelte/charts/SankeyChart.svelte';

const sampleData: SankeyData = {
  nodes: [
    { id: 'search', label: 'Search' },
    { id: 'direct', label: 'Direct' },
    { id: 'product', label: 'Product' },
    { id: 'blog', label: 'Blog' },
    { id: 'buy', label: 'Checkout' },
    { id: 'exit', label: 'Exit' }
  ],
  links: [
    { source: 'search', target: 'product', value: 60 },
    { source: 'search', target: 'blog', value: 40 },
    { source: 'direct', target: 'product', value: 50 },
    { source: 'product', target: 'buy', value: 70 },
    { source: 'product', target: 'exit', value: 40 },
    { source: 'blog', target: 'buy', value: 15 },
    { source: 'blog', target: 'exit', value: 25 }
  ]
};

describe('layoutSankey DAG invariants', () => {
  // Failure mode: cycles or self-loops hang topological sort or silently corrupt column depth.
  it('throws SankeyCycleError on two-node cycles, three-node cycles, and self-loops', () => {
    const twoCycle: SankeyData = {
      nodes: [{ id: 'a' }, { id: 'b' }],
      links: [
        { source: 'a', target: 'b', value: 10 },
        { source: 'b', target: 'a', value: 5 }
      ]
    };
    expect(() => layoutSankey(twoCycle, 400, 200)).toThrow(SankeyCycleError);

    const threeCycle: SankeyData = {
      nodes: [{ id: 'root' }, { id: 'a' }, { id: 'b' }, { id: 'c' }],
      links: [
        { source: 'root', target: 'a', value: 10 },
        { source: 'a', target: 'b', value: 10 },
        { source: 'b', target: 'c', value: 10 },
        { source: 'c', target: 'a', value: 10 }
      ]
    };
    expect(() => layoutSankey(threeCycle, 400, 200)).toThrow(SankeyCycleError);
    expect(() =>
      layoutSankey({ nodes: [{ id: 'a' }], links: [{ source: 'a', target: 'a', value: 10 }] }, 400, 200)
    ).toThrow(SankeyCycleError);
    expect(() =>
      layoutSankey({ nodes: [{ id: 'a' }], links: [{ source: 'a', target: 'a', value: 0 }] }, 400, 200)
    ).toThrow(SankeyCycleError);
  });

  // Failure mode: negative, non-finite, missing-node, or duplicate-node inputs poison layout math.
  it('rejects negative values, non-finite values, unknown node ids, and duplicate node ids with RangeError', () => {
    const bad: SankeyData[] = [
      { nodes: [{ id: 'a' }, { id: 'b' }], links: [{ source: 'a', target: 'b', value: -5 }] },
      { nodes: [{ id: 'a' }, { id: 'b' }], links: [{ source: 'a', target: 'b', value: Number.NaN }] },
      { nodes: [{ id: 'a' }], links: [{ source: 'a', target: 'missing', value: 10 }] },
      { nodes: [{ id: 'a' }, { id: 'a' }], links: [] }
    ];
    for (const data of bad) expect(() => layoutSankey(data, 400, 200)).toThrow(RangeError);
  });

  // Failure mode: node heights shrink below scaled inflow/outflow or nodes overlap inside a column.
  it('conserves flow height on every node and emits valid cubic-bezier ribbon paths', () => {
    const layout = layoutSankey(sampleData, 600, 300, { nodeWidth: 16, nodePadding: 12 });
    const bezierRe = /^M -?\d+(?:\.\d+)? -?\d+(?:\.\d+)? C (-?\d+(?:\.\d+)? ){4}-?\d+(?:\.\d+)? -?\d+(?:\.\d+)?$/;

    expect(layout.scale).toBeGreaterThan(0);
    expect(layout.totalValue).toBe(150);
    expect(layout.columns).toBe(3);

    for (const node of layout.nodes) {
      const expectedMin = Math.max(node.sumIn, node.sumOut) * layout.scale - 1e-6;
      expect(node.height).toBeGreaterThanOrEqual(expectedMin);
      expect(node.y0).toBeGreaterThanOrEqual(-1e-6);
      expect(node.y1).toBeLessThanOrEqual(300 + 1e-6);
      expect(Number.isFinite(node.x0)).toBe(true);
      expect(Number.isFinite(node.y0)).toBe(true);
    }

    const byCol = new Map<number, typeof layout.nodes>();
    for (const node of layout.nodes) {
      const arr = byCol.get(node.column) ?? [];
      arr.push(node);
      byCol.set(node.column, arr);
    }
    for (const col of byCol.values()) {
      col.sort((a, b) => a.y0 - b.y0);
      for (let i = 1; i < col.length; i++) {
        expect(col[i].y0).toBeGreaterThanOrEqual(col[i - 1].y1 - 1e-6);
      }
    }

    for (const link of layout.links) {
      expect(link.width).toBeCloseTo(link.value * layout.scale, 6);
      expect(link.path).toMatch(bezierRe);
      expect(link.path).not.toContain('NaN');
      expect(link.pctOfSource).toBeCloseTo((link.value / link.sourceNode.sumOut) * 100, 6);
      expect(link.pctOfTotal).toBeCloseTo((link.value / 150) * 100, 6);
    }
  });

  // Failure mode: longest-path depth collapses shortcut edges or ignores explicit node.column.
  it('assigns longest-path columns by default and respects explicit node.column overrides', () => {
    const dag: SankeyData = {
      nodes: [{ id: 'a' }, { id: 'b' }, { id: 'c' }],
      links: [
        { source: 'a', target: 'b', value: 10 },
        { source: 'b', target: 'c', value: 10 },
        { source: 'a', target: 'c', value: 5 }
      ]
    };
    const auto = layoutSankey(dag, 500, 200);
    const colOf = (id: string) => auto.nodes.find((n) => n.id === id)!.column;
    expect(colOf('a')).toBe(0);
    expect(colOf('b')).toBe(1);
    expect(colOf('c')).toBe(2);

    const pinned = layoutSankey(
      {
        nodes: [{ id: 'a' }, { id: 'b', column: 2 }, { id: 'c' }],
        links: [
          { source: 'a', target: 'b', value: 10 },
          { source: 'b', target: 'c', value: 10 }
        ]
      },
      500,
      200
    );
    const pCol = (id: string) => pinned.nodes.find((n) => n.id === id)!.column;
    expect(pCol('a')).toBe(0);
    expect(pCol('b')).toBe(2);
    expect(pCol('c')).toBe(3);
  });

  // Failure mode: zero-value links leave stray paths; parallel links overlap or emit NaN.
  it('omits zero-value links and separates duplicate parallel links and disconnected subgraphs', () => {
    const mixed: SankeyData = {
      nodes: [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }, { id: 'iso' }],
      links: [
        { source: 'a', target: 'b', value: 30 },
        { source: 'a', target: 'b', value: 20 },
        { source: 'a', target: 'b', value: 0 },
        { source: 'c', target: 'd', value: 15 },
        { source: 'c', target: 'd', value: 0 }
      ]
    };
    const layout = layoutSankey(mixed, 500, 260);
    expect(layout.links).toHaveLength(3);
    expect(layout.links.every((l) => l.value > 0)).toBe(true);

    const parallel = layout.links.filter((l) => l.source === 'a' && l.target === 'b');
    expect(parallel).toHaveLength(2);
    const [p0, p1] = parallel;
    expect(Number.isFinite(p0.y0)).toBe(true);
    expect(Number.isFinite(p1.y0)).toBe(true);
    expect(p0.y0).not.toBe(p1.y0);
    expect(Math.abs(p1.y0 - p0.y0)).toBeGreaterThanOrEqual((p0.width + p1.width) / 2 - 1e-6);
    expect(Math.abs(p1.y1 - p0.y1)).toBeGreaterThanOrEqual((p0.width + p1.width) / 2 - 1e-6);

    const iso = layout.nodes.find((n) => n.id === 'iso')!;
    expect(iso.height).toBeGreaterThanOrEqual(0);
    expect(Number.isFinite(iso.y0)).toBe(true);

    const svg = renderSankeySVG(mixed, 500, 260);
    const pathMatches = svg.match(/class="cs-sankey-link"/g) ?? [];
    expect(pathMatches).toHaveLength(3);
    expect(svg).not.toContain('NaN');
  });

  // Failure mode: barycenter sweep fails to reorder crossed nodes between connected columns.
  it('reduces edge crossings via iterative barycenter sweeps', () => {
    const crossed: SankeyData = {
      nodes: [
        { id: 's0', column: 0 },
        { id: 's1', column: 0 },
        { id: 't0', column: 1 },
        { id: 't1', column: 1 }
      ],
      links: [
        { source: 's0', target: 't1', value: 50 },
        { source: 's1', target: 't0', value: 50 }
      ]
    };
    const layout = layoutSankey(crossed, 400, 200, { iterations: 6 });
    const yOf = (id: string) => layout.nodes.find((n) => n.id === id)!.y0;
    expect(Math.sign(yOf('s0') - yOf('s1'))).toBe(Math.sign(yOf('t1') - yOf('t0')));
  });
});

describe('renderSankeySVG & SankeyChart XSS, SSR, and hover state', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  // Failure mode: untrusted node labels or colors inject HTML/script or CSS rules in SVG/SSR output.
  it('escapes malicious node labels and sanitizes colors in renderSankeySVG and SSR SankeyChart', async () => {
    const evil: SankeyData = {
      nodes: [
        {
          id: 'src" onclick="x',
          label: '<script>alert(1)</script>',
          color: 'red;background:url(javascript:1)'
        },
        { id: 'dst', label: '<img onerror=1>' }
      ],
      links: [{ source: 'src" onclick="x', target: 'dst', value: 25, color: 'blue;expression(1)' }]
    };

    const svg = renderSankeySVG(evil, 480, 240, { ariaLabel: 'Flow" onmouseover="evil' });
    for (const s of ['<script>', '<img', 'url(', 'expression(', ' onclick="', ' onmouseover="'])
      expect(svg).not.toContain(s);
    for (const s of ['&lt;script&gt;alert(1)&lt;/script&gt;', '&lt;img onerror=1&gt;', 'var(--cs-series-2, #10b981)'])
      expect(svg).toContain(s);

    const server = await createServer({
      configFile: false,
      logLevel: 'silent',
      appType: 'custom',
      plugins: [svelte({ hot: false, emitCss: false })],
      resolve: { conditions: ['node', 'svelte'] }
    });
    try {
      const svelteServer = await server.ssrLoadModule('svelte/server');
      const chartMod = await server.ssrLoadModule('/src/lib/svelte/charts/SankeyChart.svelte');
      const { body } = svelteServer.render(chartMod.default, { props: { data: evil, width: 480, height: 240 } });
      expect(body).not.toContain('<script>');
      expect(body).not.toContain('<img');
      expect(body).not.toContain('url(');
      expect(body).not.toContain('expression(');
      expect(body).toContain('&lt;script>alert(1)&lt;/script>');
      expect(body).toContain('&lt;img onerror=1>');
      expect(body).toContain('data-node="src&quot; onclick=&quot;x"');

      const tooltip = ((renderer: { push: (chunk: string) => void }, ctx: SankeyLinkContext) => {
        renderer.push(`<span class="custom-tip">${ctx.value}</span>`);
      }) as unknown as Snippet<[SankeyLinkContext]>;
      const nodeLabel = ((renderer: { push: (chunk: string) => void }, n: { label: string }) => {
        renderer.push(`LBL:${n.label}`);
      }) as unknown as Snippet<[{ id: string; label: string }]>;
      const empty = ((renderer: { push: (chunk: string) => void }) => {
        renderer.push('<div class="custom-empty">None</div>');
      }) as unknown as Snippet;

      const withLabel = svelteServer.render(chartMod.default, { props: { data: sampleData, nodeLabel, tooltip } });
      expect(withLabel.body).toContain('LBL:Search');
      const withEmpty = svelteServer.render(chartMod.default, {
        props: { data: { nodes: [], links: [] }, empty }
      });
      expect(withEmpty.body).toContain('custom-empty');
      expect(withEmpty.body).not.toContain('<svg');
    } finally {
      await server.close();
    }
  });

  // Failure mode: hovering a node or link fails to dim unrelated flows or omits pct context in tooltip.
  it('highlights connected flows on node hover and opens tooltip with pct metrics on link hover', () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const handle = mount(SankeyChart, {
      target: host,
      props: { data: sampleData, width: 640, height: 320 }
    });
    flushSync();

    const links = [...host.querySelectorAll('.cs-sankey-link')];
    expect(links).toHaveLength(7);

    const directNode = host.querySelector('[data-node="direct"]')!;
    directNode.dispatchEvent(new Event('pointerenter', { bubbles: false }));
    flushSync();

    const dimmedAfterNode = host.querySelectorAll('.cs-sankey-link.is-dimmed');
    const activeAfterNode = host.querySelectorAll('.cs-sankey-link.is-active');
    expect(activeAfterNode).toHaveLength(3);
    expect(dimmedAfterNode).toHaveLength(4);

    directNode.dispatchEvent(new Event('pointerleave', { bubbles: false }));
    flushSync();
    expect(host.querySelectorAll('.cs-sankey-link.is-dimmed')).toHaveLength(0);

    const searchToProduct = host.querySelector('[data-source="search"][data-target="product"]')!;
    searchToProduct.dispatchEvent(new Event('pointerenter', { bubbles: false }));
    flushSync();

    expect(host.querySelectorAll('.cs-sankey-link.is-active')).toHaveLength(1);
    expect(host.querySelectorAll('.cs-sankey-link.is-dimmed')).toHaveLength(6);

    const tip = document.body.querySelector('[role="tooltip"]');
    expect([tip?.parentElement, host.querySelector('[role="tooltip"]')]).toEqual([document.body, null]);
    for (const s of ['Search', 'Product', '60', '60.0% of source', '40.0% of total'])
      expect(tip?.textContent).toContain(s);

    unmount(handle);
    expect(document.body.querySelector('[role="tooltip"]')).toBeNull();
  });

  // Failure mode: 1-hop hover misses multi-hop paths, or portaled tooltip leaks / drops theme vars.
  it('highlights transitive chains, portals focused link tooltip with theme vars, and cleans up', () => {
    const chainData: SankeyData = {
      nodes: ['a', 'b', 'c', 'x', 'y'].map((id) => ({ id, label: id.toUpperCase() })),
      links: ['a:b', 'b:c', 'x:y'].map((s, i) => ({ source: s[0], target: s[2], value: i < 2 ? 40 : 20 }))
    };
    const host = document.createElement('div');
    document.body.appendChild(host);
    const handle = mount(SankeyChart, { target: host, props: { data: chainData, width: 640, height: 320 } });
    flushSync();
    host.querySelector<HTMLElement>('.cs-root')!.style.setProperty('--cs-tooltip-bg', '#111827');
    const cls = (sel: string, name: string) => host.querySelector(sel)?.classList.contains(name);
    const fire = (sel: string, ev: string) => {
      host.querySelector(sel)!.dispatchEvent(new Event(ev));
      flushSync();
    };
    for (const [nodeId, farNode] of ['ac', 'ca']) {
      fire(`[data-node="${nodeId}"]`, 'pointerenter');
      const l = [
        cls('[data-source="a"][data-target="b"]', 'is-active'),
        cls('[data-source="b"][data-target="c"]', 'is-active'),
        cls('[data-source="x"][data-target="y"]', 'is-dimmed')
      ];
      expect(l).toEqual([true, true, true]);
      expect([farNode, 'x', 'y'].map((id) => cls(`[data-node="${id}"]`, 'is-dimmed'))).toEqual([false, true, true]);
      fire(`[data-node="${nodeId}"]`, 'pointerleave');
    }
    fire('[data-source="a"][data-target="b"]', 'focus');
    const tip = document.body.querySelector<HTMLElement>('[role="tooltip"]');
    expect([tip?.parentElement, host.querySelector('[role="tooltip"]')]).toEqual([document.body, null]);
    for (const v of [tip?.style.left, tip?.style.top]) expect(v).toMatch(/^\d+(?:\.\d+)?px$/);
    expect(tip?.style.getPropertyValue('--cs-tooltip-bg')).toBe('#111827');
    unmount(handle);
    expect(document.body.querySelector('[role="tooltip"]')).toBeNull();
  });

  // Failure mode: loading state leaks SVG or zero-value links render stray SVG paths.
  it('renders loading state without SVG and omits zero-value link paths in SankeyChart', () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const loadingHandle = mount(SankeyChart, {
      target: host,
      props: { data: sampleData, loading: true }
    });
    flushSync();
    expect(host.querySelector('svg')).toBeNull();
    expect(host.querySelector('.cs-root')?.getAttribute('aria-busy')).toBe('true');
    unmount(loadingHandle);

    const zeroData: SankeyData = {
      nodes: [
        { id: 'a', label: 'A' },
        { id: 'b', label: 'B' }
      ],
      links: [{ source: 'a', target: 'b', value: 0 }]
    };
    const zeroHandle = mount(SankeyChart, { target: host, props: { data: zeroData } });
    flushSync();
    expect(host.querySelectorAll('.cs-sankey-link')).toHaveLength(0);
    unmount(zeroHandle);

    // Failure mode: non-rightmost columns past width/2 flip to text-anchor=end instead of staying start.
    const fourCol: SankeyData = {
      nodes: ['Start', 'MidA', 'MidB', 'Exit'].map((label, i) => ({ id: `c${i}`, label })),
      links: [
        { source: 'c0', target: 'c1', value: 40 },
        { source: 'c1', target: 'c2', value: 40 },
        { source: 'c2', target: 'c3', value: 40 }
      ]
    };
    const labelHandle = mount(SankeyChart, { target: host, props: { data: fourCol, width: 800, height: 200 } });
    flushSync();
    const anchors = [...host.querySelectorAll('.cs-sankey-label')].map((el) => [
      el.textContent?.trim(),
      el.getAttribute('text-anchor')
    ]);
    expect(anchors).toEqual([
      ['Start', 'start'],
      ['MidA', 'start'],
      ['MidB', 'start'],
      ['Exit', 'end']
    ]);
    unmount(labelHandle);
  });
});
