import { describe, expect, it } from 'vitest';

import { layoutLineage, LINEAGE_STATUS_COLORS } from '../../src/lib/core/lineage.js';
import { computeCohortSummary, cohortCellColors } from '../../src/lib/core/presets/cohort.js';
import { computeScatterLayout } from '../../src/lib/core/pareto.js';
import {
  normalizeDistribution,
  scaleSegments,
  STATUS_COLORS,
  statusColor
} from '../../src/lib/core/presets/distribution.js';
import { computeRingGauge, computeSemiGauge } from '../../src/lib/core/presets/gauge.js';
import { layoutWorldMap } from '../../src/lib/core/presets/map.js';
import { computePhaseLayout } from '../../src/lib/core/presets/phase.js';
import {
  computeSparkBars,
  computeSparkline as coreComputeSparkline,
  snapX as coreSnapX
} from '../../src/lib/core/presets/sparkline.js';
import { layoutTrace, TRACE_KIND_COLORS, traceSpanColor } from '../../src/lib/core/presets/trace.js';
import { layoutSankey } from '../../src/lib/core/sankey.js';
import { layoutTreemap, resolveBranchColors, TREEMAP_PALETTE } from '../../src/lib/core/treemap.js';
import {
  renderDistributionBar,
  renderDistributionStrip,
  renderStatusStrip
} from '../../src/lib/distribution-bar/index.js';
import { renderLineageSVG } from '../../src/lib/lineage/index.js';
import { renderSankeySVG } from '../../src/lib/sankey/index.js';
import { computeSparkline, renderSparklineSVG, snapX } from '../../src/lib/sparkline/index.js';
import {
  renderTreemapSVG,
  resolveBranchColors as subpathResolveBranchColors,
  TREEMAP_PALETTE as subpathTreemapPalette
} from '../../src/lib/treemap/index.js';

