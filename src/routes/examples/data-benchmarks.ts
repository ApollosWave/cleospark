import type { ScatterPoint } from '$lib/core/pareto.js';
import type { RadarAxis, RadarSeries } from '$lib/core/radar.js';
import type { ColumnarData } from '$lib/core/types.js';

export type LicenseTag = 'proprietary' | 'open-restricted' | 'open';

export interface BenchmarkModel {
  id: string;
  label: string;
  lab: string;
  badge: string;
  labColor: string;
  license: LicenseTag;
  score: number;
  noPublicApi?: boolean;
  /** Token cost breakdown (USD per task): [input, cacheHit, cacheWrite, reasoning, answer] */
  costs: readonly [number, number, number, number, number];
}

export const LICENSE_COLORS: Readonly<Record<LicenseTag, { label: string; color: string }>> = {
  proprietary: { label: 'Proprietary', color: '#1e293b' },
  'open-restricted': { label: 'Open Weights (Restricted)', color: '#2a6f97' },
  open: { label: 'Open Weights', color: '#13acf0' }
};

export const BENCHMARK_MODELS: ReadonlyArray<BenchmarkModel> = [
  {
    id: 'cinder-5',
    label: 'Cinder 5.2',
    lab: 'Cinder Lab',
    badge: 'C',
    labColor: '#c27456',
    license: 'proprietary',
    score: 62,
    costs: [0.42, 4.14, 8.79, 8.92, 4.36]
  },
  {
    id: 'atlas-6',
    label: 'Atlas 6.3',
    lab: 'Atlas AI',
    badge: 'A',
    labColor: '#1e293b',
    license: 'proprietary',
    score: 61,
    costs: [0.18, 0.96, 1.0, 3.69, 2.23]
  },
  {
    id: 'sol-4',
    label: 'Sol 4 Pro',
    lab: 'Sol Systems',
    badge: 'S',
    labColor: '#10b981',
    license: 'proprietary',
    score: 59,
    costs: [0.15, 0.72, 1.48, 2.01, 3.1]
  },
  {
    id: 'cinder-op',
    label: 'Cinder Core',
    lab: 'Cinder Lab',
    badge: 'C',
    labColor: '#c27456',
    license: 'proprietary',
    score: 55,
    costs: [0.22, 1.15, 5.99, 2.16, 2.7]
  },
  {
    id: 'sol-carb',
    label: 'Sol Fast',
    lab: 'Sol Systems',
    badge: 'S',
    labColor: '#10b981',
    license: 'proprietary',
    score: 55,
    costs: [0.12, 0.65, 1.94, 2.38, 3.71]
  },
  {
    id: 'atlas-5',
    label: 'Atlas 6.2',
    lab: 'Atlas AI',
    badge: 'A',
    labColor: '#1e293b',
    license: 'proprietary',
    score: 54,
    costs: [0.06, 0.14, 0.24, 0.36, 0.34]
  },
  {
    id: 'cinder-son',
    label: 'Cinder Lite',
    lab: 'Cinder Lab',
    badge: 'C',
    labColor: '#c27456',
    license: 'proprietary',
    score: 52,
    costs: [0.2, 1.03, 5.98, 2.8, 2.24]
  },
  {
    id: 'atlas-t',
    label: 'Atlas Terra',
    lab: 'Atlas AI',
    badge: 'A',
    labColor: '#1e293b',
    license: 'proprietary',
    score: 47,
    costs: [0.05, 0.13, 0.22, 0.34, 0.34]
  },
  {
    id: 'vega-full',
    label: 'Vega Full',
    lab: 'Vega Open',
    badge: 'V',
    labColor: '#0284c7',
    license: 'open-restricted',
    score: 46,
    noPublicApi: true,
    costs: [0.14, 0.56, 1.25, 2.18, 2.09]
  },
  {
    id: 'kestrel-3',
    label: 'Kestrel 3.1',
    lab: 'Kestrel',
    badge: 'K',
    labColor: '#0d9488',
    license: 'open-restricted',
    score: 43,
    costs: [0.1, 0.38, 0.92, 1.85, 1.34]
  },
  {
    id: 'helios-4',
    label: 'Helios M4',
    lab: 'Helios',
    badge: 'H',
    labColor: '#d94e28',
    license: 'proprietary',
    score: 43,
    costs: [0.08, 0.22, 0.42, 0.64, 0.55]
  },
  {
    id: 'amber-max',
    label: 'Amber Max',
    lab: 'Amber Cloud',
    badge: 'M',
    labColor: '#f59e0b',
    license: 'proprietary',
    score: 39,
    costs: [0.12, 0.36, 0.72, 1.32, 1.2]
  },
  {
    id: 'deep-v4',
    label: 'Fjord V4.1',
    lab: 'Fjord Open',
    badge: 'F',
    labColor: '#13acf0',
    license: 'open',
    score: 38,
    costs: [0.04, 0.11, 0.2, 0.33, 0.29]
  },
  {
    id: 'slate-5',
    label: 'Slate 5.4',
    lab: 'Slate Research',
    badge: 'L',
    labColor: '#475569',
    license: 'open',
    score: 37,
    costs: [0.16, 0.48, 1.12, 2.36, 1.68]
  },
  {
    id: 'north-5',
    label: 'North 5 Flash',
    lab: 'North Labs',
    badge: 'N',
    labColor: '#c93b3b',
    license: 'open-restricted',
    score: 35,
    costs: [0.04, 0.12, 0.21, 0.34, 0.28]
  },
  {
    id: 'beam-1',
    label: 'Beam 1.0',
    lab: 'Beam Open',
    badge: 'B',
    labColor: '#078d4e',
    license: 'open',
    score: 24,
    costs: [0.02, 0.05, 0.09, 0.14, 0.11]
  }
];

