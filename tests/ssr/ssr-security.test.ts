import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { gzipSync } from 'node:zlib';

import { describe, expect, it } from 'vitest';

import { escapeAttr, escapeHtml, safeColor } from '../../src/lib/core/escape.js';
import type { ChartSpec } from '../../src/lib/core/types.js';
import { renderToHTML, renderToSVG } from '../../src/lib/ssr/index.js';

const THEME_PATH = resolve(import.meta.dirname, '../../src/lib/theme.css');

describe('escaping boundary (prevents HTML/attribute/CSS injection)', () => {
  it('escapes HTML metacharacters and quotes in text and attributes', () => {
    const payload = `<img src=x onerror="alert('xss')">&\`x\``;
    const escapedHtml = escapeHtml(payload);
    const escapedAttr = escapeAttr(payload);
    expect(escapedHtml).toBe('&lt;img src=x onerror=&quot;alert(&#39;xss&#39;)&quot;&gt;&amp;&#96;x&#96;');
    expect(escapedAttr).toBe('&lt;img src=x onerror=&quot;alert(&#39;xss&#39;)&quot;&gt;&amp;&#96;x&#96;');
  });

  it('allows valid CSS color formats and rejects injection payloads', () => {
    const fb = '#2a6f97';
    expect(safeColor('#fff', fb)).toBe('#fff');
    expect(safeColor('#1234', fb)).toBe('#1234');
    expect(safeColor('#d94e28', fb)).toBe('#d94e28');
    expect(safeColor('#d94e2880', fb)).toBe('#d94e2880');
    expect(safeColor('rgb(42, 111, 151)', fb)).toBe('rgb(42, 111, 151)');
    expect(safeColor('rgba(42, 111, 151, 0.16)', fb)).toBe('rgba(42, 111, 151, 0.16)');
    expect(safeColor('hsl(202 56% 38% / 0.5)', fb)).toBe('hsl(202 56% 38% / 0.5)');
    expect(safeColor('oklch(0.65 0.14 40deg / 50%)', fb)).toBe('oklch(0.65 0.14 40deg / 50%)');
    expect(safeColor('var(--cs-series-1)', fb)).toBe('var(--cs-series-1)');
    expect(safeColor('crimson', fb)).toBe('crimson');
    expect(safeColor('transparent', fb)).toBe('transparent');
    expect(safeColor('currentColor', fb)).toBe('currentColor');

    expect(safeColor(undefined, fb)).toBe(fb);
    expect(safeColor('', fb)).toBe(fb);
    expect(safeColor('red;background:url(evil)', fb)).toBe(fb);
    expect(safeColor('rgb(0,0,0);color:red', fb)).toBe(fb);
    expect(safeColor('url(javascript:alert(1))', fb)).toBe(fb);
    expect(safeColor('expression(alert(1))', fb)).toBe(fb);
    expect(safeColor('var(--x, url(evil))', fb)).toBe(fb);
    expect(safeColor('" onclick="alert(1)', fb)).toBe(fb);
    expect(safeColor('javascript:alert(1)', fb)).toBe(fb);
    expect(safeColor('notacolor', fb)).toBe(fb);
  });
});

describe('theme.css gzip budget (guards bundle limit)', () => {
  it('stays within 819 B gzip level 9', () => {
    const bytes = gzipSync(readFileSync(THEME_PATH), { level: 9 }).length;
    expect(bytes).toBeLessThanOrEqual(819);
  });
});

