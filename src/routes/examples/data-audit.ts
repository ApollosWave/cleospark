import type { SparkBarThreshold } from '$lib/core/presets/sparkline.js';
import type { BulletThreshold } from '$lib/svelte/charts/BulletNeedle.svelte';
import type { PhaseSegment } from '$lib/svelte/charts/PhaseBreakdown.svelte';

export interface AuditMiniCard {
  host: string;
  device: string;
  metric: string;
  before: string;
  status: string;
  statusTone: 'good' | 'warn' | 'poor';
  after: string;
  afterValue: number;
  unit: string;
  fix: string;
  phases: ReadonlyArray<PhaseSegment>;
}

export const HERO_PHASE_AUDIT = {
  route: 'storefront.example/products/oak-dining-table',
  device: 'desktop',
  metric: 'Largest Contentful Paint',
  tag: 'LCP',
  before: '2.35 s',
  after: '1.72 s',
  afterValue: 1.72,
  afterLabel: 'Defer A/B testing scripts',
  phases: [
    { id: 'ttfb', label: 'TTFB', value: 0.14, tone: 'hollow' },
    { id: 'load-delay', label: 'Load delay', value: 0.31, tone: 'line' },
    { id: 'load-dur', label: 'Load duration', value: 1.15, tone: 'solid' },
    { id: 'render-delay', label: 'Render delay', value: 0.75, tone: 'muted' }
  ] satisfies ReadonlyArray<PhaseSegment>
};

export const COMPACT_PHASE_AUDITS: ReadonlyArray<AuditMiniCard> = [
  {
    host: 'storefront.example',
    device: 'desktop',
    metric: 'LCP',
    before: '3.84 s',
    status: 'Needs work',
    statusTone: 'warn',
    after: '1.79 s',
    afterValue: 1.79,
    unit: 's',
    fix: 'Preload the primary product image',
    phases: [
      { id: 'ttfb', label: 'TTFB', value: 0.16, tone: 'hollow' },
      { id: 'delay', label: 'Load delay', value: 1.24, tone: 'line' },
      { id: 'dur', label: 'Load duration', value: 2.44, tone: 'solid' }
    ]
  },
  {
    host: 'checkout.example',
    device: 'desktop',
    metric: 'CLS',
    before: '0.28',
    status: 'Poor',
    statusTone: 'poor',
    after: '0.01',
    afterValue: 0.01,
    unit: '',
    fix: 'Reserve promo banner height before hydration',
    phases: [{ id: 'shift', label: 'Layout shift', value: 0.28, tone: 'muted' }]
  },
  {
    host: 'docs.example',
    device: 'desktop',
    metric: 'LCP',
    before: '2.48 s',
    status: 'Good',
    statusTone: 'good',
    after: '2.14 s',
    afterValue: 2.14,
    unit: 's',
    fix: 'Remove unused display font preloads',
    phases: [
      { id: 'ttfb', label: 'TTFB', value: 0.22, tone: 'hollow' },
      { id: 'render', label: 'Render delay', value: 2.26, tone: 'muted' }
    ]
  }
];

export const MONTHS_12: ReadonlyArray<string> = [
  'Feb 2025',
  'Mar 2025',
  'Apr 2025',
  'May 2025',
  'Jun 2025',
  'Jul 2025',
  'Aug 2025',
  'Sep 2025',
  'Oct 2025',
  'Nov 2025',
  'Dec 2025',
  'Jan 2026'
];

export const LCP_THRESHOLDS: ReadonlyArray<SparkBarThreshold & BulletThreshold> = [
  { value: 2.5, color: 'var(--cs-good, #1e8e5a)', label: 'Good' },
  { value: 4.0, color: 'var(--cs-warn, #f59e0b)', label: 'Needs work' },
  { value: Infinity, color: 'var(--cs-poor, #c93b3b)', label: 'Poor' }
];

export const INP_THRESHOLDS: ReadonlyArray<SparkBarThreshold & BulletThreshold> = [
  { value: 200, color: 'var(--cs-good, #1e8e5a)', label: 'Good' },
  { value: 500, color: 'var(--cs-warn, #f59e0b)', label: 'Needs work' },
  { value: Infinity, color: 'var(--cs-poor, #c93b3b)', label: 'Poor' }
];

export const CLS_THRESHOLDS: ReadonlyArray<SparkBarThreshold & BulletThreshold> = [
  { value: 0.1, color: 'var(--cs-good, #1e8e5a)', label: 'Good' },
  { value: 0.25, color: 'var(--cs-warn, #f59e0b)', label: 'Needs work' },
  { value: Infinity, color: 'var(--cs-poor, #c93b3b)', label: 'Poor' }
];

export interface SiteMetricRow {
  name: string;
  host: string;
  lcp: ReadonlyArray<number>;
  inp: ReadonlyArray<number>;
  cls: ReadonlyArray<number>;
}

