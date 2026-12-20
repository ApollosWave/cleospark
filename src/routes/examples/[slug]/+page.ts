import { error } from '@sveltejs/kit';
import type { Component } from 'svelte';

import { EXAMPLE_MAP, EXAMPLES, type ExampleSlug } from '../catalog.js';

const SECTION_LOADERS: Record<ExampleSlug, () => Promise<{ default: unknown }>> = {
  'seasonal-editorial': () => import('../sections/EditorialSection.svelte'),
  'cohort-pyramid': () => import('../sections/EditorialSection.svelte'),
  'spaghetti-highlight': () => import('../sections/EditorialSection.svelte'),
  'zoomable-treemap': () => import('../sections/EditorialSection.svelte'),
  'dual-y-combo': () => import('../sections/CombosSection.svelte'),
  'stacked-spline-area': () => import('../sections/AreaTooltipsSection.svelte'),
  'tooltips-live': () => import('../sections/AreaTooltipsSection.svelte'),
  'sparklines-sync': () => import('../sections/AreaTooltipsSection.svelte'),
  'bar-charts': () => import('../sections/BarsGaugesSection.svelte'),
  'gauges-status': () => import('../sections/BarsGaugesSection.svelte'),
  'distribution-strips': () => import('../sections/BarsGaugesSection.svelte'),
  'pie-donut-linked': () => import('../sections/BarsGaugesSection.svelte'),
  'cohort-retention': () => import('../sections/CommerceFlowsSection.svelte'),
  'vertical-funnel': () => import('../sections/CommerceFlowsSection.svelte'),
  'flows-lineage': () => import('../sections/CommerceFlowsSection.svelte'),
  'trace-geo': () => import('../sections/TraceGeoSection.svelte')
};

export function entries(): Array<{ slug: string }> {
  return EXAMPLES.map((entry) => ({ slug: entry.slug }));
}

export async function load({ params }: { params: { slug: string } }) {
  const example = EXAMPLE_MAP[params.slug];
  if (!example) error(404, `Unknown example: ${params.slug}`);
  const mod = await SECTION_LOADERS[example.slug]();
  return { example, Section: mod.default as Component<{ slug?: ExampleSlug }> };
}