export const INDEX_BAR_DATA: ColumnarData = {
  x: BENCHMARK_MODELS.map((m) => m.label),
  series: [{ id: 'index', label: 'Quality Index', y: BENCHMARK_MODELS.map((m) => m.score) }]
};

const COST_SORTED = [...BENCHMARK_MODELS].sort(
  (a, b) => a.costs.reduce((s, v) => s + v, 0) - b.costs.reduce((s, v) => s + v, 0)
);

export const COST_MODELS = COST_SORTED;

export const COST_BAR_DATA: ColumnarData = {
  x: COST_SORTED.map((m) => m.label),
  series: [
    { id: 'input', label: 'Input', y: COST_SORTED.map((m) => m.costs[0]) },
    { id: 'cache-hit', label: 'Cache Hit', y: COST_SORTED.map((m) => m.costs[1]) },
    { id: 'cache-write', label: 'Cache Write', y: COST_SORTED.map((m) => m.costs[2]) },
    { id: 'reasoning', label: 'Reasoning', y: COST_SORTED.map((m) => m.costs[3]) },
    { id: 'answer', label: 'Answer', y: COST_SORTED.map((m) => m.costs[4]) }
  ]
};

export const SCATTER_BENCHMARK_POINTS: ReadonlyArray<ScatterPoint> = [
  { id: 'beam-mini', label: 'Beam 1.0 (mini)', x: 0.05, y: 16, group: 'Beam Open', color: '#078d4e' },
  { id: 'fjord-mini', label: 'Fjord 4.1 (low)', x: 0.07, y: 22, group: 'Fjord Open', color: '#13acf0' },
  {
    id: 'atlas-t-low',
    label: 'Atlas Terra (low)',
    x: 0.08,
    y: 25,
    group: 'Atlas AI',
    family: 'Atlas Terra',
    color: '#1e293b'
  },
  { id: 'vega-ember', label: 'Vega Ember 1.1', x: 0.09, y: 37, group: 'Vega Open', color: '#0284c7' },
  {
    id: 'atlas-t-med',
    label: 'Atlas Terra (med)',
    x: 0.21,
    y: 34,
    group: 'Atlas AI',
    family: 'Atlas Terra',
    color: '#1e293b'
  },
  {
    id: 'atlas-t-hi',
    label: 'Atlas Terra (high)',
    x: 0.31,
    y: 38,
    group: 'Atlas AI',
    family: 'Atlas Terra',
    color: '#1e293b'
  },
  { id: 'beam-1', label: 'Beam 1.0', x: 0.41, y: 24, group: 'Beam Open', color: '#078d4e' },
  {
    id: 'atlas-s-med',
    label: 'Atlas 6.2 (med)',
    x: 0.47,
    y: 48,
    group: 'Atlas AI',
    family: 'Atlas 6.2',
    color: '#1e293b'
  },
  {
    id: 'atlas-t-xh',
    label: 'Atlas Terra (xhigh)',
    x: 0.45,
    y: 41,
    group: 'Atlas AI',
    family: 'Atlas Terra',
    color: '#1e293b'
  },
  {
    id: 'atlas-s-hi',
    label: 'Atlas 6.2 (high)',
    x: 0.64,
    y: 51,
    group: 'Atlas AI',
    family: 'Atlas 6.2',
    color: '#1e293b'
  },
  {
    id: 'atlas-s-xh',
    label: 'Atlas 6.2 (xhigh)',
    x: 0.72,
    y: 52,
    group: 'Atlas AI',
    family: 'Atlas 6.2',
    color: '#1e293b'
  },
  { id: 'fjord-v4', label: 'Fjord V4.1', x: 0.97, y: 38, group: 'Fjord Open', color: '#13acf0' },
  {
    id: 'atlas-t-max',
    label: 'Atlas Terra (max)',
    x: 1.08,
    y: 47,
    group: 'Atlas AI',
    family: 'Atlas Terra',
    color: '#1e293b'
  },
  {
    id: 'atlas-s-max',
    label: 'Atlas 6.2 (max)',
    x: 1.14,
    y: 54,
    group: 'Atlas AI',
    family: 'Atlas 6.2',
    color: '#1e293b'
  },
  { id: 'helios-4', label: 'Helios M4', x: 1.91, y: 43, group: 'Helios', color: '#d94e28' },
  { id: 'sol-mini', label: 'Sol 4 (med)', x: 2.4, y: 57, group: 'Sol Systems', family: 'Sol 4', color: '#10b981' },
  { id: 'amber-max', label: 'Amber Max', x: 3.72, y: 39, group: 'Amber Cloud', color: '#f59e0b' },
  { id: 'kestrel-3', label: 'Kestrel 3.1', x: 4.59, y: 43, group: 'Kestrel', color: '#0d9488' },
  { id: 'slate-5', label: 'Slate 5.4', x: 5.8, y: 37, group: 'Slate Research', color: '#475569' },
  { id: 'sol-4', label: 'Sol 4 Pro', x: 7.46, y: 59, group: 'Sol Systems', family: 'Sol 4', color: '#10b981' },
  { id: 'atlas-6', label: 'Atlas 6.3', x: 8.06, y: 61, group: 'Atlas AI', family: 'Atlas 6.3', color: '#1e293b' },
  { id: 'sol-fast', label: 'Sol Fast', x: 8.8, y: 55, group: 'Sol Systems', family: 'Sol 4', color: '#10b981' },
  { id: 'cinder-op', label: 'Cinder Core', x: 12.22, y: 55, group: 'Cinder Lab', family: 'Cinder 5', color: '#c27456' },
  {
    id: 'cinder-son',
    label: 'Cinder Lite',
    x: 12.25,
    y: 52,
    group: 'Cinder Lab',
    family: 'Cinder 5',
    color: '#c27456'
  },
  { id: 'cinder-5', label: 'Cinder 5.2', x: 26.63, y: 62, group: 'Cinder Lab', family: 'Cinder 5', color: '#c27456' }
];

