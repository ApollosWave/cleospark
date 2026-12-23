// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { ScatterPoint, ScatterQuadrant } from '../../src/lib/core/pareto.js';
import { mountScatter, type ScatterHandle } from '../../src/lib/scatter/index.js';
import { mountScatter as vanillaMountScatter } from '../../src/lib/vanilla/index.js';

const handles: ScatterHandle[] = [];

afterEach(() => {
  while (handles.length) handles.pop()?.destroy();
  document.body.innerHTML = '';
  document.head.innerHTML = '';
});

const POINTS: ScatterPoint[] = [
  { id: 'pub-a', label: 'Baseline A', x: 0.08, y: 41, group: 'Public', color: '#94a3b8', hollow: true },
  { id: 'pub-b', label: 'Baseline B', x: 1.0, y: 57, group: 'Public', color: '#94a3b8', hollow: true },
  { id: 'pub-c', label: 'Baseline C', x: 6.1, y: 64, group: 'Public', color: '#94a3b8', hollow: true },
  {
    id: 'tgt-1',
    label: 'Stage 1',
    x: 0.035,
    y: 13,
    group: 'Target',
    family: 'Roadmap',
    color: '#13acf0',
    shape: 'diamond',
    hollow: true,
    excludeFromPareto: true,
    pinLabel: true
  },
  {
    id: 'tgt-2',
    label: 'Stage 2',
    x: 0.12,
    y: 45,
    group: 'Target',
    family: 'Roadmap',
    color: '#13acf0',
    shape: 'diamond',
    hollow: true,
    excludeFromPareto: true,
    pinLabel: true
  },
  {
    id: 'tgt-3',
    label: 'Stage 3',
    x: 0.22,
    y: 55,
    group: 'Target',
    family: 'Roadmap',
    color: '#13acf0',
    shape: 'square',
    excludeFromPareto: true,
    pinLabel: true
  }
];

const ZONES: ScatterQuadrant[] = [
  {
    xMin: 0.01,
    xMax: 1.8,
    yMin: 35,
    yMax: 70,
    color: '#10b981',
    opacity: 0.1,
    borderStyle: 'dashed',
    label: 'Green quadrant',
    labelPosition: 'inside-top-right'
  },
  {
    xMin: 0.03,
    xMax: 0.25,
    yMin: 28,
    yMax: 55,
    color: '#ef4444',
    opacity: 0.12,
    borderStyle: 'dashed',
    label: 'Target box',
    subtitle: '$0.03-$0.25 · 28-55',
    labelPosition: 'outside-top'
  },
  {
    xMin: 2,
    xMax: 8,
    yMin: 50,
    yMax: 70,
    color: '#38bdf8',
    label: 'Legend zone',
    labelPosition: 'legend'
  }
];

