import type { TraceSpan } from '$lib/core/presets/trace.js';
import type { AnnotationSpec, ColumnarData, SankeyData, ThresholdSpec } from '$lib/core/types.js';

export const sankeyData: SankeyData = {
  nodes: [
    { id: 'search', label: 'Search' },
    { id: 'direct', label: 'Direct' },
    { id: 'email', label: 'Email' },
    { id: 'landing', label: 'Landing' },
    { id: 'docs', label: 'Docs' },
    { id: 'trial', label: 'Trial' },
    { id: 'bounce', label: 'Exit' },
    { id: 'paid', label: 'Paid' }
  ],
  links: [
    { source: 'search', target: 'landing', value: 420 },
    { source: 'search', target: 'docs', value: 210 },
    { source: 'direct', target: 'landing', value: 310 },
    { source: 'email', target: 'landing', value: 180 },
    { source: 'email', target: 'docs', value: 90 },
    { source: 'landing', target: 'trial', value: 340 },
    { source: 'landing', target: 'bounce', value: 570 },
    { source: 'docs', target: 'trial', value: 160 },
    { source: 'docs', target: 'bounce', value: 140 },
    { source: 'trial', target: 'paid', value: 190 },
    { source: 'trial', target: 'bounce', value: 310 }
  ]
};

export const telemetryData: ColumnarData = {
  x: Array.from({ length: 20 }, (_, i) => (i + 1) * 1000),
  series: [
    {
      id: 'loss',
      label: 'Validation loss',
      color: '#13acf0',
      y: [
        2.42,
        2.08,
        1.84,
        1.62,
        1.49,
        1.38,
        null,
        1.24,
        1.19,
        1.14,
        1.31,
        1.09,
        1.04,
        1.01,
        null,
        0.96,
        0.93,
        0.91,
        0.89,
        0.87
      ]
    },
    {
      id: 'baseline',
      label: 'Baseline',
      color: '#64748b',
      dashed: true,
      y: [
        2.42, 2.18, 1.98, 1.81, 1.68, 1.56, 1.46, 1.39, 1.33, 1.28, 1.24, 1.2, 1.17, 1.14, 1.11, 1.09, 1.07, 1.05, 1.03,
        1.02
      ]
    }
  ]
};

export const telemetryAnnotations: ReadonlyArray<AnnotationSpec> = [
  { kind: 'horizontal', value: 1.0, label: 'Target 1.0000', color: '#1e8e5a', style: 'dashed' },
  { kind: 'vertical', x: 6000, label: 'LR decay', color: '#d9822b', style: 'dashed' },
  { kind: 'vertical', x: 6500, label: 'Eval check', color: '#2a6f97', style: 'dashed' },
  { kind: 'vertical', x: 11000, label: 'Spike', color: '#c93b3b', style: 'solid' }
];

export const telemetryThresholds: ReadonlyArray<ThresholdSpec> = [
  {
    value: 1.0,
    direction: 'below',
    color: '#1e8e5a',
    classifyBand: (v, prev, series) =>
      series.id !== 'loss'
        ? (series.color ?? '#64748b')
        : prev !== null && v - prev > 0.1
          ? '#c93b3b'
          : v <= 1.0
            ? '#1e8e5a'
            : '#2a6f97'
  }
];

export const traceSpans: ReadonlyArray<TraceSpan> = [
  { id: 'req', label: 'GET /api/orders/1042', kind: 'http_server', startMs: 0, durationMs: 8.09, status: 200 },
  { id: 'q1', parentId: 'req', label: 'Account lookup', kind: 'internal', startMs: 0.5, durationMs: 0.71 },
  {
    id: 'db1',
    parentId: 'q1',
    label: 'SELECT accounts',
    kind: 'db',
    startMs: 0.56,
    durationMs: 0.57,
    meta: 'SELECT * FROM accounts WHERE id = $1'
  },
  {
    id: 'db2',
    parentId: 'req',
    label: 'SELECT cache_entries',
    kind: 'db',
    startMs: 1.82,
    durationMs: 0.47,
    meta: 'SELECT key, value FROM cache_entries WHERE key = $1'
  },
  {
    id: 'db3',
    parentId: 'req',
    label: 'SELECT order_items',
    kind: 'db',
    startMs: 2.49,
    durationMs: 0.5,
    meta: 'SELECT * FROM order_items WHERE order_id = $1'
  },
  { id: 'v1', parentId: 'req', label: 'render_template.view', kind: 'view', startMs: 5.05, durationMs: 2.77 },
  { id: 'q2', parentId: 'v1', label: 'Settings lookup', kind: 'internal', startMs: 5.2, durationMs: 0.91 },
  {
    id: 'db4',
    parentId: 'q2',
    label: 'SELECT settings',
    kind: 'db',
    startMs: 5.28,
    durationMs: 0.8,
    meta: 'SELECT * FROM settings WHERE account_id = $1'
  }
];

export const worldMapData = [
  { code: '840', value: 4820 },
  { code: '276', value: 2310 },
  { code: '826', value: 1940 },
  { code: '250', value: 1420 },
  { code: '392', value: 1680 },
  { code: '124', value: 1590 },
  { code: '076', value: 1180 },
  { code: '036', value: 940 },
  { code: '356', value: 2150 },
  { code: '528', value: 860 },
  { code: '724', value: 790 },
  { code: '380', value: 680 },
  { code: '752', value: 520 },
  { code: '616', value: 610 },
  { code: '410', value: 1120 },
  { code: '484', value: 830 },
  { code: '032', value: 410 },
  { code: '710', value: 390 }
];

export const forecastLineData: ColumnarData = {
  x: Array.from({ length: 14 }, (_, i) => i + 1),
  series: [
    {
      id: 'orders',
      label: 'Daily revenue',
      color: '#13acf0',
      curve: 'monotone',
      forecastFrom: 9,
      bandLabel: '90% forecast range',
      y: [112, 118, 121, 117, 126, 134, 138, 142, 149, 154, 161, 166, 173, 179],
      bandLower: [null, null, null, null, null, null, null, null, null, 154, 151, 150, 152, 154],
      bandUpper: [null, null, null, null, null, null, null, null, null, 154, 171, 182, 194, 204]
    }
  ]
};

export const relationalGapData: ColumnarData = {
  x: Array.from({ length: 14 }, (_, i) => i + 1),
  series: [
    {
      id: 'p50',
      label: 'Median latency (ms)',
      color: '#0d9488',
      curve: 'monotone',
      bandLabel: 'p25 to p75',
      y: [142, 138, 151, 148, null, null, 162, null, 145, 139, 134, 141, 137, 132],
      bandLower: [112, 108, 118, 115, null, null, 130, null, 114, 109, 106, 110, 107, 104],
      bandUpper: [184, 179, 196, 192, null, null, 208, null, 188, 180, 174, 185, 178, 171]
    }
  ]
};

export const steepFunnelStages = [
  { id: 'impressions', label: 'Impressions', value: 120000, delta: 12 },
  { id: 'visits', label: 'Product visits', value: 18400, delta: 6 },
  { id: 'cart', label: 'Added to cart', value: 2150, delta: -4 },
  { id: 'orders', label: 'Completed orders', value: 185, delta: 9 }
] as const;
