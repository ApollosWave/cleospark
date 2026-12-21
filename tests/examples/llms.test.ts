import { describe, expect, it } from 'vitest';

import pkg from '../../package.json';
import * as D from '../../src/routes/docs/docs-snippets.js';
import { EXAMPLES } from '../../src/routes/examples/catalog.js';
import { buildLlmsFull, buildLlmsIndex } from '../../src/routes/llms-content.js';
import { GET as getFull } from '../../src/routes/llms-full.txt/+server.js';
import { GET as getIndex } from '../../src/routes/llms.txt/+server.js';

describe('llms.txt and llms-full.txt endpoints', () => {
  // Failure mode: llms.txt drifts from package.json exports, example slugs, theme tokens, or leaks private names.
  it('serves all exports, example URLs, theme tokens, and release version as plain text', async () => {
    const idxRes = getIndex();
    const fullRes = getFull();
    expect(idxRes.status).toBe(200);
    expect(fullRes.status).toBe(200);
    expect(idxRes.headers.get('content-type')).toContain('text/plain');
    expect(fullRes.headers.get('content-type')).toContain('text/plain');

    const idxText = await idxRes.text();
    const fullText = await fullRes.text();
    expect(idxText).toBe(buildLlmsIndex());
    expect(fullText).toBe(buildLlmsFull());

    const releaseAsset = `cleospark-${pkg.version}.tgz`;
    expect(idxText).toContain(releaseAsset);
    expect(fullText).toContain(releaseAsset);
    expect(idxText).toContain('https://cleospark.pages.dev/llms-full.txt');

    for (const key of Object.keys(pkg.exports)) {
      if (key === './package.json') continue;
      const sub = `cleospark/${key.slice(2)}`;
      expect(idxText).toContain(`\`${sub}\``);
      expect(fullText).toContain(`\`${sub}\``);
    }

    for (const ex of EXAMPLES) {
      const url = `https://cleospark.pages.dev/examples/${ex.slug}`;
      expect(idxText).toContain(url);
      expect(fullText).toContain(url);
    }

    for (const [token] of D.THEME_TOKENS) {
      expect(fullText).toContain(`\`${token}\``);
    }

    // Verified component prop names in code recipes (guards against stale doc/snippet drift).
    expect(fullText).toContain('<WorldMap paths={world110m}');
    expect(fullText).toContain('<StatusStrip blocks={uptimeBlocks}');
    expect(fullText).toContain('<CohortGrid rows={cohortRows} periodLabels=');
    expect(fullText).toContain('<StackedAreaChart {data} mode="normal"');
    expect(fullText).toContain('<FunnelChart data={stages}');

    const privateRe = /Thoth|Superspeed|Supercart|arklove|10\.4\.0\.|drew@/i;
    expect(idxText).not.toMatch(privateRe);
    expect(fullText).not.toMatch(privateRe);
  });
});
