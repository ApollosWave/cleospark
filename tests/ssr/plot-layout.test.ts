import { describe, expect, it } from 'vitest';

import { renderToHTML, renderToSVG } from '../../src/lib/ssr/index.js';

describe('SSR plot layout regressions (BLOCKER #2/#3, ticks, grid, hash, clipping)', () => {
  // Failure mode (BLOCKER #2): log-scale sc(0) is NaN, poisoning area paths and bar rects.
  it('emits zero NaN in log-scale area and bar charts', () => {
    const data = { x: [1, 2, 3], series: [{ id: 's', y: [10, 100, 1000] }] };
    for (const kind of ['area', 'bar'] as const) {
      const svg = renderToSVG({ kind, data, yAxis: { scale: 'log' } });
      expect(svg).not.toMatch(/NaN|Infinity|undefined/);
      if (kind === 'area') {
        const paths = [...svg.matchAll(/<path[^>]*d="([^"]+)"/g)].map((m) => m[1]);
        expect(paths.length).toBeGreaterThanOrEqual(2);
        expect(paths.some((d) => d.includes('100') && d.endsWith('Z'))).toBe(true);
      } else {
        const rects = [...svg.matchAll(/<rect[^>]*y="([^"]+)"[^>]*height="([^"]+)"/g)];
        expect(rects.length).toBe(3);
        for (const [, y, h] of rects) {
          expect(Number.isFinite(Number(y))).toBe(true);
          expect(Number.isFinite(Number(h))).toBe(true);
          expect(Number(h)).toBeGreaterThanOrEqual(0);
        }
      }
    }
  });

  // Failure mode (BLOCKER #3): yAxis: { id: 'left' } collapses Y domain to [0, 1] when series omits yAxisId.
  it('computes real Y domain when yAxis specifies id without series yAxisId', () => {
    const html = renderToHTML({
      kind: 'line',
      data: { x: [1, 2, 3], series: [{ id: 's', y: [100, 200, 300] }] },
      yAxis: { id: 'left' }
    });
    const ticks = [...html.matchAll(/class="cs-tick-y"[^>]*>([^<]+)</g)].map((m) => Number(m[1]));
    expect(ticks.length).toBeGreaterThanOrEqual(2);
    expect(Math.max(...ticks)).toBeGreaterThanOrEqual(250);
    expect(Math.min(...ticks)).toBeGreaterThanOrEqual(100);

    const pathMatch = html.match(/<path[^>]*d="M\s*([-\d.]+)\s+([-\d.]+)(?:[^"]*L\s*([-\d.]+)\s+([-\d.]+))+/);
    expect(pathMatch).not.toBeNull();
    const ys = [...(pathMatch?.[0].matchAll(/[ML]\s*[-\d.]+\s+([-\d.]+)/g) ?? [])].map((m) => Number(m[1]));
    expect(ys.length).toBe(3);
    for (const y of ys) {
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(100);
    }
  });

  // Failure mode: xAxis.min and xAxis.max are ignored by X domain construction.
  it('honors explicit xAxis.min and xAxis.max bounds', () => {
    const svg = renderToSVG({
      kind: 'line',
      data: { x: [25, 50, 75], series: [{ id: 's', y: [10, 20, 30] }] },
      xAxis: { min: 0, max: 100 }
    });
    const xs = [...svg.matchAll(/[ML]\s*([-\d.]+)\s+[-\d.]+/g)].map((m) => Number(m[1]));
    expect(xs).toEqual([25, 50, 75]);
  });

  // Failure mode: autoScaleY: false still rescales Y domain to zoomed slice instead of full data.
  it('preserves full Y domain when zoomed with autoScaleY: false', () => {
    const data = { x: [0, 1, 2, 3], series: [{ id: 's', y: [10, 20, 200, 400] }] };
    const fixedHtml = renderToHTML({ kind: 'line', data, zoomRange: [0, 1], autoScaleY: false });
    const autoHtml = renderToHTML({ kind: 'line', data, zoomRange: [0, 1], autoScaleY: true });
    const fixedTicks = [...fixedHtml.matchAll(/class="cs-tick-y"[^>]*>([^<]+)</g)].map((m) => Number(m[1]));
    const autoTicks = [...autoHtml.matchAll(/class="cs-tick-y"[^>]*>([^<]+)</g)].map((m) => Number(m[1]));
    expect(Math.max(...fixedTicks)).toBeGreaterThanOrEqual(300);
    expect(Math.max(...autoTicks)).toBeLessThanOrEqual(30);
  });

  // Failure mode: two threshold charts without spec.id collide on id="cs-tg-0".
  it('generates distinct deterministic gradient IDs for different threshold charts without spec.id', () => {
    const svgA = renderToSVG({
      kind: 'line',
      data: { x: [1, 2, 3], series: [{ id: 'cpu', y: [10, 50, 90], colorMode: 'threshold' }] },
      thresholds: [{ value: 50, direction: 'above', color: '#c93b3b' }]
    });
    const svgB = renderToSVG({
      kind: 'line',
      data: { x: [1, 2, 3], series: [{ id: 'mem', y: [20, 40, 80], colorMode: 'threshold' }] },
      thresholds: [{ value: 60, direction: 'above', color: '#d9822b' }]
    });
    const idA = svgA.match(/<linearGradient id="([^"]+)"/)?.[1];
    const idB = svgB.match(/<linearGradient id="([^"]+)"/)?.[1];
    expect(idA).toBeDefined();
    expect(idB).toBeDefined();
    expect(idA).not.toBe('cs-tg-0');
    expect(idB).not.toBe('cs-tg-0');
    expect(idA).not.toBe(idB);
    // Deterministic across repeated renders (SSR + hydration).
    expect(
      renderToSVG({
        kind: 'line',
        data: { x: [1, 2, 3], series: [{ id: 'cpu', y: [10, 50, 90], colorMode: 'threshold' }] },
        thresholds: [{ value: 50, direction: 'above', color: '#c93b3b' }]
      }).match(/<linearGradient id="([^"]+)"/)?.[1]
    ).toBe(idA);
  });

  // Failure mode: zoomed vertical annotation labels outside [0, 100] leak into overlay DOM.
  it('clips vertical annotation labels outside [0, 100] when zoomed', () => {
    const html = renderToHTML({
      kind: 'line',
      data: { x: [0, 10, 20, 30, 40], series: [{ id: 's', y: [1, 2, 3, 4, 5] }] },
      zoomRange: [10, 30],
      annotations: [
        { kind: 'vertical', x: 0, label: 'BeforeZoom' },
        { kind: 'vertical', x: 20, label: 'InsideZoom' },
        { kind: 'vertical', x: 40, label: 'AfterZoom' }
      ]
    });
    expect(html).toContain('InsideZoom');
    expect(html).not.toContain('BeforeZoom');
    expect(html).not.toContain('AfterZoom');
  });

  // Failure mode: gridlines ignore xAxis.grid and yAxis.grid configuration.
  it('honors yAxis.grid=false and xAxis.grid=true for .cs-grid-h and .cs-grid-v', () => {
    const data = { x: [0, 10, 20], series: [{ id: 's', y: [0, 50, 100] }] };
    const defHtml = renderToHTML({ kind: 'line', data });
    expect(defHtml).toContain('class="cs-grid-h"');
    expect(defHtml).not.toContain('class="cs-grid-v"');

    const customHtml = renderToHTML({ kind: 'line', data, xAxis: { grid: true }, yAxis: { grid: false } });
    expect(customHtml).not.toContain('class="cs-grid-h"');
    expect(customHtml).toContain('class="cs-grid-v"');
  });

  // Failure mode: bar chart with both X and Y thresholds ignores Y threshold or mixes X epoch with Y prev.
  it('applies both Y and X thresholds independently on bar series without mixing prev values', () => {
    const seenPrev: Array<number | null> = [];
    const svg = renderToSVG({
      kind: 'bar',
      data: {
        x: [1000, 2000, 3000],
        series: [{ id: 'b', y: [20, 80, 20], color: '#2a6f97', colorMode: 'threshold' }]
      },
      thresholds: [
        { value: 50, direction: 'above', color: '#c93b3b' },
        {
          value: 3000,
          axis: 'x',
          classifyBand: (val, prev) => {
            seenPrev.push(prev);
            return val >= 3000 ? '#d9822b' : '';
          }
        }
      ]
    });
    expect(seenPrev).toEqual([null, 1000, 2000]);
    expect([...svg.matchAll(/<rect [^>]*fill="([^"]+)"/g)].map((m) => m[1])).toEqual(['#2a6f97', '#c93b3b', '#d9822b']);
  });

  // Failure mode: spec.locale is ignored for numeric ticks, and standalone SVG omits #hex fallbacks.
  it('honors spec.locale for tick formatting and emits #hex fallbacks in standalone SVG', () => {
    const html = renderToHTML({
      kind: 'line',
      locale: 'de-DE',
      data: { x: [1, 2, 3], series: [{ id: 's', y: [0.5, 1.5, 2.5] }] }
    });
    const ticks = [...html.matchAll(/class="cs-tick-y"[^>]*>([^<]+)</g)].map((m) => m[1]);
    expect(ticks.some((t) => t.includes(','))).toBe(true);

    const svg = renderToSVG({
      kind: 'line',
      data: { x: [1, 2, 3], series: [{ id: 's', y: [10, 20, 30] }] }
    });
    expect(svg).toMatch(/stroke="var\(--cs-series-1,\s*#[0-9a-f]{6}\)"/i);
  });

  // Failure mode: log Y ticks emit non-logarithmic linear steps instead of decade ticks.
  it('uses logTicks for log Y axis and timeTicks for time X axis', () => {
    const logHtml = renderToHTML({
      kind: 'line',
      data: { x: [1, 2, 3], series: [{ id: 's', y: [1, 100, 10000] }] },
      yAxis: { scale: 'log' }
    });
    const logLabels = [...logHtml.matchAll(/class="cs-tick-y"[^>]*>([^<]+)</g)].map((m) => m[1]);
    expect(logLabels).toContain('1');
    expect(logLabels).toContain('10');
    expect(logLabels).toContain('100');

    const t0 = Date.UTC(2026, 0, 1, 0, 0, 0);
    const t1 = Date.UTC(2026, 0, 4, 0, 0, 0);
    const timeHtml = renderToHTML({
      kind: 'line',
      data: { x: [new Date(t0), new Date(t1)], series: [{ id: 's', y: [1, 2] }] },
      xAxis: { scale: 'time', timeZone: 'UTC' }
    });
    const timeLabels = [...timeHtml.matchAll(/class="cs-tick-x"[^>]*>([^<]+)</g)].map((m) => m[1]);
    expect(timeLabels).toContain('Jan 1');
    expect(timeLabels).toContain('Jan 2');
  });

  // Failure mode: SSR SVG overflows viewBox, emits out-of-range hLine/rects, clips numeric bars, or emits NaN on log.
  it('clips SSR SVG viewBox, omits out-of-range lines, pads numeric bars, and guards stacked log areas', () => {
    const html = renderToHTML({
      kind: 'bar',
      data: { x: [10, 20, 30], series: [{ id: 'b', y: [10, 200, 30] }] },
      yAxis: { min: 0, max: 100 },
      thresholds: [{ value: 150, direction: 'above', color: '#c93b3b' }],
      annotations: [{ kind: 'horizontal', value: -20, color: '#2a6f97' }]
    });
    expect(html).toContain('role="img"');
    expect(html).toContain('overflow:hidden');
    expect(html).not.toContain('<line ');

    const rects = [...html.matchAll(/<rect x="([^"]+)" y="([^"]+)" width="([^"]+)" height="([^"]+)"/g)];
    expect(rects).toHaveLength(3);
    for (const [, x, y, w, h] of rects) {
      expect(Number(x)).toBeGreaterThanOrEqual(0);
      expect(Number(x) + Number(w)).toBeLessThanOrEqual(100.01);
      expect(Number(y)).toBeGreaterThanOrEqual(0);
      expect(Number(y) + Number(h)).toBeLessThanOrEqual(100.01);
    }

    const stackedLog = renderToSVG({
      kind: 'stacked-area',
      data: {
        x: [1, 2, 3],
        series: [
          { id: 'a', y: [10, 20, 30] },
          { id: 'b', y: [5, 15, 25] }
        ]
      },
      yAxis: { scale: 'log' }
    });
    expect(stackedLog).not.toMatch(/NaN|Infinity|undefined/);
  });
});
