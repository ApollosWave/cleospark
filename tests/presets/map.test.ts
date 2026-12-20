// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';

import {
  DEFAULT_MAP_RAMP,
  layoutWorldMap,
  normalizeIsoCode,
  renderWorldMapSVG,
  type MapPaths
} from '../../src/lib/map/index.js';
import WorldMap from '../../src/lib/svelte/charts/WorldMap.svelte';

const TINY_PATHS: MapPaths = {
  '004': { n: 'Alpha', d: 'M10 10L20 10L20 20Z' },
  '840': { n: 'Beta', d: 'M40 10L60 10L60 30Z' },
  '999': { n: 'Zeroed', d: 'M80 10L90 10L90 20Z' }
};

describe('cleospark/map', () => {
  // Failure mode: unpadded numeric ISO codes ('4') miss 3-digit keys ('004') and render empty maps.
  it('normalizes numeric ISO codes and sums duplicate entries', () => {
    const layout = layoutWorldMap(TINY_PATHS, [
      { code: '4', value: 10 },
      { code: '004', value: 15 },
      { code: '840', value: 50 }
    ]);
    expect(normalizeIsoCode('4')).toBe('004');
    expect(normalizeIsoCode('840')).toBe('840');
    expect(layout.maxValue).toBe(50);
    expect(layout.activeCount).toBe(2);
    const alpha = layout.regions.find((r) => r.code === '004');
    const beta = layout.regions.find((r) => r.code === '840');
    expect(alpha?.value).toBe(25);
    expect(alpha?.ratio).toBe(0.5);
    expect(DEFAULT_MAP_RAMP).toContain('#13acf0');
    expect(alpha?.color).toBe(DEFAULT_MAP_RAMP[2]);
    expect(beta?.color).toBe(DEFAULT_MAP_RAMP[4]);
  });

  // Failure mode: NaN, Infinity, or negative metrics corrupt maxValue or emit NaN fill/ratios.
  it('ignores non-finite and non-positive values without NaN', () => {
    const layout = layoutWorldMap(TINY_PATHS, [
      { code: '004', value: Number.NaN },
      { code: '840', value: Number.POSITIVE_INFINITY },
      { code: '999', value: -20 }
    ]);
    expect(layout.maxValue).toBe(0);
    expect(layout.activeCount).toBe(0);
    for (const region of layout.regions) {
      expect(Number.isFinite(region.ratio)).toBe(true);
      expect(region.value).toBe(0);
    }
  });

  // Failure mode: untrusted labels, codes, or CSS colors inject markup into SSR SVG strings.
  it('escapes HTML/attributes and rejects unsafe colors in renderWorldMapSVG', () => {
    const dirtyPaths: MapPaths = {
      '840': { n: '<img src=x onerror=alert(1)>', d: 'M1 1L2 2Z" onclick="alert(2)' }
    };
    const svg = renderWorldMapSVG(dirtyPaths, [{ code: '840', value: 12, label: '<script>x</script>' }], {
      ariaLabel: 'Map "quoted" <tag>',
      ramp: ['url(javascript:alert(3))'],
      stroke: 'expression(evil())'
    });
    expect(svg).not.toContain('<script>');
    expect(svg).not.toContain('<img ');
    expect(svg).not.toContain('onclick="alert(2)"');
    expect(svg).not.toContain('javascript:');
    expect(svg).not.toContain('expression(');
    expect(svg).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(svg).toContain('&lt;script&gt;x&lt;/script&gt;');
    expect(svg).toContain('aria-label="Map &quot;quoted&quot; &lt;tag&gt;"');
  });

  // Failure mode: world-110m.json asset is corrupted, empty, or contains missing path strings.
  it('loads bundled world-110m.json cleanly and renders active regions with zero canvas', () => {
    const raw = readFileSync(join(process.cwd(), 'src/lib/map/world-110m.json'), 'utf8');
    const paths = JSON.parse(raw) as MapPaths;
    expect(Object.keys(paths).length).toBeGreaterThan(150);
    const svg = renderWorldMapSVG(paths, [{ code: '840', value: 100 }]);
    expect(svg).toContain('data-code="840" data-active="true"');
    expect(svg).not.toContain('<canvas');
    expect(svg).not.toContain('NaN');
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  // Failure mode: WorldMap drops scale legend for positive data, leaks legend on zero data, or dark theme lacks --cs-surface-2.
  it('renders min-max scale legend only when maxValue > 0 and defines dark --cs-surface-2 within 819 B gzip', () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const activeH = mount(WorldMap, {
      target: host,
      props: {
        paths: TINY_PATHS,
        data: [
          { code: '004', value: 25 },
          { code: '840', value: 4820 }
        ]
      }
    });
    flushSync();
    const legend = host.querySelector('.cs-map-legend');
    expect(legend).not.toBeNull();
    expect(legend?.querySelector('.cs-map-legend-min')?.textContent).toBe('0');
    expect(legend?.querySelector('.cs-map-legend-max')?.textContent).toBe('4,820');
    expect(legend?.querySelectorAll('.cs-map-legend-swatch')).toHaveLength(5);
    unmount(activeH);

    const zeroH = mount(WorldMap, { target: host, props: { paths: TINY_PATHS, data: [] } });
    flushSync();
    expect(host.querySelector('.cs-map-legend')).toBeNull();
    unmount(zeroH);

    const themeRaw = readFileSync(join(process.cwd(), 'src/lib/theme.css'), 'utf8');
    expect(themeRaw).toContain('--cs-surface-2: #e5e9ee;');
    expect(themeRaw).toContain('--cs-surface-2: #1e293b;');
    expect(gzipSync(Buffer.from(themeRaw), { level: 9 }).length).toBeLessThanOrEqual(819);
  });
});
