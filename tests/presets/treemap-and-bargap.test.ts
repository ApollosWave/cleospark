// @vitest-environment happy-dom
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';

import { layoutTreemap, type TreemapNodeInput } from '../../src/lib/core/treemap.js';
import { parseBarGap, resolveBarGap } from '../../src/lib/svelte/bar-gap.js';
import BarChart from '../../src/lib/svelte/charts/BarChart.svelte';
import ComboChart from '../../src/lib/svelte/charts/ComboChart.svelte';
import TreemapChart from '../../src/lib/svelte/charts/TreemapChart.svelte';

const cleanups: Array<() => void> = [];

afterEach(() => {
  while (cleanups.length) cleanups.pop()?.();
  document.body.innerHTML = '';
});

function mountComp<T extends Record<string, unknown>>(comp: unknown, props: T, target?: HTMLElement): HTMLElement {
  const host = target ?? document.body.appendChild(document.createElement('div'));
  const handle = mount(comp as Parameters<typeof mount>[0], { target: host, props });
  flushSync();
  cleanups.push(() => unmount(handle));
  return host;
}

const nestedDiskTree: TreemapNodeInput = {
  id: 'home',
  label: '/home',
  children: [
    {
      id: 'src',
      label: 'src',
      color: '#13acf0',
      children: [
        {
          id: 'builds',
          label: 'builds',
          children: [
            { id: 'target', label: 'target/release', value: 60, hatched: true },
            { id: 'deps', label: 'node_modules', value: 40, hatched: true }
          ]
        },
        { id: 'app', label: 'app', value: 100 }
      ]
    },
    {
      id: 'media',
      label: 'media',
      color: '#10b981',
      children: [
        { id: 'video', label: 'recordings', value: 80 },
        { id: 'audio', label: 'exports', value: 20 }
      ]
    }
  ]
};

describe('TreemapChart nested headers, depth, hatching & sub-leaf hover', () => {
  // Failure mode: layoutTreemap drops hatched flag or nested leaf labels fail to render at root depth.
  it('preserves hatched flag, renders nested leaf labels + legend, and collapses cleanly at maxDepth=1', () => {
    const layout = layoutTreemap(nestedDiskTree, 100, 100);
    expect(layout.nodes.find((n) => n.id === 'target')?.hatched).toBe(true);
    expect(layout.nodes.find((n) => n.id === 'app')?.hatched).toBe(false);

    const host = mountComp(TreemapChart, {
      data: nestedDiskTree,
      maxDepth: 3,
      showLegend: true,
      hatchLabel: 'Reclaimable',
      duration: 0
    });

    expect(host.querySelectorAll('.cs-tm-head .cs-tm-name').length).toBe(2);
    expect(host.querySelector('[data-sub-id="target"]')?.classList.contains('is-hatched')).toBe(true);
    expect(host.querySelector('[data-sub-id="app"]')?.textContent).toContain('app');
    expect(host.querySelector('.cs-tm-legend')?.textContent).toContain('Reclaimable');

    const flatHost = mountComp(TreemapChart, { data: nestedDiskTree, maxDepth: 1, duration: 0 });
    expect(flatHost.querySelectorAll('[data-sub-id]').length).toBe(0);
    expect(flatHost.querySelectorAll('.cs-tm-group.is-flat').length).toBe(2);
  });

  // Failure mode: hovering a nested leaf inside a group reports only the parent instead of the hovered leaf.
  it('shows hovered sub-leaf stats and zoom hint in portaled tooltip', () => {
    const host = mountComp(TreemapChart, { data: nestedDiskTree, maxDepth: 3, duration: 0 });
    const appCell = host.querySelector<HTMLElement>('[data-sub-id="app"]')!;
    appCell.dispatchEvent(new PointerEvent('pointerenter', { bubbles: true, clientX: 80, clientY: 80 }));
    appCell.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: 82, clientY: 82 }));
    flushSync();

    const tip = document.body.querySelector('[role="tooltip"]');
    expect(tip?.textContent).toContain('app');
    expect(tip?.textContent).toContain('33.3% of total');
    expect(tip?.textContent).toContain('50.0% of src');
    expect(tip?.textContent).toContain('Click to open src');
  });
});

