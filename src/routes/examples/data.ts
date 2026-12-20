import type { ColumnarData, DistributionSegment, ThresholdSpec, ZoneSpec } from '$lib/core/types.js';

import { days14 } from './formatters.js';

export interface GaugeDemoConfig {
  label: string;
  value: number;
  spikeValue: number;
  min: number;
  max: number;
  unit: string;
  thresholds: { warn: number; poor: number };
  segments: ReadonlyArray<DistributionSegment>;
  markerPct: number;
  markerLabel: string;
  spikeMarkerLabel: string;
}

const seeded = (seed: number): (() => number) => {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
};

const COUNTRY_SEEDS = (
  'Switzerland,Sweden,Japan,Norway,Iceland,Canada,France,Italy,Spain,Australia,New Zealand,Netherlands,' +
  'Germany,Austria,Finland,Denmark,Ireland,Belgium,Portugal,Greece,South Korea,Singapore,United Kingdom,' +
  'United States,Chile,Costa Rica,Uruguay,Argentina,Brazil,Mexico,Colombia,Peru,Trinidad and Tobago,' +
  'Poland,Czechia,Croatia,Slovenia,Estonia,Latvia,Lithuania,Romania,Bulgaria,Hungary,Turkey,Morocco,' +
  'Tunisia,Egypt,Jordan,Thailand,Vietnam,Malaysia,Indonesia,Philippines,India,Sri Lanka,Bangladesh,' +
  'Nepal,Kenya,Ghana,Senegal,Tanzania,Ethiopia,Rwanda,Cambodia'
).split(',');

const spX = Array.from({ length: 61 }, (_, i) => 1960 + i);
const spRng = seeded(42);
export const spaghettiData: ColumnarData = {
  x: spX,
  series: Array.from({ length: 180 }, (_, i) => {
    const start = 30 + spRng() * 43;
    const end = Math.min(85, Math.max(start + 10, 56 + spRng() * 28));
    const curvePow = 0.72 + spRng() * 0.45;
    const dipYear = i === 62 ? 1994 : i === 63 ? 1977 : i === 120 ? 1988 : -1;
    const dipDepth = dipYear > 0 ? 18 + spRng() * 14 : 0;
    const name =
      i < COUNTRY_SEEDS.length ? COUNTRY_SEEDS[i] : `Region ${String(i - COUNTRY_SEEDS.length + 1).padStart(3, '0')}`;
    return {
      id: `region-${i + 1}`,
      label: name,
      y: spX.map((yr, j) => {
        const t = j / 60;
        let val = start + (end - start) * Math.pow(t, curvePow) + Math.sin(j * 0.25 + i) * 0.35;
        if (dipYear > 0) val -= dipDepth * Math.exp(-Math.pow((yr - dipYear) / 4.2, 2));
        return Number(Math.max(18, val).toFixed(2));
      }),
      color: '#13acf0'
    };
  })
};

const buckets = [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6];
const mkCombo = (sessions: number[], conv: number[]): ColumnarData => ({
  x: buckets,
  series: [
    {
      id: 'sessions',
      label: 'Sessions',
      kind: 'bar',
      yAxisId: 'left',
      color: '#13acf0',
      fillOpacity: 0.5,
      y: sessions
    },
    {
      id: 'conv',
      label: 'Conversion (%)',
      kind: 'line',
      curve: 'monotone',
      showPoints: 'never',
      strokeWidth: 2.4,
      yAxisId: 'right',
      color: '#0d9488',
      y: conv
    }
  ]
});

export const dualYComboSegments: Record<'all' | 'mobile' | 'desktop', ColumnarData> = {
  all: mkCombo(
    [420, 1250, 2180, 2640, 2120, 1650, 1180, 820, 560, 390, 240, 160],
    [4.2, 4.0, 3.8, 3.5, 3.1, 2.6, 2.2, 1.9, 1.6, 1.4, 1.2, 1.1]
  ),
  mobile: mkCombo(
    [180, 620, 1190, 1680, 1920, 1740, 1380, 1020, 740, 520, 340, 230],
    [3.6, 3.4, 3.1, 2.8, 2.4, 2.0, 1.7, 1.4, 1.1, 0.9, 0.8, 0.7]
  ),
  desktop: mkCombo(
    [680, 1890, 2410, 1720, 1080, 640, 390, 240, 160, 110, 75, 50],
    [4.9, 4.7, 4.4, 4.0, 3.6, 3.1, 2.7, 2.4, 2.1, 1.9, 1.7, 1.5]
  )
};

export const speedZones: ReadonlyArray<ZoneSpec> = [
  { from: 0, to: 2.75, axis: 'x', color: '#10b981', label: 'Fast zone (< 2.5s)', opacity: 0.06 },
  { from: 3.75, to: 6.5, axis: 'x', color: '#f59e0b', label: 'Slow zone (> 4.0s)', opacity: 0.065 }
];

export const stackedAreaData: ColumnarData = {
  x: days14,
  series: [
    {
      id: 'ttfb',
      label: 'Server wait (s)',
      y: [0.14, 0.16, 0.15, 0.19, 0.18, 0.17, 0.2, 0.16, 0.15, 0.17, 0.18, 0.14, 0.15, 0.16],
      color: '#13acf0'
    },
    {
      id: 'rld',
      label: 'Resource load (s)',
      y: [0.12, 0.14, 0.13, 0.16, 0.15, 0.14, 0.17, 0.13, 0.12, 0.14, 0.15, 0.12, 0.13, 0.14],
      color: '#10b981'
    },
    {
      id: 'erd',
      label: 'Render delay (s)',
      y: [0.08, 0.09, 0.1, 0.11, 0.09, 0.08, 0.12, 0.08, 0.07, 0.09, 0.1, 0.08, 0.08, 0.09],
      color: '#f59e0b'
    }
  ]
};

