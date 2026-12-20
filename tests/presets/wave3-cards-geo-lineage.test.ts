// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { LineageData, LineageLayoutNode } from '../../src/lib/core/lineage.js';
import type { MapPaths } from '../../src/lib/core/presets/map.js';
import type { TraceSpan } from '../../src/lib/core/presets/trace.js';
import type { TreemapNodeInput } from '../../src/lib/core/treemap.js';
import type { DistributionSegment } from '../../src/lib/core/types.js';
import CohortGrid from '../../src/lib/svelte/charts/CohortGrid.svelte';
import DistributionBar from '../../src/lib/svelte/charts/DistributionBar.svelte';
import DistributionStrip from '../../src/lib/svelte/charts/DistributionStrip.svelte';
import LineageGraph from '../../src/lib/svelte/charts/LineageGraph.svelte';
import StatusStrip from '../../src/lib/svelte/charts/StatusStrip.svelte';
import TraceWaterfall from '../../src/lib/svelte/charts/TraceWaterfall.svelte';
import TreemapChart from '../../src/lib/svelte/charts/TreemapChart.svelte';
import WorldMap from '../../src/lib/svelte/charts/WorldMap.svelte';

const mapPaths: MapPaths = {
  '004': { n: 'Alpha', d: 'M10 10L20 10L20 20Z' },
  '840': { n: 'Beta', d: 'M40 10L60 10L60 30Z' }
};

const traceSpans: TraceSpan[] = [
  { id: 'req', label: 'GET /orders', kind: 'http_server', startMs: 0, durationMs: 10, status: 200 },
  {
    id: 'db1',
    parentId: 'req',
    label: 'SELECT orders',
    kind: 'db',
    startMs: 1,
    durationMs: 3,
    status: 'ok',
    meta: 'SELECT id FROM orders WHERE active = true'
  }
];

const treeData: TreemapNodeInput = {
  id: 'root',
  label: 'Catalog',
  children: [
    { id: 'a', label: 'Alpha', children: [{ id: 'a1', label: 'Item A1', value: 60 }] },
    { id: 'b', label: 'Beta', value: 40 }
  ]
};

const segments: ReadonlyArray<DistributionSegment> = [
  { id: 'good', label: 'Good', value: 70, color: '#078d4e' },
  { id: 'poor', label: 'Poor', value: 30, color: '#c93b3b' }
];

const fiveStageLineage: LineageData = {
  stages: [
    { id: 'base', label: 'BASE' },
    { id: 'build', label: 'BUILD / SCALE' },
    { id: 'eval', label: 'VALIDATION' },
    { id: 'canary', label: 'CANARY' },
    { id: 'prod', label: 'PRODUCTION' }
  ],
  nodes: [
    { id: 'b1', stage: 'base', title: 'v2.1 Engine Parent', subtitle: 'commit 91d7e0 · clean', status: 'winner' },
    { id: 's1', stage: 'build', title: '#204 Zero-Copy Parser', subtitle: 'p95 11.8 ms · 16 nodes', status: 'winner' },
    { id: 'e1', stage: 'eval', title: 'Soak Test 24h (A)', subtitle: '0 errors · 99.98% SLA', status: 'winner' },
    { id: 'c1', stage: 'canary', title: 'Canary EU-West 10%', subtitle: 'PASS · 0.01% 5xx', status: 'winner' },
    { id: 'p1', stage: 'prod', title: 'Prod Fleet v2.1.4', subtitle: 'LIVE · 100% traffic', status: 'winner' },
    { id: 'p2', stage: 'prod', title: 'Prod Rollback v2.1.2', subtitle: 'HALTED · superseded', status: 'failed' }
  ],
  edges: [
    { source: 'b1', target: 's1', status: 'winner' },
    { source: 's1', target: 'e1', status: 'winner' },
    { source: 'e1', target: 'c1', status: 'winner' },
    { source: 'c1', target: 'p1', status: 'winner' },
    { source: 'c1', target: 'p2', status: 'failed' }
  ]
};

function createDarkHost(): HTMLDivElement {
  const host = document.createElement('div');
  host.setAttribute('data-theme', 'dark');
  document.body.appendChild(host);
  return host;
}

const emptySnippet = (text: string) =>
  createRawSnippet(() => ({
    render: () => `<div class="custom-empty-snippet">${text}</div>`
  }));