describe('--cs-bar-gap parsing and live bar spacing', () => {
  const comboData = {
    x: [1, 2, 3, 4, 5],
    series: [
      { id: 'vol', label: 'Volume', kind: 'bar' as const, y: [10, 20, 30, 25, 15] },
      { id: 'rate', label: 'Rate', kind: 'line' as const, y: [2, 3, 4, 3.5, 2.5] }
    ]
  };

  // Failure mode: px/%/ratio parser miscalculates fractions, fails to clamp >0.9, or breaks on invalid CSS strings.
  it('parses px, %, and unitless ratios with clamping and rejects invalid strings', () => {
    expect(parseBarGap('10px', 100)).toBeCloseTo(0.1, 6);
    expect(parseBarGap('0px', 100)).toBe(0);
    expect(parseBarGap('25%', 100)).toBeCloseTo(0.25, 6);
    expect(parseBarGap(0.35, 100)).toBeCloseTo(0.35, 6);
    expect(parseBarGap('999px', 100)).toBe(0.9);
    expect(parseBarGap('-4px', 100)).toBeUndefined();
    expect(parseBarGap('auto', 100)).toBeUndefined();
    expect(resolveBarGap(0.4, null, '--cs-bar-gap: 0px', 100)).toBe(0.4);
    expect(resolveBarGap(undefined, null, '--cs-bar-gap: 15px', 100)).toBeCloseTo(0.15, 6);
  });

  // Failure mode: --cs-bar-gap fails to change SVG bar widths/gaps in edge ComboChart and BarChart modes.
  it('applies --cs-bar-gap exact pixel spacing in ComboChart edge mode and BarChart column mode', () => {
    const flushHost = mountComp(ComboChart, {
      data: comboData,
      barAlignment: 'edge',
      width: 500,
      padding: { top: 10, right: 50, bottom: 20, left: 50 },
      style: '--cs-bar-gap: 0px'
    });
    const flushRects = [...flushHost.querySelectorAll<SVGRectElement>('rect.cs-bar')];
    expect(flushRects).toHaveLength(5);
    const w0 = Number(flushRects[0].getAttribute('width'));
    const x1 = Number(flushRects[1].getAttribute('x'));
    expect(w0).toBeCloseTo(20, 4);
    expect(x1 - w0).toBeCloseTo(0, 4);

    // plotWidth = 500 - 50 - 50 = 400px, 5 bars -> 4 gaps of 20px = 80px -> 5 bars of 64px (16% each)
    const gappedHost = mountComp(ComboChart, {
      data: comboData,
      barAlignment: 'edge',
      width: 500,
      padding: { top: 10, right: 50, bottom: 20, left: 50 },
      style: '--cs-bar-gap: 20px'
    });
    const gappedRects = [...gappedHost.querySelectorAll<SVGRectElement>('rect.cs-bar')];
    const gw = Number(gappedRects[0].getAttribute('width'));
    const gx1 = Number(gappedRects[1].getAttribute('x'));
    expect(gw).toBeCloseTo(16, 4);
    expect(((gx1 - gw) / 100) * 400).toBeCloseTo(20, 3);

    // BarChart column mode via direct --cs-bar-gap style AND via CSS stylesheet rule on .cs-plot
    const barHost = mountComp(BarChart, {
      data: { x: ['A', 'B', 'C', 'D'], series: [{ id: 's', y: [10, 20, 30, 40] }] },
      width: 400,
      style: '--cs-bar-gap: 50%'
    });
    expect(Number(barHost.querySelector<SVGRectElement>('rect.cs-bar')!.getAttribute('width'))).toBeCloseTo(12.5, 4);

    const sheet = document.createElement('style');
    sheet.textContent = '.css-gap-host .cs-plot { --cs-bar-gap: 40%; }';
    document.head.appendChild(sheet);
    try {
      const cssHost = mountComp(BarChart, {
        data: { x: ['A', 'B', 'C', 'D'], series: [{ id: 's', y: [10, 20, 30, 40] }] },
        width: 400,
        class: 'css-gap-host'
      });
      expect(Number(cssHost.querySelector<SVGRectElement>('rect.cs-bar')!.getAttribute('width'))).toBeCloseTo(15, 4);
    } finally {
      sheet.remove();
    }
  });
});