export const areaThreshold: ReadonlyArray<ThresholdSpec> = [
  { value: 0.4, color: '#c93b3b', label: '0.4s budget', style: 'dashed' }
];

export const columnKpiData: ColumnarData = {
  x: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
  series: [{ id: 'lost', label: 'At-risk value ($)', y: [1420, 1890, 1340, 2110, 1760, 1280, 1510], color: '#13acf0' }]
};

const mkSegs = (g: number, w: number, p: number): ReadonlyArray<DistributionSegment> => [
  { id: 'g', label: 'Good', value: g, color: '#078d4e' },
  { id: 'w', label: 'Needs work', value: w, color: '#d9822b' },
  { id: 'p', label: 'Slow', value: p, color: '#c93b3b' }
];

export const gaugeConfigs: ReadonlyArray<GaugeDemoConfig> = [
  {
    label: 'Load time',
    value: 2.1,
    spikeValue: 3.7,
    min: 0,
    max: 5,
    unit: 's',
    thresholds: { warn: 2.5, poor: 4.0 },
    segments: mkSegs(68, 21, 11),
    markerPct: 75,
    markerLabel: 'p75 2.1s',
    spikeMarkerLabel: 'p75 3.7s'
  },
  {
    label: 'Input lag',
    value: 165,
    spikeValue: 360,
    min: 0,
    max: 500,
    unit: 'ms',
    thresholds: { warn: 200, poor: 500 },
    segments: mkSegs(74, 18, 8),
    markerPct: 75,
    markerLabel: 'p75 165ms',
    spikeMarkerLabel: 'p75 360ms'
  },
  {
    label: 'Layout shift',
    value: 0.08,
    spikeValue: 0.21,
    min: 0,
    max: 0.3,
    unit: '',
    thresholds: { warn: 0.1, poor: 0.25 },
    segments: mkSegs(82, 12, 6),
    markerPct: 75,
    markerLabel: 'p75 0.08',
    spikeMarkerLabel: 'p75 0.21'
  }
];

export const percentileData: ColumnarData = {
  x: days14,
  series: [
    {
      id: 'vol',
      label: 'Samples',
      kind: 'bar',
      yAxisId: 'right',
      color: '#94a3b8',
      fillOpacity: 0.35,
      y: [420, 480, 510, 460, 530, 390, 410, 495, 520, 550, 470, 440, 485, 505]
    },
    {
      id: 'avg',
      label: 'Average',
      kind: 'line',
      yAxisId: 'left',
      color: '#13acf0',
      y: [2.2, 2.3, 2.1, 2.4, 2.3, 2.0, 2.1, 2.2, 2.4, 2.6, 2.3, 2.1, 2.2, 2.3]
    },
    {
      id: 'p50',
      label: 'p50',
      kind: 'line',
      yAxisId: 'left',
      color: '#1e8e5a',
      y: [1.8, 1.9, 1.7, 2.0, 1.9, 1.6, 1.7, 1.8, 2.0, 2.1, 1.9, 1.7, 1.8, 1.9]
    },
    {
      id: 'p75',
      label: 'p75',
      kind: 'line',
      yAxisId: 'left',
      color: '#d9822b',
      y: [2.4, 2.6, 2.3, 2.7, 2.5, 2.2, 2.3, 2.4, 2.7, 2.9, 2.6, 2.3, 2.4, 2.5]
    },
    {
      id: 'p95',
      label: 'p95',
      kind: 'line',
      yAxisId: 'left',
      color: '#c93b3b',
      y: [3.8, 4.1, 3.6, 4.3, 4.0, 3.5, 3.7, 3.9, 4.2, 4.5, 4.0, 3.6, 3.8, 4.0]
    }
  ]
};

export const thresholdHistData: ColumnarData = {
  x: buckets,
  series: [
    {
      id: 'hits',
      label: 'Visits',
      kind: 'bar',
      yAxisId: 'left',
      colorMode: 'threshold',
      color: '#1e8e5a',
      y: [310, 890, 1620, 1980, 1540, 1210, 840, 610, 420, 280, 190, 120]
    },
    {
      id: 'rate',
      label: 'Conversion (%)',
      kind: 'line',
      curve: 'monotone',
      yAxisId: 'right',
      color: '#13acf0',
      y: [4.5, 4.3, 4.0, 3.7, 3.2, 2.7, 2.3, 1.9, 1.7, 1.4, 1.3, 1.1]
    }
  ]
};

export const xThresholds: ReadonlyArray<ThresholdSpec> = [
  { value: 0, axis: 'x', direction: 'above', color: '#1e8e5a' },
  { value: 2.5, axis: 'x', direction: 'above', color: '#d9822b' },
  { value: 4.0, axis: 'x', direction: 'above', color: '#c93b3b' }
];

const stripRng = seeded(99);
export const denseRows = Array.from({ length: 100 }, (_, i) => {
  const volume = Math.round(20 + stripRng() * 80);
  const metrics = Array.from({ length: 6 }, () => {
    const g = Math.round(35 + stripRng() * 55);
    const w = Math.round(stripRng() * (100 - g));
    return mkSegs(g, w, Math.max(0, 100 - g - w));
  });
  return { path: `/routes/item-${String(i + 1).padStart(3, '0')}`, volume, metrics };
});