export const SITE_SPARK_ROWS: ReadonlyArray<SiteMetricRow> = [
  {
    name: 'Storefront',
    host: 'storefront.example',
    lcp: [2.8, 2.6, 2.9, 2.7, 2.8, 2.9, 2.8, 3.1, 2.6, 2.5, 2.6, 2.7],
    inp: [165, 100, 115, 110, 112, 118, 120, 155, 125, 122, 118, 100],
    cls: [0.01, 0.08, 0.08, 0.01, 0.01, 0.01, 0.01, 0.01, 0.09, 0.01, 0.08, 0.05]
  },
  {
    name: 'Media Stream',
    host: 'media.example',
    lcp: [3.1, 3.2, 3.3, 3.5, 3.6, 3.8, 4.1, 3.9, 3.7, 3.8, 3.6, 3.5],
    inp: [105, 115, 120, 112, 128, 118, 132, 145, 110, 210, 240, 250],
    cls: [0.02, 0.01, 0.01, 0.01, 0.01, 0.01, 0.02, 0.01, 0.01, 0.01, 0.01, 0.0]
  },
  {
    name: 'Daily Journal',
    host: 'journal.example',
    lcp: [2.1, 2.0, 2.1, 2.2, 2.7, 2.2, 2.1, 2.0, 1.9, 2.0, 1.9, 1.9],
    inp: [88, 92, 90, 95, 130, 88, 92, 85, 90, 82, 80, 75],
    cls: [0.16, 0.16, 0.15, 0.14, 0.16, 0.16, 0.21, 0.15, 0.14, 0.16, 0.15, 0.15]
  },
  {
    name: 'Catalog Hub',
    host: 'catalog.example',
    lcp: [1.1, 0.9, 1.0, 1.1, 0.9, 0.9, 0.8, 0.8, 0.7, 0.6, 0.5, 0.5],
    inp: [60, 58, 62, 55, 58, 60, 62, 56, 54, 52, 50, 50],
    cls: [0.01, 0.0, 0.0, 0.0, 0.01, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0]
  },
  {
    name: 'Developer Docs',
    host: 'docs.example',
    lcp: [1.8, 1.7, 1.6, 1.5, 1.4, 1.4, 1.3, 1.3, 1.2, 1.2, 1.1, 1.1],
    inp: [68, 64, 66, 62, 60, 58, 56, 55, 54, 52, 50, 50],
    cls: [0.01, 0.01, 0.01, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0]
  }
];

export interface PageNeedleRow {
  path: string;
  lcp: number | null;
  inp: number | null;
  cls: number | null;
  pass: boolean;
}

export const PAGE_NEEDLE_ROWS: ReadonlyArray<PageNeedleRow> = [
  { path: '/', lcp: 1.5, inp: 85, cls: 0.02, pass: true },
  { path: '/products/oak-table', lcp: 3.7, inp: 78, cls: 0.11, pass: false },
  { path: '/products/linen-chair', lcp: 3.3, inp: null, cls: 0.18, pass: false },
  { path: '/collections/living', lcp: 3.9, inp: 141, cls: 0.18, pass: false },
  { path: '/collections/lighting', lcp: 3.8, inp: null, cls: 0.18, pass: false },
  { path: '/search', lcp: 4.2, inp: 96, cls: 0.17, pass: false },
  { path: '/docs/getting-started', lcp: 1.7, inp: null, cls: 0.04, pass: true },
  { path: '/docs/api', lcp: 1.4, inp: 117, cls: 0.01, pass: true },
  { path: '/checkout/shipping', lcp: 1.8, inp: 351, cls: 0.03, pass: false },
  { path: '/account/orders', lcp: 1.9, inp: 61, cls: 0.0, pass: true }
];

export interface HistogramSample {
  bins: ReadonlyArray<{ height: number; tone: 'good' | 'warn' | 'poor' }>;
  p75Pct: number;
  goodPct: number;
  warnPct: number;
  poorPct: number;
  ticks: readonly [string, string, string, string];
  goodRule: string;
  poorRule: string;
}

const HIST_CONFIGS = {
  lcp: {
    good: 2.5,
    poor: 4.0,
    max: 6.0,
    ticks: ['0s', '2.5s', '4.0s', '6.0s'] as const,
    goodRule: '< 2.5s',
    poorRule: '≥ 4.0s'
  },
  inp: {
    good: 200,
    poor: 500,
    max: 775,
    ticks: ['0ms', '200ms', '500ms', '775ms'] as const,
    goodRule: '< 200ms',
    poorRule: '≥ 500ms'
  },
  cls: {
    good: 0.1,
    poor: 0.25,
    max: 0.4,
    ticks: ['0', '0.1', '0.25', '0.4'] as const,
    goodRule: '< 0.1',
    poorRule: '≥ 0.25'
  }
} as const;

/** Synthesizes a plausible right-skewed distribution histogram matching a given p75 value. */
export function buildHistogram(kind: 'lcp' | 'inp' | 'cls', p75: number): HistogramSample {
  const cfg = HIST_CONFIGS[kind];

  const count = 20;
  const peak = Math.max(cfg.max * 0.06, p75 * 0.62);
  const spread = Math.max(cfg.max * 0.08, p75 * 0.42);
  const raw: number[] = [];
  let sum = 0;
  let goodSum = 0;
  let warnSum = 0;

  for (let i = 0; i < count; i++) {
    const mid = ((i + 0.5) / count) * cfg.max;
    const z = (mid - peak) / spread;
    const w = Math.exp(-0.5 * z * z) + (i === count - 1 ? 0.09 : 0.04 / (1 + i * 0.25));
    raw.push(w);
    sum += w;
    if (mid < cfg.good) goodSum += w;
    else if (mid < cfg.poor) warnSum += w;
  }

  const maxH = Math.max(...raw, 1e-6);
  const bins = raw.map((w, i) => {
    const mid = ((i + 0.5) / count) * cfg.max;
    const tone: 'good' | 'warn' | 'poor' = mid < cfg.good ? 'good' : mid < cfg.poor ? 'warn' : 'poor';
    return { height: Math.max(4, Math.round((w / maxH) * 100)), tone };
  });

  const goodPct = Math.round((goodSum / sum) * 1000) / 10;
  const warnPct = Math.round((warnSum / sum) * 1000) / 10;
  const poorPct = Math.max(0, Math.round((100 - goodPct - warnPct) * 10) / 10);
  const p75Pct = Math.max(4, Math.min(96, (p75 / cfg.max) * 100));

  return { bins, p75Pct, goodPct, warnPct, poorPct, ticks: cfg.ticks, goodRule: cfg.goodRule, poorRule: cfg.poorRule };
}
