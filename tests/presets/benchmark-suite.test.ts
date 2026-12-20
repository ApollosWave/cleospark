// @vitest-environment happy-dom
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';

import { computeParetoFrontier, computeScatterLayout } from '../../src/lib/core/pareto.js';
import { buildBarOverlays, resolveStackOpacity } from '../../src/lib/core/presets/bar-decor.js';
import { computeRadarLayout, findNearestRadarSeries } from '../../src/lib/core/radar.js';
import { renderRadarSVG } from '../../src/lib/radar/index.js';
import { renderScatterSVG } from '../../src/lib/scatter/index.js';
import { renderToHTML } from '../../src/lib/ssr/index.js';
import BarChart from '../../src/lib/svelte/charts/BarChart.svelte';
import RadarChart from '../../src/lib/svelte/charts/RadarChart.svelte';
import ScatterChart from '../../src/lib/svelte/charts/ScatterChart.svelte';

const cleanups: Array<() => void> = [];

afterEach(() => {
  while (cleanups.length) cleanups.pop()?.();
  document.body.innerHTML = '';
});

function mountComp<T extends Record<string, unknown>>(comp: unknown, props: T): HTMLElement {
  const host = document.body.appendChild(document.createElement('div'));
  const handle = mount(comp as Parameters<typeof mount>[0], { target: host, props });
  flushSync();
  cleanups.push(() => unmount(handle));
  return host;
}

describe('BarChart per-bar colors, patterns, oblique ticks, shade stacks, and auto-fit labels', () => {
  // Failure mode: per-bar colors collapse to series color, patterns drop, oblique ticks clip, or small segments emit overlapping labels.
  it('renders per-bar colors, checker patterns, oblique ticks, top totals, and auto-fit segment labels', () => {
    const labels = Array.from({ length: 15 }, (_, i) => `Model ${i + 1}`);
    const scores = labels.map((_, i) => 60 - i * 3);
    const colors = labels.map((_, i) => (i % 2 === 0 ? '#1e293b' : '#13acf0'));

    const host = mountComp(BarChart, {
      data: { x: labels, series: [{ id: 'idx', label: 'Index', y: scores }] },
      mode: 'column',
      barColor: colors,
      barPattern: (i: number) => (i === 2 ? 'checker' : null),
      showValues: true,
      showAllTicks: true,
      tickAngle: -50,
      height: 280
    });

    const bars = [...host.querySelectorAll('rect.cs-bar')];
    expect(bars).toHaveLength(15);
    expect(bars[0].getAttribute('fill')).toBe('#1e293b');
    expect(bars[1].getAttribute('fill')).toBe('#13acf0');
    expect(host.querySelectorAll('.cs-bar-pat.is-checker')).toHaveLength(1);
    expect(host.querySelectorAll('.cs-tick-x.is-ang-neg')).toHaveLength(15);
    expect(host.querySelectorAll('.cs-bar-val').length).toBeGreaterThan(0);

    // Stacked provider-tinted shade ramp + top totals + auto-fit guard
    expect(resolveStackOpacity(0, 5, true, 0.9)).toBeCloseTo(0.32, 2);
    expect(resolveStackOpacity(4, 5, true, 0.9)).toBeCloseTo(1.0, 2);

    const ov = buildBarOverlays(
      [
        { key: 'a', x: 10, y: 10, width: 10, height: 30, index: 0, value: 8.9 },
        { key: 'b', x: 10, y: 40, width: 10, height: 2, index: 0, value: 0.2 }
      ],
      { xCount: 1, plotW: 400, plotH: 200, showValues: true, showTotals: true, fmt: (v) => `$${v.toFixed(1)}` }
    );
    expect(ov.filter((o) => o.c === 'cs-bar-val')).toHaveLength(1);
    expect(ov.find((o) => o.c === 'cs-bar-tot')?.t).toBe('$9.1');

    const stackHost = mountComp(BarChart, {
      data: {
        x: ['Alpha', 'Beta'],
        series: [
          { id: 'input', label: 'Input', y: [1, 2] },
          { id: 'answer', label: 'Answer', y: [5, 10] }
        ]
      },
      mode: 'stacked',
      barColor: ['#c27456', '#10b981'],
      stackShade: true,
      showTotals: true,
      showValues: true,
      formatBarValue: (v: number) => `$${v.toFixed(2)}`
    });
    const stackRects = [...stackHost.querySelectorAll('rect.cs-bar')];
    expect(stackRects[0].getAttribute('fill')).toBe('#c27456');
    expect(stackRects[0].getAttribute('fill-opacity')).toBe('0.32');
    expect(stackRects[2].getAttribute('fill')).toBe('#c27456');
    expect(stackRects[2].getAttribute('fill-opacity')).toBe('1');
    const totals = [...stackHost.querySelectorAll('.cs-bar-tot')].map((el) => el.textContent);
    expect(totals).toEqual(['$6.00', '$12.00']);

    // SSR oblique tickAngle + escaped tickPrefix
    const ssr = renderToHTML({
      kind: 'bar',
      data: { x: ['A', 'B'], series: [{ id: 's', y: [10, 20] }] },
      xAxis: { tickAngle: -55, tickPrefix: () => '<x>' }
    });
    expect(ssr).toContain('rotate(-55deg)');
    expect(ssr).toContain('&lt;x&gt;');
  });
});

