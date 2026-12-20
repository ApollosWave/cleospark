import type { StatusBlock } from '$lib/core/presets/distribution.js';
import type { AnnotationSpec, CohortRow, ColumnarData } from '$lib/core/types.js';
import type { DonutItem } from '$lib/svelte/charts/DonutChart.svelte';
import type { FunnelStage } from '$lib/svelte/charts/FunnelChart.svelte';

import { dayTs, days14 } from './formatters.js';

export const syncStackSeries: ReadonlyArray<{ title: string; unit: string; color: string; data: ColumnarData }> = [
  {
    title: 'Score',
    unit: 'pts',
    color: '#10b981',
    data: {
      x: days14,
      series: [
        {
          id: 'score',
          label: 'Score',
          color: '#10b981',
          y: [88, 86, 90, 84, 82, 85, 87, 89, 86, 83, 81, 86, 88, 91]
        }
      ]
    }
  },
  {
    title: 'First paint (s)',
    unit: 's',
    color: '#13acf0',
    data: {
      x: days14,
      series: [
        {
          id: 'fp',
          label: 'First paint',
          color: '#13acf0',
          y: [1.1, 1.2, 1.0, 1.4, 1.5, 1.3, 1.2, 1.1, 1.3, 1.4, 1.6, 1.2, 1.1, 1.0]
        }
      ]
    }
  },
  {
    title: 'Largest paint (s)',
    unit: 's',
    color: '#0d9488',
    data: {
      x: days14,
      series: [
        {
          id: 'lp',
          label: 'Largest paint',
          color: '#0d9488',
          y: [2.1, 2.3, 1.9, 2.6, 2.8, 2.4, 2.2, 2.0, 2.3, 2.7, 2.9, 2.2, 2.1, 1.9]
        }
      ]
    }
  }
];

export const divergingData: ColumnarData = {
  x: days14,
  series: [{ id: 'delta', label: 'Net change', y: [12, 18, 6, -8, -15, -4, 9, 21, 14, -6, -12, 5, 17, 22] }]
};

export const mixedAnnotations: ReadonlyArray<AnnotationSpec> = [
  { kind: 'band', from: -5, to: 5, label: 'Flat band', color: '#64748b', opacity: 0.1 },
  { kind: 'horizontal', value: 15, label: 'Target +15', color: '#1e8e5a', style: 'dashed' },
  { kind: 'vertical', x: dayTs(5), label: 'Release A', color: '#2a6f97', style: 'solid' },
  { kind: 'sloped', x1: dayTs(0), y1: -2, x2: dayTs(13), y2: 14, label: 'Slope', color: '#9a3412', style: 'dashed' }
];

export const waterfallData: ColumnarData = {
  x: ['Open', 'Sales', 'Refunds', 'Fees', 'Close'],
  series: [{ id: 'bridge', label: 'Cash flow ($)', y: [12000, 4800, -950, -620, 0] }]
};

export const trackData: ColumnarData = {
  x: ['API budget', 'Email quota', 'Storage cap', 'Daily payout'],
  series: [{ id: 'used', label: 'Used (%)', y: [42, 78, 63, 89], color: '#13acf0' }]
};

export const trackThresholds = [
  { value: 70, color: 'var(--cs-warn, #f59e0b)', style: 'none' as const },
  { value: 85, color: 'var(--cs-poor, #c93b3b)', style: 'none' as const }
] as const;

export const statusBlocks: ReadonlyArray<StatusBlock> = Array.from({ length: 30 }, (_, i) => ({
  id: `day-${i}`,
  label: `Day ${i + 1}`,
  status: i === 8 || i === 22 ? 'warn' : i === 15 ? 'poor' : 'good',
  title: `Day ${i + 1}: ${i === 15 ? 'Outage' : i === 8 || i === 22 ? 'Slow' : 'Up'}`
}));

export const donutItems: ReadonlyArray<DonutItem> = [
  { id: 'email', label: 'Email', value: 6400, color: '#13acf0' },
  { id: 'search', label: 'Search', value: 3450, color: '#10b981' },
  { id: 'social', label: 'Social', value: 0, color: '#0d9488' },
  { id: 'sms', label: 'SMS', value: 0, color: '#f59e0b' },
  { id: 'video', label: 'Video', value: 0, color: '#2a6f97' },
  { id: 'aff', label: 'Partners', value: 0, color: '#d94e28' },
  { id: 'print', label: 'Print', value: 0, color: '#c93b3b' },
  { id: 'radio', label: 'Radio', value: 0, color: '#475569' },
  { id: 'other', label: 'Other', value: 0, color: '#94a3b8' }
];

export const fxQuoteData: ColumnarData = {
  x: days14.slice(0, 12),
  series: [
    {
      id: 'eurusd',
      label: 'EUR/USD',
      color: '#13acf0',
      curve: 'monotone',
      y: [1.0812, 1.0825, 1.0819, 1.0842, 1.0837, 1.0851, 1.0848, 1.0862, 1.0855, 1.0849, 1.0868, 1.0874]
    }
  ]
};

