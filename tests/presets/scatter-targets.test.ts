// @vitest-environment happy-dom
import { type ComponentProps, flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';

import { computeScatterLayout, type ScatterPoint, type ScatterQuadrant } from '../../src/lib/core/pareto.js';
import { renderScatterSVG } from '../../src/lib/scatter/index.js';
import ScatterChart from '../../src/lib/svelte/charts/ScatterChart.svelte';

const cleanups: Array<() => void> = [];

afterEach(() => {
  while (cleanups.length) cleanups.pop()?.();
  document.body.innerHTML = '';
});

function mountScatter(props: ComponentProps<typeof ScatterChart>): HTMLElement {
  const host = document.body.appendChild(document.createElement('div'));
  const handle = mount(ScatterChart, { target: host, props });
  flushSync();
  cleanups.push(() => unmount(handle));
  return host;
}

const SAMPLE_POINTS: ScatterPoint[] = [
  { id: 'pub-a', label: 'Baseline A', x: 0.08, y: 41, group: 'Public', color: '#94a3b8', hollow: true },
  { id: 'pub-b', label: 'Baseline B', x: 1.0, y: 57, group: 'Public', color: '#94a3b8', hollow: true },
  { id: 'pub-c', label: 'Baseline C', x: 6.1, y: 64, group: 'Public', color: '#94a3b8', hollow: true },
  { id: 'pub-dom', label: 'Dominated', x: 1.75, y: 47, group: 'Public', color: '#94a3b8', hollow: true },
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

const SAMPLE_ZONES: ScatterQuadrant[] = [
  {
    xMin: 0,
    xMax: 1.8,
    yMin: 35,
    yMax: 70,
    color: '#10b981',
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
    color: 'javascript:alert(1)',
    borderColor: 'url(evil)',
    label: 'Legend only',
    labelPosition: 'legend'
  }
];

describe('ScatterChart target zones, permanent trajectories, marker shapes, and Pareto exclusion', () => {
  // Failure mode: target points hijack baseline Pareto frontier, log-scale zones emit NaN, or unsafe colors leak.
  it('excludes target points from Pareto frontier and resolves multi-zone log bounds safely', () => {
    const lay = computeScatterLayout(SAMPLE_POINTS, {
      xScale: 'log',
      xMin: 0.01,
      xMax: 30,
      yMin: 0,
      yMax: 70,
      pareto: { xGoal: 'min', yGoal: 'max' },
      zones: SAMPLE_ZONES,
      trajectories: [
        { id: 'path-order', pointIds: ['tgt-3', 'tgt-1', 'tgt-2'], color: '#13acf0', label: 'Target path' },
        { id: 'too-short', pointIds: ['tgt-1'] }
      ]
    });

    // tgt-2 (0.12, 45) and tgt-3 (0.22, 55) would dominate baseline points if not excluded.
    expect([...lay.paretoIds].sort()).toEqual(['pub-a', 'pub-b', 'pub-c']);
    expect(lay.zones).toHaveLength(3);
    expect(lay.zones[0].left).toBe(0);
    expect(Number.isFinite(lay.zones[0].width)).toBe(true);
    expect(lay.zones[1].borderStyle).toBe('dashed');
    expect(lay.zones[1].subtitle).toBe('$0.03-$0.25 · 28-55');
    expect(lay.zones[2].color).toBe('var(--cs-good, #10b981)');
    expect(lay.zones[2].borderColor).toBe('var(--cs-good, #10b981)');

    // Explicit pointIds order is preserved and single-point trajectory is skipped.
    expect(lay.trajectories).toHaveLength(1);
    expect(lay.trajectories[0].points.map((p) => p.point.id)).toEqual(['tgt-3', 'tgt-1', 'tgt-2']);

    // Pinned labels always stay visible even if points are crowded.
    for (const id of ['tgt-1', 'tgt-2', 'tgt-3']) {
      expect(lay.points.find((p) => p.point.id === id)?.showDefaultLabel).toBe(true);
    }
  });

  // Failure mode: Svelte ScatterChart drops dashed zones, on-plot labels, diamond/square shapes, or permanent trajectory.
  it('renders multi-zone overlays, permanent trajectory polyline, hollow shapes, and pinned labels in DOM', () => {
    const host = mountScatter({
      points: SAMPLE_POINTS,
      xScale: 'log',
      xMin: 0.01,
      xMax: 30,
      yMin: 0,
      yMax: 70,
      pareto: { xGoal: 'min', yGoal: 'max', label: 'Public Pareto' },
      zones: SAMPLE_ZONES,
      trajectories: [{ id: 'roadmap', family: 'Roadmap', color: '#13acf0', dashed: true, label: 'Target trajectory' }]
    });

    const quadEls = host.querySelectorAll('.cs-sc-quad');
    expect(quadEls).toHaveLength(3);
    expect(quadEls[0].classList.contains('is-dashed')).toBe(true);
    expect(quadEls[0].querySelector('.cs-sc-quad-lbl.pos-inside-top-right')?.textContent).toContain('Green quadrant');
    expect(quadEls[1].querySelector('.cs-sc-quad-lbl.pos-outside-top')?.textContent).toContain('Target box');
    expect(quadEls[1].querySelector('.cs-sc-quad-sub')?.textContent).toBe('$0.03-$0.25 · 28-55');

    // Only legend-positioned zone plus trajectory and pareto keys appear in the key bar.
    const keysText = host.querySelector('.cs-sc-keys')?.textContent ?? '';
    expect(keysText).toContain('Legend only');
    expect(keysText).toContain('Target trajectory');
    expect(keysText).toContain('Public Pareto');
    expect(keysText).not.toContain('Target box');

    // Permanent trajectory renders without hover/click; excluded points do not carry data-pareto.
    expect(host.querySelector('polyline.cs-sc-traj[data-trajectory="roadmap"]')).not.toBeNull();
    expect(host.querySelectorAll('[data-pareto="true"]')).toHaveLength(3);
    expect(host.querySelectorAll('polygon.cs-sc-pt[data-shape="diamond"]')).toHaveLength(2);
    expect(host.querySelectorAll('rect.cs-sc-pt[data-shape="square"]')).toHaveLength(1);
    expect(host.querySelectorAll('circle.cs-sc-pt.is-hollow')).toHaveLength(4);
    expect(host.querySelectorAll('.cs-sc-lbl.is-pinned')).toHaveLength(3);
  });

  // Failure mode: SSR renderScatterSVG omits target overlays/shapes or allows XSS through zone labels/subtitles.
  it('renders dashed zones, trajectories, and shapes in renderScatterSVG while escaping XSS payloads', () => {
    const svg = renderScatterSVG(SAMPLE_POINTS, {
      xScale: 'log',
      xMin: 0.01,
      xMax: 30,
      yMin: 0,
      yMax: 70,
      pareto: true,
      zones: [
        {
          xMin: 0.03,
          xMax: 0.25,
          yMin: 28,
          yMax: 55,
          color: '#ef4444',
          borderStyle: 'dashed',
          label: '<img src=x onerror=alert(1)>',
          subtitle: '<script>evil()</script>',
          labelPosition: 'outside-top'
        }
      ],
      trajectories: [{ family: 'Roadmap', color: '#13acf0', dashed: true }]
    });

    expect(svg).toContain('stroke-dasharray="4 3"');
    expect(svg).toContain('stroke-dasharray="6 4"');
    expect(svg).toContain('<polygon points=');
    expect(svg).toContain('rx="1.2"');
    expect(svg).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(svg).toContain('&lt;script&gt;evil()&lt;/script&gt;');
    expect(svg).not.toContain('<script>');
  });

  // Failure mode: Svelte ScatterChart injects a dynamic family item into .cs-sc-keys above the plot on hover, wrapping the bar and shifting the chart under the cursor.
  it('keeps .cs-sc-keys static on point hover and activeFamily changes (zero hover CLS)', () => {
    const host = mountScatter({
      points: [
        ...SAMPLE_POINTS,
        { id: 'solo', label: 'MiniCPM5-1B', x: 1.0, y: 40, family: 'MiniCPM5', color: '#a855f7' }
      ],
      xScale: 'log',
      pareto: { xGoal: 'min', yGoal: 'max', label: 'Pareto frontier' },
      zones: SAMPLE_ZONES
    });

    const keysEl = host.querySelector<HTMLElement>('.cs-sc-keys')!;
    const countBefore = keysEl.querySelectorAll('.cs-sc-key').length;
    const textBefore = keysEl.textContent;

    const solo = host.querySelector<SVGElement>('[data-id="solo"]')!;
    solo.dispatchEvent(new PointerEvent('pointerenter', { clientX: 80, clientY: 80 }));
    flushSync();
    expect(keysEl.querySelectorAll('.cs-sc-key')).toHaveLength(countBefore);
    expect(keysEl.textContent).toBe(textBefore);

    const tgt2 = host.querySelector<SVGElement>('[data-id="tgt-2"]')!;
    tgt2.dispatchEvent(new PointerEvent('pointerenter', { clientX: 120, clientY: 90 }));
    flushSync();
    expect(keysEl.querySelectorAll('.cs-sc-key')).toHaveLength(countBefore);
    expect(keysEl.textContent).toBe(textBefore);
    expect(host.querySelector('polyline.cs-sc-family')).not.toBeNull();
  });
});
