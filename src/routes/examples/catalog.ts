export type ExampleGroup =
  'Editorial' | 'Lines and Combos' | 'Bars, Gauges and Distributions' | 'Commerce, Flows and Maps';

export type ExampleSlug =
  | 'seasonal-editorial'
  | 'cohort-pyramid'
  | 'spaghetti-highlight'
  | 'zoomable-treemap'
  | 'dual-y-combo'
  | 'stacked-spline-area'
  | 'tooltips-live'
  | 'sparklines-sync'
  | 'bar-charts'
  | 'gauges-status'
  | 'distribution-strips'
  | 'pie-donut-linked'
  | 'cohort-retention'
  | 'vertical-funnel'
  | 'flows-lineage'
  | 'trace-geo';

export interface ExampleEntry {
  num: number;
  slug: ExampleSlug;
  group: ExampleGroup;
  title: string;
  summary: string;
  subpath: string;
}

export interface ExampleGroupBucket {
  name: ExampleGroup;
  items: ReadonlyArray<ExampleEntry>;
}

export const EXAMPLES: ReadonlyArray<ExampleEntry> = [
  {
    num: 1,
    slug: 'seasonal-editorial',
    group: 'Editorial',
    title: 'Seasonal Editorial Lines',
    summary: 'Four monthly seasonal datasets with solid trends and inline callouts.',
    subpath: 'cleospark/svelte/line'
  },
  {
    num: 2,
    slug: 'cohort-pyramid',
    group: 'Editorial',
    title: 'Cohort Pyramid Scrubber',
    summary: 'Three spring-animated cohort scrubbers with play/pause, timeline slider, and click-to-track cohorts.',
    subpath: 'cleospark/svelte/cohort-pyramid'
  },
  {
    num: 3,
    slug: 'spaghetti-highlight',
    group: 'Editorial',
    title: 'Spaghetti, Pareto Scatter and Radar',
    summary: '180-line spaghetti highlight paired with log-scale Pareto scatter and a 14-series radar chart.',
    subpath: 'cleospark/svelte/line'
  },
  {
    num: 4,
    slug: 'zoomable-treemap',
    group: 'Editorial',
    title: 'Zoomable Treemap',
    summary: 'Headered nested treemap with depth control, hatched reclaimable blocks, and click-to-zoom.',
    subpath: 'cleospark/svelte/treemap'
  },
  {
    num: 5,
    slug: 'dual-y-combo',
    group: 'Lines and Combos',
    title: 'Dual-Y, Threshold and Telemetry Combos',
    summary: 'Four live demos covering dual-axis zones, a 380px drawer toggle, percentiles, and run telemetry.',
    subpath: 'cleospark/svelte/combo'
  },
  {
    num: 6,
    slug: 'stacked-spline-area',
    group: 'Lines and Combos',
    title: 'Stacked Area, Annotations and Waterfall',
    summary: 'Stacked spline latency paired with diverging annotations and a cash flow waterfall.',
    subpath: 'cleospark/svelte/area'
  },
  {
    num: 7,
    slug: 'tooltips-live',
    group: 'Lines and Combos',
    title: 'Tooltips, Precision and Live Append',
    summary: 'Edge-flip tooltips paired with period comparisons, FX quotes, and live minor-unit streaming.',
    subpath: 'cleospark/svelte/line'
  },
  {
    num: 8,
    slug: 'sparklines-sync',
    group: 'Lines and Combos',
    title: 'Sparklines, KPI Strips and Sync Stack',
    summary: 'KPI strip sparklines paired with a portaled row sparkline and synced line stack.',
    subpath: 'cleospark/svelte/sparkline'
  },
  {
    num: 9,
    slug: 'bar-charts',
    group: 'Bars, Gauges and Distributions',
    title: 'Bar Charts, Benchmarks and Shade Stacks',
    summary: 'Column KPI, horizontal stacked, per-bar colored benchmark index, and provider-tinted cost stacks.',
    subpath: 'cleospark/svelte/bar'
  },
  {
    num: 10,
    slug: 'gauges-status',
    group: 'Bars, Gauges and Distributions',
    title: 'Gauges, Ring Meters and Status Strips',
    summary: 'Semi-circular arc gauges with load spike toggle paired with uptime strips and ring meters.',
    subpath: 'cleospark/svelte/gauge'
  },
  {
    num: 11,
    slug: 'distribution-strips',
    group: 'Bars, Gauges and Distributions',
    title: 'Distributions, Phase Audits and Dense Tables',
    summary:
      'Distribution bar, phase breakdown with savings delta, tracked sparkbars, bullet needles, and 600 micro strips.',
    subpath: 'cleospark/svelte/distribution-bar'
  },
  {
    num: 12,
    slug: 'pie-donut-linked',
    group: 'Bars, Gauges and Distributions',
    title: 'Pie, Donut and Linked Table',
    summary: 'Linked donut and solid pie synced to a breakdown table with a hide-zero toggle.',
    subpath: 'cleospark/svelte/donut'
  },
  {
    num: 13,
    slug: 'cohort-retention',
    group: 'Commerce, Flows and Maps',
    title: 'Cohort Retention Grid',
    summary: 'HTML/CSS retention matrix with a weighted All cohorts summary row.',
    subpath: 'cleospark/svelte/cohort'
  },
  {
    num: 14,
    slug: 'vertical-funnel',
    group: 'Commerce, Flows and Maps',
    title: 'Stepped Conversion Funnel',
    summary: 'Vertical stepped conversion ramps with a toggle to horizontal stage bars.',
    subpath: 'cleospark/svelte/funnel'
  },
  {
    num: 15,
    slug: 'flows-lineage',
    group: 'Commerce, Flows and Maps',
    title: 'Sankey and Staged Lineage DAG',
    summary: 'Multi-column Sankey flow diagram paired with a staged pipeline lineage DAG.',
    subpath: 'cleospark/svelte/sankey'
  },
  {
    num: 16,
    slug: 'trace-geo',
    group: 'Commerce, Flows and Maps',
    title: 'Trace Waterfall and World Map',
    summary: 'Collapsible request trace span waterfall paired with a pre-projected SVG world map.',
    subpath: 'cleospark/svelte/trace'
  }
];

export const EXAMPLE_MAP: Readonly<Record<string, ExampleEntry>> = Object.fromEntries(
  EXAMPLES.map((entry) => [entry.slug, entry])
);

const GROUP_ORDER: ReadonlyArray<ExampleGroup> = [
  'Editorial',
  'Lines and Combos',
  'Bars, Gauges and Distributions',
  'Commerce, Flows and Maps'
];

export const EXAMPLE_GROUPS: ReadonlyArray<ExampleGroupBucket> = GROUP_ORDER.map((name) => ({
  name,
  items: EXAMPLES.filter((item) => item.group === name)
}));