export const RADAR_AXES: ReadonlyArray<RadarAxis> = [
  { id: 'clarity', label: 'Clarity' },
  { id: 'structure', label: 'Structure' },
  { id: 'depth', label: 'Depth' },
  { id: 'honesty', label: 'Honesty' },
  { id: 'warmth', label: 'Warmth' },
  { id: 'firmness', label: 'Firmness' },
  { id: 'creativity', label: 'Creativity' },
  { id: 'conciseness', label: 'Conciseness' }
];

export const RADAR_MODELS: ReadonlyArray<RadarSeries> = [
  { id: 'sol-4', label: 'Sol 4 Pro', color: '#10b981', values: [88, 76, 86, 56, 84, 34, 78, 72] },
  { id: 'cinder-5', label: 'Cinder 5.2', color: '#c27456', values: [82, 84, 79, 88, 76, 62, 85, 68] },
  { id: 'atlas-6', label: 'Atlas 6.3', color: '#1e293b', values: [78, 91, 88, 74, 52, 81, 66, 79] },
  { id: 'atlas-5', label: 'Atlas 6.2', color: '#334155', values: [72, 85, 81, 69, 48, 77, 61, 82] },
  { id: 'sol-fast', label: 'Sol Fast', color: '#0d9488', values: [80, 74, 75, 64, 78, 42, 72, 76] },
  { id: 'cinder-op', label: 'Cinder Core', color: '#d97757', values: [79, 80, 77, 84, 81, 58, 88, 63] },
  { id: 'vega-full', label: 'Vega Full', color: '#0284c7', values: [68, 72, 74, 62, 69, 64, 75, 58] },
  { id: 'kestrel-3', label: 'Kestrel 3.1', color: '#13acf0', values: [74, 69, 71, 67, 62, 71, 68, 74] },
  { id: 'helios-4', label: 'Helios M4', color: '#d94e28', values: [66, 64, 68, 59, 74, 55, 81, 61] },
  { id: 'amber-max', label: 'Amber Max', color: '#f59e0b', values: [62, 71, 65, 63, 66, 69, 59, 67] },
  { id: 'fjord-v4', label: 'Fjord V4.1', color: '#2a6f97', values: [71, 78, 76, 72, 49, 74, 63, 84] },
  { id: 'slate-5', label: 'Slate 5.4', color: '#475569', values: [64, 73, 69, 76, 44, 79, 54, 86] },
  { id: 'north-5', label: 'North 5 Flash', color: '#c93b3b', values: [69, 66, 63, 68, 58, 66, 73, 71] },
  { id: 'beam-1', label: 'Beam 1.0', color: '#078d4e', values: [61, 62, 58, 71, 55, 62, 57, 78] }
];