describe('ScatterChart log scale, Pareto frontier, 2D quadrant, and family trajectories', () => {
  // Failure mode: dominated points leak onto Pareto line, log scale emits NaN, or family polyline skips points.
  it('computes exact Pareto frontier, renders log-scale quadrant and family trajectory, and escapes SVG', () => {
    const pts = [
      { id: 'cheap-low', label: 'Low', x: 0.1, y: 20, group: 'A', family: 'F1', color: '#13acf0' },
      { id: 'dominated', label: 'Dom', x: 0.5, y: 18, group: 'B', color: '#10b981' },
      { id: 'sweet', label: 'Sweet', x: 0.4, y: 48, group: 'A', family: 'F1', color: '#13acf0' },
      { id: 'top', label: 'Top', x: 10.0, y: 62, group: 'C', color: '#c27456' }
    ];
    const frontier = computeParetoFrontier(pts, { xGoal: 'min', yGoal: 'max' });
    expect(frontier.map((p) => p.id)).toEqual(['cheap-low', 'sweet', 'top']);

    const lay = computeScatterLayout(pts, {
      xScale: 'log',
      pareto: { xGoal: 'min', yGoal: 'max' },
      quadrant: { xMin: 0.05, xMax: 1.5, yMin: 35, yMax: 70, label: 'Attractive' }
    });
    expect(lay.quadrant).not.toBeNull();
    expect(lay.families.F1.points).toHaveLength(2);
    expect(lay.paretoPath).not.toContain('NaN');

    const host = mountComp(ScatterChart, {
      points: pts,
      xScale: 'log',
      pareto: { xGoal: 'min', yGoal: 'max', label: 'Pareto line' },
      quadrant: { xMin: 0.05, xMax: 1.5, yMin: 35, yMax: 70, label: 'Most attractive' },
      activeFamily: 'F1'
    });
    expect(host.querySelector('.cs-sc-quad')).not.toBeNull();
    expect(host.querySelector('polyline.cs-sc-pareto')).not.toBeNull();
    expect(host.querySelector('polyline.cs-sc-family')).not.toBeNull();
    expect(host.querySelectorAll('circle.cs-sc-pt[data-pareto="true"]')).toHaveLength(3);

    // Regression: clicking a legend group clears activeFamily so the selected group actually highlights.
    const legB = [...host.querySelectorAll<HTMLButtonElement>('.cs-sc-leg-btn')].find((b) =>
      b.textContent?.includes('B')
    )!;
    legB.click();
    flushSync();
    expect(host.querySelector('polyline.cs-sc-family')).toBeNull();
    expect(host.querySelector('circle[data-id="dominated"]')?.classList.contains('is-hi')).toBe(true);
    expect(host.querySelector('circle[data-id="sweet"]')?.classList.contains('is-dim')).toBe(true);

    const svg = renderScatterSVG([{ ...pts[0], label: '<script>x</script>' }], { xScale: 'log', pareto: true });
    expect(svg).toContain('&lt;script&gt;');
    expect(svg).not.toContain('<script>');
  });
});

describe('RadarChart polar layout and dense-series highlighting', () => {
  // Failure mode: radar polygons emit NaN or active series fails to rise to top layer.
  it('renders concentric rings and promotes clicked series to top layer with vertex dots', () => {
    const axes = [
      { id: 'a', label: 'Clarity' },
      { id: 'b', label: 'Structure' },
      { id: 'c', label: 'Depth' },
      { id: 'd', label: 'Warmth' },
      { id: 'e', label: 'Speed' }
    ];
    const series = Array.from({ length: 6 }, (_, i) => ({
      id: `m${i}`,
      label: `Model ${i}`,
      values: [50 + i * 5, 60 + i * 3, 70 - i * 2, 40 + i * 6, 80 - i * 4]
    }));

    const lay = computeRadarLayout(axes, series, { min: 0, max: 100, levels: 4 });
    expect(lay.rings.map((r) => r.value)).toEqual([25, 50, 75, 100]);
    expect(lay.spokes).toHaveLength(5);
    expect(lay.polygons).toHaveLength(6);

    const host = mountComp(RadarChart, { axes, series, min: 0, max: 100, levels: 4 });
    const bgBefore = host.querySelectorAll('polygon.cs-radar-poly');
    expect(bgBefore).toHaveLength(6);
    expect(host.querySelectorAll('circle.cs-radar-dot')).toHaveLength(0);

    const btn = host.querySelectorAll<HTMLButtonElement>('.cs-radar-leg')[2];
    btn.click();
    flushSync();
    const polysAfter = [...host.querySelectorAll('polygon.cs-radar-poly')];
    expect(polysAfter[polysAfter.length - 1].getAttribute('data-series')).toBe('m2');
    expect(polysAfter[polysAfter.length - 1].classList.contains('is-active')).toBe(true);
    expect(host.querySelectorAll('circle.cs-radar-dot')).toHaveLength(5);
    // Regression: polygons must not have tabindex (avoids browser focus square) and edge proximity switches series cleanly.
    expect(host.querySelector('polygon[tabindex]')).toBeNull();
    const v5 = lay.polygons[5].vertices[0];
    expect(findNearestRadarSeries(lay, v5.x, v5.y, 14)).toBe('m5');

    const svg = renderRadarSVG(axes, [{ ...series[0], label: '<b>bad</b>' }], { activeId: 'm0' });
    expect(svg).toContain('&lt;b&gt;bad&lt;/b&gt;');
    expect(svg).not.toContain('<b>');
  });
});
