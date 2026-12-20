import type { ColumnarData } from '$lib/core/types.js';

export interface EditorialChartDef {
  id: string;
  title: string;
  rawLabel: string;
  trendLabel: string;
  color: string;
  latestText: string;
  ssrNote?: string;
  yMin: number;
  yMax: number;
  yTickCount: number;
  formatTick: (v: number) => string;
  formatTip: (v: number) => string;
  data: ColumnarData;
}

const MONTHS_COUNT = 144; // Jan 2015 .. Dec 2026
const xMonths = Array.from({ length: MONTHS_COUNT }, (_, i) => Number((2015 + i / 12).toFixed(4)));

function buildSeries(
  id: string,
  rawLabel: string,
  trendLabel: string,
  color: string,
  trendVals: number[],
  rawVals: number[]
): ColumnarData {
  return {
    x: xMonths,
    series: [
      {
        id: `${id}-raw`,
        label: rawLabel,
        y: rawVals,
        color: '#94a3b8',
        showPoints: 'always',
        strokeWidth: 0.8,
        fillOpacity: 0.58
      },
      {
        id: `${id}-trend`,
        label: trendLabel,
        y: trendVals,
        color,
        showPoints: 'never',
        strokeWidth: 2
      }
    ]
  };
}

// 1. Retail / Ecommerce GMV ($M) - sharp Q4 holiday spikes over multi-year growth
const gmvTrend = xMonths.map((yr, i) => {
  const t = yr - 2015;
  return Number((18 + t * 3.1 + t * t * 0.14 + Math.sin(i * 0.21) * 0.45).toFixed(2));
});
const gmvRaw = xMonths.map((_, i) => {
  const m = i % 12;
  const q4 =
    m === 10 ? 0.24 : m === 11 ? 0.36 : m === 0 ? -0.14 : m === 1 ? -0.16 : Math.sin((m / 12) * Math.PI * 2) * 0.05;
  return Number((gmvTrend[i] * (1 + q4)).toFixed(2));
});

// 2. Global Grid Solar Output (TWh) - summer-peak / winter-trough wave over steep adoption curve
const solarTrend = xMonths.map((yr, i) => {
  const t = yr - 2015;
  return Number((20 + t * 8.5 + t * t * 1.48 + Math.cos(i * 0.17) * 1.2).toFixed(2));
});
const solarRaw = xMonths.map((_, i) => {
  const m = i % 12;
  const season = Math.sin(((m - 2.5) / 12) * Math.PI * 2) * 0.22 - Math.cos((m / 12) * Math.PI * 4) * 0.03;
  return Number((solarTrend[i] * (1 + season)).toFixed(2));
});

// 3. Cloud CDN Peak Throughput (Tbps) - seasonal traffic waves + event bursts over infra growth
const cdnTrend = xMonths.map((yr, i) => {
  const t = yr - 2015;
  return Number((42 + t * 11.4 + t * t * 0.82 + Math.sin(i * 0.19) * 1.4).toFixed(2));
});
const cdnRaw = xMonths.map((_, i) => {
  const m = i % 12;
  const wave = Math.cos(((m - 10.5) / 12) * Math.PI * 2) * 0.11 + (m === 10 ? 0.09 : m === 3 ? 0.06 : 0);
  return Number((cdnTrend[i] * (1 + wave)).toFixed(2));
});

// 4. Airline Passenger Volume (M passengers) - classic summer-peak / winter-trough Box-Jenkins wave
const airTrend = xMonths.map((yr, i) => {
  const t = yr - 2015;
  const shock = Math.exp(-Math.pow((yr - 2020.45) / 0.7, 2)) * 128;
  return Number(Math.max(145, 290 + t * 14.2 + Math.sin(i * 0.15) * 2.1 - shock).toFixed(2));
});
const airRaw = xMonths.map((_, i) => {
  const m = i % 12;
  const summer = Math.sin(((m - 3.3) / 12) * Math.PI * 2) * 0.14 + (m === 6 || m === 7 ? 0.05 : m === 1 ? -0.05 : 0);
  return Number((airTrend[i] * (1 + summer)).toFixed(2));
});

export const editorialCharts: ReadonlyArray<EditorialChartDef> = [
  {
    id: 'retail-gmv',
    title: 'Retail Ecommerce GMV',
    rawLabel: 'monthly GMV',
    trendLabel: '12-month trend',
    color: '#13acf0',
    latestText: `$${gmvRaw[gmvRaw.length - 1].toFixed(1)}M peak month`,
    ssrNote: 'Renders cleanly even with JavaScript disabled.',
    yMin: 0,
    yMax: 100,
    yTickCount: 6,
    formatTick: (v) => (v === 100 ? '$100M' : `$${Math.round(v)}`),
    formatTip: (v) => `$${v.toFixed(2)}M`,
    data: buildSeries('gmv', 'Monthly GMV', '12-month trend', '#13acf0', gmvTrend, gmvRaw)
  },
  {
    id: 'grid-solar',
    title: 'Global Grid Solar Output',
    rawLabel: 'monthly TWh',
    trendLabel: 'trend',
    color: '#10b981',
    latestText: `${solarTrend[solarTrend.length - 1].toFixed(1)} terawatt-hours (TWh)`,
    yMin: 0,
    yMax: 400,
    yTickCount: 9,
    formatTick: (v) => (v === 400 ? '400 TWh' : String(Math.round(v))),
    formatTip: (v) => `${v.toFixed(1)} TWh`,
    data: buildSeries('solar', 'Monthly output', 'Seasonally adjusted', '#10b981', solarTrend, solarRaw)
  },
  {
    id: 'cdn-traffic',
    title: 'Cloud CDN Peak Traffic',
    rawLabel: 'monthly peak',
    trendLabel: 'trend',
    color: '#0d9488',
    latestText: `${cdnRaw[cdnRaw.length - 1].toFixed(1)} terabits/sec (Tbps)`,
    yMin: 0,
    yMax: 350,
    yTickCount: 8,
    formatTick: (v) => (v === 350 ? '350 Tbps' : String(Math.round(v))),
    formatTip: (v) => `${v.toFixed(1)} Tbps`,
    data: buildSeries('cdn', 'Monthly peak', 'Trend', '#0d9488', cdnTrend, cdnRaw)
  },
  {
    id: 'air-passengers',
    title: 'Airline Passenger Volume',
    rawLabel: 'monthly riders',
    trendLabel: 'trend',
    color: '#2a6f97',
    latestText: `${airTrend[airTrend.length - 1].toFixed(1)}M monthly passengers`,
    yMin: 100,
    yMax: 550,
    yTickCount: 7,
    formatTick: (v) => (v === 500 ? '500M' : String(Math.round(v))),
    formatTip: (v) => `${v.toFixed(1)}M`,
    data: buildSeries('air', 'Monthly passengers', 'Trend', '#2a6f97', airTrend, airRaw)
  }
];
