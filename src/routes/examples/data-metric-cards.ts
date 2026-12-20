import type { AnnotationSpec, AxisTickSpec, ColumnarData, ThresholdSpec } from '$lib/core/types.js';

export interface WeeklyBuckets {
  good: number;
  warn: number;
  poor: number;
}

export interface MetricCardSpec {
  id: string;
  tag: string;
  title: string;
  desc: string;
  formula: string;
  unit: string;
  yMax: number;
  goodMax: number;
  poorMin: number;
  goodRule: string;
  warnLabel: string;
  poorRule: string;
  goodLabel: string;
  poorLabel: string;
  values: ReadonlyArray<number>;
  buckets: ReadonlyArray<WeeklyBuckets>;
  yTicks: ReadonlyArray<AxisTickSpec>;
  fmt: (v: number) => string;
  data: ColumnarData;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;
const nums = (s: string): number[] => s.trim().split(/\s+/).map(Number);

const fmtShortDate = (ms: number): string => {
  const d = new Date(ms);
  return `${MONTHS[d.getUTCMonth()]} ${String(d.getUTCDate()).padStart(2, '0')}, ${d.getUTCFullYear()}`;
};
const fmtShortDay = (ms: number): string => {
  const d = new Date(ms);
  return `${MONTHS[d.getUTCMonth()]} ${String(d.getUTCDate()).padStart(2, '0')}`;
};

const START_MS = Date.UTC(2026, 2, 7);
const WEEK_MS = 7 * 86_400_000;
const COUNT = 38;

export const WEEK_LABELS: ReadonlyArray<string> = Array.from({ length: COUNT }, (_, i) =>
  fmtShortDate(START_MS + i * WEEK_MS)
);

export const WEEK_WINDOWS: ReadonlyArray<string> = Array.from({ length: COUNT }, (_, i) => {
  const end = START_MS + i * WEEK_MS;
  const start = end - 27 * 86_400_000;
  return `${fmtShortDay(start)} to ${fmtShortDate(end)}`;
});

const MONTH_SPEC = '1:Mar 5:Apr 10:May 14:Jun 18:Jul 23:Aug 27:Sep 31:Oct 35:Nov';
export const MONTH_TICKS: ReadonlyArray<AxisTickSpec> = MONTH_SPEC.split(' ').map((s) => {
  const [v, label] = s.split(':');
  return { value: START_MS + Number(v) * WEEK_MS, label };
});

export const PCT_TICKS: ReadonlyArray<AxisTickSpec> = [0, 25, 50, 75, 100].map((value) => ({
  value,
  label: `${value}%`
}));

export const DEPLOY_ANNOTATIONS: ReadonlyArray<AnnotationSpec> = [
  { kind: 'vertical', x: WEEK_LABELS[9], label: 'CDN edge', color: 'var(--cs-series-5, #2a6f97)', style: 'dashed' },
  { kind: 'vertical', x: WEEK_LABELS[24], label: 'Preload', color: 'var(--cs-series-1, #13acf0)', style: 'dashed' }
];

function mkBuckets(vals: ReadonlyArray<number>, goodMax: number, poorMin: number): WeeklyBuckets[] {
  return vals.map((v, i) => {
    const wobble = ((i * 19) % 7) * 0.2;
    const ratio = v / Math.max(goodMax, 1e-6);
    if (v < goodMax) {
      const good = Math.min(99.2, Math.max(76, Number((96 - ratio * 11 + wobble).toFixed(1))));
      const poor = Math.max(0, Number(((100 - good) * 0.32).toFixed(1)));
      const warn = Number(Math.max(0, 100 - good - poor).toFixed(1));
      return { good, warn, poor };
    }
    if (v < poorMin) {
      const frac = (v - goodMax) / Math.max(poorMin - goodMax, 1e-6);
      const good = Math.max(24, Number((74 - frac * 38 + wobble).toFixed(1)));
      const poor = Math.max(3, Number((6 + frac * 14).toFixed(1)));
      const warn = Number(Math.max(0, 100 - good - poor).toFixed(1));
      return { good, warn, poor };
    }
    const poor = Math.min(70, Number((38 + wobble).toFixed(1)));
    const warn = 30;
    return { good: Number((100 - poor - warn).toFixed(1)), warn, poor };
  });
}

function makeMetric(spec: Omit<MetricCardSpec, 'buckets' | 'data'>): MetricCardSpec {
  return {
    ...spec,
    buckets: mkBuckets(spec.values, spec.goodMax, spec.poorMin),
    data: {
      x: WEEK_LABELS,
      series: [{ id: spec.id, label: spec.title, color: 'var(--cs-series-2, #10b981)', y: spec.values }]
    }
  };
}

const fmtSec = (v: number): string => `${v.toFixed(1)}s`;
const fmtMs = (v: number): string => `${Math.round(v)}ms`;
const yThTicks = (
  mid: number,
  top: number,
  fmt: (v: number) => string,
  midCol = 'var(--cs-warn, #f59e0b)',
  topCol = 'var(--cs-poor, #c93b3b)'
): AxisTickSpec[] => [
  { value: 0, label: fmt(0) },
  { value: mid, label: fmt(mid), color: midCol },
  { value: top, label: fmt(top), color: topCol }
];

export const WEEKLY_METRICS: ReadonlyArray<MetricCardSpec> = [
  makeMetric({
    id: 'lcp',
    tag: 'LCP',
    title: 'Largest Contentful Paint',
    desc: 'Time until the largest visible hero image or headline finishes painting on screen.',
    formula: 'p75(lcp_ms) / 1000',
    unit: 's',
    yMax: 4.0,
    goodMax: 2.5,
    poorMin: 4.0,
    goodLabel: 'Good',
    goodRule: '< 2.5',
    warnLabel: 'Impr.',
    poorLabel: 'Poor',
    poorRule: '>= 4.0',
    values: nums(
      '2.1 2.3 2.3 2.2 2.2 1.9 1.8 1.6 1.6 1.6 1.5 1.5 1.4 1.4 1.4 1.3 1.3 1.4 1.4 ' +
        '1.5 1.5 1.5 1.6 1.6 1.6 1.5 1.5 1.5 1.5 1.6 1.6 1.6 1.6 1.6 1.6 1.6 1.6 1.5'
    ),
    yTicks: yThTicks(2.5, 4.0, fmtSec),
    fmt: fmtSec
  }),
  makeMetric({
    id: 'inp',
    tag: 'INP',
    title: 'Interaction to Next Paint',
    desc: 'Responsiveness from user tap, click, or keypress until the browser paints the next frame.',
    formula: 'p75(interaction_latency_ms)',
    unit: 'ms',
    yMax: 100,
    goodMax: 200,
    poorMin: 500,
    goodLabel: 'Good',
    goodRule: '< 200',
    warnLabel: 'Impr.',
    poorLabel: 'Poor',
    poorRule: '>= 500',
    values: nums(
      '46 47 48 48 49 50 50 50 49 49 47 46 47 46 46 50 49 48 47 ' +
        '48 49 49 50 49 49 47 47 47 48 49 48 49 49 49 49 48 49 49'
    ),
    yTicks: yThTicks(50, 100, fmtMs, 'var(--cs-series-2, #10b981)', 'var(--cs-series-2, #10b981)'),
    fmt: fmtMs
  }),
  makeMetric({
    id: 'cls',
    tag: 'CLS',
    title: 'Cumulative Layout Shift',
    desc: 'Sum of unexpected visual layout shifts during the entire page session.',
    formula: 'p75(max_session_window_shift)',
    unit: '',
    yMax: 0.25,
    goodMax: 0.1,
    poorMin: 0.25,
    goodLabel: 'Good',
    goodRule: '< 0.10',
    warnLabel: 'Impr.',
    poorLabel: 'Poor',
    poorRule: '>= 0.25',
    values: nums(
      '0.13 0.13 0.14 0.15 0.14 0.14 0.14 0.14 0.15 0.14 0.14 0.15 0.15 0.15 0.13 0.14 0.13 0.13 0.13 ' +
        '0.13 0.14 0.14 0.14 0.15 0.16 0.15 0.13 0.13 0.13 0.13 0.13 0.13 0.13 0.14 0.13 0.13 0.13 0.13'
    ),
    yTicks: yThTicks(0.1, 0.25, (v) => v.toFixed(2)),
    fmt: (v) => v.toFixed(2)
  }),
  makeMetric({
    id: 'ttfb',
    tag: 'TTFB',
    title: 'Time to First Byte',
    desc: 'Network and origin time from navigation start until the first HTML byte arrives.',
    formula: 'p75(response_start - request_start)',
    unit: 's',
    yMax: 1.8,
    goodMax: 0.8,
    poorMin: 1.8,
    goodLabel: 'Good',
    goodRule: '< 0.8',
    warnLabel: 'Impr.',
    poorLabel: 'Poor',
    poorRule: '>= 1.8',
    values: nums(
      '0.56 0.58 0.62 0.65 0.68 0.66 0.58 0.52 0.49 0.48 0.49 0.45 0.40 0.36 0.32 0.31 0.31 0.31 0.31 ' +
        '0.33 0.36 0.39 0.42 0.46 0.49 0.46 0.44 0.42 0.41 0.43 0.43 0.42 0.42 0.46 0.44 0.43 0.42 0.40'
    ),
    yTicks: yThTicks(0.8, 1.8, fmtSec),
    fmt: fmtSec
  }),
  makeMetric({
    id: 'fcp',
    tag: 'FCP',
    title: 'First Contentful Paint',
    desc: 'Time until the browser renders the first text, image, or SVG element.',
    formula: 'p75(fcp_ms) / 1000',
    unit: 's',
    yMax: 3.0,
    goodMax: 1.8,
    poorMin: 3.0,
    goodLabel: 'Good',
    goodRule: '< 1.8',
    warnLabel: 'Impr.',
    poorLabel: 'Poor',
    poorRule: '>= 3.0',
    values: nums(
      '1.55 1.72 1.86 1.78 1.76 1.62 1.38 1.22 1.18 1.16 1.14 1.08 1.02 0.96 0.90 0.88 0.89 0.94 1.00 ' +
        '1.08 1.14 1.12 1.18 1.19 1.14 1.12 1.10 1.12 1.14 1.18 1.20 1.22 1.23 1.20 1.16 1.12 1.06 1.00'
    ),
    yTicks: yThTicks(1.8, 3.0, fmtSec),
    fmt: fmtSec
  }),
  makeMetric({
    id: 'rtt',
    tag: 'RTT',
    title: 'Round-Trip Time',
    desc: 'Estimated network round-trip latency between client devices and the edge server.',
    formula: 'p75(tcp_rtt_ms)',
    unit: 'ms',
    yMax: 275,
    goodMax: 75,
    poorMin: 275,
    goodLabel: 'Low',
    goodRule: '< 75',
    warnLabel: 'Medium',
    poorLabel: 'High',
    poorRule: '> 275',
    values: nums(
      '188 192 194 194 206 205 204 206 198 201 203 202 204 204 206 206 201 196 198 ' +
        '199 201 208 214 224 226 210 206 204 202 208 211 214 212 205 205 204 199 209'
    ),
    yTicks: yThTicks(75, 275, fmtMs),
    fmt: fmtMs
  })
];

export const metricThresholds = (m: MetricCardSpec, showLines: boolean): ThresholdSpec[] => [
  { value: m.goodMax, direction: 'above', color: 'var(--cs-warn, #f59e0b)', style: showLines ? 'dashed' : 'none' },
  { value: m.poorMin, direction: 'above', color: 'var(--cs-poor, #c93b3b)', style: showLines ? 'dashed' : 'none' }
];

const MOBILE_PCT = nums(
  '13.1 13.8 14.2 13.0 13.5 14.9 15.8 16.0 15.2 13.1 12.6 12.8 11.4 11.0 12.1 13.4 14.8 13.0 12.4 ' +
    '13.5 13.2 13.9 13.0 12.4 11.4 12.2 13.4 12.8 13.9 14.8 14.2 14.8 13.6 12.1 11.5 11.1 10.6 10.9'
);

export const FORM_FACTORS_DATA: ColumnarData = {
  x: WEEK_LABELS,
  series: [
    { id: 'mobile', label: 'Mobile', color: 'var(--cs-series-5, #2a6f97)', y: MOBILE_PCT },
    {
      id: 'desktop',
      label: 'Desktop',
      color: 'var(--cs-series-1, #13acf0)',
      y: MOBILE_PCT.map((m) => Number((100 - m).toFixed(1)))
    }
  ]
};

const IMG_PCT: Array<number | null> = nums(
  '91.6 91.2 91.4 91.8 92.1 91.9 91.5 92.2 92.4 91.8 92.0 91.7 91.0 90.8 91.1 91.4 91.6 91.9 0 ' +
    '91.5 91.6 91.4 91.0 91.2 91.5 91.8 92.1 91.4 91.2 90.9 90.8 91.1 91.5 91.3 91.1 91.4 91.0 91.2'
).map((v, i) => (i === 18 ? null : v));

export const RESOURCE_TYPES_DATA: ColumnarData = {
  x: WEEK_LABELS,
  series: [
    { id: 'image', label: 'Image', color: 'var(--cs-series-8, #475569)', y: IMG_PCT },
    {
      id: 'text',
      label: 'Text',
      color: 'var(--cs-series-3, #0d9488)',
      y: IMG_PCT.map((v) => (v === null ? null : Number((100 - v).toFixed(1))))
    }
  ]
};

const TTFB_MS = nums(
  '560 580 620 650 680 660 580 520 490 480 490 450 400 360 315 310 310 312 318 ' +
    '330 360 390 420 455 485 458 438 422 415 430 432 420 422 456 442 430 418 405'
);
const LOAD_DELAY_MS = nums(
  '1120 1180 1240 1140 1180 1080 960 860 820 840 810 780 760 750 761 740 735 745 760 ' +
    '780 790 800 815 820 810 790 785 780 790 805 815 820 810 800 795 790 785 780'
);
const LOAD_DUR_MS = nums(
  '310 320 330 315 325 305 295 290 285 288 282 280 285 286 287 282 278 284 290 ' +
    '295 298 302 305 308 305 298 296 294 298 302 304 305 300 298 296 295 292 290'
);
const RENDER_DELAY_MS = nums(
  '110 120 125 115 120 115 110 108 105 106 104 102 105 104 104 100 98 102 105 ' +
    '108 110 112 115 118 115 112 110 108 110 112 114 112 110 108 108 106 105 104'
);

export const SUBPARTS_OVERALL_LCP_S: ReadonlyArray<number> = TTFB_MS.map((t, i) =>
  Number((((t + LOAD_DELAY_MS[i] + LOAD_DUR_MS[i] + RENDER_DELAY_MS[i]) / 1000) * 1.01).toFixed(3))
);

export const SUBPARTS_DATA: ColumnarData = {
  x: WEEK_LABELS,
  series: [
    { id: 'ttfb', label: 'Time to First Byte', color: 'var(--cs-series-1, #13acf0)', y: TTFB_MS.map((v) => v / 1000) },
    {
      id: 'load-delay',
      label: 'Resource Load Delay',
      color: 'var(--cs-series-5, #2a6f97)',
      y: LOAD_DELAY_MS.map((v) => v / 1000)
    },
    {
      id: 'load-dur',
      label: 'Resource Load Duration',
      color: 'var(--cs-series-3, #0d9488)',
      y: LOAD_DUR_MS.map((v) => v / 1000)
    },
    {
      id: 'render-delay',
      label: 'Element Render Delay',
      color: 'var(--cs-series-4, #f59e0b)',
      y: RENDER_DELAY_MS.map((v) => v / 1000)
    }
  ]
};

export const MIX_CARDS = [
  {
    id: 'form-factors',
    title: 'Form Factors',
    desc: 'Share of visits split between mobile and desktop devices over rolling 28-day windows.',
    formula: 'device_visits / total_visits',
    data: FORM_FACTORS_DATA,
    aria: 'Weekly device form factors share',
    rows: [
      { label: 'Mobile', w: 18, bg: 'var(--cs-series-5)', pct: '10.9%' },
      { label: 'Desktop', w: 128, bg: 'var(--cs-series-1)', pct: '89.1%' }
    ]
  },
  {
    id: 'resource-types',
    title: 'LCP Resource Types',
    desc: 'Share of largest contentful paint elements served as images versus text (includes a July null gap).',
    formula: 'resource_type_hits / lcp_events',
    data: RESOURCE_TYPES_DATA,
    aria: 'Weekly LCP resource types share',
    rows: [
      { label: 'Image', w: 132, bg: 'var(--cs-series-8)', pct: '91.2%' },
      { label: 'Text', w: 14, bg: 'var(--cs-series-3)', pct: '8.8%' }
    ]
  }
] as const;