describe('Wave 3C: WorldMap, TraceWaterfall, TreemapChart', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  // Failure mode: WorldMap uses role="status" instead of role="tooltip", drops dark theme on portal, or ignores empty.
  it('WorldMap renders role="tooltip" with dark theme propagation and supports string/Snippet empty', () => {
    const host = createDarkHost();
    const handle = mount(WorldMap, {
      target: host,
      props: { paths: mapPaths, data: [{ code: '840', value: 420 }] }
    });
    flushSync();

    const region = host.querySelector<SVGPathElement>('path[data-code="840"]')!;
    region.dispatchEvent(new PointerEvent('pointerenter', { clientX: 50, clientY: 30, bubbles: false }));
    flushSync();

    const tip = document.body.querySelector<HTMLElement>('[role="tooltip"]');
    expect(tip).not.toBeNull();
    expect(document.body.querySelector('[role="status"]')).toBeNull();
    expect(tip?.getAttribute('data-theme')).toBe('dark');
    expect(tip?.textContent).toContain('Beta');
    unmount(handle);

    const strEmpty = mount(WorldMap, { target: host, props: { paths: {}, data: [], empty: 'No geo data' } });
    flushSync();
    expect(host.textContent).toContain('No geo data');
    unmount(strEmpty);

    const snipEmpty = mount(WorldMap, {
      target: host,
      props: { paths: {}, data: [], empty: emptySnippet('Empty map snippet') }
    });
    flushSync();
    expect(host.querySelector('.custom-empty-snippet')?.textContent).toBe('Empty map snippet');
    unmount(snipEmpty);
  });

  // Failure mode: TraceWaterfall drops data-theme="dark" on portaled tooltip, fails table extraction, or breaks empty.
  it('TraceWaterfall propagates dark theme to portaled tooltip, delegates TraceSpanTable, and supports empty', () => {
    const src = readFileSync(join(process.cwd(), 'src/lib/svelte/charts/TraceWaterfall.svelte'), 'utf8');
    expect(src).toContain('./TraceSpanTable.svelte');

    const host = createDarkHost();
    const handle = mount(TraceWaterfall, {
      target: host,
      props: { spans: traceSpans, showDetails: true }
    });
    flushSync();

    const btn = host.querySelector<HTMLButtonElement>('button.cs-trace-select[data-span-id="db1"]')!;
    btn.click();
    flushSync();

    const tip = document.body.querySelector<HTMLElement>('[role="tooltip"]');
    expect(tip).not.toBeNull();
    expect(tip?.getAttribute('data-theme')).toBe('dark');

    const detailRows = host.querySelectorAll('.cs-trace-detail-row[data-detail-id]');
    expect(detailRows).toHaveLength(2);
    const metaTrigger = host.querySelector<HTMLButtonElement>('.cs-trace-detail-trigger[data-detail-id="db1"]')!;
    metaTrigger.click();
    flushSync();
    expect(metaTrigger.getAttribute('aria-expanded')).toBe('true');
    unmount(handle);

    const strEmpty = mount(TraceWaterfall, { target: host, props: { spans: [], empty: 'No spans string' } });
    flushSync();
    expect(host.textContent).toContain('No spans string');
    unmount(strEmpty);

    const snipEmpty = mount(TraceWaterfall, {
      target: host,
      props: { spans: [], empty: emptySnippet('No spans snippet') }
    });
    flushSync();
    expect(host.querySelector('.custom-empty-snippet')?.textContent).toBe('No spans snippet');
    unmount(snipEmpty);
  });

  // Failure mode: TreemapChart imports cross-layer treemap/index.js, drops dark theme portal, or ignores empty.
  it('TreemapChart avoids treemap/index.js import, propagates dark theme to tooltip, and supports empty', () => {
    const src = readFileSync(join(process.cwd(), 'src/lib/svelte/charts/TreemapChart.svelte'), 'utf8');
    expect(src).not.toContain('treemap/index.js');
    expect(src).toContain('../../core/treemap.js');

    const host = createDarkHost();
    const handle = mount(TreemapChart, {
      target: host,
      props: { data: treeData, duration: 0, palette: ['#0d9488', '#d94e28'] }
    });
    flushSync();

    const tile = host.querySelector<HTMLButtonElement>('[data-node-id="a"]')!;
    tile.dispatchEvent(new PointerEvent('pointerenter', { clientX: 40, clientY: 40, bubbles: false }));
    flushSync();

    const tip = document.body.querySelector<HTMLElement>('[role="tooltip"]');
    expect(tip).not.toBeNull();
    expect(tip?.getAttribute('data-theme')).toBe('dark');
    expect(tip?.textContent).toContain('Alpha');
    unmount(handle);

    const strEmpty = mount(TreemapChart, {
      target: host,
      props: { data: { id: 'r', children: [] }, empty: 'No nodes string' }
    });
    flushSync();
    expect(host.textContent).toContain('No nodes string');
    unmount(strEmpty);

    const snipEmpty = mount(TreemapChart, {
      target: host,
      props: { data: { id: 'r', children: [] }, empty: emptySnippet('No nodes snippet') }
    });
    flushSync();
    expect(host.querySelector('.custom-empty-snippet')?.textContent).toBe('No nodes snippet');
    unmount(snipEmpty);
  });
});