export const fxAnnotations: ReadonlyArray<AnnotationSpec> = [
  { kind: 'horizontal', value: 1.0842, label: 'Locked 1.0842', color: '#d94e28', style: 'dashed' }
];

export const comparisonLineData: ColumnarData = {
  x: days14.slice(0, 7),
  series: [
    {
      id: 'rev',
      label: 'Gross sales ($)',
      color: '#13acf0',
      curve: 'monotone',
      y: [14200, 15800, 13900, 16400, 17200, 15900, 18100],
      comparison: [12800, 14900, 15200, 15100, 16100, 16800, 15900],
      comparisonLabel: 'Prior week'
    }
  ]
};

export const pairedBarData: ColumnarData = {
  x: ['Direct', 'Search', 'Email', 'Referral'],
  series: [{ id: 'orders', label: 'Orders', color: '#13acf0', y: [420, 310, 180, 95], comparison: [368, 344, 180, 82] }]
};

export const cohortRows: ReadonlyArray<CohortRow> = [
  { label: 'Dec 2025', size: 1420, values: [2.82, 1.12, 0.56, 0.49, 0.42, 0.35, 0.28, 0.21, 0.14, 0.07, 0.21, 0.84] },
  { label: 'Jan 2026', size: 780, values: [2.95, 2.31, 0.9, 0.77, 0.64, 0.51, 0.64, 0.51, 0.13, 0.26, 0.9, null] },
  { label: 'Feb 2026', size: 640, values: [3.13, 2.03, 1.41, 1.88, 1.25, 0.63, 0.47, 0.78, 0.31, 0.16, null, null] },
  { label: 'Mar 2026', size: 1050, values: [2.67, 1.71, 1.9, 0.95, 0.76, 0.38, 0.29, 0.38, 0.76, null, null, null] },
  { label: 'Apr 2026', size: 920, values: [2.5, 3.26, 1.2, 0.87, 0.65, 0.54, 0.43, 0.98, null, null, null, null] },
  { label: 'May 2026', size: 1310, values: [2.98, 1.83, 0.53, 0.61, 0.23, 0.69, 0.92, null, null, null, null, null] },
  { label: 'Jun 2026', size: 1140, values: [2.37, 2.11, 0.79, 0.88, 0.53, 0.88, null, null, null, null, null, null] },
  { label: 'Jul 2026', size: 890, values: [2.58, 1.91, 1.12, 0.79, 1.24, null, null, null, null, null, null, null] },
  { label: 'Aug 2026', size: 960, values: [2.71, 2.29, 1.04, 1.15, null, null, null, null, null, null, null, null] },
  { label: 'Sep 2026', size: 610, values: [3.44, 1.8, 1.97, null, null, null, null, null, null, null, null, null] },
  { label: 'Oct 2026', size: 730, values: [3.56, 2.47, null, null, null, null, null, null, null, null, null, null] },
  { label: 'Nov 2026', size: 1540, values: [3.83, null, null, null, null, null, null, null, null, null, null, null] }
];

export const funnelStages: ReadonlyArray<FunnelStage> = [
  { id: 'visit', label: 'Sessions', value: 42000, delta: 8 },
  { id: 'cart', label: 'Added to cart', value: 6840, delta: 4 },
  { id: 'checkout', label: 'Reached checkout', value: 3120, delta: -2 },
  { id: 'paid', label: 'Completed', value: 1940, delta: 6 }
];

export const channelBarData: ColumnarData = {
  x: ['Direct', 'Search', 'Email', 'Social'],
  series: [
    { id: 'new', label: 'New', y: [320, 290, 140, 110], color: '#13acf0' },
    { id: 'repeat', label: 'Repeat', y: [410, 260, 240, 90], color: '#10b981' }
  ]
};

export const kpiSparks = [
  {
    label: 'Orders',
    value: 142,
    previous: 128,
    fmt: 'number' as const,
    splitIndex: 5,
    values: [14, 18, 17, 22, 26, 29, null, null, null],
    comparison: [15, 17, 19, 20, 23, 25, 24, 21, 19]
  },
  {
    label: 'Refunds',
    value: 380,
    previous: 0,
    fmt: 'currency' as const,
    splitIndex: 5,
    values: [42, 38, 64, 52, 46, 40, null, null, null],
    comparison: [44, 42, 40, 46, 44, 42, 40, 38, 41]
  },
  {
    label: 'Fulfilled',
    value: 118,
    previous: 110,
    fmt: 'number' as const,
    splitIndex: 5,
    values: [10, 14, 16, 18, 22, 24, null, null, null],
    comparison: [12, 14, 16, 17, 20, 21, 22, 19, 17]
  },
  {
    label: 'Fulfill time',
    value: 412,
    previous: 448,
    fmt: 'duration-s' as const,
    splitIndex: 5,
    values: [430, 425, 418, null, 410, 412, null, null, null],
    comparison: [450, 445, 442, 448, 451, 448, 446, 442, 440]
  }
];
