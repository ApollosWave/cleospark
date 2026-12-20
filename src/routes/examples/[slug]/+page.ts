import { error } from '@sveltejs/kit';

import { EXAMPLE_MAP, EXAMPLES } from '../catalog.js';

export function entries(): Array<{ slug: string }> {
  return EXAMPLES.map((entry) => ({ slug: entry.slug }));
}

export function load({ params }: { params: { slug: string } }) {
  const example = EXAMPLE_MAP[params.slug];
  if (!example) error(404, `Unknown example: ${params.slug}`);
  return { example };
}