describe('Wave 3C: LineageGraph callbacks, keydown deduplication, and right-edge fit', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  // Failure mode: LineageGraph drops onSelect, breaks legacy onselect, binds onkeydown twice, or clips right column.
  it('invokes onSelect/onselect, avoids duplicate onkeydown, and fits right-edge subtitles in 1006px', () => {
    const src = readFileSync(join(process.cwd(), 'src/lib/svelte/charts/LineageGraph.svelte'), 'utf8');
    expect(src.match(/onkeydown=/g)?.length ?? 0).toBe(1);

    const savedRO = globalThis.ResizeObserver;
    const observers: Array<{ cb: ResizeObserverCallback; el: Element }> = [];
    class MockRO {
      private cb: ResizeObserverCallback;
      constructor(cb: ResizeObserverCallback) {
        this.cb = cb;
      }
      observe(el: Element): void {
        observers.push({ cb: this.cb, el });
        this.cb([{ contentRect: { width: 1006 } } as ResizeObserverEntry], this as unknown as ResizeObserver);
      }
      unobserve(): void {}
      disconnect(): void {}
    }
    globalThis.ResizeObserver = MockRO as unknown as typeof ResizeObserver;

    const host = document.createElement('div');
    document.body.appendChild(host);
    const onSelect = vi.fn<(node: LineageLayoutNode | null) => void>();
    const onselect = vi.fn<(node: LineageLayoutNode | null) => void>();

    try {
      const h1 = mount(LineageGraph, {
        target: host,
        props: { data: fiveStageLineage, colWidth: 180, colGap: 34, onSelect }
      });
      flushSync();

      const canvas = host.querySelector<HTMLElement>('.cs-lineage-canvas')!;
      const canvasWidth = Number.parseFloat(canvas.style.width);
      expect(canvasWidth).toBeLessThanOrEqual(1006);

      const p1 = host.querySelector<HTMLButtonElement>('button[data-node-id="p1"]')!;
      const p2 = host.querySelector<HTMLButtonElement>('button[data-node-id="p2"]')!;
      expect(Number.parseFloat(p1.style.left) + Number.parseFloat(p1.style.width)).toBeLessThanOrEqual(1006);
      expect(Number.parseFloat(p2.style.left) + Number.parseFloat(p2.style.width)).toBeLessThanOrEqual(1006);
      expect(Number.parseFloat(p1.style.width)).toBeGreaterThanOrEqual(160);
      expect(p1.querySelector('.cs-lineage-sub')?.textContent).toBe('LIVE · 100% traffic');
      expect(p2.querySelector('.cs-lineage-sub')?.textContent).toBe('HALTED · superseded');

      p1.click();
      flushSync();
      expect(onSelect).toHaveBeenCalledTimes(1);
      expect(onSelect.mock.calls[0][0]?.id).toBe('p1');

      p1.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      flushSync();
      expect(onSelect).toHaveBeenCalledTimes(2);
      expect(onSelect.mock.calls[1][0]).toBeNull();
      unmount(h1);

      const h2 = mount(LineageGraph, { target: host, props: { data: fiveStageLineage, onselect } });
      flushSync();
      host.querySelector<HTMLButtonElement>('button[data-node-id="p1"]')!.click();
      flushSync();
      expect(onselect).toHaveBeenCalledTimes(1);
      expect(onselect.mock.calls[0][0]?.id).toBe('p1');
      unmount(h2);
    } finally {
      globalThis.ResizeObserver = savedRO;
    }
  });
});

