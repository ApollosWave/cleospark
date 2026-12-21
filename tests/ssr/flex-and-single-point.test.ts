// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';

import { renderToHTML, renderToSVG } from '../../src/lib/ssr/index.js';
import { mountChart } from '../../src/lib/vanilla/index.js';

afterEach(() => {
  document.body.innerHTML = '';
});

describe('SSR and vanilla flex containment + single-point line/area fallback', () => {
  // Failure mode: in Chrome, an in-flow <svg viewBox="0 0 100 100"> inside a flex item without min-height:0
  // inflates .cs-plot to width x width and spills ticks over sibling elements below the chart.
  it('sets min-height:0 on .cs-frame and takes .cs-svg out of flow in renderToHTML and mountChart', () => {
    const spec = {
      kind: 'line' as const,
      height: 240,
      data: {
        x: ['Mon', 'Tue', 'Wed'],
        series: [{ id: 'views', label: 'Views', y: [10, 24, 18] }]
      }
    };

    const html = renderToHTML(spec);
    const wrap = document.body.appendChild(document.createElement('div'));
    wrap.innerHTML = html;

    const frame = wrap.querySelector<HTMLElement>('.cs-frame')!;
    const svg = wrap.querySelector<SVGSVGElement>('svg.cs-svg')!;
    expect(['0', '0px']).toContain(frame.style.minHeight);
    expect(frame.getAttribute('style')).toContain('min-height:0');
    expect(svg.style.position).toBe('absolute');
    expect(svg.getAttribute('style')).toContain('inset:0');
    expect(svg.style.width).toBe('100%');
    expect(svg.style.height).toBe('100%');
    expect(svg.style.overflow).toBe('hidden');

    const host = document.body.appendChild(document.createElement('div'));
    const h = mountChart(host, spec);
    try {
      const mFrame = host.querySelector<HTMLElement>('.cs-frame')!;
      const mSvg = host.querySelector<SVGSVGElement>('svg.cs-svg')!;
      expect(['0', '0px']).toContain(mFrame.style.minHeight);
      expect(mFrame.getAttribute('style')).toContain('min-height:0');
      expect(mSvg.style.position).toBe('absolute');
      expect(mSvg.getAttribute('style')).toContain('inset:0');
    } finally {
      h.destroy();
    }
  });

  // Failure mode: a 1-point line or area series produces an empty SVG because buildLinePath requires >= 2 points.
  it('renders a round dot fallback for 1-point line/area series while keeping multi-point lines unchanged', () => {
    const oneLine = renderToSVG({
      kind: 'line',
      data: { x: ['2026-12-21'], series: [{ id: 'v', y: [42], color: '#13acf0' }] }
    });
    expect(oneLine).toContain('stroke-linecap="round"');
    expect(oneLine).toContain('vector-effect="non-scaling-stroke"');
    expect(oneLine).toContain('A0 0 0 0 1');

    const oneArea = renderToSVG({
      kind: 'area',
      data: { x: [1], series: [{ id: 'v', y: [15], color: '#10b981' }] }
    });
    expect(oneArea).toContain('stroke-linecap="round"');
    expect(oneArea).toContain('A0 0 0 0 1');

    const twoLine = renderToSVG({
      kind: 'line',
      data: { x: [1, 2], series: [{ id: 'v', y: [10, 20], color: '#13acf0' }] }
    });
    expect(twoLine).not.toContain('A0 0 0 0 1');
    expect(twoLine).toContain(' L ');
  });

  // Failure mode: SSR and vanilla line/area charts drop point markers when showPoints is 'always' or 'auto' (<= 40 pts),
  // or accidentally draw markers when showPoints is 'never' or 'auto' with > 40 points.
  it('renders showPoints markers for always and auto (<= 40 pts) and respects series override', () => {
    const mkData = (n: number, showPoints?: 'auto' | 'always' | 'never') => ({
      x: Array.from({ length: n }, (_, i) => i),
      series: [{ id: 's', y: Array.from({ length: n }, (_, i) => (i % 7) * 10 + 5), color: '#13acf0', showPoints }]
    });

    const autoSmall = renderToSVG({ kind: 'line', showPoints: 'auto', data: mkData(40) });
    expect(autoSmall).toContain(' L ');
    expect(autoSmall).toContain('stroke-linecap="round"');
    expect(autoSmall).toContain('A0 0 0 0 1');

    const autoLarge = renderToSVG({ kind: 'line', showPoints: 'auto', data: mkData(41) });
    expect(autoLarge).toContain(' L ');
    expect(autoLarge).not.toContain('A0 0 0 0 1');

    const alwaysLarge = renderToSVG({ kind: 'area', showPoints: 'always', data: mkData(45) });
    expect(alwaysLarge).toContain('stroke-linecap="round"');
    expect(alwaysLarge).toContain('A0 0 0 0 1');

    const seriesOverride = renderToSVG({ kind: 'line', showPoints: 'always', data: mkData(5, 'never') });
    expect(seriesOverride).toContain(' L ');
    expect(seriesOverride).not.toContain('A0 0 0 0 1');

    const htmlWithDots = renderToHTML({ kind: 'line', showPoints: 'always', data: mkData(4) });
    expect(htmlWithDots).toContain('A0 0 0 0 1');
  });
});