describe('BLOCKER #1: distribution & status strip color preservation and sanitization', () => {
  // Failure mode: duplicate COLOR_RE in distribution-bar rejects var(--cs-*, #hex), turning all STATUS_COLORS grey.
  it('emits real theme-synced STATUS_COLORS in renderStatusStrip instead of grey fallback', () => {
    const html = renderStatusStrip([
      { status: 'good', label: 'Up' },
      { status: 'warn', label: 'Slow' },
      { status: 'poor', label: 'Down' },
      { status: 'unknown', label: 'No data' }
    ]);
    expect(html).toContain('background:var(--cs-good, #078d4e)');
    expect(html).toContain('background:var(--cs-warn, #f59e0b)');
    expect(html).toContain('background:var(--cs-poor, #c93b3b)');
    expect(html).toContain('background:var(--cs-axis, #94a3b8)');
    expect(html).not.toContain('background:#e2e8f0');
    expect(STATUS_COLORS.good).toBe('var(--cs-good, #078d4e)');
    expect(STATUS_COLORS.warn).toBe('var(--cs-warn, #f59e0b)');
    expect(STATUS_COLORS.poor).toBe('var(--cs-poor, #c93b3b)');
    expect(STATUS_COLORS.unknown).toBe('var(--cs-axis, #94a3b8)');
  });

  // Failure mode: var(--token, #hex) breaks in renderDistributionBar or CSS injection escapes style attributes.
  it('preserves var(--cs-series-1, #13acf0) and rejects CSS injection and non-finite dimensions', () => {
    const html = renderDistributionBar(
      [
        { id: 'ok', label: 'OK', value: 60, color: 'var(--cs-series-1, #13acf0)' },
        { id: 'url', label: 'URL', value: 20, color: 'url(javascript:alert(1))' },
        { id: 'expr', label: 'Expr', value: 10, color: 'expression(alert(2))' },
        { id: 'inj', label: 'Inj', value: 10, color: '#078d4e;position:fixed' }
      ],
      { height: Number.NaN }
    );
    expect(html).toContain('background:var(--cs-series-1, #13acf0)');
    expect(html).not.toContain('url(');
    expect(html).not.toContain('expression(');
    expect(html).not.toContain('position:fixed');
    expect(html).not.toContain('NaN');
    expect(html).toContain('height:10px');

    const strip = renderDistributionStrip(
      [{ id: 'ok', label: 'OK', value: 10, color: 'var(--cs-series-2, #10b981)' }],
      { height: Number.POSITIVE_INFINITY }
    );
    expect(strip).toContain('background:var(--cs-series-2, #10b981)');
    expect(strip).toContain('height:6px');
    expect(strip).not.toContain('Infinity');

    const status = renderStatusStrip([{ status: 'good' }], { height: -5, gap: Number.NaN });
    expect(status).toContain('height:18px');
    expect(status).toContain('gap:2px');
  });

  // Failure mode: core distribution helpers return raw unsanitized colors, exposing Svelte style attributes to CSS injection.
  it('sanitizes segment and status colors at the core preset boundary', () => {
    const scaled = scaleSegments([
      { id: 'bad1', label: 'B1', value: 50, color: 'red;position:fixed' },
      { id: 'bad2', label: 'B2', value: 50, color: 'url(javascript:1)' }
    ]);
    for (const seg of scaled.segments) {
      expect(seg.color).not.toContain('position:fixed');
      expect(seg.color).not.toContain('url(');
    }

    const norm = normalizeDistribution([{ id: 'bad', label: 'B', value: 10, color: 'expression(evil())' }]);
    expect(norm.segments[0].color).not.toContain('expression(');

    expect(statusColor({ status: 'good', color: 'red;position:fixed' })).toBe('var(--cs-good, #078d4e)');
    expect(statusColor({ status: 'poor', color: 'url(x)' })).toBe('var(--cs-poor, #c93b3b)');
    expect(statusColor({ status: 'warn', color: 'var(--cs-series-4, #f59e0b)' })).toBe('var(--cs-series-4, #f59e0b)');
  });
});

describe('core/presets/sparkline extraction & standalone re-exports', () => {
  // Failure mode: extracted core computeSparkline diverges from standalone subpath or leaks unsafe stroke colors.
  it('computes identical sparkline geometry from core/presets/sparkline and sanitizes strokes', () => {
    expect(computeSparkline).toBe(coreComputeSparkline);
    expect(snapX).toBe(coreSnapX);

    const g = coreComputeSparkline({
      x: [new Date('2025-01-01T00:00:00Z'), '2025-01-02T00:00:00Z', new Date('2025-01-03T00:00:00Z')],
      values: [-10, 5, 20],
      comparison: [-5, 10, 15],
      splitIndex: 1,
      width: 100,
      height: 24
    });
    expect(g.e).toMatch(/^M[\d.]+ [\d.]+L[\d.]+ [\d.]+$/);
    expect(g.r).toMatch(/^M[\d.]+ [\d.]+L[\d.]+ [\d.]+$/);
    expect(g.c).toMatch(/^M[\d.]+ [\d.]+L[\d.]+ [\d.]+L[\d.]+ [\d.]+$/);
    expect(g.b).not.toBeNull();
    expect(coreSnapX([0, 10, 100], 12)).toBe(1);
    expect(coreSnapX([], 5)).toBe(-1);

    const svg = renderSparklineSVG({
      values: [1, 2, 3],
      stroke: 'red;background:url(evil)',
      comparisonStroke: 'expression(1)'
    });
    expect(svg).not.toContain('url(');
    expect(svg).not.toContain('expression(');
    expect(svg).toContain('stroke="var(--cs-series-1, #13acf0)"');
  });
});