describe('Wave 3C: DistributionBar, DistributionStrip, StatusStrip, CohortGrid a11y & EmptyState', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  // Failure mode: keyboard focus on DistributionBar/StatusStrip fails to open tooltips or empty drops Snippet.
  it('supports keyboard focus tooltips and string/Snippet empty on DistributionBar, StatusStrip, and Strip', () => {
    const host = document.createElement('div');
    document.body.appendChild(host);

    const dBar = mount(DistributionBar, { target: host, props: { segments } });
    flushSync();
    const seg = host.querySelector<HTMLElement>('.cs-dist-seg[data-segment="good"]')!;
    expect(seg.getAttribute('tabindex')).toBe('0');
    seg.dispatchEvent(new FocusEvent('focus', { bubbles: false }));
    flushSync();
    expect(document.body.querySelector('[role="tooltip"]')?.textContent).toContain('Good: 70 (70%)');
    seg.dispatchEvent(new FocusEvent('blur', { bubbles: false }));
    flushSync();
    expect(document.body.querySelector('[role="tooltip"]')).toBeNull();
    unmount(dBar);

    const dEmptyStr = mount(DistributionBar, { target: host, props: { segments: [], empty: 'No dist string' } });
    flushSync();
    expect(host.textContent).toContain('No dist string');
    unmount(dEmptyStr);

    const dEmptySnip = mount(DistributionBar, {
      target: host,
      props: { segments: [], empty: emptySnippet('No dist snippet') }
    });
    flushSync();
    expect(host.querySelector('.custom-empty-snippet')?.textContent).toBe('No dist snippet');
    unmount(dEmptySnip);

    const sStrip = mount(StatusStrip, {
      target: host,
      props: { blocks: [{ id: 'b1', status: 'poor', title: 'Incident 42' }] }
    });
    flushSync();
    const blk = host.querySelector<HTMLElement>('.cs-status-block[data-status="poor"]')!;
    expect(blk.getAttribute('tabindex')).toBe('0');
    blk.dispatchEvent(new FocusEvent('focus', { bubbles: false }));
    flushSync();
    expect(document.body.querySelector('[role="tooltip"]')?.textContent).toContain('Incident 42');
    blk.dispatchEvent(new FocusEvent('blur', { bubbles: false }));
    flushSync();
    expect(document.body.querySelector('[role="tooltip"]')).toBeNull();
    unmount(sStrip);

    const sEmptySnip = mount(StatusStrip, {
      target: host,
      props: { blocks: [], empty: emptySnippet('No status snippet') }
    });
    flushSync();
    expect(host.querySelector('.custom-empty-snippet')?.textContent).toBe('No status snippet');
    unmount(sEmptySnip);

    const stripEmptyStr = mount(DistributionStrip, {
      target: host,
      props: { segments: [], empty: 'No strip string' }
    });
    flushSync();
    expect(host.textContent).toContain('No strip string');
    unmount(stripEmptyStr);

    const stripEmptySnip = mount(DistributionStrip, {
      target: host,
      props: { segments: [], empty: emptySnippet('No strip snippet') }
    });
    flushSync();
    expect(host.querySelector('.custom-empty-snippet')?.textContent).toBe('No strip snippet');
    unmount(stripEmptySnip);
  });

  // Failure mode: CohortGrid ignores Snippet empty state or fails string empty state.
  it('CohortGrid accepts both string and Snippet empty states', () => {
    const host = document.createElement('div');
    document.body.appendChild(host);

    const strH = mount(CohortGrid, { target: host, props: { rows: [], empty: 'No cohort string' } });
    flushSync();
    expect(host.textContent).toContain('No cohort string');
    unmount(strH);

    const snipH = mount(CohortGrid, {
      target: host,
      props: { rows: [], empty: emptySnippet('No cohort snippet') }
    });
    flushSync();
    expect(host.querySelector('.custom-empty-snippet')?.textContent).toBe('No cohort snippet');
    unmount(snipH);
  });
});