describe('zero-DOM SSR engine (guards Node SSR, NaN leaks, and XSS)', () => {
  const baseData = {
    x: [1, 2, 3, 4],
    series: [
      { id: 'a', label: 'Alpha', y: [10, 25, -5, 40] },
      { id: 'b', label: 'Beta', y: [5, 15, 20, 10], kind: 'bar' as const }
    ]
  };

  it('runs with zero browser globals and emits no NaN across all chart kinds', () => {
    expect(typeof window).toBe('undefined');
    expect(typeof document).toBe('undefined');
    expect(typeof ResizeObserver).toBe('undefined');

    const kinds: Array<NonNullable<ChartSpec['kind']>> = [
      'line',
      'area',
      'stacked-area',
      'diverging-area',
      'bar',
      'combo',
      'scatter',
      'sparkline'
    ];
    for (const kind of kinds) {
      const spec: ChartSpec = {
        id: `test-${kind}`,
        title: `Kind ${kind}`,
        kind,
        data: baseData
      };
      const svg = renderToSVG(spec);
      const html = renderToHTML(spec);
      expect(svg).toContain('viewBox="0 0 100 100"');
      expect(svg).toContain('preserveAspectRatio="none"');
      expect(svg).not.toMatch(/NaN|Infinity|undefined/);
      expect(html).not.toMatch(/NaN|Infinity|undefined/);
    }
  });

  it('renders single-point and empty states cleanly without NaN', () => {
    const emptyHtml = renderToHTML({ data: { x: [], series: [] } });
    expect(emptyHtml).toContain('No data for this date range');
    expect(emptyHtml).not.toContain('NaN');

    const singleSvg = renderToSVG({
      kind: 'line',
      data: { x: [100], series: [{ id: 's', y: [42] }] }
    });
    expect(singleSvg).toContain('<path');
    expect(singleSvg).not.toMatch(/NaN|Infinity/);
  });

  it('neutralizes XSS payloads in titles, labels, annotations, and colors', () => {
    const xss = `<img src=x onerror="alert(1)">`;
    const badColor = `red;background:url(javascript:alert(1))`;
    const spec: ChartSpec = {
      id: `bad" onclick="x`,
      title: xss,
      ariaLabel: xss,
      emptyText: xss,
      kind: 'line',
      data: {
        x: [1, 2, 3],
        series: [{ id: 's', label: xss, y: [1, 2, 3], color: badColor }]
      },
      xAxis: { label: xss },
      yAxis: { label: xss },
      zones: [{ from: 1, to: 2, label: xss, color: badColor }],
      annotations: [{ kind: 'vertical', x: 2, label: xss, color: badColor }],
      formatX: () => xss,
      formatY: () => xss
    };
    const svg = renderToSVG(spec);
    const html = renderToHTML(spec);
    for (const out of [svg, html]) {
      expect(out).not.toContain('<img');
      expect(out).not.toContain('onclick="x');
      expect(out).not.toContain('url(javascript:');
    }
    expect(html).toContain('&lt;img src=x onerror=&quot;alert(1)&quot;&gt;');
  });

  it('emits threshold linearGradient stop offsets inside 0%..100% (guards 100x offset bug)', () => {
    const svg = renderToSVG({
      id: 'thr',
      kind: 'line',
      data: { x: [1, 2, 3], series: [{ id: 's', y: [10, 50, 90], colorMode: 'threshold' }] },
      thresholds: [{ value: 50, direction: 'above', color: '#c93b3b' }]
    });
    const offsets = [...svg.matchAll(/offset="([\d.]+)%"/g)].map((m) => Number(m[1]));
    expect(offsets.length).toBeGreaterThanOrEqual(2);
    for (const o of offsets) {
      expect(o).toBeGreaterThanOrEqual(0);
      expect(o).toBeLessThanOrEqual(100);
    }
    expect(offsets).toContain(100);
  });

  // Failure mode: renderToHTML applies spec.formatY to the right Y axis instead of axisCfg.format.
  it('uses the right Y axis own format function in renderToHTML', () => {
    const html = renderToHTML({
      kind: 'line',
      data: {
        x: [1, 2, 3],
        series: [
          { id: 'rev', y: [10, 20, 30], yAxisId: 'left' },
          { id: 'rate', y: [1, 2, 3], yAxisId: 'right' }
        ]
      },
      yAxes: {
        left: { position: 'left' },
        right: { position: 'right', format: (v) => `${v}%` }
      },
      formatY: (v) => `$${v}`
    });
    const leftTicks = [...html.matchAll(/class="cs-tick-y"[^>]*>([^<]+)</g)].map((m) => m[1]);
    const rightTicks = [...html.matchAll(/class="cs-tick-y-right"[^>]*>([^<]+)</g)].map((m) => m[1]);
    expect(leftTicks.length).toBeGreaterThan(0);
    expect(rightTicks.length).toBeGreaterThan(0);
    expect(leftTicks.every((t) => t.startsWith('$'))).toBe(true);
    expect(rightTicks.every((t) => t.endsWith('%') && !t.startsWith('$'))).toBe(true);
  });

  // Failure mode: userSpaceOnUse missing on threshold gradient or thresholds bleed across yAxisId.
  it('emits userSpaceOnUse threshold gradients and filters thresholds by yAxisId', () => {
    const svg = renderToSVG({
      id: 'dual',
      kind: 'line',
      data: {
        x: [1, 2, 3],
        series: [
          { id: 'l', y: [10, 50, 90], yAxisId: 'left', color: '#2a6f97', colorMode: 'threshold' },
          { id: 'r', y: [10, 50, 90], yAxisId: 'right', color: '#1e8e5a', colorMode: 'threshold' }
        ]
      },
      yAxes: { left: { position: 'left' }, right: { position: 'right' } },
      thresholds: [{ value: 50, yAxisId: 'right', direction: 'above', color: '#c93b3b' }]
    });
    expect(svg).not.toContain('id="dual-tg-0"');
    expect(svg).toContain('stroke="#2a6f97"');
    expect(svg).toContain(
      '<linearGradient id="dual-tg-1" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="100">'
    );
    expect(svg).toContain('stop-color="#c93b3b"');
    expect(svg).toContain('stroke="url(#dual-tg-1)"');
  });

  // Failure mode: SSR bar series ignores colorMode: 'threshold' and X-axis thresholds.
  it('applies Y and X thresholds to bar series with colorMode: threshold in renderToSVG', () => {
    const ySvg = renderToSVG({
      kind: 'bar',
      data: {
        x: [1, 2],
        series: [{ id: 'b', y: [20, 80], color: '#2a6f97', colorMode: 'threshold' }]
      },
      thresholds: [{ value: 50, direction: 'above', color: '#c93b3b' }]
    });
    expect(ySvg).not.toContain('<linearGradient');
    expect([...ySvg.matchAll(/<rect [^>]*fill="([^"]+)"/g)].map((m) => m[1])).toEqual(['#2a6f97', '#c93b3b']);

    const xSvg = renderToSVG({
      kind: 'bar',
      data: {
        x: [1, 2, 3],
        series: [{ id: 'b', y: [10, 10, 10], color: '#2a6f97', colorMode: 'threshold' }]
      },
      thresholds: [{ value: 2, axis: 'x', direction: 'above', color: '#d9822b' }]
    });
    expect([...xSvg.matchAll(/<rect [^>]*fill="([^"]+)"/g)].map((m) => m[1])).toEqual([
      '#2a6f97',
      '#d9822b',
      '#d9822b'
    ]);
  });
});