describe('core sankey, treemap, trace, lineage, cohort, map, and gauge contracts', () => {
  // Failure mode: sankey palette drifts from theme.css (--cs-series-2 emitted #d94e28 instead of #10b981) or drops color resolution.
  it('resolves theme-synced node and link colors inside core/sankey with no #d94e28 series-2 drift', () => {
    const layout = layoutSankey(
      {
        nodes: [
          { id: 'a', label: 'A', color: 'url(javascript:1)' },
          { id: 'b', label: 'B' }
        ],
        links: [{ source: 'a', target: 'b', value: 10, color: 'expression(1)' }]
      },
      400,
      200
    );
    expect(layout.nodes[0].color).toBe('var(--cs-series-1, #13acf0)');
    expect(layout.nodes[1].color).toBe('var(--cs-series-2, #10b981)');
    expect(layout.links[0].color).toBe('var(--cs-series-1, #13acf0)');

    const svg = renderSankeySVG(
      {
        nodes: [{ id: 'a' }, { id: 'b' }],
        links: [{ source: 'a', target: 'b', value: 10 }]
      },
      400,
      200
    );
    expect(svg).toContain('var(--cs-series-2, #10b981)');
    expect(svg).not.toContain('#d94e28');
  });

  // Failure mode: core/treemap fails to resolve sanitized branch colors onto TreemapRect or breaks subpath re-exports.
  it('resolves branch and leaf colors inside core/treemap and re-exports helpers from subpath', () => {
    expect(subpathTreemapPalette).toBe(TREEMAP_PALETTE);
    expect(subpathResolveBranchColors).toBe(resolveBranchColors);
    expect(TREEMAP_PALETTE[0]).toBe('var(--cs-series-1, #13acf0)');
    expect(TREEMAP_PALETTE[1]).toBe('var(--cs-series-5, #2a6f97)');

    const layout = layoutTreemap(
      {
        id: 'root',
        children: [
          { id: 'b1', children: [{ id: 'l1', value: 60 }] },
          { id: 'b2', value: 40, color: 'url(evil)' }
        ]
      },
      200,
      100
    );
    const l1 = layout.nodes.find((n) => n.id === 'l1')!;
    const b2 = layout.nodes.find((n) => n.id === 'b2')!;
    expect(l1.color).toBe('var(--cs-series-1, #13acf0)');
    expect(b2.color).toBe('var(--cs-series-5, #2a6f97)');

    const svg = renderTreemapSVG({ id: 'root', children: [{ id: 'x', value: 10 }] }, 200, 100, {
      labelFontSize: Number.NaN,
      strokeWidth: -2
    });
    expect(svg).not.toContain('NaN');
    expect(svg).not.toContain('stroke-width="-2"');
  });

  // Failure mode: TRACE_KIND_COLORS drifts from theme.css or layoutTrace mis-sorts non-finite starts.
  it('uses theme-synced CSS vars for TRACE_KIND_COLORS and normalizes non-finite starts once', () => {
    expect(TRACE_KIND_COLORS.http).toBe('var(--cs-series-1, #13acf0)');
    expect(TRACE_KIND_COLORS.db).toBe('var(--cs-series-2, #10b981)');
    expect(TRACE_KIND_COLORS.view).toBe('var(--cs-series-3, #0d9488)');
    expect(TRACE_KIND_COLORS.internal).toBe('var(--cs-series-8, #475569)');
    expect(TRACE_KIND_COLORS.queue).toBe('var(--cs-warn, #f59e0b)');
    expect(TRACE_KIND_COLORS.error).toBe('var(--cs-poor, #c93b3b)');
    expect(traceSpanColor({ id: '1', label: 'db', kind: 'db', startMs: 0, durationMs: 1 })).toBe(
      'var(--cs-series-2, #10b981)'
    );

    const layout = layoutTrace([
      { id: 'b', label: 'B', startMs: 5, durationMs: 5 },
      { id: 'a', label: 'A', startMs: Number.NaN, durationMs: 2 }
    ]);
    expect(layout.rows.map((r) => r.span.id)).toEqual(['a', 'b']);
    expect(layout.minStartMs).toBe(0);
    expect(layout.totalMs).toBe(10);
  });

  // Failure mode: lineage --cs-axis fallback drifts from theme.css or lanePad is missing from LineageLayout.
  it('syncs LINEAGE_STATUS_COLORS with theme.css and exposes lanePad on LineageLayout', () => {
    expect(LINEAGE_STATUS_COLORS.historical).toBe('var(--cs-axis, #94a3b8)');
    expect(LINEAGE_STATUS_COLORS.winner).toBe('var(--cs-good, #078d4e)');

    const layout = layoutLineage(
      {
        stages: [{ id: 's1', label: 'S1' }],
        nodes: [{ id: 'n1', stage: 's1', title: 'N1', status: 'historical' }],
        edges: []
      },
      { pad: 14, colGap: 12 }
    );
    expect(layout.lanePad).toBe(3);

    const svg = renderLineageSVG(
      {
        stages: [{ id: 's1', label: 'S1' }],
        nodes: [{ id: 'n1', stage: 's1', title: 'N1', status: 'historical' }],
        edges: []
      },
      { pad: 14, colGap: 12 }
    );
    expect(svg).toContain('var(--cs-axis, #94a3b8)');
  });

  // Failure mode: non-finite gauge/cohort/map options leak NaN geometry or unsafe ramp colors.
  it('guards non-finite gauge options, invalid cohort sizes, and unsafe map ramp entries once', () => {
    const semi = computeSemiGauge(50, {
      min: Number.NaN,
      max: Number.POSITIVE_INFINITY,
      size: Number.NaN,
      strokeWidth: -4
    });
    expect(Number.isFinite(semi.width)).toBe(true);
    expect(Number.isFinite(semi.height)).toBe(true);
    expect(semi.track).not.toContain('NaN');
    expect(semi.fill).not.toContain('NaN');

    const ring = computeRingGauge(50, { max: Number.NaN, size: 0, strokeWidth: Number.NaN });
    expect(ring.width).toBe(88);
    expect(ring.track).not.toContain('NaN');

    const cohort = computeCohortSummary([
      { label: 'Bad', size: -10, values: [100, 50, 25] },
      { label: 'Good', size: 100, values: [80, 40] }
    ]);
    expect(cohort.totalSize).toBe(100);
    expect(cohort.colCount).toBe(3);
    expect(cohort.summary).toEqual([80, 40, null]);

    const mapLayout = layoutWorldMap({ '840': { n: 'US', d: 'M0 0L1 1Z' } }, [{ code: '840', value: 10 }], {
      ramp: ['url(javascript:1)']
    });
    expect(mapLayout.regions[0].color).not.toContain('url(');

    const phases = computePhaseLayout(
      [
        { id: 'dns', label: 'DNS', value: 20, color: 'red;position:fixed' },
        { id: 'tls', label: 'TLS', value: 30, color: 'url(javascript:1)' }
      ],
      {}
    );
    for (const r of phases.clean) {
      expect(r.color ?? '').not.toContain('position:fixed');
      expect(r.color ?? '').not.toContain('url(');
    }

    const bars = computeSparkBars({
      values: [10, 50, 90],
      width: 120,
      height: 24,
      thresholds: [{ value: 40, color: 'red;background:url(evil)' }]
    });
    for (const b of bars.bars) expect(b.color ?? '').not.toContain('url(');

    expect(cohortCellColors(50, Number.NaN)).toEqual({ background: '', color: '', ratio: 0 });
    const scatter = computeScatterLayout([
      { id: 'neg', label: 'Neg', x: 1, y: 2, radius: -5 },
      { id: 'nan', label: 'NaN', x: 2, y: 3, radius: Number.NaN }
    ]);
    expect(scatter.points.map((p) => p.radius)).toEqual([4.5, 4.5]);
  });
});