describe('mountScatter vanilla controller', () => {
  // Failure mode: vanilla mountScatter drops target zones, trajectories, shapes, Pareto exclusion, or dark-theme styles.
  it('renders multi-zone overlays, permanent trajectories, marker shapes, pinned labels, and excludes targets', () => {
    expect(vanillaMountScatter).toBe(mountScatter);
    const host = document.body.appendChild(document.createElement('div'));
    const h = mountScatter(host, {
      points: POINTS,
      xScale: 'log',
      xMin: 0.01,
      xMax: 30,
      yMin: 0,
      yMax: 70,
      xLabel: 'Cost',
      yLabel: 'Index',
      pareto: { xGoal: 'min', yGoal: 'max', label: 'Public Pareto' },
      zones: ZONES,
      trajectories: [{ id: 'roadmap', pointIds: ['tgt-1', 'tgt-2', 'tgt-3'], color: '#13acf0', label: 'Roadmap' }]
    });
    handles.push(h);

    expect(document.getElementById('cs-scatter-css')).not.toBeNull();
    const quads = host.querySelectorAll('.cs-sc-quad');
    expect(quads).toHaveLength(3);
    expect(quads[0].classList.contains('is-dashed')).toBe(true);
    expect((quads[0].querySelector('.cs-sc-quad-bg') as HTMLElement)?.style.opacity).toBe('0.1');
    expect(quads[1].querySelector('.cs-sc-quad-lbl.pos-outside-top')?.textContent).toContain('Target box');
    expect(quads[1].querySelector('.cs-sc-quad-sub')?.textContent).toBe('$0.03-$0.25 · 28-55');

    const keys = host.querySelector('.cs-sc-keys')?.textContent ?? '';
    expect(keys).toContain('Legend zone');
    expect(keys).toContain('Roadmap');
    expect(keys).toContain('Public Pareto');
    expect(keys).not.toContain('Target box');

    expect(host.querySelector('polyline.cs-sc-pareto')).not.toBeNull();
    expect(host.querySelector('polyline.cs-sc-traj[data-trajectory="roadmap"]')).not.toBeNull();
    expect(host.querySelectorAll('[data-pareto="true"]')).toHaveLength(3);
    expect(host.querySelectorAll('polygon.cs-sc-pt[data-shape="diamond"]')).toHaveLength(2);
    expect(host.querySelectorAll('rect.cs-sc-pt[data-shape="square"]')).toHaveLength(1);
    expect(host.querySelectorAll('circle.cs-sc-pt.is-hollow')).toHaveLength(3);
    expect(host.querySelectorAll('.cs-sc-lbl.is-pinned')).toHaveLength(3);
  });

  // Failure mode: hover tooltip misses dark theme or XSS-escapes poorly, legend dimming breaks, or onPointClick misses selection.
  it('handles hover tooltips, legend hover/click dimming, onPointClick selection, and XSS escaping', () => {
    const wrap = document.body.appendChild(document.createElement('div'));
    wrap.setAttribute('data-theme', 'dark');
    const host = wrap.appendChild(document.createElement('div'));
    const onPointClick = vi.fn();
    const onPointHover = vi.fn();

    const h = mountScatter(host, {
      points: [
        ...POINTS,
        { id: 'xss', label: '<script>alert(1)</script>', x: 2, y: 30, group: 'Public', color: '#94a3b8' }
      ],
      xScale: 'log',
      formatX: (v) => `$${v}`,
      formatY: (v) => `${v} pts`,
      pareto: true,
      zones: [{ xMin: 0.03, xMax: 0.25, yMin: 28, yMax: 55, label: '<img src=x>', labelPosition: 'outside-top' }],
      onPointClick,
      onPointHover
    });
    handles.push(h);

    // XSS payload stays inert text with zero injected script/img nodes.
    expect(host.querySelector('script')).toBeNull();
    expect(host.querySelector('img')).toBeNull();

    // Hover point shows portaled dark-synced tooltip and fires onPointHover.
    const tgt2 = host.querySelector<SVGElement>('[data-id="tgt-2"]')!;
    tgt2.dispatchEvent(new PointerEvent('pointerenter', { clientX: 120, clientY: 90 }));
    const tip = document.body.querySelector<HTMLElement>('.cs-tip.cs-sc-tip')!;
    expect(tip.hidden).toBe(false);
    expect(tip.getAttribute('data-theme')).toBe('dark');
    expect(tip.textContent).toContain('Stage 2');
    expect(tip.textContent).toContain('$0.12');
    expect(tip.textContent).toContain('45 pts');
    expect(onPointHover).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: 'tgt-2' }),
      expect.objectContaining({ shape: 'diamond' })
    );

    tgt2.dispatchEvent(new PointerEvent('pointerleave'));
    expect(tip.hidden).toBe(true);
    expect(onPointHover).toHaveBeenLastCalledWith(null, null);

    // Clicking point selects it and fires onPointClick; clicking again deselects.
    tgt2.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(tgt2.getAttribute('data-selected')).toBe('true');
    expect(tgt2.classList.contains('is-selected')).toBe(true);
    expect(onPointClick).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: 'tgt-2' }),
      expect.objectContaining({ shape: 'diamond' })
    );

    // Programmatic setSelected moves selection cleanly; Escape clears selection.
    h.setSelected('pub-b');
    expect(tgt2.getAttribute('data-selected')).toBeNull();
    const pubB = host.querySelector<SVGElement>('[data-id="pub-b"]')!;
    expect(pubB.getAttribute('data-selected')).toBe('true');

    pubB.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(pubB.getAttribute('data-selected')).toBeNull();
    expect(onPointClick).toHaveBeenLastCalledWith(null, null);

    // Hovering and clicking legend buttons dims unrelated groups.
    const pubBtn = [...host.querySelectorAll<HTMLButtonElement>('.cs-sc-leg-btn')].find((b) =>
      b.textContent?.includes('Public')
    )!;
    pubBtn.dispatchEvent(new PointerEvent('pointerenter'));
    expect(pubB.classList.contains('is-hi')).toBe(true);
    expect(tgt2.classList.contains('is-dim')).toBe(true);
    pubBtn.dispatchEvent(new PointerEvent('pointerleave'));
    expect(tgt2.classList.contains('is-hi')).toBe(true);

    pubBtn.click();
    expect(pubBtn.classList.contains('is-active')).toBe(true);
    expect(tgt2.classList.contains('is-dim')).toBe(true);
    pubBtn.click();
    expect(tgt2.classList.contains('is-hi')).toBe(true);
  });

  // Failure mode: update() leaves stale hovered/selected state, ResizeObserver misses resize, or destroy() leaks tooltip.
  it('supports update(), ResizeObserver geometry updates, empty state, and clean destroy()', () => {
    const roState: { cb?: (entries: ResizeObserverEntry[]) => void } = {};
    const disconnect = vi.fn();
    const origRO = globalThis.ResizeObserver;
    globalThis.ResizeObserver = class {
      constructor(cb: (entries: ResizeObserverEntry[]) => void) {
        roState.cb = cb;
      }
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {
        disconnect();
      }
    } as unknown as typeof ResizeObserver;

    try {
      const host = document.body.appendChild(document.createElement('div'));
      const h = mountScatter(host, { points: POINTS, xScale: 'log', selectedId: 'tgt-1' });
      handles.push(h);

      expect(host.querySelector('[data-id="tgt-1"]')?.getAttribute('data-selected')).toBe('true');

      // ResizeObserver updates SVG viewBox without tearing down DOM.
      const svgBefore = host.querySelector('svg.cs-sc-svg');
      roState.cb?.([{ contentRect: { width: 820, height: 410 } } as ResizeObserverEntry]);
      expect(host.querySelector('svg.cs-sc-svg')).toBe(svgBefore);
      expect(svgBefore?.getAttribute('viewBox')).toBe('0 0 820 410');

      // Updating to a subset removes stale selectedId cleanly; empty renders emptyText.
      h.update({ points: POINTS.slice(0, 2), xScale: 'log' });
      expect(host.querySelectorAll('.cs-sc-pt')).toHaveLength(2);
      expect(host.querySelector('[data-selected="true"]')).toBeNull();

      h.update({ points: [], emptyText: 'Nothing plotted' });
      expect(host.querySelector('.cs-sc-empty')?.textContent).toBe('Nothing plotted');

      h.destroy();
      expect(disconnect).toHaveBeenCalled();
      expect(host.innerHTML).toBe('');
      expect(document.body.querySelector('.cs-tip.cs-sc-tip')).toBeNull();
    } finally {
      globalThis.ResizeObserver = origRO;
    }
  });

  // Failure mode: hovering a point with a family injects/unhides an item in .cs-sc-keys above the plot, wrapping the bar and causing CLS under the cursor.
  it('never mutates .cs-sc-keys above the plot on point hover or family focus (zero hover CLS)', () => {
    const withKeys = document.body.appendChild(document.createElement('div'));
    const h1 = mountScatter(withKeys, {
      points: [...POINTS, { id: 'solo', label: 'MiniCPM5-1B', x: 1.0, y: 40, family: 'MiniCPM5', color: '#a855f7' }],
      xScale: 'log',
      pareto: { xGoal: 'min', yGoal: 'max', label: 'Pareto frontier' },
      zones: ZONES
    });
    handles.push(h1);

    const keysEl = withKeys.querySelector<HTMLElement>('.cs-sc-keys')!;
    const htmlBefore = keysEl.innerHTML;
    const countBefore = keysEl.querySelectorAll('.cs-sc-key').length;

    // Hovering a 1-point family must not add a key item or show a family line.
    const solo = withKeys.querySelector<SVGElement>('[data-id="solo"]')!;
    solo.dispatchEvent(new PointerEvent('pointerenter', { clientX: 80, clientY: 80 }));
    expect(keysEl.innerHTML).toBe(htmlBefore);
    expect(keysEl.querySelectorAll('.cs-sc-key')).toHaveLength(countBefore);
    expect(withKeys.querySelector<SVGElement>('polyline.cs-sc-family')?.style.display).toBe('none');

    // Hovering a multi-point family draws the connecting polyline without mutating .cs-sc-keys.
    const tgt2 = withKeys.querySelector<SVGElement>('[data-id="tgt-2"]')!;
    tgt2.dispatchEvent(new PointerEvent('pointerenter', { clientX: 120, clientY: 90 }));
    expect(keysEl.innerHTML).toBe(htmlBefore);
    expect(keysEl.querySelectorAll('.cs-sc-key')).toHaveLength(countBefore);
    expect(withKeys.querySelector<SVGElement>('polyline.cs-sc-family')?.style.display).toBe('');

    // When no static keys exist, hovering a family point must not create/unhide .cs-sc-keys either.
    const noKeys = document.body.appendChild(document.createElement('div'));
    const h2 = mountScatter(noKeys, { points: POINTS, xScale: 'log' });
    handles.push(h2);
    expect(noKeys.querySelector('.cs-sc-keys')).toBeNull();
    noKeys
      .querySelector<SVGElement>('[data-id="tgt-2"]')!
      .dispatchEvent(new PointerEvent('pointerenter', { clientX: 120, clientY: 90 }));
    expect(noKeys.querySelector('.cs-sc-keys')).toBeNull();
  });
});
